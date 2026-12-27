import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, BookmarkCheck, CheckCircle2, ChevronDown, ChevronUp, X } from 'lucide-react';
import {
  DEFAULT_INSTALLMENT_RATES,
  type DeviceItem,
  type SaleRecord,
  SCHEMA_LIMITS,
  type SinglePaymentMethod,
  type StoreSettings,
} from '../types';
import { registerSale } from '../services/storeService';
import { useAuth } from '../contexts/AuthContext';
import {
  calculateInstallment,
  formatBRL,
  formatDeviceModelName,
  formatImei,
  formatPhoneBR,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
  isAppleModel,
  parseBRLInput,
  PAYMENT_LABELS,
} from '../utils/formatters';
import { DeviceThumbnail } from './DeviceThumbnail';
import { getAppleColorHex } from '../utils/appleImages';

interface SaleSheetProps {
  device: DeviceItem | null;
  settings: StoreSettings;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onSaleCompleted?: (sale: SaleRecord) => void;
  onError: (message: string) => void;
}

const SINGLE_METHODS: SinglePaymentMethod[] = ['pix', 'credito', 'debito', 'dinheiro'];

export function SaleSheet({
  device,
  settings,
  onClose,
  onSuccess,
  onSaleCompleted,
  onError,
}: SaleSheetProps) {
  const { profile } = useAuth();
  const lastDeviceIdRef = useRef<string | null>(null);
  const [selectedColor, setSelectedColor] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SinglePaymentMethod>('pix');
  const [installments, setInstallments] = useState<number>(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('');
  const [tradeInOpen, setTradeInOpen] = useState(false);
  const [tiModel, setTiModel] = useState('');
  const [tiStorageGb, setTiStorageGb] = useState<number>(128);
  const [tiBatteryHealth, setTiBatteryHealth] = useState('88');
  const [tiColor, setTiColor] = useState('');
  const [tiImei, setTiImei] = useState('');
  const [tiValue, setTiValue] = useState('');
  const [tiResalePrice, setTiResalePrice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!device) {
      lastDeviceIdRef.current = null;
      return;
    }
    if (lastDeviceIdRef.current === device.id) return;
    lastDeviceIdRef.current = device.id;

    const avail = getAvailableColorVariants(device);
    const defaultReservedColor = device.reservation?.reservedColor;
    const initialColor =
      defaultReservedColor && avail.some((v) => v.color === defaultReservedColor)
        ? defaultReservedColor
        : avail[0]?.color || formatTitleName(device.color);

    const defaultMethod: SinglePaymentMethod = settings.defaultPaymentMethod || 'pix';

    const defaultWarranty =
      device.condition === 'lacrado'
        ? (settings.warrantyDaysLacrado ?? 365)
        : (settings.warrantyDaysSeminovo ?? 90);

    setSelectedColor(initialColor);
    setSalePrice(String(device.price).replace('.', ','));
    setPaymentMethod(defaultMethod);
    setInstallments(1);
    setCustomerName(device.reservation?.customerName || '');
    setCustomerPhone(device.reservation?.customerPhone || '');
    setWarrantyDays(String(defaultWarranty));
    setTradeInOpen(false);
    setTiModel('');
    setTiStorageGb(128);
    setTiBatteryHealth('88');
    setTiColor('');
    setTiImei('');
    setTiValue('');
    setTiResalePrice('');
  }, [device, settings]);

  useEffect(() => {
    if (!device) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [device, submitting, onClose]);

  if (!device || !profile) return null;

  const isAdmin = profile.role === 'admin';
  const canEditPrice = isAdmin || settings.allowSellerPriceEdit;
  const canUseTradeIn = isAdmin || settings.allowSellerTradeIn !== false;
  const availableColors = getAvailableColorVariants(device);
  const activeColor = selectedColor || availableColors[0]?.color || formatTitleName(device.color);
  const parsedPrice = parseBRLInput(salePrice);
  const effectivePrice =
    Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : device.price;
  const isAndroid = !isAppleModel(device.model);

  const parsedTiValue = parseBRLInput(tiValue);
  const parsedTiResale = parseBRLInput(tiResalePrice);
  const hasActiveTradeIn = canUseTradeIn && tradeInOpen;
  const netCashDue =
    hasActiveTradeIn && Number.isFinite(parsedTiValue) && parsedTiValue > 0
      ? Math.max(0, Math.round((effectivePrice - parsedTiValue) * 100) / 100)
      : effectivePrice;

  const rates = settings.installmentRates || DEFAULT_INSTALLMENT_RATES;
  const feeMode = settings.cardFeeCalculationMode || 'simple_markup';
  const cardCalc =
    paymentMethod === 'credito'
      ? calculateInstallment(
          netCashDue,
          installments,
          rates,
          Boolean(settings.passCardFeeToCustomer),
          feeMode
        )
      : null;

  const handleConfirmWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (canEditPrice && (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > SCHEMA_LIMITS.PRICE_MAX)) {
      onError('Informe um valor válido em R$.');
      return;
    }

    const cleanCustomerName = formatTitleName(customerName);
    const cleanCustomerPhone = formatPhoneBR(customerPhone);
    const phoneDigits = cleanCustomerPhone.replace(/\D/g, '');

    if (settings.requireCustomerOnSale && cleanCustomerName.length < 2) {
      onError('Informe o nome do cliente para concluir a baixa.');
      return;
    }
    if (settings.requireCustomerPhoneOnSale && phoneDigits.length < 10) {
      onError('Informe o telefone/WhatsApp do cliente para concluir a baixa.');
      return;
    }

    const trimmedWarranty = warrantyDays.trim();
    const parsedWarranty = trimmedWarranty === '' ? undefined : Number(trimmedWarranty);
    if (
      parsedWarranty !== undefined &&
      (!Number.isFinite(parsedWarranty) || parsedWarranty < 0 || parsedWarranty > SCHEMA_LIMITS.WARRANTY_DAYS_MAX)
    ) {
      onError(`A garantia deve estar entre 0 e ${SCHEMA_LIMITS.WARRANTY_DAYS_MAX} dias.`);
      return;
    }

    let tradeInPayload:
      | {
          model: string;
          storageGb: number;
          batteryHealth: number;
          color: string;
          imei?: string;
          tradeInValue: number;
          resalePrice: number;
        }
      | undefined;

    if (hasActiveTradeIn) {
      const cleanTiModel = formatDeviceModelName(tiModel);
      const cleanTiColor = formatTitleName(tiColor);
      const parsedTiBat = Math.round(Number(tiBatteryHealth));
      if (cleanTiModel.length < SCHEMA_LIMITS.MODEL_MIN || cleanTiColor.length < SCHEMA_LIMITS.COLOR_MIN) {
        onError('Preencha modelo e cor do aparelho recebido na troca.');
        return;
      }
      if (!Number.isFinite(parsedTiBat) || parsedTiBat < 1 || parsedTiBat > 100) {
        onError('A saúde da bateria da troca deve estar entre 1% e 100%.');
        return;
      }
      if (!Number.isFinite(parsedTiValue) || parsedTiValue <= 0 || parsedTiValue > effectivePrice) {
        onError('O valor abatido na troca deve ser maior que zero e até o valor da venda.');
        return;
      }
      if (!Number.isFinite(parsedTiResale) || parsedTiResale <= 0 || parsedTiResale > SCHEMA_LIMITS.PRICE_MAX) {
        onError('Informe um valor de revenda válido para o aparelho recebido na troca.');
        return;
      }
      tradeInPayload = {
        model: cleanTiModel,
        storageGb: tiStorageGb,
        batteryHealth: parsedTiBat,
        color: cleanTiColor,
        ...(tiImei.trim() ? { imei: formatImei(tiImei) } : {}),
        tradeInValue: parsedTiValue,
        resalePrice: parsedTiResale,
      };
    }

    setSubmitting(true);
    try {
      const record = await registerSale(
        {
          device,
          selectedColor: activeColor,
          salePrice: effectivePrice,
          paymentMethod,
          ...(paymentMethod === 'credito'
            ? {
                installments,
                cardFeePercent: cardCalc?.ratePercent ?? 0,
              }
            : {}),
          ...(parsedWarranty !== undefined ? { warrantyDays: Math.round(parsedWarranty) } : {}),
          ...(tradeInPayload ? { tradeIn: tradeInPayload } : {}),
          ...(cleanCustomerName ? { customerName: cleanCustomerName } : {}),
          ...(cleanCustomerPhone ? { customerPhone: cleanCustomerPhone } : {}),
        },
        {
          uid: profile.uid,
          displayName: profile.displayName,
          role: profile.role,
        }
      );

      onSuccess(
        `Baixa registrada: ${formatDeviceModelName(device.model)} (${activeColor}) · ${formatBRL(effectivePrice)}.`
      );
      onClose();
      onSaleCompleted?.(record);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Não foi possível dar baixa no aparelho.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sale-sheet-title"
    >
      <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
          <h2 id="sale-sheet-title" className="font-display text-lg font-bold text-white">
            Dar Baixa no Estoque
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirmWriteOff} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
            {/* Device Summary */}
            <div className="pb-3.5 border-b border-[#202028] flex items-center gap-3">
              <DeviceThumbnail model={device.model} color={activeColor} size="md" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-semibold text-white text-base truncate">
                    {formatDeviceModelName(device.model)}
                  </span>
                  <span className="font-mono-tabular text-sm font-semibold text-[#D4AF37] whitespace-nowrap shrink-0">
                    {formatBRL(effectivePrice)}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 font-mono-tabular">
                  {formatStorage(device.storageGb)} · {activeColor} ·{' '}
                  {device.condition === 'lacrado' ? 'Lacrado' : `Bat. ${device.batteryHealth}%`}
                  {isAndroid ? ' · Android' : ''}
                </p>
                {device.reservation && (
                  <p className="text-[11px] text-amber-300 flex items-center gap-1 font-medium">
                    <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                    Reservado para {device.reservation.customerName}
                  </p>
                )}
              </div>
            </div>

            {/* Color Selection when Lacrado has multiple variants */}
            {device.condition === 'lacrado' && availableColors.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-400">
                  Qual cor está saindo do estoque?
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {availableColors.map((v) => {
                    const hex = getAppleColorHex(v.color, device.model);
                    const active = activeColor === v.color;
                    return (
                      <button
                        key={v.color}
                        type="button"
                        onClick={() => setSelectedColor(v.color)}
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                            : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                        }`}
                      >
                        {hex && (
                          <span
                            className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                              active ? 'border-black/25' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          />
                        )}
                        <span>{v.color}</span>
                        <span className={active ? 'text-black/75' : 'text-zinc-500'}>
                          ({v.quantity})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Price Edit */}
            {canEditPrice && (
              <div className="space-y-1.5">
                <label htmlFor="baixa-price" className="block text-xs font-medium text-zinc-400">
                  Valor de Saída (R$)
                </label>
                <input
                  id="baixa-price"
                  type="text"
                  inputMode="decimal"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                  placeholder="Ex: 5.890,00"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>
            )}

            {/* Payment Method */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-400">Forma de Pagamento</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {SINGLE_METHODS.map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                          : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                      }`}
                    >
                      {method === 'credito' ? 'Crédito' : method === 'debito' ? 'Débito' : PAYMENT_LABELS[method]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Installments when Credit */}
            {paymentMethod === 'credito' && cardCalc && (
              <div className="space-y-1.5 bg-[#09090B] border border-[#26262E] rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="baixa-installments" className="text-xs font-medium text-zinc-400">
                    Parcelas
                  </label>
                  <span className="text-[11px] font-mono-tabular text-zinc-400">
                    Taxa: {cardCalc.ratePercent.toFixed(2)}%
                  </span>
                </div>
                <select
                  id="baixa-installments"
                  value={installments}
                  onChange={(e) => setInstallments(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                >
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((n) => {
                    const sim = calculateInstallment(
                      netCashDue,
                      n,
                      rates,
                      Boolean(settings.passCardFeeToCustomer),
                      feeMode
                    );
                    return (
                      <option key={n} value={n}>
                        {n}x de {formatBRL(sim.installmentValue)} (Total {formatBRL(sim.totalWithFee)})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {/* Customer Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label htmlFor="baixa-customer-name" className="block text-xs font-medium text-zinc-400">
                  Cliente {settings.requireCustomerOnSale ? '*' : '(opcional)'}
                </label>
                <input
                  id="baixa-customer-name"
                  type="text"
                  autoCapitalize="words"
                  maxLength={SCHEMA_LIMITS.CUSTOMER_MAX}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onBlur={() => setCustomerName((v) => formatTitleName(v))}
                  placeholder="Nome do cliente"
                  required={Boolean(settings.requireCustomerOnSale)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="baixa-customer-phone" className="block text-xs font-medium text-zinc-400">
                  WhatsApp {settings.requireCustomerPhoneOnSale ? '*' : '(opcional)'}
                </label>
                <input
                  id="baixa-customer-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={SCHEMA_LIMITS.PHONE_MAX}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  onBlur={() => setCustomerPhone((v) => formatPhoneBR(v))}
                  placeholder="(11) 99999-9999"
                  required={Boolean(settings.requireCustomerPhoneOnSale)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                />
              </div>
            </div>

            {/* Warranty */}
            <div className="space-y-1.5">
              <label htmlFor="baixa-warranty" className="block text-xs font-medium text-zinc-400">
                Garantia (dias)
              </label>
              <input
                id="baixa-warranty"
                type="number"
                inputMode="numeric"
                min={0}
                max={SCHEMA_LIMITS.WARRANTY_DAYS_MAX}
                value={warrantyDays}
                onWheel={(e) => e.currentTarget.blur()}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Collapsible Trade-in (Troca) */}
            {canUseTradeIn && (
              <div className="rounded-xl bg-[#09090B] border border-[#26262E] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setTradeInOpen((v) => !v)}
                  className="w-full min-h-[44px] px-3.5 flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200 hover:text-white transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                    Aparelho na Troca (opcional)
                  </span>
                  {tradeInOpen ? (
                    <ChevronUp className="w-4 h-4 text-zinc-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-zinc-400" />
                  )}
                </button>
                {tradeInOpen && (
                  <div className="px-3.5 pb-3.5 pt-1 border-t border-[#1E1E26] space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="ti-model" className="block text-[11px] font-medium text-zinc-400">
                          Modelo recebido
                        </label>
                        <input
                          id="ti-model"
                          type="text"
                          autoCapitalize="words"
                          maxLength={SCHEMA_LIMITS.MODEL_MAX}
                          value={tiModel}
                          onChange={(e) => setTiModel(e.target.value)}
                          onBlur={() => setTiModel((v) => formatDeviceModelName(v))}
                          placeholder="Ex: iPhone 13"
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white placeholder:text-zinc-600 text-sm focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="ti-color" className="block text-[11px] font-medium text-zinc-400">
                          Cor
                        </label>
                        <input
                          id="ti-color"
                          type="text"
                          autoCapitalize="words"
                          maxLength={SCHEMA_LIMITS.COLOR_MAX}
                          value={tiColor}
                          onChange={(e) => setTiColor(e.target.value)}
                          onBlur={() => setTiColor((v) => formatTitleName(v))}
                          placeholder="Ex: Preto"
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white placeholder:text-zinc-600 text-sm focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="ti-storage" className="block text-[11px] font-medium text-zinc-400">
                          Capacidade
                        </label>
                        <select
                          id="ti-storage"
                          value={tiStorageGb}
                          onChange={(e) => setTiStorageGb(Number(e.target.value))}
                          className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                        >
                          {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                            <option key={gb} value={gb}>
                              {formatStorage(gb)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="ti-battery" className="block text-[11px] font-medium text-zinc-400">
                          Bateria (%)
                        </label>
                        <input
                          id="ti-battery"
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={100}
                          value={tiBatteryHealth}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => setTiBatteryHealth(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="ti-imei" className="block text-[11px] font-medium text-zinc-400">
                        IMEI (opcional)
                      </label>
                      <input
                        id="ti-imei"
                        type="text"
                        maxLength={SCHEMA_LIMITS.IMEI_MAX}
                        value={tiImei}
                        onChange={(e) => setTiImei(e.target.value)}
                        onBlur={() => setTiImei((v) => formatImei(v))}
                        placeholder="Ex: 356985114829012"
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular uppercase placeholder:text-zinc-600 text-sm focus:outline-none focus:border-[#D4AF37]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label htmlFor="ti-value" className="block text-[11px] font-medium text-zinc-400">
                          Valor abatido (R$)
                        </label>
                        <input
                          id="ti-value"
                          type="text"
                          inputMode="decimal"
                          value={tiValue}
                          onChange={(e) => setTiValue(e.target.value)}
                          placeholder="0,00"
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="ti-resale" className="block text-[11px] font-medium text-zinc-400">
                          Revenda (R$)
                        </label>
                        <input
                          id="ti-resale"
                          type="text"
                          inputMode="decimal"
                          value={tiResalePrice}
                          onChange={(e) => setTiResalePrice(e.target.value)}
                          placeholder="0,00"
                          className="w-full min-h-[40px] px-3 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                        />
                      </div>
                    </div>
                    {Number.isFinite(parsedTiValue) && parsedTiValue > 0 && (
                      <p className="text-[11px] text-zinc-400 font-mono-tabular">
                        Líquido a receber:{' '}
                        <strong className="text-[#D4AF37]">{formatBRL(netCashDue)}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl bg-[#09090B] border border-[#26262E] px-3.5 py-2.5 text-xs text-zinc-400 leading-relaxed">
              Ao confirmar, 1 unidade será deduzida do estoque disponível e registrada em{' '}
              <strong className="text-zinc-200">Baixas</strong>.
              {hasActiveTradeIn && ' O aparelho da troca entrará como Seminovo disponível.'}
            </div>
          </div>

          <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 font-semibold text-sm transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[1.5] min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submitting ? 'Registrando...' : 'Confirmar Baixa'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
