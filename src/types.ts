import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'vendedor';
export type DeviceCondition = 'lacrado' | 'seminovo';
export type DeviceStatus = 'disponivel' | 'reservado' | 'vendido';
export type SinglePaymentMethod = 'pix' | 'credito' | 'debito' | 'dinheiro';
export type PaymentMethod = SinglePaymentMethod | 'misto';

export interface ColorVariant {
  color: string;
  quantity: number;
}

export interface PaymentBreakdown {
  pix: number;
  credito: number;
  debito: number;
  dinheiro: number;
}

export type InstallmentCountKey =
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | '11'
  | '12';

export type InstallmentRates = Record<InstallmentCountKey, number>;
export type CardFeeCalculationMode = 'infinitepay_repasse' | 'simple_markup';

export interface InfinitePayTierPreset {
  id: 'up_to_20k' | '20k_to_40k' | '40k_to_80k' | 'above_80k' | 'elo_up_to_20k' | 'elo_20k_to_40k' | 'elo_40k_to_80k' | 'elo_above_80k';
  label: string;
  shortLabel: string;
  description: string;
  debitFeePercent: number;
  installmentRates: InstallmentRates;
}

export const INFINITEPAY_PRESETS: InfinitePayTierPreset[] = [
  {
    id: 'up_to_20k',
    label: 'InfinitePay · Até R$ 20 mil/mês',
    shortLabel: 'Visa/MC · Até 20k',
    description: 'Visa/Mastercard · recebimento em 1 dia útil',
    debitFeePercent: 1.37,
    installmentRates: {
      '1': 3.15,
      '2': 5.39,
      '3': 6.12,
      '4': 6.85,
      '5': 7.57,
      '6': 8.28,
      '7': 8.99,
      '8': 9.69,
      '9': 10.38,
      '10': 11.06,
      '11': 11.74,
      '12': 12.4,
    },
  },
  {
    id: '20k_to_40k',
    label: 'InfinitePay · R$ 20 mil a 40 mil',
    shortLabel: 'Visa/MC · 20k–40k',
    description: 'Visa/Mastercard · recebimento em 1 dia útil',
    debitFeePercent: 0.85,
    installmentRates: {
      '1': 2.89,
      '2': 4.22,
      '3': 4.83,
      '4': 5.44,
      '5': 6.05,
      '6': 6.64,
      '7': 7.24,
      '8': 7.82,
      '9': 8.41,
      '10': 8.98,
      '11': 9.56,
      '12': 10.12,
    },
  },
  {
    id: '40k_to_80k',
    label: 'InfinitePay · R$ 40 mil a 80 mil',
    shortLabel: 'Visa/MC · 40k–80k',
    description: 'Visa/Mastercard · recebimento em 1 dia útil',
    debitFeePercent: 0.79,
    installmentRates: {
      '1': 2.79,
      '2': 4.08,
      '3': 4.65,
      '4': 5.21,
      '5': 5.77,
      '6': 6.32,
      '7': 6.87,
      '8': 7.42,
      '9': 7.96,
      '10': 8.49,
      '11': 9.03,
      '12': 9.56,
    },
  },
  {
    id: 'above_80k',
    label: 'InfinitePay · Acima de R$ 80 mil',
    shortLabel: 'Visa/MC · 80k+',
    description: 'Visa/Mastercard · recebimento em 1 dia útil',
    debitFeePercent: 0.75,
    installmentRates: {
      '1': 2.69,
      '2': 3.94,
      '3': 4.46,
      '4': 4.98,
      '5': 5.49,
      '6': 5.99,
      '7': 6.51,
      '8': 6.99,
      '9': 7.51,
      '10': 7.99,
      '11': 8.49,
      '12': 8.99,
    },
  },
  // ── Elo / Amex / Hipercard (Oficial InfinitePay) ──────────────────────────
  {
    id: 'elo_up_to_20k',
    label: 'InfinitePay Elo · Até R$ 20 mil/mês',
    shortLabel: 'Elo · Até 20k',
    description: 'Elo/Amex · recebimento em 1 dia útil',
    debitFeePercent: 2.58,
    installmentRates: {
      '1': 4.91,
      '2': 6.47,
      '3': 7.20,
      '4': 7.92,
      '5': 8.63,
      '6': 9.33,
      '7': 10.03,
      '8': 10.72,
      '9': 11.41,
      '10': 12.08,
      '11': 12.75,
      '12': 13.41,
    },
  },
  {
    id: 'elo_20k_to_40k',
    label: 'InfinitePay Elo · R$ 20 mil a 40 mil',
    shortLabel: 'Elo · 20k–40k',
    description: 'Elo/Amex · recebimento em 1 dia útil',
    debitFeePercent: 2.08,
    installmentRates: {
      '1': 4.65,
      '2': 6.09,
      '3': 6.69,
      '4': 7.28,
      '5': 7.87,
      '6': 8.46,
      '7': 9.05,
      '8': 9.63,
      '9': 10.20,
      '10': 10.76,
      '11': 11.33,
      '12': 11.88,
    },
  },
  {
    id: 'elo_40k_to_80k',
    label: 'InfinitePay Elo · R$ 40 mil a 80 mil',
    shortLabel: 'Elo · 40k–80k',
    description: 'Elo/Amex · recebimento em 1 dia útil',
    debitFeePercent: 1.98,
    installmentRates: {
      '1': 4.56,
      '2': 5.95,
      '3': 6.50,
      '4': 7.05,
      '5': 7.60,
      '6': 8.15,
      '7': 8.69,
      '8': 9.23,
      '9': 9.76,
      '10': 10.29,
      '11': 10.81,
      '12': 11.33,
    },
  },
  {
    id: 'elo_above_80k',
    label: 'InfinitePay Elo · Acima de R$ 80 mil',
    shortLabel: 'Elo · 80k+',
    description: 'Elo/Amex · recebimento em 1 dia útil',
    debitFeePercent: 1.88,
    installmentRates: {
      '1': 4.46,
      '2': 5.81,
      '3': 6.32,
      '4': 6.83,
      '5': 7.33,
      '6': 7.83,
      '7': 8.34,
      '8': 8.83,
      '9': 9.32,
      '10': 9.81,
      '11': 10.29,
      '12': 10.77,
    },
  },
];

export const DEFAULT_INSTALLMENT_RATES: InstallmentRates = {
  ...INFINITEPAY_PRESETS[0].installmentRates,
};

export type AuditAction =
  | 'CREATE_DEVICE'
  | 'UPDATE_DEVICE'
  | 'DELETE_DEVICE'
  | 'RESERVE_DEVICE'
  | 'RELEASE_RESERVATION'
  | 'REGISTER_SALE'
  | 'CREATE_REPAIR'
  | 'UPDATE_REPAIR'
  | 'DELETE_REPAIR'
  | 'REVOKE_REPAIR_LINK'
  | 'ROTATE_REPAIR_LINK'
  | 'CREATE_USER'
  | 'UPDATE_USER_STATUS'
  | 'DELETE_USER'
  | 'UPDATE_SETTINGS';

export type RepairStatus =
  | 'recebido'
  | 'em_analise'
  | 'aguardando_peca'
  | 'em_reparo'
  | 'pronto'
  | 'entregue'
  | 'cancelado';

export interface RepairTimelineEntry {
  status: RepairStatus;
  label: string;
  note?: string;
  at: string; // ISO string timestamp for safe deterministic rendering in arrays
}

export interface RepairOrder {
  id: string;
  orderCode: string;
  /** Legacy v1 raw token (omitted on all v2 hashed orders). */
  trackingToken?: string;
  /** SHA-256 hex digest of the 32-byte tracking token (v2). */
  trackingTokenHash?: string;
  trackingExpiresAt?: Timestamp | null;
  trackingRevoked?: boolean;
  trackingVersion?: 1 | 2;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  deviceStorageGb?: number;
  deviceColor?: string;
  imei?: string;
  problemDescription: string;
  publicNotes?: string;
  internalNotes?: string;
  status: RepairStatus;
  estimatedPrice?: number;
  finalPrice?: number;
  warrantyDays?: number;
  estimatedReadyLabel?: string;
  timeline: RepairTimelineEntry[];
  entryChecklist?: RepairChecklist;
  exitChecklist?: RepairChecklist;
  entryChecklistNote?: string;
  exitChecklistNote?: string;
  shareChecklist?: boolean;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  readyAt?: Timestamp | null;
  deliveredAt?: Timestamp | null;
}

export interface RepairTrackingPublic {
  orderCode: string;
  customerFirstName: string;
  deviceModel: string;
  deviceStorageGb?: number;
  deviceColor?: string;
  problemSummary: string;
  publicNotes?: string;
  status: RepairStatus;
  estimatedPrice?: number;
  finalPrice?: number;
  warrantyDays?: number;
  warrantyTerms?: string;
  estimatedReadyLabel?: string;
  storeName: string;
  storePhone?: string;
  storeAddress?: string;
  timeline: RepairTimelineEntry[];
  entryChecklist?: RepairChecklist;
  exitChecklist?: RepairChecklist;
  entryChecklistNote?: string;
  exitChecklistNote?: string;
  revoked?: boolean;
  expiresAt?: Timestamp | null;
  tokenVersion?: 1 | 2;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  readyAt?: Timestamp | null;
  deliveredAt?: Timestamp | null;
}

export type RepairPhotoStage = 'entrada' | 'bancada' | 'entrega';

export type RepairChecklistState = 'ok' | 'defeito' | 'na';

export type RepairChecklistKey =
  | 'tela'
  | 'faceId'
  | 'cameraTraseira'
  | 'cameraFrontal'
  | 'microfone'
  | 'altoFalante'
  | 'carregamento'
  | 'bateria'
  | 'botoes'
  | 'wifiBt'
  | 'sinalChip'
  | 'carcaca';

export type RepairChecklist = Partial<Record<RepairChecklistKey, RepairChecklistState>>;

export interface RepairPhoto {
  id: string;
  stage: RepairPhotoStage;
  caption?: string;
  dataUrl: string;
  visibleToCustomer: boolean;
  takenBy: string;
  takenByName: string;
  createdAt?: Timestamp | null;
}

export type LabelStyleId = 'boutique' | 'boutique_elo' | 'vitrine' | 'ficha' | 'minimal';
export type LabelPresetId = '30x20' | '50x30' | '40x30' | '60x40' | '50x15' | '40x12';

export const SCHEMA_LIMITS = {
  UID_MAX: 128,
  USERNAME_MIN: 3,
  USERNAME_MAX: 50,
  USERNAME_PATTERN: /^[a-zA-Z0-9._-]+$/,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 80,
  MODEL_MIN: 2,
  MODEL_MAX: 80,
  COLOR_MIN: 2,
  COLOR_MAX: 40,
  IMEI_MAX: 32,
  PHONE_MAX: 30,
  NOTES_MAX: 200,
  CUSTOMER_MAX: 80,
  SUMMARY_MAX: 240,
  PRICE_MAX: 500000,
  STORE_NAME_MIN: 2,
  STORE_NAME_MAX: 40,
  STORE_TAGLINE_MAX: 80,
  STORE_PHONE_MAX: 30,
  STORE_DOCUMENT_MAX: 30,
  STORE_ADDRESS_MAX: 120,
  STORE_PIX_MAX: 100,
  STORE_INSTAGRAM_MAX: 60,
  STORE_HOURS_MAX: 100,
  WARRANTY_TERMS_MAX: 240,
  WHATSAPP_FOOTER_MAX: 200,
  LABEL_PREFIX_MAX: 6,
  COLOR_VARIANTS_MAX: 12,
  VARIANT_QTY_MAX: 500,
  LOW_STOCK_MAX: 20,
  WARRANTY_DAYS_MAX: 1095,
  RATE_MAX: 45,
  REPAIR_ORDER_CODE_MAX: 20,
  REPAIR_TOKEN_MIN: 24,
  REPAIR_TOKEN_MAX: 96,
  REPAIR_PROBLEM_MAX: 400,
  REPAIR_NOTES_MAX: 400,
  REPAIR_READY_LABEL_MAX: 60,
  REPAIR_TIMELINE_MAX: 20,
  REPAIR_CHECKLIST_NOTE_MAX: 200,
  REPAIR_PHOTO_MAX_COUNT: 6,
  REPAIR_PHOTO_CAPTION_MAX: 120,
  REPAIR_PHOTO_DATA_URL_MAX: 220000,
  DEVICE_PHOTO_MAX_COUNT: 4,
  DEVICE_PHOTO_DATA_URL_MAX: 220000,
  STORAGE_OPTIONS: [64, 128, 256, 512, 1024] as const,
};

export interface StoreSettings {
  storeName: string;
  storeTagline: string;
  storePhone: string;
  storeDocument?: string;
  storeAddress?: string;
  storePixKey?: string;
  storeInstagram?: string;
  storeHours?: string;
  defaultCondition: DeviceCondition;
  defaultStorageGb: number;
  defaultPaymentMethod: SinglePaymentMethod;
  allowSellerPriceEdit: boolean;
  requireCustomerOnSale: boolean;
  requireCustomerPhoneOnSale?: boolean;
  allowSellerTradeIn?: boolean;
  allowSellerReserve?: boolean;
  lowBatteryWarningThreshold: number;
  lowStockThreshold: number;
  warrantyDaysLacrado: number;
  warrantyDaysSeminovo: number;
  warrantyTerms?: string;
  whatsappListFooter?: string;
  debitFeePercent?: number;
  passCardFeeToCustomer: boolean;
  cardFeeCalculationMode?: CardFeeCalculationMode;
  installmentRates: InstallmentRates;
  defaultLabelPresetId: LabelPresetId;
  defaultLabelStyleId: LabelStyleId;
  labelShowStore: boolean;
  labelShowPrice: boolean;
  labelShowBarcode: boolean;
  labelPrefix: string;
  updatedBy?: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  storeName: 'Lucca Cell',
  storeTagline: 'Aparelhos Lacrados e Seminovos',
  storePhone: '',
  storeDocument: '',
  storeAddress: '',
  storePixKey: '',
  storeInstagram: '',
  storeHours: '',
  defaultCondition: 'lacrado',
  defaultStorageGb: 128,
  defaultPaymentMethod: 'pix',
  allowSellerPriceEdit: true,
  requireCustomerOnSale: false,
  requireCustomerPhoneOnSale: false,
  allowSellerTradeIn: true,
  allowSellerReserve: true,
  lowBatteryWarningThreshold: 85,
  lowStockThreshold: 1,
  warrantyDaysLacrado: 365,
  warrantyDaysSeminovo: 90,
  warrantyTerms: 'Garantia cobre defeitos de hardware. Não cobre queda, tela trincada, oxidação ou mau uso.',
  whatsappListFooter: 'Aceitamos seu iPhone usado na troca! Parcelamos em até 12x.',
  debitFeePercent: INFINITEPAY_PRESETS[0].debitFeePercent,
  passCardFeeToCustomer: true,
  cardFeeCalculationMode: 'infinitepay_repasse',
  installmentRates: { ...DEFAULT_INSTALLMENT_RATES },
  defaultLabelPresetId: '30x20',
  defaultLabelStyleId: 'boutique',
  labelShowStore: true,
  labelShowPrice: true,
  labelShowBarcode: true,
  labelPrefix: 'LC',
};

export interface UserPreferences {
  defaultTab: 'estoque' | 'reparos' | 'relatorios';
  defaultInventorySort: 'recentes' | 'menor_preco' | 'maior_preco' | 'modelo';
  defaultConditionFilter: 'todos' | DeviceCondition;
  showInstallmentPreview: boolean;
  showImeiOnCards: boolean;
  autoOpenWarrantyAfterSale: boolean;
}

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  defaultTab: 'estoque',
  defaultInventorySort: 'recentes',
  defaultConditionFilter: 'todos',
  showInstallmentPreview: true,
  showImeiOnCards: true,
  autoOpenWarrantyAfterSale: true,
};

export interface UserAccount {
  uid: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  usernameConfirmed?: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StaffDirectoryMember {
  uid: string;
  username: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface DeviceReservation {
  customerName: string;
  customerPhone?: string;
  depositAmount?: number;
  reservedColor?: string;
  notes?: string;
  reservedBy: string;
  reservedByName: string;
  reservedAt?: Timestamp | null;
}

export interface DeviceItem {
  id: string;
  model: string;
  storageGb: number;
  batteryHealth: number;
  color: string;
  colorVariants?: ColorVariant[];
  condition: DeviceCondition;
  price: number;
  status: DeviceStatus;
  imei?: string;
  notes?: string;
  tradeInFromSaleId?: string;
  reservedFromDeviceId?: string;
  lastReservedSplitId?: string;
  reservation?: DeviceReservation;
  hasRealPhotos?: boolean;
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  soldBy?: string;
  soldByName?: string;
  soldAt?: Timestamp | null;
  saleId?: string;
}

export interface TradeInRecord {
  deviceId: string;
  model: string;
  storageGb: number;
  batteryHealth: number;
  color: string;
  imei?: string;
  tradeInValue: number;
  resalePrice: number;
}

export interface SaleRecord {
  id: string;
  deviceId: string;
  model: string;
  storageGb: number;
  batteryHealth: number;
  color: string;
  condition: DeviceCondition;
  imei?: string;
  salePrice: number;
  paymentMethod: PaymentMethod;
  paymentBreakdown?: PaymentBreakdown;
  installments?: number;
  cardFeePercent?: number;
  debitFeePercent?: number;
  cardFeeAmount?: number;
  depositApplied?: number;
  totalCharged?: number;
  warrantyDays?: number;
  tradeIn?: TradeInRecord;
  customerName?: string;
  customerPhone?: string;
  sellerId: string;
  sellerName: string;
  createdAt?: Timestamp | null;
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: AuditAction;
  targetId: string;
  summary: string;
  createdAt?: Timestamp | null;
}

export type AppTab = 'estoque' | 'reparos' | 'relatorios' | 'equipe' | 'auditoria' | 'config';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface DevicePhoto {
  id: string;
  dataUrl: string;
  sortOrder: number;
  takenBy: string;
  takenByName: string;
  createdAt?: Timestamp | null;
}

export interface PublicCatalogPhoto {
  id: string;
  dataUrl: string;
  sortOrder: number;
  createdAt?: Timestamp | null;
}

export interface PublicCatalogItem {
  deviceId: string;
  model: string;
  storageGb: number;
  batteryHealth: number;
  color: string;
  colorVariants?: ColorVariant[];
  condition: DeviceCondition;
  price: number;
  status: 'disponivel';
  totalStock: number;
  hasRealPhotos?: boolean;
  updatedAt?: Timestamp | null;
}

export interface PublicStoreInfo {
  storeName: string;
  storeTagline: string;
  storePhone: string;
  storeAddress?: string;
  storeInstagram?: string;
  storeHours?: string;
  warrantyDaysLacrado: number;
  warrantyDaysSeminovo: number;
  warrantyTerms?: string;
  whatsappListFooter?: string;
  passCardFeeToCustomer: boolean;
  cardFeeCalculationMode: CardFeeCalculationMode;
  installmentRates: InstallmentRates;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_PUBLIC_STORE_INFO: PublicStoreInfo = {
  storeName: DEFAULT_STORE_SETTINGS.storeName,
  storeTagline: DEFAULT_STORE_SETTINGS.storeTagline,
  storePhone: DEFAULT_STORE_SETTINGS.storePhone,
  storeAddress: DEFAULT_STORE_SETTINGS.storeAddress || '',
  storeInstagram: DEFAULT_STORE_SETTINGS.storeInstagram || '',
  storeHours: DEFAULT_STORE_SETTINGS.storeHours || '',
  warrantyDaysLacrado: DEFAULT_STORE_SETTINGS.warrantyDaysLacrado,
  warrantyDaysSeminovo: DEFAULT_STORE_SETTINGS.warrantyDaysSeminovo,
  warrantyTerms: DEFAULT_STORE_SETTINGS.warrantyTerms || '',
  whatsappListFooter: DEFAULT_STORE_SETTINGS.whatsappListFooter || '',
  passCardFeeToCustomer: DEFAULT_STORE_SETTINGS.passCardFeeToCustomer,
  cardFeeCalculationMode: DEFAULT_STORE_SETTINGS.cardFeeCalculationMode || 'infinitepay_repasse',
  installmentRates: { ...DEFAULT_INSTALLMENT_RATES },
};

