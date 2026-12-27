import { useState } from 'react';
import { Check, Copy, MessageCircle, ShieldAlert, X } from 'lucide-react';
import { buildCustomerTrackingUrl } from '../utils/trackingSecurity';
import { buildRepairWhatsAppMessage, buildWhatsAppUrl } from '../utils/formatters';
import { formatDateTimeBR } from '../utils/repairWarrantyPdf';
import type { RepairStatus, StoreSettings } from '../types';

export interface OneTimeSharePayload {
  orderCode: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  status: RepairStatus;
  estimatedPrice?: number;
  finalPrice?: number;
  warrantyDays?: number;
  trackingToken: string;
  expiresAt?: Date | null;
  reason: 'created' | 'rotated' | 'migrated';
}

interface OneTimeLinkModalProps {
  payload: OneTimeSharePayload | null;
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function OneTimeLinkModal({
  payload,
  settings,
  onClose,
  onNotify,
}: OneTimeLinkModalProps) {
  const [copied, setCopied] = useState(false);

  if (!payload) return null;

  const trackingUrl = buildCustomerTrackingUrl(payload.trackingToken);
  const title =
    payload.reason === 'created'
      ? `OS ${payload.orderCode} criada`
      : payload.reason === 'migrated'
        ? `Link seguro ativado (${payload.orderCode})`
        : `Novo link gerado (${payload.orderCode})`;

  const subtitle =
    payload.reason === 'created'
      ? 'Envie este link ao cliente agora. Por segurança, o sistema guarda apenas o hash criptográfico e este endereço não será exibido novamente.'
      : payload.reason === 'migrated'
        ? 'O link antigo foi substituído e desativado. Envie o novo endereço seguro ao cliente agora — ele não será exibido novamente.'
        : 'O link anterior foi revogado imediatamente. Envie o novo endereço ao cliente agora — ele não será exibido novamente.';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trackingUrl);
      setCopied(true);
      onNotify('success', 'Link seguro copiado!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onNotify('error', 'Não foi possível copiar automaticamente. Selecione o link acima.');
    }
  };

  const whatsappText = buildRepairWhatsAppMessage(
    {
      orderCode: payload.orderCode,
      customerName: payload.customerName,
      deviceModel: payload.deviceModel,
      status: payload.status,
      estimatedPrice: payload.estimatedPrice,
      finalPrice: payload.finalPrice,
      warrantyDays: payload.warrantyDays,
    },
    settings.storeName,
    settings.storeAddress,
    trackingUrl
  );
  const whatsappHref = buildWhatsAppUrl(payload.customerPhone, whatsappText);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#121216] border border-[#D4AF37]/40 p-6 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#D4AF37]">
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Exibição única</span>
            </div>
            <h2 className="font-display text-lg font-bold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar aviso"
            className="min-w-[36px] min-h-[36px] rounded-xl text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">{subtitle}</p>

        <div className="rounded-xl bg-[#09090B] border border-[#26262E] p-3 space-y-1.5">
          <p className="text-[11px] text-zinc-500">Link de acompanhamento (somente leitura)</p>
          <p className="text-xs font-mono-tabular text-[#D4AF37] break-all select-all">
            {trackingUrl}
          </p>
          {payload.expiresAt && (
            <p className="text-[11px] text-zinc-500">
              Válido até {formatDateTimeBR(payload.expiresAt)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copiado' : 'Copiar link'}</span>
          </button>
          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Enviar WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] border border-[#26262E] text-zinc-500 text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Sem telefone</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-bold transition-colors"
        >
          Já copiei / enviei — Fechar
        </button>
      </div>
    </div>
  );
}
