import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, logFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type AuditAction,
  type RepairChecklist,
  type RepairOrder,
  type RepairStatus,
  type RepairTimelineEntry,
  type StoreSettings,
  type UserRole,
} from '../types';
import {
  formatDeviceModelName,
  formatImei,
  formatPhoneBR,
  formatTitleName,
  getFirstName,
  REPAIR_STATUS_LABELS,
} from '../utils/formatters';
import { sanitizeRepairChecklist } from '../utils/repairChecklist';
import {
  computeTrackingExpiry,
  generateTrackingToken as generateSecureTrackingToken,
  getRepairTrackingDocId,
  hashTrackingToken,
  isValidTrackingDocId,
} from '../utils/trackingSecurity';

interface ActorContext {
  uid: string;
  displayName: string;
  role: UserRole;
}

export interface RepairFormInput {
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  deviceStorageGb?: number;
  deviceColor?: string;
  imei?: string;
  problemDescription: string;
  publicNotes?: string;
  internalNotes?: string;
  status?: RepairStatus;
  estimatedPrice?: number;
  finalPrice?: number;
  warrantyDays?: number;
  estimatedReadyLabel?: string;
  entryChecklist?: RepairChecklist;
  entryChecklistNote?: string;
  shareChecklist?: boolean;
}

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

/**
 * Generates an unguessable URL-safe tracking token (32 random bytes = 256 bits of entropy).
 * Matches Firestore rule regex ^[a-zA-Z0-9_-]{24,96}$.
 */
export function generateTrackingToken(): string {
  return generateSecureTrackingToken();
}

/**
 * Generates a human-friendly order code like "OS-7K4M92".
 */
export function generateOrderCode(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `OS-${code}`;
}

function buildAuditPayload(
  actor: ActorContext,
  action: AuditAction,
  targetId: string,
  summary: string
) {
  const cleanName = clampString(actor.displayName || '', SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  const actorName = cleanName.length >= SCHEMA_LIMITS.DISPLAY_NAME_MIN ? cleanName : 'Equipe';
  const cleanSummary = clampString(summary || '', SCHEMA_LIMITS.SUMMARY_MAX);
  const safeSummary = cleanSummary.length >= 3 ? cleanSummary : 'Atualização de ordem de serviço';
  return {
    actorId: actor.uid,
    actorName,
    actorRole: actor.role,
    action,
    targetId: targetId.slice(0, SCHEMA_LIMITS.UID_MAX),
    summary: safeSummary,
    createdAt: serverTimestamp(),
  };
}

function sanitizeStoreName(raw?: string): string {
  const clean = clampString(raw || '', SCHEMA_LIMITS.STORE_NAME_MAX);
  return clean.length >= SCHEMA_LIMITS.STORE_NAME_MIN ? clean : 'Lucca Cell';
}

const VALID_REPAIR_STATUSES = new Set<RepairStatus>([
  'recebido',
  'em_analise',
  'aguardando_peca',
  'em_reparo',
  'pronto',
  'entregue',
  'cancelado',
]);

function isValidTrackingTokenSyntax(token?: string): boolean {
  return isValidTrackingDocId(token);
}

function sanitizeTimelineEntry(entry: RepairTimelineEntry): RepairTimelineEntry | null {
  if (!entry || typeof entry !== 'object') return null;
  if (!VALID_REPAIR_STATUSES.has(entry.status)) return null;
  const fallbackLabel = REPAIR_STATUS_LABELS[entry.status];
  const rawLabel = typeof entry.label === 'string' ? clampString(entry.label, 80) : '';
  const label = rawLabel.length >= 2 ? rawLabel : fallbackLabel;
  const rawAt = typeof entry.at === 'string' ? entry.at.trim() : '';
  const at =
    rawAt.length >= 10 && rawAt.length <= 40 ? rawAt : new Date().toISOString();
  const rawNote = typeof entry.note === 'string' ? clampString(entry.note, 240) : '';
  return {
    status: entry.status,
    label,
    ...(rawNote ? { note: rawNote } : {}),
    at,
  };
}

function appendTimelineEntry(
  existing: RepairTimelineEntry[] | undefined,
  entry: RepairTimelineEntry
): RepairTimelineEntry[] {
  const safeExisting = Array.isArray(existing)
    ? existing
        .map(sanitizeTimelineEntry)
        .filter((item): item is RepairTimelineEntry => item !== null)
    : [];
  const safeEntry = sanitizeTimelineEntry(entry) || entry;
  const next = [...safeExisting, safeEntry];
  if (next.length <= SCHEMA_LIMITS.REPAIR_TIMELINE_MAX) {
    return next;
  }
  // Keep initial entry + the most recent entries so the timeline never exceeds the schema bound
  return [next[0], ...next.slice(-(SCHEMA_LIMITS.REPAIR_TIMELINE_MAX - 1))];
}

export function formatRepairActionError(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error || '');
  let detail = raw;
  let path = '';
  try {
    const parsed = JSON.parse(raw) as { error?: string; path?: string | null };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
    }
    if (parsed && typeof parsed.path === 'string' && parsed.path) {
      path = parsed.path;
    }
  } catch {
    // Raw message is not JSON
  }
  const where = path ? ` [${path.split('/')[0]}]` : '';
  const lower = detail.toLowerCase();
  if (
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions')
  ) {
    return `Sem permissão no Firestore${where} para atualizar esta OS.`;
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return `Documento da OS${where} não encontrado no banco.`;
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return 'Limite diário do Firestore atingido. Tente novamente amanhã.';
  }
  if (lower.includes('unavailable') || lower.includes('offline')) {
    return 'Sem conexão com o servidor. Tente novamente.';
  }
  if (lower.includes('invalid-argument')) {
    return `Dados inválidos${where} ao salvar o status da OS.`;
  }
  return fallback;
}

function cleanOptionalPrice(value?: number): number | undefined {
  if (value === undefined || value === null || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(SCHEMA_LIMITS.PRICE_MAX, Math.round(value * 100) / 100));
}

function cleanOptionalWarranty(value?: number): number | undefined {
  if (value === undefined || value === null || !Number.isFinite(value)) return undefined;
  return Math.max(0, Math.min(SCHEMA_LIMITS.WARRANTY_DAYS_MAX, Math.round(value)));
}

function cleanOptionalStorage(value?: number): number | undefined {
  if (value === undefined || value === null || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return Math.max(16, Math.min(4096, Math.round(value)));
}

export interface CreatedRepairResult {
  id: string;
  orderCode: string;
  trackingToken: string;
  trackingTokenHash: string;
  trackingExpiresAt: Date;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  status: RepairStatus;
  estimatedPrice?: number;
  finalPrice?: number;
  warrantyDays?: number;
}

export async function createRepairOrder(
  input: RepairFormInput,
  settings: StoreSettings,
  actor: ActorContext
): Promise<CreatedRepairResult> {
  const customerName = clampString(formatTitleName(input.customerName), SCHEMA_LIMITS.CUSTOMER_MAX);
  const customerPhone = formatPhoneBR(input.customerPhone);
  const deviceModel = clampString(formatDeviceModelName(input.deviceModel), SCHEMA_LIMITS.MODEL_MAX);
  const deviceStorageGb = cleanOptionalStorage(input.deviceStorageGb);
  const deviceColor = input.deviceColor
    ? clampString(formatTitleName(input.deviceColor), SCHEMA_LIMITS.COLOR_MAX)
    : '';
  const imei = input.imei ? formatImei(input.imei) : '';
  const problemDescription = clampString(input.problemDescription, SCHEMA_LIMITS.REPAIR_PROBLEM_MAX);
  const publicNotes = input.publicNotes
    ? clampString(input.publicNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
    : '';
  const internalNotes = input.internalNotes
    ? clampString(input.internalNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
    : '';
  const estimatedPrice = cleanOptionalPrice(input.estimatedPrice);
  const finalPrice = cleanOptionalPrice(input.finalPrice);
  const warrantyDays = cleanOptionalWarranty(input.warrantyDays);
  const estimatedReadyLabel = input.estimatedReadyLabel
    ? clampString(input.estimatedReadyLabel, SCHEMA_LIMITS.REPAIR_READY_LABEL_MAX)
    : '';
  const status: RepairStatus = input.status || 'recebido';

  const storeName = sanitizeStoreName(settings.storeName);
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';
  const warrantyTerms = settings.warrantyTerms
    ? clampString(settings.warrantyTerms, SCHEMA_LIMITS.WARRANTY_TERMS_MAX)
    : '';

  const orderCode = generateOrderCode();
  const trackingToken = generateSecureTrackingToken();
  const trackingTokenHash = await hashTrackingToken(trackingToken);
  const trackingExpiresAtDate = computeTrackingExpiry(status);
  const trackingExpiresAtTs = Timestamp.fromDate(trackingExpiresAtDate);
  const nowIso = new Date().toISOString();

  const initialTimeline: RepairTimelineEntry[] = [
    {
      status,
      label: REPAIR_STATUS_LABELS[status],
      ...(publicNotes ? { note: clampString(publicNotes, 240) } : {}),
      at: nowIso,
    },
  ];

  const repairRef = doc(collection(db, 'repairs'));
  const trackingRef = doc(db, 'repairTracking', trackingTokenHash);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const sanitizedEntryChecklist = sanitizeRepairChecklist(input.entryChecklist);
  const hasEntryChecklist = Object.keys(sanitizedEntryChecklist).length > 0;
  const entryChecklistNote = input.entryChecklistNote
    ? clampString(input.entryChecklistNote, SCHEMA_LIMITS.REPAIR_CHECKLIST_NOTE_MAX)
    : '';
  const shareChecklist = Boolean(input.shareChecklist);

  // Store ONLY the SHA-256 hash on the repair order (raw token is returned once and never persisted).
  batch.set(repairRef, {
    orderCode,
    trackingTokenHash,
    trackingExpiresAt: trackingExpiresAtTs,
    trackingRevoked: false,
    trackingVersion: 2,
    customerName,
    customerPhone,
    deviceModel,
    ...(deviceStorageGb ? { deviceStorageGb } : {}),
    ...(deviceColor.length >= 2 ? { deviceColor } : {}),
    ...(imei ? { imei } : {}),
    problemDescription,
    ...(publicNotes ? { publicNotes } : {}),
    ...(internalNotes ? { internalNotes } : {}),
    status,
    ...(estimatedPrice !== undefined ? { estimatedPrice } : {}),
    ...(finalPrice !== undefined ? { finalPrice } : {}),
    ...(warrantyDays !== undefined ? { warrantyDays } : {}),
    ...(estimatedReadyLabel ? { estimatedReadyLabel } : {}),
    ...(hasEntryChecklist ? { entryChecklist: sanitizedEntryChecklist } : {}),
    ...(entryChecklistNote ? { entryChecklistNote } : {}),
    ...(shareChecklist ? { shareChecklist: true } : {}),
    timeline: initialTimeline,
    createdBy: actor.uid,
    createdByName: clampString(actor.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(status === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(status === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
  });

  // Public customer-safe projection keyed strictly by SHA-256(token)
  batch.set(trackingRef, {
    orderCode,
    customerFirstName: getFirstName(customerName),
    deviceModel,
    ...(deviceStorageGb ? { deviceStorageGb } : {}),
    ...(deviceColor.length >= 2 ? { deviceColor } : {}),
    problemSummary: problemDescription,
    ...(publicNotes ? { publicNotes } : {}),
    status,
    ...(estimatedPrice !== undefined ? { estimatedPrice } : {}),
    ...(finalPrice !== undefined ? { finalPrice } : {}),
    ...(warrantyDays !== undefined ? { warrantyDays } : {}),
    ...(warrantyTerms ? { warrantyTerms } : {}),
    ...(estimatedReadyLabel ? { estimatedReadyLabel } : {}),
    ...(shareChecklist && hasEntryChecklist ? { entryChecklist: sanitizedEntryChecklist } : {}),
    ...(shareChecklist && entryChecklistNote ? { entryChecklistNote } : {}),
    storeName,
    ...(storePhone ? { storePhone } : {}),
    ...(storeAddress ? { storeAddress } : {}),
    timeline: initialTimeline,
    revoked: false,
    expiresAt: trackingExpiresAtTs,
    tokenVersion: 2,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(status === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(status === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
  });

  batch.set(
    auditRef,
    buildAuditPayload(
      actor,
      'CREATE_REPAIR',
      repairRef.id,
      `Abriu ${orderCode} (${deviceModel}) para ${customerName}`
    )
  );

  try {
    await batch.commit();
    return {
      id: repairRef.id,
      orderCode,
      trackingToken,
      trackingTokenHash,
      trackingExpiresAt: trackingExpiresAtDate,
      customerName,
      customerPhone,
      deviceModel,
      status,
      ...(estimatedPrice !== undefined ? { estimatedPrice } : {}),
      ...(finalPrice !== undefined ? { finalPrice } : {}),
      ...(warrantyDays !== undefined ? { warrantyDays } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `repairs/${repairRef.id}`);
  }
}

export async function updateRepairOrder(
  existing: RepairOrder,
  input: RepairFormInput,
  settings: StoreSettings,
  actor: ActorContext
): Promise<{ warning?: string }> {
  const customerName = clampString(formatTitleName(input.customerName), SCHEMA_LIMITS.CUSTOMER_MAX);
  const customerPhone = formatPhoneBR(input.customerPhone);
  const deviceModel = clampString(formatDeviceModelName(input.deviceModel), SCHEMA_LIMITS.MODEL_MAX);
  const deviceStorageGb = cleanOptionalStorage(input.deviceStorageGb);
  const deviceColor = input.deviceColor
    ? clampString(formatTitleName(input.deviceColor), SCHEMA_LIMITS.COLOR_MAX)
    : '';
  const imei = input.imei ? formatImei(input.imei) : '';
  const problemDescription = clampString(input.problemDescription, SCHEMA_LIMITS.REPAIR_PROBLEM_MAX);
  const publicNotes = input.publicNotes
    ? clampString(input.publicNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
    : '';
  const internalNotes = input.internalNotes
    ? clampString(input.internalNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
    : '';
  const estimatedPrice = cleanOptionalPrice(input.estimatedPrice);
  const finalPrice = cleanOptionalPrice(input.finalPrice);
  const warrantyDays = cleanOptionalWarranty(input.warrantyDays);
  const estimatedReadyLabel = input.estimatedReadyLabel
    ? clampString(input.estimatedReadyLabel, SCHEMA_LIMITS.REPAIR_READY_LABEL_MAX)
    : '';
  const status: RepairStatus = input.status || existing.status;

  const storeName = sanitizeStoreName(settings.storeName);
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';
  const warrantyTerms = settings.warrantyTerms
    ? clampString(settings.warrantyTerms, SCHEMA_LIMITS.WARRANTY_TERMS_MAX)
    : '';

  const statusChanged = status !== existing.status;
  const hasExistingTimeline =
    Array.isArray(existing.timeline) && existing.timeline.length > 0;
  const timeline = statusChanged
    ? appendTimelineEntry(existing.timeline, {
        status,
        label: REPAIR_STATUS_LABELS[status],
        ...(publicNotes ? { note: clampString(publicNotes, 240) } : {}),
        at: new Date().toISOString(),
      })
    : hasExistingTimeline
      ? existing.timeline
      : [
          {
            status,
            label: REPAIR_STATUS_LABELS[status],
            at: new Date().toISOString(),
          },
        ];
  const shouldWriteTimeline = statusChanged || !hasExistingTimeline;

  const repairRef = doc(db, 'repairs', existing.id);
  const trackingDocId = getRepairTrackingDocId(existing);
  const hasValidToken = isValidTrackingTokenSyntax(trackingDocId);
  const trackingRef = hasValidToken
    ? doc(db, 'repairTracking', trackingDocId)
    : null;
  const auditRef = doc(collection(db, 'auditLogs'));

  const repairUpdate: Record<string, unknown> = {
    customerName,
    customerPhone,
    deviceModel,
    problemDescription,
    status,
    ...(shouldWriteTimeline ? { timeline } : {}),
    updatedAt: serverTimestamp(),
  };

  const trackingUpdate: Record<string, unknown> = {
    customerFirstName: getFirstName(customerName),
    deviceModel,
    problemSummary: problemDescription,
    status,
    storeName,
    ...(shouldWriteTimeline ? { timeline } : {}),
    updatedAt: serverTimestamp(),
  };

  if (deviceStorageGb) {
    repairUpdate.deviceStorageGb = deviceStorageGb;
    trackingUpdate.deviceStorageGb = deviceStorageGb;
  } else if (existing.deviceStorageGb !== undefined) {
    repairUpdate.deviceStorageGb = deleteField();
    trackingUpdate.deviceStorageGb = deleteField();
  }

  if (deviceColor.length >= 2) {
    repairUpdate.deviceColor = deviceColor;
    trackingUpdate.deviceColor = deviceColor;
  } else if (existing.deviceColor) {
    repairUpdate.deviceColor = deleteField();
    trackingUpdate.deviceColor = deleteField();
  }

  if (imei) {
    repairUpdate.imei = imei;
  } else if (existing.imei) {
    repairUpdate.imei = deleteField();
  }

  if (publicNotes) {
    repairUpdate.publicNotes = publicNotes;
    trackingUpdate.publicNotes = publicNotes;
  } else if (existing.publicNotes) {
    repairUpdate.publicNotes = deleteField();
    trackingUpdate.publicNotes = deleteField();
  }

  if (internalNotes) {
    repairUpdate.internalNotes = internalNotes;
  } else if (existing.internalNotes) {
    repairUpdate.internalNotes = deleteField();
  }

  if (estimatedPrice !== undefined) {
    repairUpdate.estimatedPrice = estimatedPrice;
    trackingUpdate.estimatedPrice = estimatedPrice;
  } else if (existing.estimatedPrice !== undefined) {
    repairUpdate.estimatedPrice = deleteField();
    trackingUpdate.estimatedPrice = deleteField();
  }

  if (finalPrice !== undefined) {
    repairUpdate.finalPrice = finalPrice;
    trackingUpdate.finalPrice = finalPrice;
  } else if (existing.finalPrice !== undefined) {
    repairUpdate.finalPrice = deleteField();
    trackingUpdate.finalPrice = deleteField();
  }

  if (warrantyDays !== undefined) {
    repairUpdate.warrantyDays = warrantyDays;
    trackingUpdate.warrantyDays = warrantyDays;
  } else if (existing.warrantyDays !== undefined) {
    repairUpdate.warrantyDays = deleteField();
    trackingUpdate.warrantyDays = deleteField();
  }

  if (estimatedReadyLabel) {
    repairUpdate.estimatedReadyLabel = estimatedReadyLabel;
    trackingUpdate.estimatedReadyLabel = estimatedReadyLabel;
  } else if (existing.estimatedReadyLabel) {
    repairUpdate.estimatedReadyLabel = deleteField();
    trackingUpdate.estimatedReadyLabel = deleteField();
  }

  trackingUpdate.storePhone = storePhone ? storePhone : deleteField();
  trackingUpdate.storeAddress = storeAddress ? storeAddress : deleteField();
  trackingUpdate.warrantyTerms = warrantyTerms ? warrantyTerms : deleteField();

  const isTerminal = status === 'entregue' || status === 'cancelado';
  const wasTerminal = existing.status === 'entregue' || existing.status === 'cancelado';

  if (status === 'pronto' && existing.status !== 'pronto') {
    repairUpdate.readyAt = serverTimestamp();
    trackingUpdate.readyAt = serverTimestamp();
  }
  if (status === 'entregue' && existing.status !== 'entregue') {
    const deliveredExpiry = Timestamp.fromDate(computeTrackingExpiry('entregue'));
    repairUpdate.deliveredAt = serverTimestamp();
    repairUpdate.trackingExpiresAt = deliveredExpiry;
    trackingUpdate.deliveredAt = serverTimestamp();
    trackingUpdate.expiresAt = deliveredExpiry;
  } else if (status === 'cancelado' && existing.status !== 'cancelado') {
    const cancelledExpiry = Timestamp.fromDate(computeTrackingExpiry('cancelado'));
    repairUpdate.trackingExpiresAt = cancelledExpiry;
    trackingUpdate.expiresAt = cancelledExpiry;
  } else if (wasTerminal && !isTerminal) {
    const activeExpiry = Timestamp.fromDate(computeTrackingExpiry(status));
    if (existing.deliveredAt) {
      repairUpdate.deliveredAt = deleteField();
      trackingUpdate.deliveredAt = deleteField();
    }
    repairUpdate.trackingExpiresAt = activeExpiry;
    trackingUpdate.expiresAt = activeExpiry;
  }

  // Step 1: Update primary repair order document
  try {
    await updateDoc(repairRef, repairUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${existing.id}`);
  }

  const warnings: string[] = [];

  // Step 2: Sync public customer tracking projection
  if (trackingRef) {
    try {
      let trackingExists = true;
      try {
        const snap = await getDoc(trackingRef);
        trackingExists = snap.exists();
      } catch {
        trackingExists = true;
      }

      if (trackingExists) {
        await updateDoc(trackingRef, trackingUpdate);
      } else {
        const safeOrderCode = clampString(
          existing.orderCode || 'OS-000',
          SCHEMA_LIMITS.REPAIR_ORDER_CODE_MAX
        );
        const fallbackExpiry =
          status === 'entregue' || status === 'cancelado'
            ? Timestamp.fromDate(computeTrackingExpiry(status))
            : existing.trackingExpiresAt && !wasTerminal
              ? existing.trackingExpiresAt
              : Timestamp.fromDate(computeTrackingExpiry(status));
        await setDoc(trackingRef, {
          orderCode: safeOrderCode.length >= 3 ? safeOrderCode : 'OS-000',
          customerFirstName: getFirstName(customerName),
          deviceModel,
          ...(deviceStorageGb ? { deviceStorageGb } : {}),
          ...(deviceColor.length >= 2 ? { deviceColor } : {}),
          problemSummary: problemDescription,
          ...(publicNotes ? { publicNotes } : {}),
          status,
          ...(estimatedPrice !== undefined ? { estimatedPrice } : {}),
          ...(finalPrice !== undefined ? { finalPrice } : {}),
          ...(warrantyDays !== undefined ? { warrantyDays } : {}),
          ...(warrantyTerms ? { warrantyTerms } : {}),
          ...(estimatedReadyLabel ? { estimatedReadyLabel } : {}),
          ...(existing.shareChecklist && existing.entryChecklist
            ? { entryChecklist: existing.entryChecklist }
            : {}),
          ...(existing.shareChecklist && existing.exitChecklist
            ? { exitChecklist: existing.exitChecklist }
            : {}),
          ...(existing.shareChecklist && existing.entryChecklistNote
            ? { entryChecklistNote: existing.entryChecklistNote }
            : {}),
          ...(existing.shareChecklist && existing.exitChecklistNote
            ? { exitChecklistNote: existing.exitChecklistNote }
            : {}),
          storeName,
          ...(storePhone ? { storePhone } : {}),
          ...(storeAddress ? { storeAddress } : {}),
          timeline,
          revoked: existing.trackingRevoked === true,
          expiresAt: fallbackExpiry,
          tokenVersion: existing.trackingVersion ?? 2,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ...(status === 'pronto' ? { readyAt: serverTimestamp() } : {}),
          ...(status === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
        });
      }
    } catch (error) {
      console.warn('[Firestore Error - repairTracking sync on edit]:', error);
      warnings.push('link público (repairTracking)');
    }
  }

  // Step 3: Append audit log entry
  try {
    await setDoc(
      auditRef,
      buildAuditPayload(
        actor,
        'UPDATE_REPAIR',
        existing.id,
        statusChanged
          ? `Atualizou ${existing.orderCode} (${deviceModel}) para ${REPAIR_STATUS_LABELS[status]}`
          : `Editou ${existing.orderCode} (${deviceModel})`
      )
    );
  } catch (error) {
    console.warn('[Firestore Error - auditLogs update]:', error);
    warnings.push('auditoria (auditLogs)');
  }

  if (warnings.length > 0) {
    return {
      warning: `OS salva, mas não foi possível atualizar: ${warnings.join(' e ')}.`,
    };
  }
  return {};
}

export async function updateRepairStatus(
  existing: RepairOrder,
  nextStatus: RepairStatus,
  customerNote: string,
  settings: StoreSettings,
  actor: ActorContext
): Promise<{ warning?: string }> {
  const cleanNote = customerNote.trim()
    ? clampString(customerNote, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
    : '';
  const timelineNote = cleanNote ? clampString(cleanNote, 240) : '';

  const entry: RepairTimelineEntry = {
    status: nextStatus,
    label: REPAIR_STATUS_LABELS[nextStatus],
    ...(timelineNote ? { note: timelineNote } : {}),
    at: new Date().toISOString(),
  };

  const timeline = appendTimelineEntry(existing.timeline, entry);
  const storeName = sanitizeStoreName(settings.storeName);
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';
  const warrantyTerms = settings.warrantyTerms
    ? clampString(settings.warrantyTerms, SCHEMA_LIMITS.WARRANTY_TERMS_MAX)
    : '';

  const repairRef = doc(db, 'repairs', existing.id);
  const trackingDocId = getRepairTrackingDocId(existing);
  const hasValidToken = isValidTrackingTokenSyntax(trackingDocId);
  const trackingRef = hasValidToken
    ? doc(db, 'repairTracking', trackingDocId)
    : null;
  const auditRef = doc(collection(db, 'auditLogs'));
  const isTerminal = nextStatus === 'entregue' || nextStatus === 'cancelado';
  const wasTerminal = existing.status === 'entregue' || existing.status === 'cancelado';
  const nextExpiry = isTerminal
    ? Timestamp.fromDate(computeTrackingExpiry(nextStatus))
    : wasTerminal
      ? Timestamp.fromDate(computeTrackingExpiry(nextStatus))
      : null;

  const repairUpdate: Record<string, unknown> = {
    status: nextStatus,
    timeline,
    updatedAt: serverTimestamp(),
    ...(cleanNote ? { publicNotes: cleanNote } : {}),
    ...(nextStatus === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(nextStatus === 'entregue'
      ? { deliveredAt: serverTimestamp() }
      : wasTerminal && !isTerminal && existing.deliveredAt
        ? { deliveredAt: deleteField() }
        : {}),
    ...(nextExpiry ? { trackingExpiresAt: nextExpiry } : {}),
  };

  // Step 1: Update primary repair order document
  try {
    await updateDoc(repairRef, repairUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${existing.id}`);
  }

  const warnings: string[] = [];

  // Step 2: Sync public customer tracking projection
  if (trackingRef) {
    try {
      let trackingExists = true;
      try {
        const trackingSnap = await getDoc(trackingRef);
        trackingExists = trackingSnap.exists();
      } catch {
        trackingExists = true;
      }

      if (trackingExists) {
        const trackingUpdate: Record<string, unknown> = {
          status: nextStatus,
          storeName,
          timeline,
          updatedAt: serverTimestamp(),
          ...(cleanNote ? { publicNotes: cleanNote } : {}),
          storePhone: storePhone ? storePhone : deleteField(),
          storeAddress: storeAddress ? storeAddress : deleteField(),
          warrantyTerms: warrantyTerms ? warrantyTerms : deleteField(),
          ...(nextStatus === 'pronto' ? { readyAt: serverTimestamp() } : {}),
          ...(nextStatus === 'entregue'
            ? { deliveredAt: serverTimestamp() }
            : wasTerminal && !isTerminal && existing.deliveredAt
              ? { deliveredAt: deleteField() }
              : {}),
          ...(nextExpiry ? { expiresAt: nextExpiry } : {}),
        };
        await updateDoc(trackingRef, trackingUpdate);
      } else {
        const rawProblem = clampString(
          existing.problemDescription || '',
          SCHEMA_LIMITS.REPAIR_PROBLEM_MAX
        );
        const safeOrderCode = clampString(
          existing.orderCode || 'OS',
          SCHEMA_LIMITS.REPAIR_ORDER_CODE_MAX
        );
        const safeModel = clampString(
          existing.deviceModel || '',
          SCHEMA_LIMITS.MODEL_MAX
        );
        const safeStorage = cleanOptionalStorage(existing.deviceStorageGb);
        const safeColor = existing.deviceColor
          ? clampString(existing.deviceColor, SCHEMA_LIMITS.COLOR_MAX)
          : '';
        const safeEstimated = cleanOptionalPrice(existing.estimatedPrice);
        const safeFinal = cleanOptionalPrice(existing.finalPrice);
        const safeWarranty = cleanOptionalWarranty(existing.warrantyDays);
        const safeReadyLabel = existing.estimatedReadyLabel
          ? clampString(existing.estimatedReadyLabel, SCHEMA_LIMITS.REPAIR_READY_LABEL_MAX)
          : '';
        const safePublicNotes = cleanNote
          ? cleanNote
          : existing.publicNotes
            ? clampString(existing.publicNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX)
            : '';

        await setDoc(trackingRef, {
          orderCode: safeOrderCode.length >= 3 ? safeOrderCode : 'OS-000',
          customerFirstName: getFirstName(existing.customerName || 'Cliente'),
          deviceModel: safeModel.length >= 2 ? safeModel : 'Aparelho',
          ...(safeStorage ? { deviceStorageGb: safeStorage } : {}),
          ...(safeColor.length >= 2 ? { deviceColor: safeColor } : {}),
          problemSummary: rawProblem.length >= 3 ? rawProblem : 'Reparo em assistência',
          ...(safePublicNotes ? { publicNotes: safePublicNotes } : {}),
          status: nextStatus,
          ...(safeEstimated !== undefined ? { estimatedPrice: safeEstimated } : {}),
          ...(safeFinal !== undefined ? { finalPrice: safeFinal } : {}),
          ...(safeWarranty !== undefined ? { warrantyDays: safeWarranty } : {}),
          ...(warrantyTerms ? { warrantyTerms } : {}),
          ...(safeReadyLabel ? { estimatedReadyLabel: safeReadyLabel } : {}),
          ...(existing.shareChecklist && existing.entryChecklist
            ? { entryChecklist: existing.entryChecklist }
            : {}),
          ...(existing.shareChecklist && existing.exitChecklist
            ? { exitChecklist: existing.exitChecklist }
            : {}),
          ...(existing.shareChecklist && existing.entryChecklistNote
            ? { entryChecklistNote: existing.entryChecklistNote }
            : {}),
          ...(existing.shareChecklist && existing.exitChecklistNote
            ? { exitChecklistNote: existing.exitChecklistNote }
            : {}),
          storeName,
          ...(storePhone ? { storePhone } : {}),
          ...(storeAddress ? { storeAddress } : {}),
          timeline,
          revoked: existing.trackingRevoked === true,
          expiresAt:
            nextExpiry ??
            existing.trackingExpiresAt ??
            Timestamp.fromDate(computeTrackingExpiry(nextStatus)),
          tokenVersion: existing.trackingVersion ?? 2,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ...(nextStatus === 'pronto' ? { readyAt: serverTimestamp() } : {}),
          ...(nextStatus === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
        });
      }
    } catch (error) {
      logFirestoreError(error, OperationType.WRITE, `repairTracking/${trackingDocId}`);
      warnings.push('link público (repairTracking)');
    }
  }

  // Step 3: Append audit log entry
  try {
    await setDoc(
      auditRef,
      buildAuditPayload(
        actor,
        'UPDATE_REPAIR',
        existing.id,
        `Alterou ${existing.orderCode} (${existing.deviceModel}) para ${REPAIR_STATUS_LABELS[nextStatus]}`
      )
    );
  } catch (error) {
    console.warn('[Firestore Error - auditLogs create]:', error);
    warnings.push('auditoria (auditLogs)');
  }

  if (warnings.length > 0) {
    return {
      warning: `Status da OS salvo, mas não foi possível atualizar: ${warnings.join(' e ')}.`,
    };
  }
  return {};
}

export async function saveRepairChecklist(
  existing: RepairOrder,
  payload: {
    entryChecklist: RepairChecklist;
    exitChecklist: RepairChecklist;
    entryChecklistNote: string;
    exitChecklistNote: string;
    shareChecklist: boolean;
  },
  actor: ActorContext
): Promise<{ warning?: string }> {
  const cleanEntry = sanitizeRepairChecklist(payload.entryChecklist);
  const cleanExit = sanitizeRepairChecklist(payload.exitChecklist);
  const hasEntry = Object.keys(cleanEntry).length > 0;
  const hasExit = Object.keys(cleanExit).length > 0;
  const entryNote = clampString(
    payload.entryChecklistNote || '',
    SCHEMA_LIMITS.REPAIR_CHECKLIST_NOTE_MAX
  );
  const exitNote = clampString(
    payload.exitChecklistNote || '',
    SCHEMA_LIMITS.REPAIR_CHECKLIST_NOTE_MAX
  );
  const share = Boolean(payload.shareChecklist);

  const repairRef = doc(db, 'repairs', existing.id);
  const repairPatch: Record<string, unknown> = {
    entryChecklist: hasEntry ? cleanEntry : deleteField(),
    exitChecklist: hasExit ? cleanExit : deleteField(),
    entryChecklistNote: entryNote ? entryNote : deleteField(),
    exitChecklistNote: exitNote ? exitNote : deleteField(),
    shareChecklist: share,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(repairRef, repairPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${existing.id}`);
  }

  let warning: string | undefined;

  const trackingDocId = getRepairTrackingDocId(existing);
  if (isValidTrackingTokenSyntax(trackingDocId)) {
    const trackingRef = doc(db, 'repairTracking', trackingDocId);
    try {
      const trackingPatch: Record<string, unknown> = {
        entryChecklist: share && hasEntry ? cleanEntry : deleteField(),
        exitChecklist: share && hasExit ? cleanExit : deleteField(),
        entryChecklistNote: share && entryNote ? entryNote : deleteField(),
        exitChecklistNote: share && exitNote ? exitNote : deleteField(),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(trackingRef, trackingPatch);
    } catch (error) {
      logFirestoreError(error, OperationType.UPDATE, `repairTracking/${trackingDocId}`);
      warning = 'Checklist salvo na OS, mas não foi possível sincronizar com o link público.';
    }
  }

  try {
    await setDoc(
      doc(collection(db, 'auditLogs')),
      buildAuditPayload(
        actor,
        'UPDATE_REPAIR',
        existing.id,
        `Atualizou checklist de ${existing.orderCode} (${existing.deviceModel})`
      )
    );
  } catch (error) {
    console.warn('[Firestore Error - auditLogs checklist]:', error);
  }

  return warning ? { warning } : {};
}

export async function revokeRepairTrackingLink(
  repair: RepairOrder,
  actor: ActorContext
): Promise<void> {
  const trackingDocId = getRepairTrackingDocId(repair);
  const batch = writeBatch(db);
  batch.update(doc(db, 'repairs', repair.id), {
    trackingRevoked: true,
    updatedAt: serverTimestamp(),
  });
  if (isValidTrackingTokenSyntax(trackingDocId)) {
    batch.update(doc(db, 'repairTracking', trackingDocId), {
      revoked: true,
      updatedAt: serverTimestamp(),
    });
  }
  batch.set(
    doc(collection(db, 'auditLogs')),
    buildAuditPayload(
      actor,
      'REVOKE_REPAIR_LINK',
      repair.id,
      `Revogou o link de acompanhamento de ${repair.orderCode}`
    )
  );
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${repair.id}`);
  }
}

/**
 * Generates a fresh 32-byte tracking token stored strictly as SHA-256 hash.
 * Used both to rotate compromised/expired v2 links and to migrate legacy v1 links without deleting data.
 */
export async function rotateRepairTrackingLink(
  repair: RepairOrder,
  settings: StoreSettings,
  actor: ActorContext
): Promise<{
  trackingToken: string;
  trackingTokenHash: string;
  trackingExpiresAt: Date;
  migrated: boolean;
}> {
  const oldTrackingDocId = getRepairTrackingDocId(repair);
  const wasLegacy = Boolean(repair.trackingToken && !repair.trackingTokenHash);

  const newToken = generateSecureTrackingToken();
  const newHash = await hashTrackingToken(newToken);
  const expiresAtDate = computeTrackingExpiry(repair.status);
  const expiresAtTs = Timestamp.fromDate(expiresAtDate);

  const storeName = sanitizeStoreName(settings.storeName);
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';
  const warrantyTerms = settings.warrantyTerms
    ? clampString(settings.warrantyTerms, SCHEMA_LIMITS.WARRANTY_TERMS_MAX)
    : '';

  const safeTimeline =
    Array.isArray(repair.timeline) && repair.timeline.length > 0
      ? repair.timeline
      : [
          {
            status: repair.status,
            label: REPAIR_STATUS_LABELS[repair.status],
            at: new Date().toISOString(),
          },
        ];

  const batch = writeBatch(db);
  const newTrackingRef = doc(db, 'repairTracking', newHash);

  batch.set(newTrackingRef, {
    orderCode: clampString(repair.orderCode || 'OS-000', SCHEMA_LIMITS.REPAIR_ORDER_CODE_MAX),
    customerFirstName: getFirstName(repair.customerName || 'Cliente'),
    deviceModel: clampString(repair.deviceModel || 'Aparelho', SCHEMA_LIMITS.MODEL_MAX),
    ...(repair.deviceStorageGb ? { deviceStorageGb: repair.deviceStorageGb } : {}),
    ...(repair.deviceColor && repair.deviceColor.length >= 2
      ? { deviceColor: clampString(repair.deviceColor, SCHEMA_LIMITS.COLOR_MAX) }
      : {}),
    problemSummary: clampString(repair.problemDescription || 'Reparo em assistência', SCHEMA_LIMITS.REPAIR_PROBLEM_MAX),
    ...(repair.publicNotes ? { publicNotes: clampString(repair.publicNotes, SCHEMA_LIMITS.REPAIR_NOTES_MAX) } : {}),
    status: repair.status,
    ...(repair.estimatedPrice !== undefined ? { estimatedPrice: repair.estimatedPrice } : {}),
    ...(repair.finalPrice !== undefined ? { finalPrice: repair.finalPrice } : {}),
    ...(repair.warrantyDays !== undefined ? { warrantyDays: repair.warrantyDays } : {}),
    ...(warrantyTerms ? { warrantyTerms } : {}),
    ...(repair.estimatedReadyLabel ? { estimatedReadyLabel: clampString(repair.estimatedReadyLabel, SCHEMA_LIMITS.REPAIR_READY_LABEL_MAX) } : {}),
    ...(repair.shareChecklist && repair.entryChecklist ? { entryChecklist: repair.entryChecklist } : {}),
    ...(repair.shareChecklist && repair.exitChecklist ? { exitChecklist: repair.exitChecklist } : {}),
    ...(repair.shareChecklist && repair.entryChecklistNote ? { entryChecklistNote: repair.entryChecklistNote } : {}),
    ...(repair.shareChecklist && repair.exitChecklistNote ? { exitChecklistNote: repair.exitChecklistNote } : {}),
    storeName,
    ...(storePhone ? { storePhone } : {}),
    ...(storeAddress ? { storeAddress } : {}),
    timeline: safeTimeline,
    revoked: false,
    expiresAt: expiresAtTs,
    tokenVersion: 2,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(repair.readyAt ? { readyAt: repair.readyAt } : {}),
    ...(repair.deliveredAt ? { deliveredAt: repair.deliveredAt } : {}),
  });

  const repairPatch: Record<string, unknown> = {
    trackingTokenHash: newHash,
    trackingExpiresAt: expiresAtTs,
    trackingRevoked: false,
    trackingVersion: 2,
    updatedAt: serverTimestamp(),
  };
  if (repair.trackingToken) {
    repairPatch.trackingToken = deleteField();
  }
  batch.update(doc(db, 'repairs', repair.id), repairPatch);

  // Revoke old tracking doc instead of deleting it (preserves records while blocking public reads immediately).
  if (isValidTrackingTokenSyntax(oldTrackingDocId) && oldTrackingDocId !== newHash) {
    batch.update(doc(db, 'repairTracking', oldTrackingDocId), {
      revoked: true,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(collection(db, 'auditLogs')),
    buildAuditPayload(
      actor,
      'ROTATE_REPAIR_LINK',
      repair.id,
      wasLegacy
        ? `Migrou ${repair.orderCode} para link seguro (hash SHA-256)`
        : `Gerou novo link seguro para ${repair.orderCode}`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `repairs/${repair.id}`);
  }

  // Best-effort copy of customer-visible photos into the new hashed tracking subcollection
  try {
    const photosSnap = await getDocs(
      query(
        collection(db, 'repairs', repair.id, 'photos'),
        limit(SCHEMA_LIMITS.REPAIR_PHOTO_MAX_COUNT * 2)
      )
    );
    const shared = photosSnap.docs.filter((d) => Boolean(d.data().visibleToCustomer));
    if (shared.length > 0) {
      const photoBatch = writeBatch(db);
      for (const p of shared) {
        const d = p.data();
        photoBatch.set(doc(db, 'repairTracking', newHash, 'photos', p.id), {
          stage: d.stage,
          ...(d.caption ? { caption: d.caption } : {}),
          dataUrl: d.dataUrl,
          createdAt: serverTimestamp(),
        });
      }
      await photoBatch.commit();
    }
  } catch (err) {
    logFirestoreError(err, OperationType.WRITE, `repairTracking/${newHash}/photos`);
  }

  // Best-effort cleanup of photos under the previous tracking doc
  if (isValidTrackingTokenSyntax(oldTrackingDocId) && oldTrackingDocId !== newHash) {
    try {
      while (true) {
        const oldPhotosSnap = await getDocs(
          query(collection(db, 'repairTracking', oldTrackingDocId, 'photos'), limit(25))
        );
        if (oldPhotosSnap.empty) break;
        const delBatch = writeBatch(db);
        for (const oldDoc of oldPhotosSnap.docs) {
          delBatch.delete(oldDoc.ref);
        }
        await delBatch.commit();
        if (oldPhotosSnap.size < 25) break;
      }
    } catch (err) {
      logFirestoreError(err, OperationType.DELETE, `repairTracking/${oldTrackingDocId}/photos`);
    }
  }

  return {
    trackingToken: newToken,
    trackingTokenHash: newHash,
    trackingExpiresAt: expiresAtDate,
    migrated: wasLegacy,
  };
}

export async function deleteRepairOrder(
  repair: RepairOrder,
  actor: ActorContext
): Promise<void> {
  const { deleteAllRepairPhotos } = await import('./repairPhotoService');
  await deleteAllRepairPhotos(repair);

  const repairRef = doc(db, 'repairs', repair.id);
  const trackingDocId = getRepairTrackingDocId(repair);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.delete(repairRef);
  if (isValidTrackingTokenSyntax(trackingDocId)) {
    batch.delete(doc(db, 'repairTracking', trackingDocId));
  }
  batch.set(
    auditRef,
    buildAuditPayload(
      actor,
      'DELETE_REPAIR',
      repair.id,
      `Removeu ${repair.orderCode} (${repair.deviceModel}) de ${repair.customerName}`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `repairs/${repair.id}`);
  }
}
