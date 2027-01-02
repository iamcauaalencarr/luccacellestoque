import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Layers,
  List,
  Plus,
  RefreshCw,
  Share2,
  Smartphone,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  type DeviceCondition,
  type DeviceItem,
  SCHEMA_LIMITS,
  type StoreSettings,
} from '../types';
import {
  formatDeviceModelName,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
  parseBRLInput,
} from '../utils/formatters';
import {
  buildQuoteFilename,
  CATALOG_TEMPLATE_IDS,
  CATALOG_TEMPLATES,
  type CatalogPriceLabel,
  type CatalogTemplateId,
  copyQuotePngToClipboard,
  downloadQuotePng,
  ensureQuoteFontsReady,
  getDefaultStoreSubtitle,
  QUOTE_THEMES,
  type PhoneVisualStyle,
  type QuoteCatalogItem,
  type QuoteCommonConfig,
  type QuoteInitialPayload,
  type QuoteMode,
  type QuoteMultiOption,
  type QuoteThemeId,
  renderCatalogQuoteCanvas,
  renderMultiQuoteCanvas,
  renderSingleQuoteCanvas,
  shareQuotePng,
  type ValidityHours,
} from '../utils/quoteImageCanvas';

interface QuoteImageSheetProps {
  open: boolean;
  initialPayload: QuoteInitialPayload | null;
  devices: DeviceItem[];
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const PREFS_STORAGE_KEY = 'luccacell:quote-card-prefs:v1';

interface SavedQuotePrefs {
  themeId: QuoteThemeId;
  storeSubtitle: string;
  footerCta: string;
  validityHours: ValidityHours;
  phoneVisual: PhoneVisualStyle;
  catalogTemplate: CatalogTemplateId;
}

function loadSavedPrefs(settings: StoreSettings): SavedQuotePrefs {
  const defaults: SavedQuotePrefs = {
    themeId: 'royal_blue',
    storeSubtitle: getDefaultStoreSubtitle(settings),
    footerCta: 'Qualquer dúvida, me chama!',
    validityHours: 24,
    phoneVisual: 'illustration',
    catalogTemplate: 'ticket',
  };
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SavedQuotePrefs>;
    return {
      themeId: parsed.themeId && parsed.themeId in QUOTE_THEMES ? parsed.themeId : defaults.themeId,
      storeSubtitle:
        typeof parsed.storeSubtitle === 'string' ? parsed.storeSubtitle : defaults.storeSubtitle,
      footerCta: typeof parsed.footerCta === 'string' ? parsed.footerCta : defaults.footerCta,
      validityHours:
        parsed.validityHours !== undefined &&
        [0, 2, 6, 12, 24, 48].includes(parsed.validityHours)
          ? (parsed.validityHours as ValidityHours)
          : defaults.validityHours,
      phoneVisual:
        parsed.phoneVisual && ['illustration', 'photo', 'none'].includes(parsed.phoneVisual)
          ? parsed.phoneVisual
          : defaults.phoneVisual,
      catalogTemplate:
        parsed.catalogTemplate && CATALOG_TEMPLATE_IDS.includes(parsed.catalogTemplate)
          ? parsed.catalogTemplate
          : defaults.catalogTemplate,
    };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs: SavedQuotePrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

function parsePrice(raw: string): number {
  const n = parseBRLInput(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

function makeOptionSubtitle(device: DeviceItem): string {
  const color =
    getAvailableColorVariants(device)[0]?.color || formatTitleName(device.color || '');
  if (device.condition === 'lacrado') {
    return color ? `${color}, lacrado` : 'Lacrado';
  }
  const parts = ['Seminovo'];
  if (device.batteryHealth) parts.push(`Bat. ${device.batteryHealth}%`);
  if (color) parts.push(color);
  return parts.join(' · ');
}

function deviceToMultiOption(device: DeviceItem, idx: number): QuoteMultiOption {
  return {
    id: `${device.id}-${idx}-${Date.now()}`,
    deviceId: device.id,
    model: formatDeviceModelName(device.model),
    storageGb: device.storageGb,
    subtitle: makeOptionSubtitle(device),
    price: device.price,
    color: getAvailableColorVariants(device)[0]?.color || formatTitleName(device.color || ''),
  };
}

/** Builds catalog rows from available stock (sealed or pre-owned), preserving battery health for seminovos. */
export function buildCatalogItemsFromDevices(
  devices: DeviceItem[],
  condition: DeviceCondition = 'lacrado'
): QuoteCatalogItem[] {
  const filtered = devices
    .filter((d) => d.status === 'disponivel' && d.condition === condition)
    .sort((a, b) => {
      const modelCmp = formatDeviceModelName(a.model).localeCompare(
        formatDeviceModelName(b.model),
        'pt-BR',
        { numeric: true }
      );
      if (modelCmp !== 0) return modelCmp;
      if (a.storageGb !== b.storageGb) return a.storageGb - b.storageGb;
      if (a.price !== b.price) return a.price - b.price;
      return (b.batteryHealth || 0) - (a.batteryHealth || 0);
    });

  if (condition === 'seminovo') {
    return filtered.map((d, idx) => {
      const model = formatDeviceModelName(d.model);
      const color = formatTitleName(d.color || '');
      const batLabel = d.batteryHealth ? `Bat. ${d.batteryHealth}%` : '';
      const details = [color, batLabel].filter(Boolean).join(' · ');
      return {
        id: `cat-sem-${d.id}-${idx}`,
        deviceId: d.id,
        model,
        storageGb: d.storageGb,
        colors: details,
        price: d.price,
        featured: false,
      };
    });
  }

  const merged = new Map<string, { item: QuoteCatalogItem; colorSet: Set<string> }>();

  filtered.forEach((d, idx) => {
    const model = formatDeviceModelName(d.model);
    const priceKey = Math.round(d.price * 100);
    const key = `${model.toLowerCase()}|${d.storageGb}|${priceKey}`;
    const variantColors = getAvailableColorVariants(d)
      .map((v) => formatTitleName(v.color))
      .filter(Boolean);
    const fallbackColor = formatTitleName(d.color || '');
    const rowColors = variantColors.length > 0 ? variantColors : fallbackColor ? [fallbackColor] : [];

    const existing = merged.get(key);
    if (existing) {
      for (const c of rowColors) existing.colorSet.add(c);
      existing.item.colors = Array.from(existing.colorSet).join(', ');
    } else {
      const colorSet = new Set<string>(rowColors);
      merged.set(key, {
        item: {
          id: `cat-${d.id}-${idx}`,
          deviceId: d.id,
          model,
          storageGb: d.storageGb,
          colors: Array.from(colorSet).join(', '),
          price: d.price,
          featured: false,
        },
        colorSet,
      });
    }
  });

  return Array.from(merged.values()).map((entry) => entry.item);
}

function deviceToCatalogItem(device: DeviceItem, idx: number): QuoteCatalogItem {
  const variantColors = getAvailableColorVariants(device)
    .map((v) => formatTitleName(v.color))
    .filter(Boolean);
  const baseColors =
    variantColors.length > 0 ? variantColors.join(', ') : formatTitleName(device.color || '');
  const colors =
    device.condition === 'seminovo' && device.batteryHealth
      ? [baseColors, `Bat. ${device.batteryHealth}%`].filter(Boolean).join(' · ')
      : baseColors;
  return {
    id: `cat-${device.id}-${idx}-${Date.now()}`,
    deviceId: device.id,
    model: formatDeviceModelName(device.model),
    storageGb: device.storageGb,
    colors,
    price: device.price,
    featured: false,
  };
}

const INSTALLMENT_PRESETS: Array<{ label: string; counts: number[] }> = [
  { label: '12x · 10x · 6x', counts: [12, 10, 6] },
  { label: '12x · 6x · 3x', counts: [12, 6, 3] },
  { label: '12x · 10x · 6x · 3x', counts: [12, 10, 6, 3] },
  { label: 'Só 12x', counts: [12] },
  { label: 'Sem parcelas', counts: [] },
];

const THEME_LIST: QuoteThemeId[] = ['royal_blue', 'lucca_gold', 'emerald', 'graphite'];

function TemplateMiniPreview({
  id,
  accent,
  active,
}: {
  id: CatalogTemplateId;
  accent: string;
  active: boolean;
}) {
  const stroke = active ? accent : '#52525B';
  if (id === 'ticket') {
    return (
      <svg viewBox="0 0 40 48" className="w-7 h-8 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="36" height="44" rx="5" fill={accent} fillOpacity={0.28} stroke={stroke} strokeWidth="1.5" />
        <rect x="6" y="13" width="28" height="29" rx="4" fill="#FFFFFF" fillOpacity={0.92} />
        <line x1="9" y1="20" x2="22" y2="20" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        <line x1="25" y1="20" x2="31" y2="20" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="9" y1="27" x2="31" y2="27" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="2 2" />
        <line x1="9" y1="33" x2="21" y2="33" stroke="#1E293B" strokeWidth="2" strokeLinecap="round" />
        <rect x="9" y="37" width="22" height="3" rx="1.5" fill="#0F172A" />
      </svg>
    );
  }
  if (id === 'editorial') {
    return (
      <svg viewBox="0 0 40 48" className="w-7 h-8 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="36" height="44" rx="3" fill="#FAF9F6" stroke={stroke} strokeWidth="1.5" />
        <rect x="2" y="2" width="36" height="4" rx="1" fill={accent} />
        <circle cx="20" cy="11" r="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
        <line x1="12" y1="17" x2="28" y2="17" stroke="#141418" strokeWidth="2" strokeLinecap="round" />
        <line x1="7" y1="23" x2="33" y2="23" stroke="#141418" strokeWidth="1" />
        <line x1="7" y1="28" x2="22" y2="28" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="26" y1="28" x2="33" y2="28" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        <line x1="7" y1="33" x2="33" y2="33" stroke="#CBD5E1" strokeWidth="0.9" />
        <line x1="7" y1="38" x2="22" y2="38" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="7" y="41" width="26" height="3" rx="1" fill="#141418" />
      </svg>
    );
  }
  if (id === 'grid') {
    return (
      <svg viewBox="0 0 40 48" className="w-7 h-8 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="36" height="44" rx="5" fill="#E2E8F0" stroke={stroke} strokeWidth="1.5" />
        <rect x="5" y="5" width="30" height="9" rx="3" fill={accent} />
        <rect x="5" y="17" width="13.5" height="12" rx="3" fill="#FFFFFF" />
        <rect x="21.5" y="17" width="13.5" height="12" rx="3" fill="#FFFFFF" />
        <rect x="5" y="31.5" width="13.5" height="11" rx="3" fill="#FFFFFF" />
        <rect x="21.5" y="31.5" width="13.5" height="11" rx="3" fill="#FFFFFF" />
        <rect x="7.5" y="19.5" width="8.5" height="4.5" rx="1.2" fill="#E2E8F0" />
        <rect x="24" y="19.5" width="8.5" height="4.5" rx="1.2" fill="#E2E8F0" />
        <rect x="7.5" y="25.5" width="6" height="1.8" rx="0.9" fill={accent} />
        <rect x="24" y="25.5" width="6" height="1.8" rx="0.9" fill={accent} />
      </svg>
    );
  }
  if (id === 'compact') {
    return (
      <svg viewBox="0 0 40 48" className="w-7 h-8 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="36" height="44" rx="4" fill="#E2E8F0" stroke={stroke} strokeWidth="1.5" />
        <rect x="5" y="5" width="30" height="7" rx="2.5" fill={accent} />
        <rect x="5" y="14" width="30" height="4" fill="#0F172A" />
        <rect x="5" y="18" width="30" height="4.5" fill="#FFFFFF" />
        <rect x="5" y="22.5" width="30" height="4.5" fill="#F1F5F9" />
        <rect x="5" y="27" width="30" height="4.5" fill="#FFFFFF" />
        <rect x="5" y="31.5" width="30" height="4.5" fill="#F1F5F9" />
        <rect x="5" y="36" width="30" height="4.5" fill="#FFFFFF" />
        <line x1="7" y1="20.2" x2="21" y2="20.2" stroke="#334155" strokeWidth="1.2" />
        <line x1="25" y1="20.2" x2="32" y2="20.2" stroke={accent} strokeWidth="1.5" />
        <rect x="5" y="41.5" width="30" height="2.8" rx="1.2" fill="#0F172A" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 48" className="w-7 h-8 shrink-0" aria-hidden="true">
      <rect x="2" y="2" width="36" height="44" rx="5" fill="#09090B" stroke={stroke} strokeWidth="1.5" />
      <rect x="2" y="2" width="36" height="2.5" rx="1" fill={accent} />
      <line x1="6" y1="11" x2="24" y2="11" stroke="#FAFAFA" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="6" y="14" width="8" height="1.8" rx="0.9" fill={accent} />
      <rect x="6" y="19" width="28" height="6.5" rx="2.5" fill="#18181F" stroke="#2E2E38" strokeWidth="0.9" />
      <rect x="6" y="27.5" width="28" height="6.5" rx="2.5" fill="#18181F" stroke="#2E2E38" strokeWidth="0.9" />
      <rect x="6" y="36" width="28" height="6.5" rx="2.5" fill={accent} fillOpacity={0.2} stroke={accent} strokeWidth="1" />
      <line x1="24" y1="22.2" x2="31" y2="22.2" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
      <line x1="24" y1="30.7" x2="31" y2="30.7" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function QuoteImageSheet({
  open,
  initialPayload,
  devices,
  settings,
  onClose,
  onNotify,
}: QuoteImageSheetProps) {
  const availableDevices = useMemo(
    () => devices.filter((d) => d.status === 'disponivel'),
    [devices]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderSeqRef = useRef(0);
  const wasOpenRef = useRef(false);

  const [mode, setMode] = useState<QuoteMode>('single');
  const [themeId, setThemeId] = useState<QuoteThemeId>('royal_blue');
  const [customerName, setCustomerName] = useState('');
  const [storeSubtitle, setStoreSubtitle] = useState('');
  const [footerCta, setFooterCta] = useState('Qualquer dúvida, me chama!');
  const [validityHours, setValidityHours] = useState<ValidityHours>(24);

  // Single-device mode fields
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('custom');
  const [model, setModel] = useState('iPhone 14');
  const [storageGb, setStorageGb] = useState<number>(128);
  const [condition, setCondition] = useState<DeviceCondition>('seminovo');
  const [batteryHealth, setBatteryHealth] = useState<number | undefined>(92);
  const [color, setColor] = useState('');
  const [priceInput, setPriceInput] = useState('2399');
  const [withTradeIn, setWithTradeIn] = useState(false);
  const [tradeInModel, setTradeInModel] = useState('');
  const [tradeInStorageGb, setTradeInStorageGb] = useState<number>(128);
  const [tradeInValueInput, setTradeInValueInput] = useState('');
  const [downPaymentInput, setDownPaymentInput] = useState('');
  const [cardBrand, setCardBrand] = useState<'visa' | 'elo'>('visa');
  const [applyCardFee, setApplyCardFee] = useState(settings.passCardFeeToCustomer);
  const [installmentCounts, setInstallmentCounts] = useState<number[]>([12, 10, 6]);
  const [phoneVisual, setPhoneVisual] = useState<PhoneVisualStyle>('illustration');

  // Multi-option mode fields
  const [multiOptions, setMultiOptions] = useState<QuoteMultiOption[]>([]);
  const [multiPriceDrafts, setMultiPriceDrafts] = useState<Record<string, string>>({});
  const [multiInstallmentCount, setMultiInstallmentCount] = useState<number>(12);
  const [multiHeadline, setMultiHeadline] = useState('');
  const [addStockDeviceId, setAddStockDeviceId] = useState('');

  // Catalog (Tabela Lacrados / Seminovos) mode fields
  const [catalogTemplate, setCatalogTemplate] = useState<CatalogTemplateId>('ticket');
  const [catalogCondition, setCatalogCondition] = useState<DeviceCondition>('lacrado');
  const [catalogItems, setCatalogItems] = useState<QuoteCatalogItem[]>([]);
  const [catalogPriceDrafts, setCatalogPriceDrafts] = useState<Record<string, string>>({});
  const [catalogInstallmentCount, setCatalogInstallmentCount] = useState<number>(12);
  const [catalogHeadline, setCatalogHeadline] = useState('Tabela de\nLacrados');
  const [catalogWarrantyNote, setCatalogWarrantyNote] = useState('1 ano de garantia · Pronta entrega');
  const [catalogPriceLabel, setCatalogPriceLabel] = useState<CatalogPriceLabel>('à vista');
  const [catalogShowColorDots, setCatalogShowColorDots] = useState(true);
  const [catalogShowDevicePhotos, setCatalogShowDevicePhotos] = useState(true);
  const [catalogFeaturedTitle, setCatalogFeaturedTitle] = useState('Lançamentos');
  const [addCatalogStockId, setAddCatalogStockId] = useState('');

  // Export status
  const [rendering, setRendering] = useState(false);
  const [exporting, setExporting] = useState<'download' | 'share' | 'copy' | null>(null);
  const [copiedImg, setCopiedImg] = useState(false);

  // Initialize state cleanly every time sheet opens
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const prefs = loadSavedPrefs(settings);
    setThemeId(prefs.themeId);
    setStoreSubtitle(prefs.storeSubtitle || getDefaultStoreSubtitle(settings));
    setFooterCta(prefs.footerCta || 'Qualquer dúvida, me chama!');
    setValidityHours(prefs.validityHours);
    setPhoneVisual(prefs.phoneVisual);
    setCatalogTemplate(prefs.catalogTemplate);
    setCopiedImg(false);

    const payload = initialPayload;
    const nextMode: QuoteMode = payload?.mode || 'single';
    setMode(nextMode);
    setCustomerName(payload?.customerName || '');

    // Pre-fill single mode
    const s = payload?.single;
    if (s && s.model) {
      setSelectedDeviceId('custom');
      setModel(formatDeviceModelName(s.model));
      setStorageGb(s.storageGb ?? 128);
      setCondition(s.condition ?? 'lacrado');
      setBatteryHealth(s.batteryHealth);
      setColor(s.color || '');
      setPriceInput(s.price ? String(s.price).replace('.', ',') : '');
      setWithTradeIn(Boolean(s.withTradeIn));
      setTradeInModel(s.tradeInModel || '');
      setTradeInStorageGb(s.tradeInStorageGb ?? 128);
      setTradeInValueInput(s.tradeInValue ? String(s.tradeInValue).replace('.', ',') : '');
      setDownPaymentInput(s.downPayment ? String(s.downPayment).replace('.', ',') : '');
      setCardBrand(s.cardBrand || 'visa');
      setApplyCardFee(
        s.applyCardFee !== undefined ? s.applyCardFee : settings.passCardFeeToCustomer
      );
      setInstallmentCounts(s.installmentCounts || [12, 10, 6]);
    } else if (availableDevices.length > 0) {
      const first = availableDevices[0];
      setSelectedDeviceId(first.id);
      setModel(formatDeviceModelName(first.model));
      setStorageGb(first.storageGb);
      setCondition(first.condition);
      setBatteryHealth(first.condition === 'seminovo' ? first.batteryHealth : undefined);
      setColor(getAvailableColorVariants(first)[0]?.color || formatTitleName(first.color));
      setPriceInput(String(first.price).replace('.', ','));
      setWithTradeIn(false);
      setTradeInModel('');
      setTradeInStorageGb(128);
      setTradeInValueInput('');
      setDownPaymentInput('');
      setCardBrand('visa');
      setApplyCardFee(settings.passCardFeeToCustomer);
      setInstallmentCounts([12, 10, 6]);
    } else {
      setSelectedDeviceId('custom');
      setModel('iPhone 14');
      setStorageGb(128);
      setCondition('seminovo');
      setBatteryHealth(92);
      setColor('');
      setPriceInput('2399');
      setWithTradeIn(false);
      setTradeInModel('');
      setTradeInStorageGb(128);
      setTradeInValueInput('');
      setDownPaymentInput('');
      setCardBrand('visa');
      setApplyCardFee(settings.passCardFeeToCustomer);
      setInstallmentCounts([12, 10, 6]);
    }

    // Pre-fill multi mode
    let nextMulti: QuoteMultiOption[];
    if (payload?.multiOptions && payload.multiOptions.length > 0) {
      nextMulti = payload.multiOptions.slice(0, 6);
    } else if (availableDevices.length > 0) {
      nextMulti = availableDevices.slice(0, 3).map((d, i) => deviceToMultiOption(d, i));
    } else {
      nextMulti = [
        {
          id: `custom-${Date.now()}-1`,
          model: 'iPhone 15 Pro Max',
          storageGb: 256,
          subtitle: 'Lacrado',
          price: 6999,
        },
        {
          id: `custom-${Date.now()}-2`,
          model: 'iPhone 14 Pro',
          storageGb: 128,
          subtitle: 'Seminovo · Bat. 91%',
          price: 4499,
        },
      ];
    }
    setMultiOptions(nextMulti);
    const nextDrafts: Record<string, string> = {};
    for (const opt of nextMulti) {
      nextDrafts[opt.id] = opt.price > 0 ? String(opt.price).replace('.', ',') : '';
    }
    setMultiPriceDrafts(nextDrafts);
    setMultiInstallmentCount(12);
    setMultiHeadline('');
    setAddStockDeviceId(availableDevices[0]?.id || '');

    // Pre-fill catalog (Tabela Lacrados / Seminovos) mode
    const nextCatCondition: DeviceCondition = payload?.catalogCondition || 'lacrado';
    setCatalogCondition(nextCatCondition);
    let nextCatalog: QuoteCatalogItem[];
    if (payload?.catalogItems && payload.catalogItems.length > 0) {
      nextCatalog = payload.catalogItems;
    } else {
      const fromStock = buildCatalogItemsFromDevices(availableDevices, nextCatCondition);
      nextCatalog =
        fromStock.length > 0
          ? fromStock
          : nextCatCondition === 'seminovo'
            ? [
                {
                  id: `cat-sem-sample-${Date.now()}-1`,
                  model: 'iPhone 13',
                  storageGb: 128,
                  colors: 'Preto · Bat. 91%',
                  price: 2590,
                },
                {
                  id: `cat-sem-sample-${Date.now()}-2`,
                  model: 'iPhone 14',
                  storageGb: 128,
                  colors: 'Estelar · Bat. 93%',
                  price: 3190,
                },
                {
                  id: `cat-sem-sample-${Date.now()}-3`,
                  model: 'iPhone 15 Pro',
                  storageGb: 256,
                  colors: 'Titânio Natural · Bat. 96%',
                  price: 4990,
                  featured: true,
                },
              ]
            : [
                {
                  id: `cat-sample-${Date.now()}-1`,
                  model: 'iPhone 13',
                  storageGb: 128,
                  colors: 'Preto, Branco',
                  price: 3500,
                },
                {
                  id: `cat-sample-${Date.now()}-2`,
                  model: 'iPhone 15',
                  storageGb: 128,
                  colors: 'Preto, Azul, Rosa',
                  price: 4390,
                },
                {
                  id: `cat-sample-${Date.now()}-3`,
                  model: 'iPhone 16 Pro',
                  storageGb: 128,
                  colors: 'Titânio Natural, Preto, Deserto',
                  price: 6290,
                },
                {
                  id: `cat-sample-${Date.now()}-4`,
                  model: 'iPhone 17 Pro Max',
                  storageGb: 256,
                  colors: 'Azul, Preto, Prata',
                  price: 8490,
                  featured: true,
                },
              ];
    }
    setCatalogItems(nextCatalog);
    const nextCatDrafts: Record<string, string> = {};
    for (const item of nextCatalog) {
      nextCatDrafts[item.id] = item.price > 0 ? String(item.price).replace('.', ',') : '';
    }
    setCatalogPriceDrafts(nextCatDrafts);
    setCatalogInstallmentCount(12);
    const defaultCatHeadline =
      nextCatCondition === 'seminovo' ? 'Tabela de\nSeminovos' : 'Tabela de\nLacrados';
    const defaultCatWarranty =
      nextCatCondition === 'seminovo'
        ? `Garantia de ${settings.warrantyDaysSeminovo || 90} dias · Aparelhos revisados`
        : '1 ano de garantia · Pronta entrega';
    setCatalogHeadline(payload?.catalogHeadline || defaultCatHeadline);
    setCatalogWarrantyNote(payload?.catalogWarrantyNote || defaultCatWarranty);
    setCatalogPriceLabel('à vista');
    setCatalogShowColorDots(true);
    setCatalogShowDevicePhotos(true);
    setCatalogFeaturedTitle(nextCatCondition === 'seminovo' ? 'Destaques' : 'Lançamentos');
    const firstMatching = availableDevices.find((d) => d.condition === nextCatCondition);
    setAddCatalogStockId(firstMatching?.id || availableDevices[0]?.id || '');
  }, [open, initialPayload, availableDevices, settings]);

  // Persist visual prefs when user customizes theme / city / footer / validity / visual / template
  useEffect(() => {
    if (!open || !wasOpenRef.current) return;
    savePrefs({
      themeId,
      storeSubtitle,
      footerCta,
      validityHours,
      phoneVisual,
      catalogTemplate,
    });
  }, [open, themeId, storeSubtitle, footerCta, validityHours, phoneVisual, catalogTemplate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const commonConfig = useMemo<QuoteCommonConfig>(
    () => ({
      storeName: settings.storeName || 'Lucca Cell',
      storeSubtitle,
      customerName,
      footerCta,
      validityHours,
      themeId,
      installmentRates: settings.installmentRates,
      cardFeeCalculationMode: settings.cardFeeCalculationMode || 'infinitepay_repasse',
    }),
    [
      settings.storeName,
      settings.installmentRates,
      settings.cardFeeCalculationMode,
      storeSubtitle,
      customerName,
      footerCta,
      validityHours,
      themeId,
    ]
  );

  const singleData = useMemo(
    () => ({
      model,
      storageGb,
      condition,
      batteryHealth,
      color,
      price: parsePrice(priceInput),
      withTradeIn,
      tradeInModel,
      tradeInStorageGb,
      tradeInValue: parsePrice(tradeInValueInput),
      downPayment: parsePrice(downPaymentInput),
      cardBrand,
      applyCardFee,
      installmentCounts,
      phoneVisual,
    }),
    [
      model,
      storageGb,
      condition,
      batteryHealth,
      color,
      priceInput,
      withTradeIn,
      tradeInModel,
      tradeInStorageGb,
      tradeInValueInput,
      downPaymentInput,
      cardBrand,
      applyCardFee,
      installmentCounts,
      phoneVisual,
    ]
  );

  const multiData = useMemo(
    () => ({
      options: multiOptions,
      installmentCount: multiInstallmentCount,
      cardBrand,
      applyCardFee,
      customHeadline: multiHeadline,
    }),
    [multiOptions, multiInstallmentCount, cardBrand, applyCardFee, multiHeadline]
  );

  const catalogData = useMemo(
    () => ({
      templateId: catalogTemplate,
      items: catalogItems,
      catalogCondition,
      installmentCount: catalogInstallmentCount,
      cardBrand,
      applyCardFee,
      customHeadline: catalogHeadline,
      warrantyNote: catalogWarrantyNote,
      priceLabel: catalogPriceLabel,
      showColorDots: catalogShowColorDots,
      showDevicePhotos: catalogShowDevicePhotos,
      featuredSectionTitle: catalogFeaturedTitle,
    }),
    [
      catalogTemplate,
      catalogItems,
      catalogCondition,
      catalogInstallmentCount,
      cardBrand,
      applyCardFee,
      catalogHeadline,
      catalogWarrantyNote,
      catalogPriceLabel,
      catalogShowColorDots,
      catalogShowDevicePhotos,
      catalogFeaturedTitle,
    ]
  );

  // Re-render live preview canvas whenever any config changes
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    const seq = ++renderSeqRef.current;
    setRendering(true);

    const timer = window.setTimeout(async () => {
      try {
        await ensureQuoteFontsReady();
        if (seq !== renderSeqRef.current || !canvasRef.current) return;
        if (mode === 'single') {
          await renderSingleQuoteCanvas(canvasRef.current, commonConfig, singleData);
        } else if (mode === 'multi') {
          await renderMultiQuoteCanvas(canvasRef.current, commonConfig, multiData);
        } else {
          await renderCatalogQuoteCanvas(canvasRef.current, commonConfig, catalogData);
        }
      } finally {
        if (seq === renderSeqRef.current) {
          setRendering(false);
        }
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [open, mode, commonConfig, singleData, multiData, catalogData]);

  if (!open) return null;

  const handleSelectSingleStock = (id: string) => {
    setSelectedDeviceId(id);
    if (id === 'custom') return;
    const found = availableDevices.find((d) => d.id === id);
    if (!found) return;
    setModel(formatDeviceModelName(found.model));
    setStorageGb(found.storageGb);
    setCondition(found.condition);
    setBatteryHealth(found.condition === 'seminovo' ? found.batteryHealth : undefined);
    setColor(getAvailableColorVariants(found)[0]?.color || formatTitleName(found.color));
    setPriceInput(String(found.price).replace('.', ','));
  };

  const handleAddOptionFromStock = () => {
    if (multiOptions.length >= 6) {
      onNotify('info', 'O limite máximo é de 6 opções por imagem.');
      return;
    }
    const found = availableDevices.find((d) => d.id === addStockDeviceId);
    if (!found) return;
    const created = deviceToMultiOption(found, multiOptions.length);
    setMultiOptions((prev) => [...prev, created]);
    setMultiPriceDrafts((prev) => ({
      ...prev,
      [created.id]: created.price > 0 ? String(created.price).replace('.', ',') : '',
    }));
  };

  const handleAddCustomOption = () => {
    if (multiOptions.length >= 6) {
      onNotify('info', 'O limite máximo é de 6 opções por imagem.');
      return;
    }
    const created: QuoteMultiOption = {
      id: `custom-${Date.now()}-${multiOptions.length}`,
      model: 'iPhone 15',
      storageGb: 128,
      subtitle: 'Lacrado',
      price: 4999,
    };
    setMultiOptions((prev) => [...prev, created]);
    setMultiPriceDrafts((prev) => ({ ...prev, [created.id]: '4999' }));
  };

  const updateMultiOption = (id: string, patch: Partial<QuoteMultiOption>) => {
    setMultiOptions((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const removeMultiOption = (id: string) => {
    setMultiOptions((prev) => prev.filter((o) => o.id !== id));
    setMultiPriceDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const moveMultiOption = (index: number, direction: -1 | 1) => {
    setMultiOptions((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const handleReloadCatalogFromStock = (targetCondition: DeviceCondition) => {
    const next = buildCatalogItemsFromDevices(availableDevices, targetCondition);
    const condPlural = targetCondition === 'seminovo' ? 'seminovos' : 'lacrados';
    if (next.length === 0) {
      onNotify(
        'info',
        `Nenhum aparelho ${targetCondition === 'seminovo' ? 'seminovo' : 'lacrado'} disponível no estoque no momento.`
      );
      return;
    }
    setCatalogCondition(targetCondition);
    setCatalogHeadline(
      targetCondition === 'seminovo' ? 'Tabela de\nSeminovos' : 'Tabela de\nLacrados'
    );
    setCatalogWarrantyNote(
      targetCondition === 'seminovo'
        ? `Garantia de ${settings.warrantyDaysSeminovo || 90} dias · Aparelhos revisados`
        : '1 ano de garantia · Pronta entrega'
    );
    setCatalogFeaturedTitle(targetCondition === 'seminovo' ? 'Destaques' : 'Lançamentos');
    setCatalogItems(next);
    const nextDrafts: Record<string, string> = {};
    for (const item of next) {
      nextDrafts[item.id] = item.price > 0 ? String(item.price).replace('.', ',') : '';
    }
    setCatalogPriceDrafts(nextDrafts);
    onNotify('success', `${next.length} ${condPlural} carregados do estoque!`);
  };

  const handleAddCatalogFromStock = () => {
    const found = availableDevices.find((d) => d.id === addCatalogStockId);
    if (!found) return;
    const created = deviceToCatalogItem(found, catalogItems.length);
    setCatalogItems((prev) => [...prev, created]);
    setCatalogPriceDrafts((prev) => ({
      ...prev,
      [created.id]: created.price > 0 ? String(created.price).replace('.', ',') : '',
    }));
  };

  const handleAddCustomCatalogItem = () => {
    const created: QuoteCatalogItem = {
      id: `cat-custom-${Date.now()}-${catalogItems.length}`,
      model: 'iPhone 16',
      storageGb: 128,
      colors: 'Preto, Branco, Azul',
      price: 5290,
      featured: false,
    };
    setCatalogItems((prev) => [...prev, created]);
    setCatalogPriceDrafts((prev) => ({ ...prev, [created.id]: '5290' }));
  };

  const updateCatalogItem = (id: string, patch: Partial<QuoteCatalogItem>) => {
    setCatalogItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeCatalogItem = (id: string) => {
    setCatalogItems((prev) => prev.filter((item) => item.id !== id));
    setCatalogPriceDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const moveCatalogItem = (index: number, direction: -1 | 1) => {
    setCatalogItems((prev) => {
      const nextIndex = index + direction;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const filename = buildQuoteFilename(
    mode,
    customerName,
    mode === 'single' ? model : undefined,
    catalogCondition,
    catalogTemplate
  );

  const ensureValidCanvas = (): HTMLCanvasElement | null => {
    if (mode === 'single' && parsePrice(priceInput) <= 0) {
      onNotify('error', 'Informe um valor válido para o aparelho.');
      return null;
    }
    if (mode === 'multi' && !multiOptions.some((o) => o.model.trim() && o.price > 0)) {
      onNotify('error', 'Adicione pelo menos 1 aparelho com valor para gerar a imagem.');
      return null;
    }
    if (mode === 'catalog' && !catalogItems.some((i) => i.model.trim() && i.price > 0)) {
      onNotify('error', 'Adicione pelo menos 1 modelo com valor para gerar a tabela.');
      return null;
    }
    return canvasRef.current;
  };

  const handleDownload = async () => {
    const canvas = ensureValidCanvas();
    if (!canvas) return;
    setExporting('download');
    try {
      await downloadQuotePng(canvas, filename);
      onNotify('success', 'Imagem PNG baixada com sucesso!');
    } catch {
      onNotify('error', 'Não foi possível exportar a imagem. Tente usar "Celular ilustrado".');
    } finally {
      setExporting(null);
    }
  };

  const handleShare = async () => {
    const canvas = ensureValidCanvas();
    if (!canvas) return;
    setExporting('share');
    try {
      const shareTitle =
        mode === 'catalog'
          ? `Tabela de ${catalogCondition === 'seminovo' ? 'Seminovos' : 'Lacrados'} · ${settings.storeName || 'Lucca Cell'}`
          : `Orçamento · ${settings.storeName || 'Lucca Cell'}`;
      const result = await shareQuotePng(canvas, filename, shareTitle);
      if (result === 'shared') {
        onNotify('success', 'Imagem pronta para enviar no WhatsApp!');
      } else if (result === 'downloaded') {
        onNotify('success', 'Imagem baixada! Anexe direto no WhatsApp do cliente.');
      }
    } catch {
      onNotify('error', 'Não foi possível compartilhar a imagem. Tente baixar o PNG.');
    } finally {
      setExporting(null);
    }
  };

  const handleCopyImage = async () => {
    const canvas = ensureValidCanvas();
    if (!canvas) return;
    setExporting('copy');
    try {
      const ok = await copyQuotePngToClipboard(canvas);
      if (ok) {
        setCopiedImg(true);
        onNotify('success', 'Imagem copiada! Cole (Ctrl+V) direto na conversa do cliente.');
        window.setTimeout(() => setCopiedImg(false), 2200);
      } else {
        await downloadQuotePng(canvas, filename);
        onNotify('info', 'Seu navegador não permite copiar imagem; baixamos o PNG para você.');
      }
    } catch {
      onNotify('error', 'Não foi possível copiar a imagem. Use "Baixar PNG".');
    } finally {
      setExporting(null);
    }
  };

  const toggleInstallmentCount = (count: number) => {
    setInstallmentCounts((prev) => {
      if (prev.includes(count)) {
        return prev.filter((c) => c !== count);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), count].sort((a, b) => b - a);
      }
      return [...prev, count].sort((a, b) => b - a);
    });
  };

  const isBusy = exporting !== null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-end lg:items-center justify-center p-0 lg:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-image-title"
    >
      <div className="w-full lg:max-w-5xl bg-[#121216] border-t lg:border border-[#26262E] rounded-t-3xl lg:rounded-2xl max-h-[94dvh] lg:h-[88dvh] flex flex-col overflow-hidden">
        <div className="lg:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ImageIcon className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <h2 id="quote-image-title" className="font-display text-base sm:text-lg font-bold text-white truncate">
                Exportar Orçamento em Imagem
              </h2>
              <p className="text-[11px] text-zinc-400 truncate">
                Card em alta resolução pronto para enviar no WhatsApp do cliente
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar gerador de imagem"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode & Body Split */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          {/* Left: Live Preview Canvas */}
          <div
            className={`lg:w-[44%] lg:border-r border-b lg:border-b-0 border-[#26262E] p-4 sm:p-5 flex flex-col items-center justify-start lg:justify-center shrink-0 lg:overflow-y-auto transition-colors ${
              mode === 'catalog' && catalogTemplate === 'dark_premium' ? 'bg-[#18181F]' : 'bg-[#09090B]'
            }`}
          >
            <div className="relative w-full max-w-[300px] sm:max-w-[340px] lg:max-w-[360px] mx-auto">
              <canvas
                ref={canvasRef}
                className={`w-full h-auto block rounded-2xl shadow-2xl border ${
                  mode === 'catalog' && catalogTemplate === 'dark_premium'
                    ? 'border-white/25'
                    : 'border-white/10'
                }`}
                aria-label="Prévia do card de orçamento em imagem"
              />
              {rendering && (
                <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-black/75 text-[11px] font-medium text-zinc-200 backdrop-blur-sm">
                  Atualizando...
                </div>
              )}
            </div>
            <p className="text-[11px] text-zinc-500 mt-3 text-center">
              Prévia fiel ao PNG exportado (1080px de largura)
            </p>
          </div>

          {/* Right: Controls */}
          <div className="flex-1 min-h-0 lg:overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
            {/* Mode Switch */}
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#09090B] border border-[#26262E] rounded-xl">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  mode === 'single' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">1 Aparelho</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('multi')}
                className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  mode === 'multi' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Opções ({multiOptions.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('catalog')}
                className={`min-h-[42px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  mode === 'catalog' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <List className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Tabela ({catalogItems.length})</span>
              </button>
            </div>

            {/* Theme Swatches */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-zinc-400">Cor do Card</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {THEME_LIST.map((id) => {
                  const t = QUOTE_THEMES[id];
                  const active = themeId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeId(id)}
                      className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#1A1A20] border-[#D4AF37] text-white'
                          : 'bg-[#09090B] border-[#26262E] text-zinc-300 hover:border-zinc-600'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: t.swatch }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Common Header / Customer / Footer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[#202028]">
              {mode !== 'catalog' && (
                <div className="space-y-1">
                  <label htmlFor="qi-customer" className="block text-[11px] text-zinc-400">
                    Nome do Cliente (opcional)
                  </label>
                  <input
                    id="qi-customer"
                    type="text"
                    autoCapitalize="words"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    onBlur={() => setCustomerName((v) => formatTitleName(v))}
                    placeholder="Ex: Paulo"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="qi-subtitle" className="block text-[11px] text-zinc-400">
                  Cidade ou Subtítulo da Loja
                </label>
                <input
                  id="qi-subtitle"
                  type="text"
                  value={storeSubtitle}
                  onChange={(e) => setStoreSubtitle(e.target.value)}
                  placeholder="Ex: Betim, MG"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="qi-footer" className="block text-[11px] text-zinc-400">
                  Frase do Rodapé
                </label>
                <input
                  id="qi-footer"
                  type="text"
                  value={footerCta}
                  onChange={(e) => setFooterCta(e.target.value)}
                  placeholder="Qualquer dúvida, me chama!"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="qi-validity" className="block text-[11px] text-zinc-400">
                  Validade do Orçamento
                </label>
                <select
                  id="qi-validity"
                  value={validityHours}
                  onChange={(e) => setValidityHours(Number(e.target.value) as ValidityHours)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm focus:outline-none focus:border-[#D4AF37]"
                >
                  <option value={2}>2 horas</option>
                  <option value={6}>6 horas</option>
                  <option value={12}>12 horas</option>
                  <option value={24}>24 horas</option>
                  <option value={48}>48 horas</option>
                  <option value={0}>Sem validade</option>
                </select>
              </div>
            </div>

            {/* MODE 1: Single Device / Trade-in */}
            {mode === 'single' ? (
              <div className="space-y-4 pt-2 border-t border-[#202028]">
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor="qi-device-pick" className="block text-[11px] text-zinc-400">
                      Selecionar do Estoque ou Personalizado
                    </label>
                    <select
                      id="qi-device-pick"
                      value={selectedDeviceId}
                      onChange={(e) => handleSelectSingleStock(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                    >
                      <option value="custom">Personalizado (editar manualmente)</option>
                      {availableDevices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {formatDeviceModelName(d.model)} · {formatStorage(d.storageGb)} ·{' '}
                          {d.condition === 'lacrado' ? 'Lacrado' : `Seminovo (${d.batteryHealth}%)`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="col-span-2 space-y-1">
                      <label htmlFor="qi-model" className="block text-[11px] text-zinc-400">
                        Modelo
                      </label>
                      <input
                        id="qi-model"
                        type="text"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        onBlur={() => setModel((v) => formatDeviceModelName(v))}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qi-gb" className="block text-[11px] text-zinc-400">
                        Memória
                      </label>
                      <select
                        id="qi-gb"
                        value={storageGb}
                        onChange={(e) => setStorageGb(Number(e.target.value))}
                        className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                      >
                        {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                          <option key={gb} value={gb}>
                            {formatStorage(gb)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="qi-price" className="block text-[11px] text-zinc-400">
                        Valor (R$)
                      </label>
                      <input
                        id="qi-price"
                        type="text"
                        inputMode="decimal"
                        value={priceInput}
                        onChange={(e) => setPriceInput(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm font-mono-tabular font-semibold focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-[#09090B] border border-[#26262E] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setCondition('lacrado')}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                          condition === 'lacrado'
                            ? 'bg-[#D4AF37] text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Lacrado
                      </button>
                      <button
                        type="button"
                        onClick={() => setCondition('seminovo')}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                          condition === 'seminovo'
                            ? 'bg-[#D4AF37] text-black'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        Seminovo
                      </button>
                    </div>

                    <div className="sm:col-span-2 grid grid-cols-3 gap-1 p-1 bg-[#09090B] border border-[#26262E] rounded-xl">
                      {(
                        [
                          { id: 'illustration', label: 'Ilustrado' },
                          { id: 'photo', label: 'Foto real' },
                          { id: 'none', label: 'Sem foto' },
                        ] as const
                      ).map((vis) => (
                        <button
                          key={vis.id}
                          type="button"
                          onClick={() => setPhoneVisual(vis.id)}
                          className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                            phoneVisual === vis.id
                              ? 'bg-[#1F1F27] text-white border border-[#3A3A46]'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {vis.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Trade-in Section */}
                <div className="space-y-2.5 pt-2 border-t border-[#202028]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setWithTradeIn((v) => !v)}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        withTradeIn
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                          : 'bg-[#09090B] border-[#26262E] text-zinc-200 hover:border-zinc-500'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
                      <span>{withTradeIn ? 'Com Aparelho na Troca' : 'Adicionar Troca'}</span>
                    </button>

                    <div className="w-40">
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label="Entrada em Pix ou dinheiro"
                        value={downPaymentInput}
                        onChange={(e) => setDownPaymentInput(e.target.value)}
                        placeholder="Entrada (R$)"
                        className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs font-mono-tabular placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  </div>

                  {withTradeIn && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={tradeInModel}
                        onChange={(e) => setTradeInModel(e.target.value)}
                        onBlur={() => setTradeInModel((v) => formatDeviceModelName(v))}
                        placeholder="Aparelho (ex: iPhone 11)"
                        className="min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                      />
                      <select
                        aria-label="Armazenamento do aparelho na troca"
                        value={tradeInStorageGb}
                        onChange={(e) => setTradeInStorageGb(Number(e.target.value))}
                        className="min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                      >
                        {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                          <option key={gb} value={gb}>
                            {formatStorage(gb)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={tradeInValueInput}
                        onChange={(e) => setTradeInValueInput(e.target.value)}
                        placeholder="Valor troca (R$)"
                        className="min-h-[42px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-emerald-400 font-mono-tabular font-semibold text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                  )}
                </div>

                {/* Installments Config */}
                <div className="space-y-2.5 pt-2 border-t border-[#202028]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Parcelas no Card (máx. 4 linhas)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setCardBrand((b) => (b === 'visa' ? 'elo' : 'visa'))}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-xs font-semibold text-zinc-200 hover:border-zinc-500"
                      >
                        {cardBrand === 'visa' ? 'Visa / Master' : 'Elo'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setApplyCardFee((v) => !v)}
                        className={`min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                          applyCardFee
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37]'
                            : 'bg-[#09090B] border-[#26262E] text-zinc-400'
                        }`}
                      >
                        {applyCardFee ? 'Com taxa' : 'Sem juros'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {INSTALLMENT_PRESETS.map((preset) => {
                      const active =
                        preset.counts.length === installmentCounts.length &&
                        preset.counts.every((v, i) => v === installmentCounts[i]);
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setInstallmentCounts([...preset.counts])}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                              : 'bg-[#09090B] border-[#26262E] text-zinc-300 hover:border-zinc-500'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {[12, 10, 8, 6, 4, 3, 2].map((n) => {
                      const active = installmentCounts.includes(n);
                      return (
                        <button
                          key={n}
                          type="button"
                          onClick={() => toggleInstallmentCount(n)}
                          className={`min-h-[32px] min-w-[44px] px-2 rounded-lg border text-xs font-mono-tabular font-semibold transition-colors ${
                            active
                              ? 'bg-white text-black border-white'
                              : 'bg-[#09090B] border-[#26262E] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {n}x
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : mode === 'multi' ? (
              /* MODE 2: Multi-Option Comparison Card */
              <div className="space-y-3.5 pt-2 border-t border-[#202028]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="qi-headline" className="block text-[11px] text-zinc-400">
                      Título (opcional — padrão automático)
                    </label>
                    <input
                      id="qi-headline"
                      type="text"
                      value={multiHeadline}
                      onChange={(e) => setMultiHeadline(e.target.value)}
                      placeholder="Ex: Separei 3 opções para você"
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 items-end">
                    <div className="space-y-1">
                      <label htmlFor="qi-multi-inst" className="block text-[11px] text-zinc-400">
                        Parcela
                      </label>
                      <select
                        id="qi-multi-inst"
                        value={multiInstallmentCount}
                        onChange={(e) => setMultiInstallmentCount(Number(e.target.value))}
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs font-semibold focus:outline-none focus:border-[#D4AF37]"
                      >
                        <option value={12}>12x</option>
                        <option value={10}>10x</option>
                        <option value={6}>6x</option>
                        <option value={3}>3x</option>
                        <option value={0}>Ocultar</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCardBrand((b) => (b === 'visa' ? 'elo' : 'visa'))}
                      className="min-h-[40px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-xs font-semibold text-zinc-200 hover:border-zinc-500 whitespace-nowrap"
                    >
                      {cardBrand === 'visa' ? 'Visa / MC' : 'Elo'}
                    </button>
                  </div>
                </div>

                {/* Add option bar */}
                <div className="flex flex-col sm:flex-row gap-2">
                  {availableDevices.length > 0 && (
                    <div className="flex-1 flex gap-1.5">
                      <select
                        aria-label="Adicionar aparelho do estoque"
                        value={addStockDeviceId}
                        onChange={(e) => setAddStockDeviceId(e.target.value)}
                        className="flex-1 min-w-0 min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs focus:outline-none focus:border-[#D4AF37]"
                      >
                        {availableDevices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {formatDeviceModelName(d.model)} {formatStorage(d.storageGb)} ·{' '}
                            {d.condition === 'lacrado' ? 'Lacrado' : 'Seminovo'}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddOptionFromStock}
                        disabled={multiOptions.length >= 6}
                        className="min-h-[40px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-[#D4AF37] text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Estoque</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddCustomOption}
                    disabled={multiOptions.length >= 6}
                    className="min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] hover:border-zinc-500 text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Avulso</span>
                  </button>
                </div>

                {/* Options list */}
                <div className="divide-y divide-[#202028] border-t border-b border-[#202028]">
                  {multiOptions.map((opt, idx) => (
                    <div key={opt.id} className="py-2.5 space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono-tabular text-zinc-500 w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={opt.model}
                          onChange={(e) => updateMultiOption(opt.id, { model: e.target.value })}
                          placeholder="Modelo"
                          className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white text-xs font-semibold focus:outline-none focus:border-[#D4AF37]"
                        />
                        <select
                          aria-label="Memória da opção"
                          value={opt.storageGb}
                          onChange={(e) =>
                            updateMultiOption(opt.id, { storageGb: Number(e.target.value) })
                          }
                          className="w-20 min-h-[38px] px-1.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white text-xs font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                        >
                          {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                            <option key={gb} value={gb}>
                              {formatStorage(gb)}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => moveMultiOption(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Mover opção para cima"
                            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveMultiOption(idx, 1)}
                            disabled={idx === multiOptions.length - 1}
                            aria-label="Mover opção para baixo"
                            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMultiOption(opt.id)}
                            aria-label="Remover opção"
                            className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pl-7">
                        <input
                          type="text"
                          value={opt.subtitle}
                          onChange={(e) => updateMultiOption(opt.id, { subtitle: e.target.value })}
                          placeholder="Ex: Lacrado ou Laranja, lacrado"
                          className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-zinc-200 text-xs focus:outline-none focus:border-[#D4AF37]"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            multiPriceDrafts[opt.id] !== undefined
                              ? multiPriceDrafts[opt.id]
                              : opt.price > 0
                                ? String(opt.price).replace('.', ',')
                                : ''
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            setMultiPriceDrafts((prev) => ({ ...prev, [opt.id]: raw }));
                            updateMultiOption(opt.id, { price: parsePrice(raw) });
                          }}
                          placeholder="R$"
                          className="w-28 min-h-[36px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white font-mono-tabular font-semibold text-xs focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* MODE 3: Tabela de Lacrados / Seminovos (Full Catalog Image) */
              <div className="space-y-3.5 pt-2 border-t border-[#202028]">
                {/* 5 Visual Table Templates Picker */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Modelo da Tabela (5 estilos)
                    </span>
                    <span className="text-[11px] text-zinc-500 truncate">
                      {CATALOG_TEMPLATES.find((t) => t.id === catalogTemplate)?.description}
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Modelo visual da tabela"
                    className="grid grid-cols-5 gap-1.5"
                  >
                    {CATALOG_TEMPLATES.map((tpl) => {
                      const active = catalogTemplate === tpl.id;
                      const activeSwatch = QUOTE_THEMES[themeId].swatch;
                      const previewAccent =
                        tpl.id === 'dark_premium'
                          ? QUOTE_THEMES[themeId].darkAccent
                          : activeSwatch;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setCatalogTemplate(tpl.id)}
                          title={tpl.description}
                          className={`min-h-[68px] px-1 py-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-[#1A1A20] border-[#D4AF37] text-white'
                              : 'bg-[#09090B] border-[#26262E] text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          <TemplateMiniPreview id={tpl.id} accent={previewAccent} active={active} />
                          <span className="text-[10px] sm:text-[11px] font-semibold leading-none whitespace-nowrap">
                            {tpl.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label htmlFor="qi-cat-headline" className="block text-[11px] text-zinc-400">
                      Título da Tabela
                    </label>
                    <input
                      id="qi-cat-headline"
                      type="text"
                      value={catalogHeadline}
                      onChange={(e) => setCatalogHeadline(e.target.value)}
                      placeholder={
                        catalogCondition === 'seminovo' ? 'Tabela de Seminovos' : 'Tabela de Lacrados'
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="qi-cat-warranty" className="block text-[11px] text-zinc-400">
                      Linha de Garantia / Subtítulo
                    </label>
                    <input
                      id="qi-cat-warranty"
                      type="text"
                      value={catalogWarrantyNote}
                      onChange={(e) => setCatalogWarrantyNote(e.target.value)}
                      placeholder={
                        catalogCondition === 'seminovo'
                          ? 'Garantia de 90 dias · Aparelhos revisados'
                          : '1 ano de garantia · Pronta entrega'
                      }
                      className="w-full min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-sm placeholder:text-zinc-600 focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                {/* Pricing / Installment / Visual toggles */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <select
                    aria-label="Parcela exibida na tabela"
                    value={catalogInstallmentCount}
                    onChange={(e) => setCatalogInstallmentCount(Number(e.target.value))}
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs font-semibold focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value={12}>12x cartão</option>
                    <option value={10}>10x cartão</option>
                    <option value={6}>6x cartão</option>
                    <option value={3}>3x cartão</option>
                    <option value={0}>Sem parcela</option>
                  </select>

                  <select
                    aria-label="Texto ao lado do valor à vista"
                    value={catalogPriceLabel}
                    onChange={(e) => setCatalogPriceLabel(e.target.value as CatalogPriceLabel)}
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs font-semibold focus:outline-none focus:border-[#D4AF37]"
                  >
                    <option value="à vista">à vista</option>
                    <option value="no Pix">no Pix</option>
                    <option value="Pix / à vista">Pix / à vista</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setCardBrand((b) => (b === 'visa' ? 'elo' : 'visa'))}
                    className="min-h-[38px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-xs font-semibold text-zinc-200 hover:border-zinc-500 whitespace-nowrap"
                  >
                    {cardBrand === 'visa' ? 'Visa / MC' : 'Elo'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setApplyCardFee((v) => !v)}
                    className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      applyCardFee
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37]'
                        : 'bg-[#09090B] border-[#26262E] text-zinc-400'
                    }`}
                  >
                    {applyCardFee ? 'Com taxa' : 'Sem juros'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCatalogShowDevicePhotos((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      catalogShowDevicePhotos
                        ? 'bg-[#1A1A20] border-[#D4AF37]/60 text-white'
                        : 'bg-[#09090B] border-[#26262E] text-zinc-400'
                    }`}
                  >
                    {catalogShowDevicePhotos ? 'Foto do aparelho: Ligada' : 'Foto do aparelho: Oculta'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setCatalogShowColorDots((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                      catalogShowColorDots
                        ? 'bg-[#1A1A20] border-[#D4AF37]/60 text-white'
                        : 'bg-[#09090B] border-[#26262E] text-zinc-400'
                    }`}
                  >
                    {catalogShowColorDots ? 'Bolinhas de cor: Ligadas' : 'Bolinhas de cor: Ocultas'}
                  </button>

                  {catalogItems.some((i) => i.featured) && (
                    <input
                      type="text"
                      aria-label="Título da seção de destaque"
                      value={catalogFeaturedTitle}
                      onChange={(e) => setCatalogFeaturedTitle(e.target.value)}
                      placeholder={catalogCondition === 'seminovo' ? 'Destaques' : 'Lançamentos'}
                      className="min-h-[36px] w-40 px-2.5 rounded-xl bg-[#09090B] border border-[#D4AF37]/40 text-white text-xs focus:outline-none focus:border-[#D4AF37]"
                    />
                  )}
                </div>

                {/* Add / Reload controls */}
                <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleReloadCatalogFromStock('lacrado')}
                      className={`flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                        catalogCondition === 'lacrado'
                          ? 'bg-[#1A1A20] border-[#D4AF37]/50 text-[#D4AF37]'
                          : 'bg-[#09090B] border-[#26262E] hover:border-zinc-500 text-zinc-300'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Puxar lacrados</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReloadCatalogFromStock('seminovo')}
                      className={`flex-1 sm:flex-none min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                        catalogCondition === 'seminovo'
                          ? 'bg-[#1A1A20] border-[#D4AF37]/50 text-[#D4AF37]'
                          : 'bg-[#09090B] border-[#26262E] hover:border-zinc-500 text-zinc-300'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>Puxar seminovos</span>
                    </button>
                  </div>

                  {availableDevices.length > 0 && (
                    <div className="flex-1 flex gap-1.5 min-w-0">
                      <select
                        aria-label="Adicionar aparelho do estoque na tabela"
                        value={addCatalogStockId}
                        onChange={(e) => setAddCatalogStockId(e.target.value)}
                        className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white text-xs focus:outline-none focus:border-[#D4AF37]"
                      >
                        {availableDevices.map((d) => (
                          <option key={d.id} value={d.id}>
                            {formatDeviceModelName(d.model)} {formatStorage(d.storageGb)} ·{' '}
                            {d.condition === 'lacrado' ? 'Lacrado' : `Seminovo ${d.batteryHealth}%`}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddCatalogFromStock}
                        className="min-h-[40px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleAddCustomCatalogItem}
                    className="min-h-[40px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] hover:border-zinc-500 text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Avulso</span>
                  </button>
                </div>

                <p className="text-[11px] text-zinc-500">
                  {catalogCondition === 'seminovo' ? (
                    <>
                      Separe cor e bateria por ponto ou vírgula (ex: <span className="text-zinc-300">Preto · Bat. 92%</span>). Toque na estrela para destacar em <span className="text-[#D4AF37]">{catalogFeaturedTitle || 'Destaques'}</span>.
                    </>
                  ) : (
                    <>
                      Separe as cores por vírgula (ex: <span className="text-zinc-300">Azul, Preto, Prata</span>). Toque na estrela para destacar em <span className="text-[#D4AF37]">{catalogFeaturedTitle || 'Lançamentos'}</span>.
                    </>
                  )}
                </p>

                {/* Editable Catalog Rows */}
                <div className="divide-y divide-[#202028] border-t border-b border-[#202028]">
                  {catalogItems.map((item, idx) => (
                    <div key={item.id} className="py-2.5 space-y-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-mono-tabular text-zinc-500 w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={item.model}
                          onChange={(e) => updateCatalogItem(item.id, { model: e.target.value })}
                          placeholder="Modelo (ex: iPhone 16)"
                          className="flex-1 min-w-0 min-h-[38px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white text-xs font-semibold focus:outline-none focus:border-[#D4AF37]"
                        />
                        <select
                          aria-label="Memória do modelo"
                          value={item.storageGb}
                          onChange={(e) =>
                            updateCatalogItem(item.id, { storageGb: Number(e.target.value) })
                          }
                          className="w-20 min-h-[38px] px-1.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white text-xs font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                        >
                          {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                            <option key={gb} value={gb}>
                              {formatStorage(gb)}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCatalogItem(item.id, { featured: !item.featured })}
                            aria-label={
                              item.featured ? 'Remover destaque de lançamento' : 'Destacar como lançamento'
                            }
                            title={item.featured ? 'Em Lançamentos' : 'Mover para Lançamentos'}
                            className={`min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center transition-colors ${
                              item.featured
                                ? 'text-[#D4AF37] bg-[#D4AF37]/15'
                                : 'text-zinc-500 hover:text-zinc-200'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${item.featured ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCatalogItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Mover modelo para cima"
                            className="min-w-[30px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveCatalogItem(idx, 1)}
                            disabled={idx === catalogItems.length - 1}
                            aria-label="Mover modelo para baixo"
                            className="min-w-[30px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-25"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCatalogItem(item.id)}
                            aria-label="Remover modelo da tabela"
                            className="min-w-[30px] min-h-[32px] rounded-lg flex items-center justify-center text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pl-6">
                        <input
                          type="text"
                          value={item.colors}
                          onChange={(e) => updateCatalogItem(item.id, { colors: e.target.value })}
                          placeholder={
                            catalogCondition === 'seminovo'
                              ? 'Cor · Bateria (ex: Preto · Bat. 92%)'
                              : 'Cores (ex: Azul, Preto, Prata)'
                          }
                          className="flex-1 min-w-0 min-h-[36px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-zinc-200 text-xs focus:outline-none focus:border-[#D4AF37]"
                        />
                        <input
                          type="text"
                          inputMode="decimal"
                          value={
                            catalogPriceDrafts[item.id] !== undefined
                              ? catalogPriceDrafts[item.id]
                              : item.price > 0
                                ? String(item.price).replace('.', ',')
                                : ''
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            setCatalogPriceDrafts((prev) => ({ ...prev, [item.id]: raw }));
                            updateCatalogItem(item.id, { price: parsePrice(raw) });
                          }}
                          placeholder="R$"
                          className="w-28 min-h-[36px] px-2.5 rounded-lg bg-[#09090B] border border-[#26262E] text-white font-mono-tabular font-semibold text-xs focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Export Bar */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCopyImage}
            className="min-h-[46px] px-3.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {copiedImg ? (
              <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <Copy className="w-4 h-4 text-[#D4AF37] shrink-0" />
            )}
            <span>{copiedImg ? 'Copiada!' : 'Copiar Imagem'}</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleShare}
            className="min-h-[46px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Share2 className="w-4 h-4 shrink-0" />
            <span>{exporting === 'share' ? 'Abrindo...' : 'Enviar'}</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleDownload}
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{exporting === 'download' ? 'Gerando...' : 'Baixar Imagem PNG'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
