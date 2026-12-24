/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APP_MODE?: string;
  readonly VITE_CUSTOMER_ORIGIN?: string;
  readonly VITE_ALLOW_LEGACY_REPAIR_ROUTE_ON_STAFF?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
