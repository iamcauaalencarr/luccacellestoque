import { useEffect, useMemo, useState } from 'react';
import {
  BatteryCharging,
  Check,
  Copy,
  Link2,
  MessageCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CatalogDeviceImage } from './CatalogDeviceImage';
import type { PublicCatalogItem, PublicCatalogPhoto, PublicStoreInfo } from '../types';
import { fetchPublicDeviceGallery } from '../services/devicePhotoService';
import { buildCatalogDeviceUrl } from '../utils/appRouting';
import {
  buildWhatsAppUrl,
  calculateInstallment,
  formatBRL,
  formatStorage,
} from '../utils/formatters';
import { getColorSwatchHex } from '../utils/catalogVisuals';

interface CatalogDeviceModalProps {
  item: PublicCatalogItem | null;
  storeInfo: PublicStoreInfo;
  initialColor?: string;
  onClose: () => void;
}

export function CatalogDeviceModal({
  item,
  storeInfo,
  initialColor,
  onClose,
}: CatalogDeviceModalProps) {
  const [selectedColor, setSelectedColor] = useState('');
  const [realPhotos, setRealPhotos] = useState<PublicCatalogPhoto[]>([]);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [useOfficialColorPreview, setUseOfficialColorPreview] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const availableColors = useMemo(() => {
    if (!item) return [];
    if (item.condition === 'lacrado' && item.colorVariants && item.colorVariants.length > 0) {
      return item.colorVariants.filter((v) => v.quantity > 0);
    }
    return [{ color: item.color, quantity: 1 }];
  }, [item]);

  useEffect(() => {
    if (!item) return;
    const validInitial =
      initialColor && availableColors.some((v) => v.color === initialColor)
        ? initialColor
        : availableColors[0]?.color || item.color;
    setSelectedColor(validInitial);
    setCopiedSummary(false);
    setCopiedLink(false);
    setActivePhotoIdx(0);
    setUseOfficialColorPreview(false);

    if (!item.hasRealPhotos) {
      setRealPhotos([]);
      return;
    }

    let cancelled = false;
    fetchPublicDeviceGallery(item.deviceId).then((photos) => {
      if (!cancelled) {
        setRealPhotos(photos);
        setActivePhotoIdx(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [item, availableColors, initialColor]);

  useEffect(() => {
    if (!item) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item, onClose]);

  const installment12 = useMemo(() => {
    if (!item) return null;
    return calculateInstallment(
      item.price,
      12,
      storeInfo.installmentRates,
      storeInfo.passCardFeeToCustomer,
      storeInfo.cardFeeCalculationMode
    );
  }, [item, storeInfo.installmentRates, storeInfo.passCardFeeToCustomer, storeInfo.cardFeeCalculationMode]);

  if (!item || !installment12) return null;

  const warrantyDays =
    item.condition === 'lacrado'
      ? storeInfo.warrantyDaysLacrado
      : storeInfo.warrantyDaysSeminovo;
  const conditionLabel = item.condition === 'lacrado' ? 'Lacrado' : 'Seminovo';
  const activeColorVariant = availableColors.find((v) => v.color === selectedColor);
  const deviceUrl = buildCatalogDeviceUrl(item.deviceId);
  const activeRealPhotoUrl =
    !useOfficialColorPreview && realPhotos.length > 0
      ? realPhotos[Math.min(activePhotoIdx, realPhotos.length - 1)]?.dataUrl || null
      : null;

  const feeNote = storeInfo.passCardFeeToCustomer
    ? 'no Visa/MC · com taxas da maquininha'
    : 'no Visa/MC · sem repasse de taxa';

  const messageLines = [
    `Olá! Vi no catálogo da ${storeInfo.storeName} e tenho interesse neste aparelho:`,
    '',
    `*${item.model} — ${formatStorage(item.storageGb)}*`,
    `Condição: ${conditionLabel}${item.condition === 'seminovo' ? ` (Bateria ${item.batteryHealth}%)` : ''}`,
    `Cor desejada: ${selectedColor || item.color}`,
    `Valor à vista/Pix: *${formatBRL(item.price)}*`,
    `Parcelado em 12x: *12x de ${formatBRL(installment12.installmentValue)}* (${storeInfo.passCardFeeToCustomer ? 'Visa/MC c/ taxas' : 'Visa/MC'})`,
    ...(deviceUrl.startsWith('http') ? [`Link: ${deviceUrl}`] : []),
    '',
    'Gostaria de confirmar disponibilidade e ver outras opções de parcelamento.',
  ];
  const whatsAppMessage = messageLines.join('\n');
  const whatsAppUrl = buildWhatsAppUrl(storeInfo.storePhone, whatsAppMessage);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(whatsAppMessage);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      setCopiedSummary(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(deviceUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleSelectColor = (colorName: string) => {
    setSelectedColor(colorName);
    if (realPhotos.length > 0 && item.condition === 'lacrado') {
      setUseOfficialColorPreview(true);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes de ${item.model}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#111114] border border-white/[0.1] text-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 bg-[#111114]/95 backdrop-blur-sm border-b border-white/[0.08]">
          <p className="text-xs text-zinc-400 truncate">
            {conditionLabel} · {formatStorage(item.storageGb)} ·{' '}
            {item.totalStock === 1 ? '1 unidade disponível' : `${item.totalStock} unidades disponíveis`}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              aria-label="Copiar link deste aparelho"
              className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Link copiado</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copiar link</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar detalhes"
              className="w-9 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-300 hover:text-white transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-12 gap-6 p-5 sm:p-7 items-start">
          {/* Left column: Visual & trust facts */}
          <div className="md:col-span-5 space-y-3.5">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#0B0B0E] border border-white/[0.08] relative flex items-center justify-center">
              <CatalogDeviceImage
                model={item.model}
                color={selectedColor || item.color}
                overrideUrl={activeRealPhotoUrl}
                variant="modal"
              />
            </div>

            {realPhotos.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                {realPhotos.map((photo, idx) => {
                  const isActive = !useOfficialColorPreview && activePhotoIdx === idx;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setUseOfficialColorPreview(false);
                        setActivePhotoIdx(idx);
                      }}
                      aria-label={`Ver foto real ${idx + 1}`}
                      className={`w-14 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition-colors ${
                        isActive ? 'border-[#D4AF37]' : 'border-white/[0.1] hover:border-white/[0.3]'
                      }`}
                    >
                      <img
                        src={photo.dataUrl}
                        alt={`Miniatura ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#18181D] border border-white/[0.06] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-zinc-400">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Saúde da bateria</span>
                </div>
                <p className="text-sm font-semibold text-white font-mono-tabular">
                  {item.batteryHealth}%
                </p>
              </div>
              <div className="rounded-xl bg-[#18181D] border border-white/[0.06] p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-zinc-400">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Garantia da loja</span>
                </div>
                <p className="text-sm font-semibold text-white font-mono-tabular">
                  {warrantyDays > 0 ? `${warrantyDays} dias` : 'Sob consulta'}
                </p>
              </div>
            </div>
          </div>

          {/* Right column: Contiguous purchase module */}
          <div className="md:col-span-7 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {item.model}
              </h2>
              <p className="text-sm text-zinc-400">
                {conditionLabel} · {formatStorage(item.storageGb)}
                {item.condition === 'seminovo' ? ` · Bateria ${item.batteryHealth}%` : ' · Lacrado de fábrica'}
              </p>
            </div>

            {/* Price block */}
            <div className="pb-4 border-b border-white/[0.08] space-y-1">
              <p className="text-xs text-zinc-400">À vista no Pix ou dinheiro</p>
              <p className="font-mono-tabular text-3xl font-bold text-[#F3D576] tracking-tight">
                {formatBRL(item.price)}
              </p>
              <p className="font-mono-tabular text-sm text-zinc-200 pt-1">
                ou 12x de{' '}
                <span className="font-semibold text-white">
                  {formatBRL(installment12.installmentValue)}
                </span>
              </p>
              <p className="text-[11px] text-zinc-500">
                Referência {feeNote}. Elo/Amex podem variar.
              </p>
            </div>

            {/* Color selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Cor disponível</span>
                {activeColorVariant && item.condition === 'lacrado' && (
                  <span className="text-zinc-300 font-mono-tabular">
                    {activeColorVariant.quantity === 1
                      ? '1 unidade'
                      : `${activeColorVariant.quantity} unidades`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {availableColors.map((variant) => {
                  const isActive = variant.color === selectedColor;
                  return (
                    <button
                      key={variant.color}
                      type="button"
                      onClick={() => handleSelectColor(variant.color)}
                      className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-2 border transition-all whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-white'
                          : 'bg-[#18181D] border-white/[0.08] text-zinc-300 hover:border-white/[0.2] hover:text-white'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: getColorSwatchHex(variant.color, item.model) }}
                        aria-hidden="true"
                      />
                      <span>{variant.color}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed pt-0.5">
              Para conferir outras opções de parcelamento ou entrada com troca do seu usado, chame direto no WhatsApp.
            </p>

            {/* CTAs */}
            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {whatsAppUrl ? (
                <a
                  href={whatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Ver mais no WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="w-4 h-4 shrink-0" />
                      <span>Mensagem copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>Copiar mensagem do aparelho</span>
                    </>
                  )}
                </button>
              )}

              {whatsAppUrl && (
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-[#18181D] hover:bg-white/[0.08] border border-white/[0.1] text-zinc-200 font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 shrink-0" />
                      <span>Copiar resumo</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
