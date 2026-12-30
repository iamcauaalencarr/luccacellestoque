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
  Plus,
  Share2,
  Smartphone,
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
  copyQuotePngToClipboard,
  downloadQuotePng,
  ensureQuoteFontsReady,
  getDefaultStoreSubtitle,
  QUOTE_THEMES,
  type PhoneVisualStyle,
  type QuoteCommonConfig,
  type QuoteInitialPayload,
  type QuoteMode,
  type QuoteMultiOption,
  type QuoteThemeId,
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
}

function loadSavedPrefs(settings: StoreSettings): SavedQuotePrefs {
  const defaults: SavedQuotePrefs = {
    themeId: 'royal_blue',
    storeSubtitle: getDefaultStoreSubtitle(settings),
    footerCta: 'Qualquer dúvida, me chama!',
    validityHours: 24,
    phoneVisual: 'illustration',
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

const INSTALLMENT_PRESETS: Array<{ label: string; counts: number[] }> = [
  { label: '12x · 10x · 6x', counts: [12, 10, 6] },
  { label: '12x · 6x · 3x', counts: [12, 6, 3] },
  { label: '12x · 10x · 6x · 3x', counts: [12, 10, 6, 3] },
  { label: 'Só 12x', counts: [12] },
  { label: 'Sem parcelas', counts: [] },
];

const THEME_LIST: QuoteThemeId[] = ['royal_blue', 'lucca_gold', 'emerald', 'graphite'];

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
  }, [open, initialPayload, availableDevices, settings]);

  // Persist visual prefs when user customizes theme / city / footer / validity / visual
  useEffect(() => {
    if (!open || !wasOpenRef.current) return;
    savePrefs({
      themeId,
      storeSubtitle,
      footerCta,
      validityHours,
      phoneVisual,
    });
  }, [open, themeId, storeSubtitle, footerCta, validityHours, phoneVisual]);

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
        } else {
          await renderMultiQuoteCanvas(canvasRef.current, commonConfig, multiData);
        }
      } finally {
        if (seq === renderSeqRef.current) {
          setRendering(false);
        }
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [open, mode, commonConfig, singleData, multiData]);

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

  const filename = buildQuoteFilename(mode, customerName, mode === 'single' ? model : undefined);

  const ensureValidCanvas = (): HTMLCanvasElement | null => {
    if (mode === 'single' && parsePrice(priceInput) <= 0) {
      onNotify('error', 'Informe um valor válido para o aparelho.');
      return null;
    }
    if (mode === 'multi' && !multiOptions.some((o) => o.model.trim() && o.price > 0)) {
      onNotify('error', 'Adicione pelo menos 1 aparelho com valor para gerar a imagem.');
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
      const result = await shareQuotePng(
        canvas,
        filename,
        `Orçamento · ${settings.storeName || 'Lucca Cell'}`
      );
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
          <div className="lg:w-[44%] bg-[#09090B] lg:border-r border-b lg:border-b-0 border-[#26262E] p-4 sm:p-5 flex flex-col items-center justify-start lg:justify-center shrink-0 lg:overflow-y-auto">
            <div className="relative w-full max-w-[300px] sm:max-w-[340px] lg:max-w-[360px] mx-auto">
              <canvas
                ref={canvasRef}
                className="w-full h-auto block rounded-2xl shadow-2xl border border-white/10"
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
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#09090B] border border-[#26262E] rounded-xl">
              <button
                type="button"
                onClick={() => setMode('single')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  mode === 'single' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>1 Aparelho / Troca</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('multi')}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  mode === 'multi' ? 'bg-[#D4AF37] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>Várias Opções ({multiOptions.length})</span>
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
            ) : (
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
