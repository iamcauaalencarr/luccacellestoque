import { isValidTrackingTokenSyntax } from './trackingSecurity';

export type AppMode = 'combined' | 'customer' | 'staff';

export type ResolvedRoute =
  | { view: 'tracking'; token: string }
  | { view: 'staff' }
  | { view: 'invalid' };

export interface AppRoutingConfig {
  mode: AppMode;
  allowLegacyRepairRouteOnStaff: boolean;
}

const REPAIR_PATH_PATTERN = /^\/reparo\/([^/]+)\/?$/;
const STAFF_PATH_PATTERN = /^\/painel(?:\/.*)?$/;

function readViteEnv(key: string): string {
  try {
    const meta = import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> };
    const value = meta.env?.[key];
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

function isViteDevMode(): boolean {
  try {
    const meta = import.meta as ImportMeta & { env?: { DEV?: boolean } };
    return Boolean(meta.env?.DEV);
  } catch {
    return false;
  }
}

export function parseAppMode(rawMode: string | undefined): AppMode {
  const normalized = (rawMode || '').trim().toLowerCase();
  if (normalized === 'customer' || normalized === 'staff' || normalized === 'combined') {
    return normalized;
  }
  return 'combined';
}

export function getAppRoutingConfig(): AppRoutingConfig {
  const rawMode = readViteEnv('VITE_APP_MODE');
  // In local/preview dev without an explicit mode, open the panel at `/` while keeping
  // broken `/reparo/...` links on the neutral page and valid tracking links working.
  // Production builds without VITE_APP_MODE remain strictly in `combined` mode.
  const mode = rawMode ? parseAppMode(rawMode) : isViteDevMode() ? 'staff' : 'combined';
  const allowLegacyRaw = readViteEnv('VITE_ALLOW_LEGACY_REPAIR_ROUTE_ON_STAFF').toLowerCase();
  const allowLegacyRepairRouteOnStaff = allowLegacyRaw !== 'false' && allowLegacyRaw !== '0';
  return { mode, allowLegacyRepairRouteOnStaff };
}

function safeDecodeSegment(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/**
 * Resolves the active application view strictly without falling back to the staff login page.
 *
 * - `combined` (default): `/reparo/<validToken>` -> tracking, `/painel` (or `/painel/*`) -> staff, everything else -> invalid.
 * - `customer`: ONLY `/reparo/<validToken>` -> tracking. Everything else (including `/` and `/painel`) -> invalid.
 * - `staff`: `/` and `/painel` (or `/painel/*`) -> staff. `/reparo/<validToken>` works only when
 *   `allowLegacyRepairRouteOnStaff` is true. Truncated/malformed `/reparo...` or unknown paths -> invalid.
 */
export function resolveAppRoute(
  pathname: string,
  config: AppRoutingConfig
): ResolvedRoute {
  const cleanPath = (pathname || '/').split('?')[0].split('#')[0] || '/';

  // 1. Check customer tracking route first (never allows extra segments or invalid chars)
  const repairMatch = REPAIR_PATH_PATTERN.exec(cleanPath);
  if (repairMatch) {
    const canServeTracking =
      config.mode === 'customer' ||
      config.mode === 'combined' ||
      (config.mode === 'staff' && config.allowLegacyRepairRouteOnStaff);

    if (!canServeTracking) {
      return { view: 'invalid' };
    }

    const decoded = safeDecodeSegment(repairMatch[1]);
    if (!decoded || !isValidTrackingTokenSyntax(decoded)) {
      return { view: 'invalid' };
    }

    return { view: 'tracking', token: decoded };
  }

  // 2. Any other path starting with /reparo (e.g., /reparo, /reparo/, /reparo/a/b) is ALWAYS invalid
  if (cleanPath === '/reparo' || cleanPath.startsWith('/reparo/')) {
    return { view: 'invalid' };
  }

  // 3. Customer-only deployment NEVER mounts or serves the staff panel
  if (config.mode === 'customer') {
    return { view: 'invalid' };
  }

  // 4. Staff panel routes
  if (STAFF_PATH_PATTERN.test(cleanPath)) {
    return { view: 'staff' };
  }

  // 5. Root path only opens staff panel when running in dedicated staff-only mode
  if (config.mode === 'staff' && cleanPath === '/') {
    return { view: 'staff' };
  }

  // 6. All unknown or partial paths render the neutral page
  return { view: 'invalid' };
}
