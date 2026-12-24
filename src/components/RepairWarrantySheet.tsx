import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { RepairOrder, StoreSettings } from '../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatStorage,
  formatTitleName,
} from '../utils/formatters';
import {
  buildRepairWarrantyPdfBlob,
  buildRepairWarrantyText,
  getEffectiveWarrantyTerms,
  getRepairWarrantyDetails,
  triggerBlobDownload,
} from '../utils/repairWarrantyPdf';

interface RepairWarrantySheetProps {
  repair: RepairOrder | null;
  settings: StoreSettings;
  justDelivered?: boolean;
  /** Optional local delivery timestamp used immediately after marking as delivered before Firestore serverTimestamp arrives. */
  deliveredAtFallback?: Date | null;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RepairWarrantySheet({
  repair,
  settings,
  justDelivered = false,
  deliveredAtFallback = null,
  onClose,
  onNotify,
}: RepairWarrantySheetProps) {
  const [copied, setCopied] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  useEffect(() => {
    if (!repair) return;
    setCopied(false);
    setGeneratingPdf(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generatingPdf) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [repair, generatingPdf, onClose]);

  if (!repair) return null;

  const details = getRepairWarrantyDetails(repair, deliveredAtFallback);
  const terms = getEffectiveWarrantyTerms(settings.warrantyTerms);
  const messageText = buildRepairWarrantyText(repair, settings, deliveredAtFallback);
  const whatsappUrl = buildWhatsAppUrl(repair.customerPhone, messageText);
  const displayedPrice = repair.finalPrice ?? repair.estimatedPrice;
  const specs = [
    repair.deviceStorageGb ? formatStorage(repair.deviceStorageGb) : '',
    repair.deviceColor ? formatTitleName(repair.deviceColor) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const handleDownloadPdf = () => {
    try {
      setGeneratingPdf(true);
      const { blob, filename } = buildRepairWarrantyPdfBlob(
        repair,
        settings,
        deliveredAtFallback
      );
      triggerBlobDownload(blob, filename);
      onNotify('success', `PDF ${filename} baixado com sucesso.`);
    } catch {
      onNotify('error', 'Não foi possível gerar o PDF da garantia.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleSendPdfToClient = async () => {
    setGeneratingPdf(true);
    try {
      const { blob, filename } = buildRepairWarrantyPdfBlob(
        repair,
        settings,
        deliveredAtFallback
      );
      const pdfFile = new File([blob], filename, { type: 'application/pdf' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        typeof navigator.share === 'function' &&
        navigator.canShare({ files: [pdfFile] })
      ) {
        await navigator.share({
          title: `Garantia ${repair.orderCode} - ${repair.deviceModel}`,
          text: messageText,
          files: [pdfFile],
        });
        onNotify('success', 'PDF da garantia enviado para compartilhamento!');
      } else {
        triggerBlobDownload(blob, filename);
        onNotify(
          'info',
          `PDF ${filename} baixado! Anexe o arquivo na conversa do WhatsApp do cliente.`
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        try {
          const { blob, filename } = buildRepairWarrantyPdfBlob(
            repair,
            settings,
            deliveredAtFallback
          );
          triggerBlobDownload(blob, filename);
          onNotify(
            'info',
            `PDF ${filename} baixado! Envie o arquivo no WhatsApp do cliente.`
          );
        } catch {
          onNotify('error', 'Não foi possível gerar ou compartilhar o PDF.');
        }
      }
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopied(true);
      onNotify('success', 'Resumo da garantia copiado.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o resumo.');
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !generatingPdf) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-warranty-title"
    >
      <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <h2
              id="repair-warranty-title"
              className="font-display text-base sm:text-lg font-bold text-white truncate"
            >
              {justDelivered ? 'OS Entregue · Garantia' : 'Certificado de Garantia'}
            </h2>
          </div>
          <button
            type="button"
            disabled={generatingPdf}
            onClick={onClose}
            aria-label="Fechar garantia"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {/* Digital Warranty Card */}
          <div className="rounded-2xl bg-[#09090B] border border-[#D4AF37]/40 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#202028]">
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-[#D4AF37] uppercase tracking-wide truncate">
                  {settings.storeName || 'Lucca Cell'}
                </p>
                <p className="text-[11px] text-zinc-400">
                  Garantia Pós-Entrega · Reparo
                  {settings.storeDocument ? ` · ${settings.storeDocument}` : ''}
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] text-zinc-400 shrink-0">
                {repair.orderCode}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-zinc-400">Cliente</span>
                <span className="text-white font-medium text-right">
                  {formatTitleName(repair.customerName)}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-zinc-400">Aparelho</span>
                <span className="text-white font-semibold text-right">
                  {repair.deviceModel}
                  {specs ? ` · ${specs}` : ''}
                </span>
              </div>
              {repair.imei && (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-zinc-400">IMEI / Serial</span>
                  <span className="text-zinc-200 font-mono-tabular">{repair.imei}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-zinc-400 shrink-0">Serviço</span>
                <span className="text-zinc-200 text-right">{repair.problemDescription}</span>
              </div>
              {displayedPrice !== undefined && displayedPrice > 0 && (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-zinc-400">Valor</span>
                  <span className="text-[#D4AF37] font-mono-tabular font-bold text-sm">
                    {formatBRL(displayedPrice)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-[#202028]">
                <span className="text-zinc-400">Data da entrega</span>
                <span className="text-white font-mono-tabular font-semibold">
                  {details.deliveredDateTimeLabel}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#202028] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] text-zinc-400">Validade da garantia</p>
                  <p className="text-xs font-semibold text-white font-mono-tabular">
                    {details.days > 0
                      ? `${details.days} dias · até ${details.formattedEnd}`
                      : 'Sem garantia adicional registrada'}
                  </p>
                </div>
                {details.days > 0 && (
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      details.isActive ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {details.isActive
                      ? `Ativa · ${details.daysRemaining}d`
                      : 'Expirada'}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">{terms}</p>
            </div>
          </div>

          {/* Primary Action: Send real PDF */}
          <div className="space-y-2">
            <button
              type="button"
              disabled={generatingPdf}
              onClick={handleSendPdfToClient}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              {generatingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Send className="w-4 h-4 shrink-0" />
              )}
              <span>
                {generatingPdf ? 'Gerando PDF...' : 'Enviar PDF ao cliente'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Abrir WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" />
                  )}
                  <span>{copied ? 'Copiado!' : 'Copiar texto'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={generatingPdf}
                onClick={handleDownloadPdf}
                className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Baixar PDF</span>
              </button>
            </div>

            {whatsappUrl && (
              <button
                type="button"
                onClick={handleCopyText}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{copied ? 'Texto copiado!' : 'Copiar resumo da garantia'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
