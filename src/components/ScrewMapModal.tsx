import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { ScrewMapHub } from './ScrewMapHub';

interface ScrewMapModalProps {
  open: boolean;
  deviceModel?: string | null;
  orderCode?: string | null;
  repairId?: string | null;
  onClose: () => void;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ScrewMapModal({
  open,
  deviceModel,
  orderCode,
  repairId,
  onClose,
  onNotify,
}: ScrewMapModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  const storageScope = repairId ? `os-${repairId}` : 'global';
  const contextLabel = [orderCode, deviceModel].filter(Boolean).join(' · ');

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 backdrop-blur-sm p-0 sm:p-3 print:static print:bg-white print:p-0 print:block"
      role="dialog"
      aria-modal="true"
      aria-label="Mapa de parafusos da OS"
      onClick={onClose}
    >
      <div
        className="w-full h-[100dvh] sm:h-[96dvh] sm:max-w-[1440px] flex flex-col bg-[#0C0C0F] sm:border border-white/[0.1] sm:rounded-2xl shadow-2xl overflow-hidden print:h-auto print:max-w-none print:border-0 print:rounded-none print:bg-white print:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
              Mapa de Parafusos
            </h2>
            {contextLabel && (
              <p className="text-xs text-zinc-400 truncate font-mono-tabular">
                {contextLabel}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar mapa de parafusos"
              className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 print:p-0 print:overflow-visible">
          <ScrewMapHub
            deviceModel={deviceModel}
            storageScope={storageScope}
            contextLabel={contextLabel || undefined}
            compactHeader
            onNotify={onNotify}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
