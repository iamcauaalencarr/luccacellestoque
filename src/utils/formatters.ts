import type { Timestamp } from 'firebase/firestore';
import {
  DEFAULT_INSTALLMENT_RATES,
  INFINITEPAY_PRESETS,
  type AuditAction,
  type CardFeeCalculationMode,
  type ColorVariant,
  type DeviceItem,
  type InstallmentCountKey,
  type InstallmentRates,
  type PaymentBreakdown,
  type PaymentMethod,
  type RepairOrder,
  type RepairStatus,
  type SinglePaymentMethod,
} from '../types';
import { buildCustomerTrackingUrl } from './trackingSecurity';

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
  }).format(value);
}

export function parseBRLInput(raw: string): number {
  const cleaned = String(raw || '')
    .trim()
    .replace(/R\$/gi, '')
    .replace(/\s+/g, '');
  if (!cleaned) return Number.NaN;
  let normalized = cleaned;
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    normalized = cleaned.replace(/\./g, '');
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return Number.NaN;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function formatStorage(gb: number): string {
  if (gb >= 1024 && gb % 1024 === 0) {
    return `${gb / 1024} TB`;
  }
  return `${gb} GB`;
}

export function formatImei(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9-]/g, '')
    .toUpperCase()
    .slice(0, 32);
}

export function formatPhoneBR(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return trimmed.slice(0, 30);
}

export function buildWhatsAppUrl(phone?: string | null, text?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.length === 10 || digits.length === 11) {
    digits = `55${digits}`;
  }
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function calculateInstallment(
  baseAmount: number,
  installmentsCount: number,
  rates: InstallmentRates,
  passFeeToCustomer: boolean,
  mode: CardFeeCalculationMode = 'simple_markup'
): {
  count: number;
  ratePercent: number;
  totalWithFee: number;
  installmentValue: number;
} {
  const count = Math.max(1, Math.min(12, Math.round(installmentsCount))) as number;
  const key = String(count) as InstallmentCountKey;
  const ratePercent = Math.max(0, Math.min(45, Number(rates[key]) || 0));
  let totalWithFee = Math.round(baseAmount * 100) / 100;
  if (passFeeToCustomer && ratePercent > 0) {
    if (mode === 'infinitepay_repasse' && ratePercent < 99) {
      totalWithFee = Math.round((baseAmount / (1 - ratePercent / 100)) * 100) / 100;
    } else {
      totalWithFee = Math.round(baseAmount * (1 + ratePercent / 100) * 100) / 100;
    }
  }
  const installmentValue = Math.round((totalWithFee / count) * 100) / 100;
  return { count, ratePercent, totalWithFee, installmentValue };
}

export function getCardBrandRates(
  baseRates: InstallmentRates | undefined,
  brand: 'visa' | 'elo'
): InstallmentRates {
  const activeRates = baseRates || DEFAULT_INSTALLMENT_RATES;
  const currentRate1 = Number(activeRates['1'] ?? 0);
  const currentRate12 = Number(activeRates['12'] ?? 0);

  if (currentRate1 === 0 && currentRate12 === 0) {
    return activeRates;
  }

  // Compara com as 4 faixas oficiais Visa/MC (0..3) e as 4 faixas Elo (4..7)
  // usando 1x + 12x para distinguir corretamente mesmo se a loja salvou um preset Elo.
  let bestVisaIdx = 0;
  let minVisaDiff = Number.POSITIVE_INFINITY;
  let bestEloIdx = 4;
  let minEloDiff = Number.POSITIVE_INFINITY;

  for (let i = 0; i < 4; i++) {
    const visaPreset = INFINITEPAY_PRESETS[i].installmentRates;
    const visaDiff =
      Math.abs(currentRate1 - visaPreset['1']) + Math.abs(currentRate12 - visaPreset['12']);
    if (visaDiff < minVisaDiff) {
      minVisaDiff = visaDiff;
      bestVisaIdx = i;
    }

    const eloPreset = INFINITEPAY_PRESETS[i + 4].installmentRates;
    const eloDiff =
      Math.abs(currentRate1 - eloPreset['1']) + Math.abs(currentRate12 - eloPreset['12']);
    if (eloDiff < minEloDiff) {
      minEloDiff = eloDiff;
      bestEloIdx = i + 4;
    }
  }

  // Se a tabela salva corresponde a um preset Elo oficial da InfinitePay
  if (minEloDiff <= 0.6 && minEloDiff < minVisaDiff) {
    return brand === 'elo'
      ? INFINITEPAY_PRESETS[bestEloIdx].installmentRates
      : INFINITEPAY_PRESETS[bestEloIdx - 4].installmentRates;
  }

  // Se a tabela salva corresponde a um preset Visa/MC oficial da InfinitePay
  if (minVisaDiff <= 0.6) {
    return brand === 'visa'
      ? activeRates
      : INFINITEPAY_PRESETS[bestVisaIdx + 4].installmentRates;
  }

  // Taxa manual personalizada
  if (brand === 'visa') return activeRates;

  const eloRates: Partial<InstallmentRates> = {};
  const refVisa = INFINITEPAY_PRESETS[bestVisaIdx].installmentRates;
  const refElo = INFINITEPAY_PRESETS[bestVisaIdx + 4].installmentRates;

  for (let i = 1; i <= 12; i++) {
    const k = String(i) as InstallmentCountKey;
    const diff = (refElo[k] ?? 0) - (refVisa[k] ?? 0);
    const current = Number(activeRates[k] ?? refVisa[k] ?? 0);
    eloRates[k] = Math.round((current + diff) * 100) / 100;
  }

  return eloRates as InstallmentRates;
}

export function getWarrantyInfo(
  createdAt: Timestamp | Date | null | undefined,
  warrantyDays?: number
): {
  days: number;
  expiresAt: Date;
  formattedEnd: string;
  isActive: boolean;
  daysRemaining: number;
} {
  const days = Math.max(0, Math.round(warrantyDays ?? 90));
  const start =
    createdAt instanceof Date
      ? createdAt
      : createdAt && typeof createdAt.toDate === 'function'
        ? createdAt.toDate()
        : new Date();
  const safeStart = Number.isNaN(start.getTime()) ? new Date() : start;
  const expiresAt = new Date(safeStart.getTime() + days * 24 * 60 * 60 * 1000);
  const now = new Date();
  const diffMs = expiresAt.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  const formattedEnd = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(expiresAt);

  return {
    days,
    expiresAt,
    formattedEnd,
    isActive: days > 0 && diffMs > 0,
    daysRemaining: Math.max(0, daysRemaining),
  };
}

const PORTUGUESE_LOWER_CONNECTORS = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'com',
  'para',
]);

const SPECIAL_MODEL_TOKENS: Record<string, string> = {
  iphone: 'iPhone',
  ipad: 'iPad',
  ipod: 'iPod',
  imac: 'iMac',
  macbook: 'MacBook',
  airpods: 'AirPods',
  airtag: 'AirTag',
  oneplus: 'OnePlus',
  se: 'SE',
  xr: 'XR',
  xs: 'XS',
  fe: 'FE',
  nfc: 'NFC',
  lte: 'LTE',
  oled: 'OLED',
  amoled: 'AMOLED',
  usb: 'USB',
  '5g': '5G',
  '4g': '4G',
  '3g': '3G',
};

function capitalizeSimpleToken(token: string): string {
  if (!token) return '';
  return token.charAt(0).toLocaleUpperCase('pt-BR') + token.slice(1).toLocaleLowerCase('pt-BR');
}

function formatHyphenatedToken(
  token: string,
  formatSegment: (segment: string, isSubPart: boolean) => string
): string {
  if (!token.includes('-')) return formatSegment(token, false);
  return token
    .split('-')
    .map((part, idx) => formatSegment(part, idx > 0))
    .join('-');
}

/**
 * Padroniza nomes comuns (cores, clientes, vendedores, nome da loja) com iniciais em caixa alta.
 * Ex: "verde" -> "Verde", "titânio natural" -> "Titânio Natural", "maria da silva" -> "Maria da Silva".
 */
export function formatTitleName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, index) =>
      formatHyphenatedToken(word, (segment) => {
        const lower = segment.toLocaleLowerCase('pt-BR');
        if (index > 0 && PORTUGUESE_LOWER_CONNECTORS.has(lower)) {
          return lower;
        }
        return capitalizeSimpleToken(segment);
      })
    )
    .join(' ');
}

/**
 * Padroniza nomes de modelos de smartphones preservando marcas e siglas.
 * Ex: "iphone 15 pro max" -> "iPhone 15 Pro Max", "galaxy s24 ultra 5g" -> "Galaxy S24 Ultra 5G".
 */
export function formatDeviceModelName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  return cleaned
    .split(' ')
    .map((word, index) =>
      formatHyphenatedToken(word, (segment) => {
        const lower = segment.toLocaleLowerCase('pt-BR');
        if (SPECIAL_MODEL_TOKENS[lower]) {
          return SPECIAL_MODEL_TOKENS[lower];
        }
        const storageOrGenMatch = /^(\d+)(gb|tb|g)$/i.exec(segment);
        if (storageOrGenMatch) {
          return `${storageOrGenMatch[1]}${storageOrGenMatch[2].toUpperCase()}`;
        }
        const iphoneVariantMatch = /^(\d+)(e|s|c)$/i.exec(segment);
        if (iphoneVariantMatch) {
          return `${iphoneVariantMatch[1]}${iphoneVariantMatch[2].toLowerCase()}`;
        }
        if (index > 0 && PORTUGUESE_LOWER_CONNECTORS.has(lower)) {
          return lower;
        }
        return capitalizeSimpleToken(segment);
      })
    )
    .join(' ');
}

export function formatTimestamp(ts?: Timestamp | Date | null, includeSeconds = false): string {
  if (!ts) return 'Agora';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return 'Agora';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
  }).format(date);
}

export function formatShortDate(ts?: Timestamp | Date | null): string {
  if (!ts) return 'Hoje';
  const date = ts instanceof Date ? ts : typeof ts.toDate === 'function' ? ts.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return 'Hoje';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getDeviceColorVariants(
  device: Pick<DeviceItem, 'condition' | 'color' | 'colorVariants'>
): ColorVariant[] {
  if (device.condition === 'lacrado' && device.colorVariants && device.colorVariants.length > 0) {
    return device.colorVariants.map((v) => ({
      color: formatTitleName(v.color),
      quantity: Math.max(0, Math.round(v.quantity)),
    }));
  }
  return [{ color: formatTitleName(device.color), quantity: 1 }];
}

export function getAvailableColorVariants(
  device: Pick<DeviceItem, 'condition' | 'color' | 'colorVariants' | 'status'>
): ColorVariant[] {
  if (device.status === 'vendido') return [];
  return getDeviceColorVariants(device).filter((v) => v.quantity > 0);
}

export function getDeviceTotalStock(
  device: Pick<DeviceItem, 'condition' | 'color' | 'colorVariants' | 'status'>
): number {
  if (device.status === 'vendido') return 0;
  if (device.condition === 'lacrado' && device.colorVariants && device.colorVariants.length > 0) {
    return device.colorVariants.reduce((sum, v) => sum + Math.max(0, Math.round(v.quantity)), 0);
  }
  return 1;
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  pix: 'PIX',
  credito: 'Cartão Crédito',
  debito: 'Cartão Débito',
  dinheiro: 'Dinheiro',
  misto: 'Misto',
};

const SINGLE_PAYMENT_ORDER: SinglePaymentMethod[] = ['pix', 'credito', 'debito', 'dinheiro'];

export function formatPaymentBreakdown(pb?: PaymentBreakdown | null): string {
  if (!pb) return '';
  return SINGLE_PAYMENT_ORDER.filter((m) => (pb[m] || 0) > 0)
    .map((m) => `${PAYMENT_LABELS[m]} ${formatBRL(pb[m])}`)
    .join(' + ');
}

export function isAppleModel(model?: string | null): boolean {
  const clean = (model || '').trim();
  if (!clean) return false;
  return /\b(iphone|ipad|ipod|imac|macbook|airpods|airtag|apple\s*watch|apple)\b/i.test(clean);
}

export const REPAIR_STATUS_ORDER: RepairStatus[] = [
  'recebido',
  'em_analise',
  'aguardando_peca',
  'em_reparo',
  'pronto',
  'entregue',
  'cancelado',
];

export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  recebido: 'Recebido',
  em_analise: 'Em análise',
  aguardando_peca: 'Aguardando peça',
  em_reparo: 'Em reparo',
  pronto: 'Pronto p/ retirada',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const REPAIR_STATUS_SHORT_LABELS: Record<RepairStatus, string> = {
  recebido: 'Recebido',
  em_analise: 'Análise',
  aguardando_peca: 'Aguard. peça',
  em_reparo: 'Em reparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const REPAIR_STATUS_DESCRIPTIONS: Record<RepairStatus, string> = {
  recebido: 'Seu aparelho foi registrado na assistência técnica.',
  em_analise: 'Nossa equipe técnica está avaliando o defeito relatado.',
  aguardando_peca: 'Aguardando chegada ou liberação da peça necessária.',
  em_reparo: 'O conserto está sendo realizado na bancada.',
  pronto: 'Tudo certo! Seu aparelho passou nos testes e está pronto para retirada.',
  entregue: 'Aparelho retirado pelo cliente. Obrigado pela confiança!',
  cancelado: 'Ordem de serviço cancelada.',
};

export function getFirstName(fullName: string): string {
  const clean = fullName.trim().split(/\s+/).filter(Boolean)[0] || 'Cliente';
  return clean.slice(0, 40);
}

export function buildRepairTrackingUrl(trackingToken: string): string {
  return buildCustomerTrackingUrl(trackingToken);
}

export function buildRepairWhatsAppMessage(
  repair: Pick<
    RepairOrder,
    | 'orderCode'
    | 'trackingToken'
    | 'customerName'
    | 'deviceModel'
    | 'status'
    | 'estimatedPrice'
    | 'finalPrice'
    | 'warrantyDays'
  >,
  storeName: string,
  storeAddressOrUrl?: string,
  overrideTrackingUrl?: string
): string {
  const firstName = getFirstName(repair.customerName);
  // Support 3rd arg being either a storeAddress or (when called from one-time modal) an explicit URL
  const looksLikeUrl =
    typeof storeAddressOrUrl === 'string' &&
    (/^https?:\/\//i.test(storeAddressOrUrl) || storeAddressOrUrl.startsWith('/reparo/'));
  const storeAddress = looksLikeUrl ? undefined : storeAddressOrUrl;
  const url =
    overrideTrackingUrl ||
    (looksLikeUrl ? storeAddressOrUrl : undefined) ||
    (repair.trackingToken ? buildRepairTrackingUrl(repair.trackingToken) : '');
  const price = repair.finalPrice ?? repair.estimatedPrice;

  if (repair.status === 'pronto') {
    const lines = [
      `Olá, ${firstName}! Ótima notícia!`,
      `Seu *${repair.deviceModel}* (${repair.orderCode}) está *PRONTO para retirada* na *${storeName}*.`,
      ...(price && price > 0 ? [`Valor do serviço: *${formatBRL(price)}*`] : []),
      ...(repair.warrantyDays && repair.warrantyDays > 0
        ? [`Garantia do serviço: *${repair.warrantyDays} dias*`]
        : []),
      ...(storeAddress?.trim() ? [`Endereço: ${storeAddress.trim()}`] : []),
      ...(url
        ? ['', 'Acompanhe todos os detalhes da sua ordem de serviço:', url]
        : ['', 'Apresente o código da OS na retirada.']),
    ];
    return lines.join('\n');
  }

  if (repair.status === 'entregue') {
    return [
      `Olá, ${firstName}! Obrigado por confiar na *${storeName}*.`,
      `O serviço do seu *${repair.deviceModel}* (${repair.orderCode}) foi concluído e entregue.`,
      ...(repair.warrantyDays && repair.warrantyDays > 0
        ? [`Sua garantia é de *${repair.warrantyDays} dias*.`]
        : []),
      ...(url ? ['', 'Resumo do atendimento:', url] : []),
    ].join('\n');
  }

  if (repair.status === 'cancelado') {
    return [
      `Olá, ${firstName}!`,
      `A ordem de serviço do seu *${repair.deviceModel}* (${repair.orderCode}) na *${storeName}* foi *cancelada*.`,
      ...(storeAddress?.trim() ? [`Endereço para dúvidas ou retirada: ${storeAddress.trim()}`] : []),
      ...(url ? ['', 'Detalhes da OS:', url] : []),
    ].join('\n');
  }

  const hasFinalPrice = repair.finalPrice !== undefined && repair.finalPrice > 0;
  const priceLabel = hasFinalPrice ? 'Valor final:' : 'Valor previsto:';

  const lines = [
    `Olá, ${firstName}!`,
    url
      ? `Segue o link para acompanhar o reparo do seu *${repair.deviceModel}* (${repair.orderCode}) na *${storeName}*:`
      : `Atualização do reparo do seu *${repair.deviceModel}* (${repair.orderCode}) na *${storeName}*:`,
    ...(url ? ['', url] : []),
    '',
    `Status atual: *${REPAIR_STATUS_LABELS[repair.status]}*`,
    ...(price && price > 0 ? [`${priceLabel} *${formatBRL(price)}*`] : []),
    '',
    'Você será avisado assim que estiver pronto para retirada.',
  ];
  return lines.join('\n');
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CREATE_DEVICE: 'Aparelho cadastrado',
  UPDATE_DEVICE: 'Aparelho atualizado',
  DELETE_DEVICE: 'Aparelho removido',
  RESERVE_DEVICE: 'Aparelho reservado',
  RELEASE_RESERVATION: 'Reserva cancelada',
  REGISTER_SALE: 'Baixa registrada',
  CREATE_REPAIR: 'OS de reparo criada',
  UPDATE_REPAIR: 'OS de reparo atualizada',
  DELETE_REPAIR: 'OS de reparo removida',
  REVOKE_REPAIR_LINK: 'Link de OS revogado',
  ROTATE_REPAIR_LINK: 'Link de OS renovado/migrado',
  CREATE_USER: 'Usuário criado',
  UPDATE_USER_STATUS: 'Acesso alterado',
  DELETE_USER: 'Usuário removido',
  UPDATE_SETTINGS: 'Configurações atualizadas',
};
