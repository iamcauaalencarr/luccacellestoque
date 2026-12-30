import { buildCustomerTrackingUrl } from './trackingSecurity';

const STORAGE_KEY = 'luccacell_repair_links_v1';
const MAX_CACHED_LINKS = 200;

type LocalLinkMap = Record<string, { token: string; savedAt: number }>;

function readMap(): LocalLinkMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as LocalLinkMap;
  } catch {
    return {};
  }
}

function writeMap(map: LocalLinkMap): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .filter(([, v]) => v && typeof v.token === 'string' && v.token.length >= 24)
      .sort((a, b) => (b[1].savedAt || 0) - (a[1].savedAt || 0))
      .slice(0, MAX_CACHED_LINKS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Stores a raw v2 repair tracking token strictly in this browser's localStorage
 * so the creating device can copy/share the customer link again without rotating it.
 * Never persisted to Firestore.
 */
export function saveLocalRepairToken(repairId: string, token: string): void {
  if (!repairId || !token || token.length < 24) return;
  const map = readMap();
  map[repairId] = { token, savedAt: Date.now() };
  writeMap(map);
}

export function getLocalRepairToken(repairId?: string | null): string | null {
  if (!repairId) return null;
  const map = readMap();
  const entry = map[repairId];
  return entry && typeof entry.token === 'string' && entry.token.length >= 24 ? entry.token : null;
}

export function removeLocalRepairToken(repairId?: string | null): void {
  if (!repairId) return;
  const map = readMap();
  if (!(repairId in map)) return;
  delete map[repairId];
  writeMap(map);
}

export function getLocalRepairTrackingUrl(repairId?: string | null): string | null {
  const token = getLocalRepairToken(repairId);
  return token ? buildCustomerTrackingUrl(token) : null;
}
