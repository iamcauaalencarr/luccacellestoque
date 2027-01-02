import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_INSTALLMENT_RATES,
  DEFAULT_PUBLIC_STORE_INFO,
  SCHEMA_LIMITS,
  type ColorVariant,
  type DeviceCondition,
  type DeviceItem,
  type InstallmentCountKey,
  type PublicCatalogItem,
  type PublicStoreInfo,
  type StoreSettings,
} from '../types';
import { formatDeviceModelName, formatTitleName } from '../utils/formatters';

export interface PublicCatalogSourceInput {
  deviceId: string;
  model: string;
  storageGb: number;
  batteryHealth: number;
  color: string;
  colorVariants?: ColorVariant[];
  condition: DeviceCondition;
  price: number;
  status: 'disponivel' | 'reservado' | 'vendido';
  hasRealPhotos?: boolean;
}

function clamp(raw: string, max: number): string {
  return (raw || '').trim().slice(0, max);
}

function sanitizePositiveVariants(raw?: ColorVariant[]): ColorVariant[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const merged = new Map<string, ColorVariant>();
  for (const item of raw) {
    const cleanColor = clamp(formatTitleName(item.color), SCHEMA_LIMITS.COLOR_MAX);
    if (cleanColor.length < SCHEMA_LIMITS.COLOR_MIN) continue;
    const qty = Math.max(0, Math.min(SCHEMA_LIMITS.VARIANT_QTY_MAX, Math.round(Number(item.quantity) || 0)));
    if (qty <= 0) continue;
    const key = cleanColor.toLocaleLowerCase('pt-BR');
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.min(SCHEMA_LIMITS.VARIANT_QTY_MAX, existing.quantity + qty);
    } else if (merged.size < SCHEMA_LIMITS.COLOR_VARIANTS_MAX) {
      merged.set(key, { color: cleanColor, quantity: qty });
    }
  }
  return Array.from(merged.values());
}

function normalizeRates(raw?: Partial<PublicStoreInfo['installmentRates']>): PublicStoreInfo['installmentRates'] {
  const keys: InstallmentCountKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
  const out = {} as PublicStoreInfo['installmentRates'];
  for (const k of keys) {
    const val = Number(raw?.[k] ?? DEFAULT_INSTALLMENT_RATES[k]);
    out[k] = Math.round(Math.max(0, Math.min(SCHEMA_LIMITS.RATE_MAX, Number.isFinite(val) ? val : 0)) * 100) / 100;
  }
  return out;
}

/**
 * Builds a strictly sanitized, customer-safe catalog document payload.
 * Returns null if the device is not available or has zero positive stock.
 */
export function buildPublicCatalogPayload(input: PublicCatalogSourceInput) {
  if (input.status !== 'disponivel') return null;

  const model = clamp(formatDeviceModelName(input.model), SCHEMA_LIMITS.MODEL_MAX);
  if (model.length < SCHEMA_LIMITS.MODEL_MIN) return null;

  const storageGb = Math.max(16, Math.min(4096, Math.round(input.storageGb)));
  const batteryHealth =
    input.condition === 'lacrado'
      ? 100
      : Math.max(1, Math.min(100, Math.round(input.batteryHealth)));
  const price = Math.round(Math.max(0.01, Math.min(SCHEMA_LIMITS.PRICE_MAX, Number(input.price))) * 100) / 100;
  if (!Number.isFinite(price) || price <= 0) return null;

  const positiveVariants =
    input.condition === 'lacrado' ? sanitizePositiveVariants(input.colorVariants) : [];
  const hasVariantsDeclared =
    input.condition === 'lacrado' && Array.isArray(input.colorVariants) && input.colorVariants.length > 0;
  if (hasVariantsDeclared && positiveVariants.length === 0) {
    return null;
  }

  const totalStock =
    positiveVariants.length > 0
      ? Math.min(6000, positiveVariants.reduce((sum, v) => sum + v.quantity, 0))
      : 1;
  if (totalStock < 1) return null;

  const rawPrimaryColor =
    positiveVariants.length > 0 ? positiveVariants[0].color : formatTitleName(input.color);
  const color = clamp(rawPrimaryColor, SCHEMA_LIMITS.COLOR_MAX);
  if (color.length < SCHEMA_LIMITS.COLOR_MIN) return null;

  return {
    deviceId: input.deviceId.slice(0, SCHEMA_LIMITS.UID_MAX),
    model,
    storageGb,
    batteryHealth,
    color,
    ...(positiveVariants.length > 0 ? { colorVariants: positiveVariants } : {}),
    condition: input.condition,
    price,
    status: 'disponivel' as const,
    totalStock,
    ...(input.hasRealPhotos ? { hasRealPhotos: true } : {}),
    updatedAt: serverTimestamp(),
  };
}

export function buildPublicStoreInfoPayload(settings: StoreSettings) {
  const storeName = clamp(formatTitleName(settings.storeName || 'Lucca Cell'), SCHEMA_LIMITS.STORE_NAME_MAX);
  const safeStoreName = storeName.length >= SCHEMA_LIMITS.STORE_NAME_MIN ? storeName : 'Lucca Cell';
  const storeTagline = clamp(settings.storeTagline || '', SCHEMA_LIMITS.STORE_TAGLINE_MAX);
  const storePhone = clamp(settings.storePhone || '', SCHEMA_LIMITS.STORE_PHONE_MAX);
  const storeAddress = clamp(settings.storeAddress || '', SCHEMA_LIMITS.STORE_ADDRESS_MAX);
  const storeInstagram = clamp(settings.storeInstagram || '', SCHEMA_LIMITS.STORE_INSTAGRAM_MAX);
  const storeHours = clamp(settings.storeHours || '', SCHEMA_LIMITS.STORE_HOURS_MAX);
  const warrantyTerms = clamp(settings.warrantyTerms || '', SCHEMA_LIMITS.WARRANTY_TERMS_MAX);
  const whatsappListFooter = clamp(settings.whatsappListFooter || '', SCHEMA_LIMITS.WHATSAPP_FOOTER_MAX);
  const warrantyDaysLacrado = Math.max(
    0,
    Math.min(SCHEMA_LIMITS.WARRANTY_DAYS_MAX, Math.round(settings.warrantyDaysLacrado ?? 365))
  );
  const warrantyDaysSeminovo = Math.max(
    0,
    Math.min(SCHEMA_LIMITS.WARRANTY_DAYS_MAX, Math.round(settings.warrantyDaysSeminovo ?? 90))
  );

  return {
    storeName: safeStoreName,
    storeTagline,
    storePhone,
    ...(storeAddress ? { storeAddress } : {}),
    ...(storeInstagram ? { storeInstagram } : {}),
    ...(storeHours ? { storeHours } : {}),
    warrantyDaysLacrado,
    warrantyDaysSeminovo,
    ...(warrantyTerms ? { warrantyTerms } : {}),
    ...(whatsappListFooter ? { whatsappListFooter } : {}),
    passCardFeeToCustomer: Boolean(settings.passCardFeeToCustomer),
    cardFeeCalculationMode:
      settings.cardFeeCalculationMode === 'simple_markup'
        ? ('simple_markup' as const)
        : ('infinitepay_repasse' as const),
    installmentRates: normalizeRates(settings.installmentRates),
    updatedAt: serverTimestamp(),
  };
}

export function queuePublicCatalogSync(
  batch: WriteBatch,
  source: PublicCatalogSourceInput | null,
  deviceIdForDelete?: string
): void {
  const targetId = source?.deviceId || deviceIdForDelete;
  if (!targetId) return;
  const ref = doc(db, 'publicCatalog', targetId);
  if (!source) {
    batch.delete(ref);
    return;
  }
  const payload = buildPublicCatalogPayload(source);
  if (!payload) {
    batch.delete(ref);
    return;
  }
  batch.set(ref, payload);
}

export function queuePublicStoreInfoSync(batch: WriteBatch, settings: StoreSettings): void {
  const ref = doc(db, 'publicStore', 'info');
  batch.set(ref, buildPublicStoreInfoPayload(settings));
}

/**
 * Full admin backfill / reconciliation:
 * - Mirrors current StoreSettings to /publicStore/info
 * - Publishes all currently available in-stock devices to /publicCatalog/{deviceId}
 * - Removes stale docs in /publicCatalog that no longer exist or are no longer available
 */
export async function syncFullPublicCatalog(
  devices: DeviceItem[],
  settings: StoreSettings
): Promise<{ publishedCount: number; removedCount: number }> {
  const activeMap = new Map<string, ReturnType<typeof buildPublicCatalogPayload>>();
  for (const device of devices) {
    if (device.status !== 'disponivel') continue;
    const payload = buildPublicCatalogPayload({
      deviceId: device.id,
      model: device.model,
      storageGb: device.storageGb,
      batteryHealth: device.batteryHealth,
      color: device.color,
      colorVariants: device.colorVariants,
      condition: device.condition,
      price: device.price,
      status: device.status,
      hasRealPhotos: Boolean(device.hasRealPhotos),
    });
    if (payload) {
      activeMap.set(device.id, payload);
    }
  }

  let existingIds: string[] = [];
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'publicCatalog'), where('status', '==', 'disponivel'), limit(500))
    );
    existingIds = existingSnap.docs.map((d) => d.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicCatalog');
  }

  const staleIds = existingIds.filter((id) => !activeMap.has(id));

  try {
    const storeBatch = writeBatch(db);
    queuePublicStoreInfoSync(storeBatch, settings);
    await storeBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicStore/info');
  }

  type BatchOp =
    | { kind: 'set'; id: string; data: NonNullable<ReturnType<typeof buildPublicCatalogPayload>> }
    | { kind: 'delete'; id: string };

  const ops: BatchOp[] = [];
  activeMap.forEach((data, id) => {
    if (data) ops.push({ kind: 'set', id, data });
  });
  staleIds.forEach((id) => {
    ops.push({ kind: 'delete', id });
  });

  // Firestore rules allow at most 20 unique get()/getAfter() lookups per batch request.
  // Keeping each batch to 5 items leaves plenty of headroom for staff role + getAfter checks.
  const CHUNK_SIZE = 5;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      const slice = ops.slice(i, i + CHUNK_SIZE);
      for (const op of slice) {
        if (op.kind === 'set') {
          batch.set(doc(db, 'publicCatalog', op.id), op.data);
        } else {
          batch.delete(doc(db, 'publicCatalog', op.id));
        }
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'publicCatalog');
  }

  return {
    publishedCount: activeMap.size,
    removedCount: staleIds.length,
  };
}

export function subscribePublicCatalog(
  onData: (items: PublicCatalogItem[]) => void,
  onError: (err: unknown) => void
): () => void {
  const q = query(
    collection(db, 'publicCatalog'),
    where('status', '==', 'disponivel'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          ...(d.data() as PublicCatalogItem),
          deviceId: d.id,
        }))
        .filter((item) => item.status === 'disponivel' && item.totalStock >= 1 && item.price > 0);
      onData(items);
    },
    (err) => {
      onError(err);
    }
  );
}

export function subscribePublicStoreInfo(
  onData: (info: PublicStoreInfo) => void,
  onError?: (err: unknown) => void
): () => void {
  return onSnapshot(
    doc(db, 'publicStore', 'info'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_PUBLIC_STORE_INFO);
        return;
      }
      const raw = snap.data() as Partial<PublicStoreInfo>;
      onData({
        ...DEFAULT_PUBLIC_STORE_INFO,
        ...raw,
        installmentRates: normalizeRates(raw.installmentRates),
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}
