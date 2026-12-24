import { SCHEMA_LIMITS, type RepairStatus } from '../types';

export const TRACKING_ACTIVE_TTL_DAYS = 180;
export const TRACKING_DELIVERED_TTL_DAYS = 90;
export const TRACKING_TOKEN_BYTES = 32;

const TOKEN_SYNTAX_PATTERN = /^[a-zA-Z0-9_-]+$/;
const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Generates a cryptographically strong random tracking token (32 bytes, base64url = 43 chars).
 * Works in modern browsers and Node 20+.
 */
export function generateTrackingToken(): string {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('Ambiente sem gerador criptográfico seguro (WebCrypto).');
  }
  const bytes = new Uint8Array(TRACKING_TOKEN_BYTES);
  cryptoApi.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Returns the lowercase SHA-256 hex digest (64 chars) of a raw tracking token.
 */
export async function hashTrackingToken(rawToken: string): Promise<string> {
  const clean = rawToken.trim();
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error('Ambiente sem suporte a SHA-256 (WebCrypto SubtleCrypto).');
  }
  const data = new TextEncoder().encode(clean);
  const digest = await cryptoApi.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function isValidTrackingTokenSyntax(token: string | null | undefined): boolean {
  if (!token || typeof token !== 'string') return false;
  if (token.length < SCHEMA_LIMITS.REPAIR_TOKEN_MIN || token.length > SCHEMA_LIMITS.REPAIR_TOKEN_MAX) {
    return false;
  }
  return TOKEN_SYNTAX_PATTERN.test(token);
}

export function isSha256Hex(value: string | null | undefined): boolean {
  if (!value || typeof value !== 'string') return false;
  return SHA256_HEX_PATTERN.test(value);
}

export function isValidTrackingDocId(docId: string | null | undefined): boolean {
  return isSha256Hex(docId) || isValidTrackingTokenSyntax(docId);
}

/**
 * Computes link expiration Date based on repair status.
 * Active OS: 180 days from baseDate. Delivered/canceled OS: 90 days from baseDate.
 */
export function computeTrackingExpiry(status: RepairStatus, baseDate: Date = new Date()): Date {
  const ttlDays =
    status === 'entregue' || status === 'cancelado'
      ? TRACKING_DELIVERED_TTL_DAYS
      : TRACKING_ACTIVE_TTL_DAYS;
  return new Date(baseDate.getTime() + ttlDays * DAY_MS);
}

export function toMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toMillis' in value &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    typeof value === 'object' &&
    value !== null &&
    'seconds' in value &&
    typeof (value as { seconds?: unknown }).seconds === 'number'
  ) {
    const seconds = (value as { seconds: number }).seconds;
    const nanos =
      'nanoseconds' in value && typeof (value as { nanoseconds?: unknown }).nanoseconds === 'number'
        ? (value as { nanoseconds: number }).nanoseconds
        : 0;
    return seconds * 1000 + Math.floor(nanos / 1_000_000);
  }
  return null;
}

export interface TrackingGateFields {
  revoked?: boolean;
  expiresAt?: unknown;
}

/**
 * Defense-in-depth client-side mirror of the server Firestore rule gate.
 */
export function isTrackingAccessAllowed(
  doc: TrackingGateFields | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!doc) return false;
  if (doc.revoked === true) return false;
  if (doc.expiresAt !== undefined && doc.expiresAt !== null) {
    const expMs = toMillis(doc.expiresAt);
    if (expMs === null || expMs <= nowMs) return false;
  }
  return true;
}

export function isTrackingExpired(
  doc: TrackingGateFields | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!doc || doc.expiresAt === undefined || doc.expiresAt === null) return false;
  const expMs = toMillis(doc.expiresAt);
  return expMs !== null && expMs <= nowMs;
}

/**
 * Returns the Firestore document ID inside `repairTracking` for a repair order.
 * Prefers the SHA-256 hash (v2). Falls back to legacy raw token (v1) during migration.
 */
export function getRepairTrackingDocId(repair: {
  trackingTokenHash?: string | null;
  trackingToken?: string | null;
}): string {
  if (repair.trackingTokenHash && repair.trackingTokenHash.trim()) {
    return repair.trackingTokenHash.trim();
  }
  if (repair.trackingToken && repair.trackingToken.trim()) {
    return repair.trackingToken.trim();
  }
  return '';
}

/**
 * Strips sensitive tokens, hashes, and query strings from paths before logging or surfacing errors.
 */
export function redactSensitivePath(path: string | null | undefined): string | null {
  if (!path) return null;
  const withoutQuery = path.split('?')[0].split('#')[0];
  return withoutQuery
    .replace(/(repairTracking\/)[^/]+/gi, '$1[redacted]')
    .replace(/(\/reparo\/)[^/]+/gi, '$1[redacted]');
}

/**
 * Reads an optional Vite env var safely across browser bundles and Node test runners.
 */
function readViteEnv(key: string): string {
  try {
    const meta = import.meta as ImportMeta & { env?: Record<string, string | undefined> };
    return (meta.env?.[key] || '').trim();
  } catch {
    return '';
  }
}

export function getConfiguredCustomerOrigin(originOverride?: string): string {
  const configured = (originOverride ?? readViteEnv('VITE_CUSTOMER_ORIGIN')).replace(/\/+$/g, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

export function buildCustomerTrackingUrl(rawToken: string, originOverride?: string): string {
  const origin = getConfiguredCustomerOrigin(originOverride);
  const path = `/reparo/${encodeURIComponent(rawToken)}`;
  return origin ? `${origin}${path}` : path;
}
