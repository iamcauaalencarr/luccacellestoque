import { isValidTrackingTokenSyntax } from './trackingSecurity';

export type AppMode = 'combined' | 'customer' | 'staff' | 'catalog';

export type ResolvedRoute =
  | { view: 'tracking'; token: string }
  | { view: 'catalog' }
  | { view: 'staff' }
  | { view: 'invalid' };

export interface AppRoutingConfig {
  mode: AppMode;
  allowLegacyRepairRouteOnStaff: boolean;
}

const REPAIR_PATH_PATTERN = /^\/reparo\/([^/]+)\/?$/;
const CATALOG_PATH_PATTERN = /^\/(?:catalogo|estoque)\/?$/;
const STAFF_PATH_PATTERN = /^\/painel(?:\/.*)?$/;
const CUSTOMER_CATALOG_HOST_PATTERN = /^(?:.*\.)?(?:clientesluccacell|clientes\.luccacell|catalogo\.luccacell)(?:\.|$)/i;

export function isCustomerCatalogHost(hostname?: string): boolean {
  const host = (hostname || '').trim().toLowerCase();
  if (!host) return false;
  return CUSTOMER_CATALOG_HOST_PATTERN.test(host);
}

export function parseAppMode(rawMode: string | undefined): AppMode {
  const normalized = (rawMode || '').trim().toLowerCase();
  if (
    normalized === 'customer' ||
    normalized === 'staff' ||
    normalized === 'combined' ||
    normalized === 'catalog'
  ) {
    return normalized;
  }
  return 'combined';
}

export function getAppRoutingConfig(): AppRoutingConfig {
  // IMPORTANT: Access import.meta.env.<KEY> literally so Vite statically replaces values at build time.
  const rawMode =
    import.meta.env && typeof import.meta.env.VITE_APP_MODE === 'string'
      ? import.meta.env.VITE_APP_MODE.trim()
      : '';
  const isDev = Boolean(
    import.meta.env && import.meta.env.DEV && import.meta.env.MODE === 'development'
  );
  const currentHost =
    typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';

  let mode: AppMode;
  if (rawMode) {
    mode = parseAppMode(rawMode);
  } else if (isCustomerCatalogHost(currentHost)) {
    mode = 'catalog';
  } else if (isDev) {
    mode = 'staff';
  } else {
    mode = 'combined';
  }

  const rawLegacy =
    import.meta.env && typeof import.meta.env.VITE_ALLOW_LEGACY_REPAIR_ROUTE_ON_STAFF === 'string'
      ? import.meta.env.VITE_ALLOW_LEGACY_REPAIR_ROUTE_ON_STAFF.trim().toLowerCase()
      : '';
  const allowLegacyRepairRouteOnStaff = rawLegacy !== 'false' && rawLegacy !== '0';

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
 * - `catalog` (or `clientesluccacell` hostname): `/` and `/catalogo` -> catalog, `/reparo/<validToken>` -> tracking.
 *   Never mounts or exposes `/painel`.
 * - `combined` (default): `/reparo/<validToken>` -> tracking, `/catalogo` -> catalog, `/painel` -> staff.
 * - `customer`: `/reparo/<validToken>` -> tracking, `/catalogo` -> catalog. Never exposes `/painel`.
 * - `staff`: `/` and `/painel` -> staff, `/catalogo` -> catalog, `/reparo/<validToken>` if legacy flag enabled.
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
      config.mode === 'catalog' ||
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

  // 3. Dedicated customer catalog route (/catalogo or /estoque)
  if (CATALOG_PATH_PATTERN.test(cleanPath)) {
    return { view: 'catalog' };
  }

  // 4. Dedicated catalog domain (e.g., clientesluccacell) opens storefront at / and never exposes staff panel
  if (config.mode === 'catalog') {
    if (cleanPath === '/') {
      return { view: 'catalog' };
    }
    return { view: 'invalid' };
  }

  // 5. Customer-only deployment NEVER mounts or serves the staff panel
  if (config.mode === 'customer') {
    return { view: 'invalid' };
  }

  // 6. Staff panel routes
  if (STAFF_PATH_PATTERN.test(cleanPath)) {
    return { view: 'staff' };
  }

  // 7. Root path only opens staff panel when running in dedicated staff-only mode
  if (config.mode === 'staff' && cleanPath === '/') {
    return { view: 'staff' };
  }

  // 8. All unknown or partial paths render the neutral page
  return { view: 'invalid' };
}

export function buildCatalogUrl(): string {
  const envOrigin =
    import.meta.env && typeof import.meta.env.VITE_CATALOG_ORIGIN === 'string'
      ? import.meta.env.VITE_CATALOG_ORIGIN.trim().replace(/\/+$/g, '')
      : '';
  if (envOrigin && /^https?:\/\//i.test(envOrigin)) {
    return envOrigin;
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    if (isCustomerCatalogHost(window.location.hostname)) {
      return window.location.origin;
    }
    return `${window.location.origin}/catalogo`;
  }
  return '/catalogo';
}

export function buildCatalogDeviceUrl(deviceId: string): string {
  const base = buildCatalogUrl();
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}aparelho=${encodeURIComponent(deviceId)}`;
}
