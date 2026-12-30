import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ScanLine,
  X,
} from 'lucide-react';
import {
  DEFAULT_INSTALLMENT_RATES,
  type DeviceItem,
  type PaymentBreakdown,
  type PaymentMethod,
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
import { BarcodeScannerSheet } from './BarcodeScannerSheet';

interface SaleSheetProps {
  device: DeviceItem | null;
  settings: StoreSettings;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onSaleCompleted?: (sale: SaleRecord) => void;
  onError: (message: string) => void;
}

const SINGLE_METHODS: SinglePaymentMethod[] = ['pix', 'credito', 'debito', 'dinheiro'];
const PAYMENT_METHODS: PaymentMethod[] = ['pix', 'credito', 'debito', 'dinheiro', 'misto'];

function computeFeeAmount(
  amount: number,
  ratePercent: number,
  passToCustomer: boolean,
  mode: 'infinitepay_repasse' | 'simple_markup'
): { feeAmount: number; totalWithFee: number } {
  if (amount <= 0 || ratePercent <= 0) {
    return { feeAmount: 0, totalWithFee: Math.round(amount * 100) / 100 };
  }
  const cleanRate = Math.max(0, Math.min(45, ratePercent));
  if (!passToCustomer) {
    const feeAbsorbed = Math.round(amount * (cleanRate / 100) * 100) / 100;
    return { feeAmount: 0, totalWithFee: Math.round(amount * 100) / 100 - 0 * feeAbsorbed };
  }
  const totalWithFee =
    mode === 'infinitepay_repasse' && cleanRate < 99
      ? Math.round((amount / (1 - cleanRate / 100)) * 100) / 100
      : Math.round(amount * (1 + cleanRate / 100) * 100) / 100;
  return {
    feeAmount: Math.max(0, Math.round((totalWithFee - amount) * 100) / 100),
    totalWithFee,
  };
}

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
  const [saleImei, setSaleImei] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [salePrice, setSalePrice] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [mixedInputs, setMixedInputs] = useState<Record<SinglePaymentMethod, string>>({
    pix: '',
    credito: '',
    debito: '',
    dinheiro: '',
  });
  const [installments, setInstallments] = useState<number>(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('');
  const [applyDeposit, setApplyDeposit] = useState(true);
  const [tradeInOpen, setTradeInOpen] = useState(false);
  const [tiModel, setTiModel] = useState('');
  const [tiStorageGb, setTiStorageGb] = useState<number>(128);
  const [tiBatteryHealth, setTiBatteryHealth] = useState('88');
  const [tiColor, setTiColor] = useState('');
  const [tiImei, setTiImei] = useState('');
  const [tiValue, setTiValue] = useState('');
  const [tiResalePrice, setTiResalePrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const buildSnapshot = (vals: {
    salePrice: string;
    saleImei: string;
    paymentMethod: PaymentMethod;
    mixedInputs: Record<SinglePaymentMethod, string>;
    installments: number;
    customerName: string;
    customerPhone: string;
    warrantyDays: string;
    applyDeposit: boolean;
    tradeInOpen: boolean;
    tiModel: string;
    tiValue: string;
    tiResalePrice: string;
  }) => JSON.stringify(vals);

  useEffect(() => {
    if (!device) {
      lastDeviceIdRef.current = null;
      setConfirmDiscard(false);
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
    const isMultiUnitSealed =
      device.condition === 'lacrado' &&
      Array.isArray(device.colorVariants) &&
      device.colorVariants.reduce((sum, v) => sum + Math.max(0, v.quantity), 0) > 1;
    const initImei = isMultiUnitSealed ? '' : device.imei || '';

    const defaultMethod: PaymentMethod = settings.defaultPaymentMethod || 'pix';
    const defaultWarranty =
      device.condition === 'lacrado'
        ? (settings.warrantyDaysLacrado ?? 365)
        : (settings.warrantyDaysSeminovo ?? 90);
    const initPrice = String(device.price).replace('.', ',');
    const initCustName = device.reservation?.customerName || '';
    const initCustPhone = device.reservation?.customerPhone || '';
    const initWarranty = String(defaultWarranty);
    const initApplyDeposit = Boolean(device.reservation?.depositAmount && device.reservation.depositAmount > 0);
    const emptyMixed = { pix: '', credito: '', debito: '', dinheiro: '' };

    setSelectedColor(initialColor);
    setSaleImei(initImei);
    setSalePrice(initPrice);
    setPaymentMethod(defaultMethod);
    setMixedInputs(emptyMixed);
    setInstallments(1);
    setCustomerName(initCustName);
    setCustomerPhone(initCustPhone);
    setWarrantyDays(initWarranty);
    setApplyDeposit(initApplyDeposit);
    setTradeInOpen(false);
    setTiModel('');
    setTiStorageGb(128);
    setTiBatteryHealth('88');
    setTiColor('');
    setTiImei('');
    setTiValue('');
    setTiResalePrice('');
    setConfirmDiscard(false);
    setInitialSnapshot(
      buildSnapshot({
        salePrice: initPrice,
        saleImei: initImei,
        paymentMethod: defaultMethod,
        mixedInputs: emptyMixed,
        installments: 1,
        customerName: initCustName,
        customerPhone: initCustPhone,
        warrantyDays: initWarranty,
        applyDeposit: initApplyDeposit,
        tradeInOpen: false,
        tiModel: '',
        tiValue: '',
        tiResalePrice: '',
      })
    );
  }, [device, settings]);

  const currentSnapshot = buildSnapshot({
    salePrice,
    saleImei,
    paymentMethod,
    mixedInputs,
    installments,
    customerName,
    customerPhone,
    warrantyDays,
    applyDeposit,
    tradeInOpen,
    tiModel,
    tiValue,
    tiResalePrice,
  });
  const isDirty = Boolean(device) && initialSnapshot !== '' && currentSnapshot !== initialSnapshot;

  const requestClose = () => {
    if (submitting) return;
    if (isDirty) {
      setConfirmDiscard(true);
    } else {
      onClose();
    }
  };

  useEffect(() => {
    if (!device) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        if (scannerOpen) return;
        if (isDirty) {
          setConfirmDiscard(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [device, submitting, isDirty, scannerOpen, onClose]);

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
  const validTiValue =
    hasActiveTradeIn && Number.isFinite(parsedTiValue) && parsedTiValue > 0 ? parsedTiValue : 0;
  const tradeInExceedsPrice = hasActiveTradeIn && validTiValue > effectivePrice + 0.001;

  const afterTradeIn = Math.max(0, Math.round((effectivePrice - validTiValue) * 100) / 100);
  const reservationDeposit =
    device.reservation?.depositAmount && device.reservation.depositAmount > 0
      ? Math.round(device.reservation.depositAmount * 100) / 100
      : 0;
  const depositApplied = applyDeposit && reservationDeposit > 0 ? Math.min(reservationDeposit, afterTradeIn) : 0;
  const depositExceedsBalance =
    applyDeposit && reservationDeposit > 0 && !tradeInExceedsPrice && reservationDeposit > afterTradeIn + 0.01;
  const netCashDue = Math.max(0, Math.round((afterTradeIn - depositApplied) * 100) / 100);
  const isSettledByCredits = netCashDue <= 0 && !tradeInExceedsPrice;

  const mixedParsed: PaymentBreakdown = {
    pix: Math.max(0, parseBRLInput(mixedInputs.pix) || 0),
    credito: Math.max(0, parseBRLInput(mixedInputs.credito) || 0),
    debito: Math.max(0, parseBRLInput(mixedInputs.debito) || 0),
    dinheiro: Math.max(0, parseBRLInput(mixedInputs.dinheiro) || 0),
  };
  const mixedSum =
    Math.round(
      (mixedParsed.pix + mixedParsed.credito + mixedParsed.debito + mixedParsed.dinheiro) * 100
    ) / 100;
  const mixedDiff = Math.round((netCashDue - mixedSum) * 100) / 100;
  const mixedNonZeroCount = SINGLE_METHODS.filter((m) => mixedParsed[m] > 0).length;

  const rates = settings.installmentRates || DEFAULT_INSTALLMENT_RATES;
  const debitRate = Math.max(0, Math.min(SCHEMA_LIMITS.RATE_MAX, Number(settings.debitFeePercent ?? 0)));
  const feeMode = settings.cardFeeCalculationMode || 'infinitepay_repasse';
  const passFee = Boolean(settings.passCardFeeToCustomer);

  const creditBaseAmount =
    isSettledByCredits
      ? 0
      : paymentMethod === 'credito'
        ? netCashDue
        : paymentMethod === 'misto'
          ? mixedParsed.credito
          : 0;
  const debitBaseAmount =
    isSettledByCredits
      ? 0
      : paymentMethod === 'debito'
        ? netCashDue
        : paymentMethod === 'misto'
          ? mixedParsed.debito
          : 0;

  const cardCalc =
    creditBaseAmount > 0
      ? calculateInstallment(creditBaseAmount, installments, rates, passFee, feeMode)
      : null;
  const creditFeeInfo =
    creditBaseAmount > 0 && cardCalc
      ? computeFeeAmount(creditBaseAmount, cardCalc.ratePercent, passFee, feeMode)
      : { feeAmount: 0, totalWithFee: 0 };
  const debitFeeInfo =
    debitBaseAmount > 0
      ? computeFeeAmount(debitBaseAmount, debitRate, passFee, feeMode)
      : { feeAmount: 0, totalWithFee: 0 };

  const totalCardFeeAmount = Math.round((creditFeeInfo.feeAmount + debitFeeInfo.feeAmount) * 100) / 100;
  const totalCharged = Math.round((netCashDue + totalCardFeeAmount) * 100) / 100;

  const handleFillMixedRemainder = (method: SinglePaymentMethod) => {
    const othersSum = SINGLE_METHODS.filter((m) => m !== method).reduce(
      (acc, m) => acc + mixedParsed[m],
      0
    );
    const rem = Math.max(0, Math.round((netCashDue - othersSum) * 100) / 100);
    setMixedInputs((prev) => ({
      ...prev,
      [method]: rem > 0 ? rem.toFixed(2).replace('.', ',') : '',
    }));
  };

  const handleConfirmWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      canEditPrice &&
      (!Number.isFinite(parsedPrice) || parsedPrice <= 0 || parsedPrice > SCHEMA_LIMITS.PRICE_MAX)
    ) {
      onError('Informe um valor válido em R$.');
      return;
    }

    if (tradeInExceedsPrice) {
      onError('O valor abatido na troca não pode ser maior que o valor da venda.');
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

    const effectiveMethod: PaymentMethod = isSettledByCredits ? 'pix' : paymentMethod;
    if (!isSettledByCredits && effectiveMethod === 'misto') {
      if (mixedNonZeroCount < 2) {
        onError('Preencha ao menos duas formas de pagamento no modo misto.');
        return;
      }
      if (Math.abs(mixedDiff) > 0.02) {
        onError(
          `A soma do pagamento misto precisa fechar ${formatBRL(netCashDue)} (diferença de ${formatBRL(Math.abs(mixedDiff))}).`
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const record = await registerSale(
        {
          device,
          selectedColor: activeColor,
          ...(saleImei.trim() ? { imei: formatImei(saleImei) } : {}),
          salePrice: effectivePrice,
          ...(depositApplied > 0 ? { depositApplied } : {}),
          paymentMethod: effectiveMethod,
          ...(!isSettledByCredits && effectiveMethod === 'misto'
            ? { paymentBreakdown: mixedParsed }
            : {}),
          ...(creditBaseAmount > 0 && cardCalc
            ? {
                installments,
                cardFeePercent: cardCalc.ratePercent,
              }
            : {}),
          ...(debitBaseAmount > 0 ? { debitFeePercent: debitRate } : {}),
          ...(totalCardFeeAmount > 0 ? { cardFeeAmount: totalCardFeeAmount } : {}),
          totalCharged,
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
        if (e.target === e.currentTarget) requestClose();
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
            onClick={requestClose}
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

            {/* Reservation Deposit Banner */}
            {reservationDeposit > 0 && (
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 p-3 flex items-start justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <p className="font-semibold text-emerald-300">
                    Sinal pago na reserva: {formatBRL(reservationDeposit)}
                  </p>
                  <p className="text-emerald-100/75">
                    {applyDeposit
                      ? `Será abatido automaticamente do saldo a cobrar agora.`
                      : 'Sinal não será abatido nesta baixa.'}
                  </p>
                  {depositExceedsBalance && (
                    <p className="text-amber-300 font-medium pt-0.5">
                      Sinal maior que o saldo restante após a troca; apenas {formatBRL(afterTradeIn)} será abatido.
                    </p>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-200 cursor-pointer shrink-0 select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={applyDeposit}
                    onChange={(e) => setApplyDeposit(e.target.checked)}
                    className="w-4 h-4 accent-[#D4AF37]"
                  />
                  <span>Abater</span>
                </label>
              </div>
            )}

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

            {/* Sold device IMEI / Serial with scanner */}
            <div className="space-y-1.5">
              <label htmlFor="baixa-imei" className="block text-xs font-medium text-zinc-400">
                IMEI / Serial da unidade vendida (opcional)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="baixa-imei"
                  type="text"
                  maxLength={SCHEMA_LIMITS.IMEI_MAX}
                  value={saleImei}
                  onChange={(e) => setSaleImei(e.target.value)}
                  onBlur={() => setSaleImei((v) => formatImei(v))}
                  placeholder="Sai na garantia e no histórico"
                  className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular uppercase placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Escanear IMEI da caixa"
                  className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[#D4AF37] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <ScanLine className="w-4 h-4" />
                  <span className="hidden sm:inline">Ler</span>
                </button>
              </div>
            </div>

            {/* Balance Breakdown when trade-in or deposit applies */}
            {(validTiValue > 0 || depositApplied > 0) && (
              <div className="rounded-xl bg-[#09090B] border border-[#26262E] p-3 space-y-1 text-xs font-mono-tabular">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="font-sans">Valor da venda</span>
                  <span>{formatBRL(effectivePrice)}</span>
                </div>
                {validTiValue > 0 && (
                  <div className="flex items-center justify-between text-emerald-400">
                    <span className="font-sans">Troca recebida</span>
                    <span>-{formatBRL(validTiValue)}</span>
                  </div>
                )}
                {depositApplied > 0 && (
                  <div className="flex items-center justify-between text-emerald-400">
                    <span className="font-sans">Sinal da reserva</span>
                    <span>-{formatBRL(depositApplied)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 border-t border-[#202028] font-bold text-sm text-[#D4AF37]">
                  <span className="font-sans text-white">Saldo a cobrar agora</span>
                  <span>{formatBRL(netCashDue)}</span>
                </div>
              </div>
            )}

            {tradeInExceedsPrice && (
              <p className="text-xs text-red-300 bg-red-950/40 border border-red-800/50 rounded-xl px-3 py-2.5">
                O valor abatido na troca ({formatBRL(validTiValue)}) ultrapassa o valor da venda (
                {formatBRL(effectivePrice)}). Ajuste os valores para concluir.
              </p>
            )}

            {/* Payment Method */}
            {isSettledByCredits ? (
              <div className="rounded-xl bg-emerald-950/35 border border-emerald-700/40 px-3.5 py-3 text-xs text-emerald-200 font-medium">
                Saldo quitado integralmente com troca e/ou sinal da reserva. Nenhum pagamento adicional necessário.
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-400">Forma de Pagamento</span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {PAYMENT_METHODS.map((method) => {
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
                          {method === 'credito'
                            ? 'Crédito'
                            : method === 'debito'
                              ? 'Débito'
                              : PAYMENT_LABELS[method]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Split Payment (Misto) Inputs */}
                {paymentMethod === 'misto' && (
                  <div className="space-y-2.5 bg-[#09090B] border border-[#26262E] rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-zinc-300">Dividir {formatBRL(netCashDue)}</span>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          Math.abs(mixedDiff) <= 0.02
                            ? 'text-emerald-400'
                            : mixedDiff > 0
                              ? 'text-amber-300'
                              : 'text-red-400'
                        }`}
                      >
                        {Math.abs(mixedDiff) <= 0.02
                          ? 'Soma fechada ✓'
                          : mixedDiff > 0
                            ? `Falta ${formatBRL(mixedDiff)}`
                            : `Passou ${formatBRL(Math.abs(mixedDiff))}`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {SINGLE_METHODS.map((m) => (
                        <div key={m} className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <label
                              htmlFor={`mixed-${m}`}
                              className="text-[11px] font-medium text-zinc-400"
                            >
                              {m === 'credito' ? 'Crédito' : m === 'debito' ? 'Débito' : PAYMENT_LABELS[m]}
                            </label>
                            {Math.abs(mixedDiff) > 0.02 && (
                              <button
                                type="button"
                                onClick={() => handleFillMixedRemainder(m)}
                                className="text-[10px] text-[#D4AF37] hover:underline font-medium"
                              >
                                Resto
                              </button>
                            )}
                          </div>
                          <input
                            id={`mixed-${m}`}
                            type="text"
                            inputMode="decimal"
                            value={mixedInputs[m]}
                            onChange={(e) =>
                              setMixedInputs((prev) => ({ ...prev, [m]: e.target.value }))
                            }
                            placeholder="0,00"
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-sm focus:outline-none focus:border-[#D4AF37]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Installments when Credit */}
                {creditBaseAmount > 0 && cardCalc && (
                  <div className="space-y-1.5 bg-[#09090B] border border-[#26262E] rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="baixa-installments" className="text-xs font-medium text-zinc-400">
                        Parcelas no Crédito ({formatBRL(creditBaseAmount)})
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
                          creditBaseAmount,
                          n,
                          rates,
                          passFee,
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

                {/* Debit Fee Info */}
                {debitBaseAmount > 0 && debitRate > 0 && (
                  <div className="rounded-xl bg-[#09090B] border border-[#26262E] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-400">
                      Taxa Débito ({debitRate.toFixed(2)}%)
                      {passFee ? ' repassada' : ' absorvida pela loja'}
                    </span>
                    <span className="font-mono-tabular font-semibold text-white">
                      {passFee
                        ? `Total ${formatBRL(debitFeeInfo.totalWithFee)}`
                        : `Cobrar ${formatBRL(debitBaseAmount)}`}
                    </span>
                  </div>
                )}

                {totalCardFeeAmount > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#1A160B] border border-[#D4AF37]/30 text-xs font-mono-tabular">
                    <span className="font-sans text-[#D4AF37] font-medium">
                      Total a passar no cartão/caixa (+taxa {formatBRL(totalCardFeeAmount)})
                    </span>
                    <span className="font-bold text-white">{formatBRL(totalCharged)}</span>
                  </div>
                )}
              </>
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

          {confirmDiscard ? (
            <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-amber-500/40 bg-[#1B160C] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-medium text-amber-200">
                Descartar dados desta baixa?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDiscard(false)}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#24242C] text-zinc-200 font-semibold text-xs"
                >
                  Continuar
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-xs"
                >
                  Descartar
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={requestClose}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 font-semibold text-sm transition-colors"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting || tradeInExceedsPrice}
                className="flex-[1.5] min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{submitting ? 'Registrando...' : 'Confirmar Baixa'}</span>
              </button>
            </div>
          )}
        </form>
      </div>

      <BarcodeScannerSheet
        open={scannerOpen}
        title="Escanear IMEI da Caixa"
        onDetected={(code) => setSaleImei(code)}
        onClose={() => setScannerOpen(false)}
      />
    </div>
  );
}
