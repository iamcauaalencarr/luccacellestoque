import React, { useEffect, useState } from 'react';
import { BookmarkCheck, CheckCircle2, X } from 'lucide-react';
import {
  type DeviceItem,
  type SaleRecord,
  SCHEMA_LIMITS,
  type StoreSettings,
} from '../types';
import { registerSale } from '../services/storeService';
import { useAuth } from '../contexts/AuthContext';
import {
  formatBRL,
  formatDeviceModelName,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
  isAppleModel,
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

export function SaleSheet({
  device,
  settings,
  onClose,
  onSuccess,
  onSaleCompleted,
  onError,
}: SaleSheetProps) {
  const { profile } = useAuth();
  const [selectedColor, setSelectedColor] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!device) return;
    const avail = getAvailableColorVariants(device);
    const defaultReservedColor = device.reservation?.reservedColor;
    const initialColor =
      defaultReservedColor && avail.some((v) => v.color === defaultReservedColor)
        ? defaultReservedColor
        : avail[0]?.color || formatTitleName(device.color);

    setSelectedColor(initialColor);
    setSalePrice(String(device.price));
  }, [device]);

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
  const availableColors = getAvailableColorVariants(device);
  const activeColor = selectedColor || availableColors[0]?.color || formatTitleName(device.color);
  const parsedPrice = Number(salePrice.replace(',', '.'));
  const effectivePrice =
    Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : device.price;
  const isAndroid = !isAppleModel(device.model);

  const handleConfirmWriteOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (canEditPrice && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      onError('Informe um valor válido em R$.');
      return;
    }

    setSubmitting(true);
    try {
      const record = await registerSale(
        {
          device,
          selectedColor: activeColor,
          salePrice: effectivePrice,
          paymentMethod: settings.defaultPaymentMethod || 'pix',
          customerName: device.reservation?.customerName || undefined,
          customerPhone: device.reservation?.customerPhone || undefined,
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
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  max={SCHEMA_LIMITS.PRICE_MAX}
                  value={salePrice}
                  onWheel={(e) => e.currentTarget.blur()}
                  onChange={(e) => setSalePrice(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
                  required
                />
              </div>
            )}

            <div className="rounded-xl bg-[#09090B] border border-[#26262E] px-3.5 py-2.5 text-xs text-zinc-400 leading-relaxed">
              Ao confirmar, 1 unidade será deduzida do estoque disponível e registrada em{' '}
              <strong className="text-zinc-200">Baixas</strong>.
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
