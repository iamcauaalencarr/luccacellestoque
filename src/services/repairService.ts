import {
  collection,
  deleteField,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SCHEMA_LIMITS,
  type AuditAction,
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
}

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

/**
 * Generates an unguessable URL-safe tracking token (32 random bytes = 256 bits of entropy).
 * Matches Firestore rule regex ^[a-zA-Z0-9_-]{24,96}$.
 */
export function generateTrackingToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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
  return {
    actorId: actor.uid,
    actorName: clampString(actor.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    actorRole: actor.role,
    action,
    targetId: targetId.slice(0, SCHEMA_LIMITS.UID_MAX),
    summary: clampString(summary, SCHEMA_LIMITS.SUMMARY_MAX),
    createdAt: serverTimestamp(),
  };
}

function appendTimelineEntry(
  existing: RepairTimelineEntry[],
  entry: RepairTimelineEntry
): RepairTimelineEntry[] {
  const next = [...existing, entry];
  if (next.length <= SCHEMA_LIMITS.REPAIR_TIMELINE_MAX) {
    return next;
  }
  // Keep initial entry + the most recent entries so the timeline never exceeds the schema bound
  return [next[0], ...next.slice(-(SCHEMA_LIMITS.REPAIR_TIMELINE_MAX - 1))];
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

export async function createRepairOrder(
  input: RepairFormInput,
  settings: StoreSettings,
  actor: ActorContext
): Promise<{ id: string; orderCode: string; trackingToken: string }> {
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

  const storeName = clampString(
    settings.storeName || 'Lucca Cell',
    SCHEMA_LIMITS.STORE_NAME_MAX
  );
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';

  const orderCode = generateOrderCode();
  const trackingToken = generateTrackingToken();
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
  const trackingRef = doc(db, 'repairTracking', trackingToken);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.set(repairRef, {
    orderCode,
    trackingToken,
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
    timeline: initialTimeline,
    createdBy: actor.uid,
    createdByName: clampString(actor.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(status === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(status === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
  });

  // Public customer-safe projection: strictly NO phone, NO full name, NO IMEI, NO internalNotes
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
    ...(estimatedReadyLabel ? { estimatedReadyLabel } : {}),
    storeName,
    ...(storePhone ? { storePhone } : {}),
    ...(storeAddress ? { storeAddress } : {}),
    timeline: initialTimeline,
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
    return { id: repairRef.id, orderCode, trackingToken };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `repairs/${repairRef.id}`);
  }
}

export async function updateRepairOrder(
  existing: RepairOrder,
  input: RepairFormInput,
  settings: StoreSettings,
  actor: ActorContext
): Promise<void> {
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

  const storeName = clampString(
    settings.storeName || 'Lucca Cell',
    SCHEMA_LIMITS.STORE_NAME_MAX
  );
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';

  const statusChanged = status !== existing.status;
  const timeline = statusChanged
    ? appendTimelineEntry(existing.timeline, {
        status,
        label: REPAIR_STATUS_LABELS[status],
        ...(publicNotes ? { note: clampString(publicNotes, 240) } : {}),
        at: new Date().toISOString(),
      })
    : existing.timeline;

  const repairRef = doc(db, 'repairs', existing.id);
  const trackingRef = doc(db, 'repairTracking', existing.trackingToken);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const repairUpdate: Record<string, unknown> = {
    customerName,
    customerPhone,
    deviceModel,
    problemDescription,
    status,
    timeline,
    updatedAt: serverTimestamp(),
  };

  const trackingUpdate: Record<string, unknown> = {
    customerFirstName: getFirstName(customerName),
    deviceModel,
    problemSummary: problemDescription,
    status,
    storeName,
    timeline,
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

  if (storePhone) {
    trackingUpdate.storePhone = storePhone;
  }
  if (storeAddress) {
    trackingUpdate.storeAddress = storeAddress;
  }

  if (status === 'pronto' && existing.status !== 'pronto') {
    repairUpdate.readyAt = serverTimestamp();
    trackingUpdate.readyAt = serverTimestamp();
  }
  if (status === 'entregue' && existing.status !== 'entregue') {
    repairUpdate.deliveredAt = serverTimestamp();
    trackingUpdate.deliveredAt = serverTimestamp();
  }

  batch.update(repairRef, repairUpdate);
  batch.update(trackingRef, trackingUpdate);
  batch.set(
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

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${existing.id}`);
  }
}

export async function updateRepairStatus(
  existing: RepairOrder,
  nextStatus: RepairStatus,
  customerNote: string,
  settings: StoreSettings,
  actor: ActorContext
): Promise<void> {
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
  const storeName = clampString(
    settings.storeName || 'Lucca Cell',
    SCHEMA_LIMITS.STORE_NAME_MAX
  );
  const storePhone = settings.storePhone
    ? clampString(settings.storePhone, SCHEMA_LIMITS.STORE_PHONE_MAX)
    : '';
  const storeAddress = settings.storeAddress
    ? clampString(settings.storeAddress, SCHEMA_LIMITS.STORE_ADDRESS_MAX)
    : '';

  const repairRef = doc(db, 'repairs', existing.id);
  const trackingRef = doc(db, 'repairTracking', existing.trackingToken);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  const repairUpdate: Record<string, unknown> = {
    status: nextStatus,
    timeline,
    updatedAt: serverTimestamp(),
    ...(cleanNote ? { publicNotes: cleanNote } : {}),
    ...(nextStatus === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(nextStatus === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
  };

  const trackingUpdate: Record<string, unknown> = {
    status: nextStatus,
    storeName,
    timeline,
    updatedAt: serverTimestamp(),
    ...(cleanNote ? { publicNotes: cleanNote } : {}),
    ...(storePhone ? { storePhone } : {}),
    ...(storeAddress ? { storeAddress } : {}),
    ...(nextStatus === 'pronto' ? { readyAt: serverTimestamp() } : {}),
    ...(nextStatus === 'entregue' ? { deliveredAt: serverTimestamp() } : {}),
  };

  batch.update(repairRef, repairUpdate);
  batch.update(trackingRef, trackingUpdate);
  batch.set(
    auditRef,
    buildAuditPayload(
      actor,
      'UPDATE_REPAIR',
      existing.id,
      `Alterou ${existing.orderCode} (${existing.deviceModel}) para ${REPAIR_STATUS_LABELS[nextStatus]}`
    )
  );

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `repairs/${existing.id}`);
  }
}

export async function deleteRepairOrder(
  repair: RepairOrder,
  actor: ActorContext
): Promise<void> {
  const repairRef = doc(db, 'repairs', repair.id);
  const trackingRef = doc(db, 'repairTracking', repair.trackingToken);
  const auditRef = doc(collection(db, 'auditLogs'));
  const batch = writeBatch(db);

  batch.delete(repairRef);
  batch.delete(trackingRef);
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
