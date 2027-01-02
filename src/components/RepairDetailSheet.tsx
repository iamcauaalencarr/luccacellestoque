import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  LayoutGrid,
  Lock,
  MessageCircle,
  Pencil,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type RepairOrder,
  type RepairStatus,
  type StoreSettings,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  deleteRepairOrder,
  formatRepairActionError,
  revokeRepairTrackingLink,
  rotateRepairTrackingLink,
  updateRepairStatus,
} from '../services/repairService';
import {
  buildRepairTrackingUrl,
  buildRepairWhatsAppMessage,
  buildWhatsAppUrl,
  formatBRL,
  formatStorage,
  formatTimestamp,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUS_ORDER,
  REPAIR_STATUS_SHORT_LABELS,
} from '../utils/formatters';
import { formatDateTimeBR, timestampToDate } from '../utils/repairWarrantyPdf';
import { isTrackingExpired } from '../utils/trackingSecurity';
import { getLocalRepairTrackingUrl } from '../utils/localRepairLinks';
import type { OneTimeSharePayload } from './OneTimeLinkModal';
import { RepairStatusBadge, REPAIR_STATUS_STYLES } from './RepairStatusBadge';
import { RepairPhotosSection } from './RepairPhotosSection';
import { RepairChecklistSection } from './RepairChecklistSection';
import { RepairWarrantySheet } from './RepairWarrantySheet';
import { ScrewMapModal } from './ScrewMapModal';

interface RepairDetailSheetProps {
  repair: RepairOrder | null;
  settings: StoreSettings;
  onClose: () => void;
  onEdit: (repair: RepairOrder) => void;
  onLinkRotated?: (repairId: string, payload: OneTimeSharePayload) => void;
  onDeleted?: (repairId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RepairDetailSheet({
  repair,
  settings,
  onClose,
  onEdit,
  onLinkRotated,
  onDeleted,
  onNotify,
}: RepairDetailSheetProps) {
  const { profile } = useAuth();
  const [customerNote, setCustomerNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState<RepairStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [managingLink, setManagingLink] = useState<'revoke' | 'rotate' | null>(null);
  const [confirmLinkAction, setConfirmLinkAction] = useState<'revoke' | 'rotate' | null>(null);
  const [warrantyModal, setWarrantyModal] = useState<{
    open: boolean;
    justDelivered: boolean;
    deliveredAtFallback: Date | null;
  }>({ open: false, justDelivered: false, deliveredAtFallback: null });
  const [screwMapOpen, setScrewMapOpen] = useState(false);

  useEffect(() => {
    if (!repair) return;
    setCustomerNote('');
    setConfirmDelete(false);
    setCopied(false);
    setManagingLink(null);
    setConfirmLinkAction(null);
    setWarrantyModal({ open: false, justDelivered: false, deliveredAtFallback: null });
    setScrewMapOpen(false);
  }, [repair?.id]);

  useEffect(() => {
    if (!repair) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !updatingStatus &&
        !deleting &&
        !managingLink &&
        !warrantyModal.open &&
        !screwMapOpen
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [repair, updatingStatus, deleting, managingLink, warrantyModal.open, screwMapOpen, onClose]);

  if (!repair || !profile) return null;

  const isAdmin = profile.role === 'admin';
  const isLegacyLink = Boolean(repair.trackingToken && !repair.trackingTokenHash);
  const isRevoked = repair.trackingRevoked === true;
  const isExpired = isTrackingExpired({ expiresAt: repair.trackingExpiresAt });
  const expiresDate = timestampToDate(repair.trackingExpiresAt);
  const legacyTrackingUrl = repair.trackingToken
    ? buildRepairTrackingUrl(repair.trackingToken)
    : '';
  const localTrackingUrl =
    !isLegacyLink && !isRevoked && !isExpired ? getLocalRepairTrackingUrl(repair.id) : null;
  const canShareLegacyUrl = isLegacyLink && !isRevoked && !isExpired && Boolean(legacyTrackingUrl);
  const activeTrackingUrl = canShareLegacyUrl ? legacyTrackingUrl : localTrackingUrl || '';
  const canShareUrl = Boolean(activeTrackingUrl);
  const whatsappMessage = buildRepairWhatsAppMessage(
    {
      ...repair,
      trackingToken: canShareLegacyUrl ? repair.trackingToken : undefined,
    },
    settings.storeName || 'Lucca Cell',
    settings.storeAddress,
    localTrackingUrl || undefined
  );
  const whatsappUrl = buildWhatsAppUrl(repair.customerPhone, whatsappMessage);
  const displayedPrice = repair.finalPrice ?? repair.estimatedPrice;

  const handleCopyLink = async () => {
    if (!canShareUrl) return;
    try {
      await navigator.clipboard.writeText(activeTrackingUrl);
      setCopied(true);
      onNotify('success', `Link da ${repair.orderCode} copiado!`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o link.');
    }
  };

  const handleRevokeLink = async () => {
    setConfirmLinkAction(null);
    setManagingLink('revoke');
    try {
      await revokeRepairTrackingLink(repair, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onNotify('success', `Link da ${repair.orderCode} revogado imediatamente.`);
    } catch (error) {
      onNotify('error', formatRepairActionError(error, 'Não foi possível revogar o link.'));
    } finally {
      setManagingLink(null);
    }
  };

  const handleRotateLink = async () => {
    setConfirmLinkAction(null);
    setManagingLink('rotate');
    try {
      const result = await rotateRepairTrackingLink(repair, settings, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onLinkRotated?.(repair.id, {
        orderCode: repair.orderCode,
        customerName: repair.customerName,
        customerPhone: repair.customerPhone,
        deviceModel: repair.deviceModel,
        status: repair.status,
        estimatedPrice: repair.estimatedPrice,
        finalPrice: repair.finalPrice,
        warrantyDays: repair.warrantyDays,
        trackingToken: result.trackingToken,
        expiresAt: result.trackingExpiresAt,
        reason: result.migrated ? 'migrated' : 'rotated',
      });
      onNotify(
        'success',
        result.migrated
          ? `${repair.orderCode} migrada para link seguro (hash SHA-256).`
          : `Novo link seguro gerado para ${repair.orderCode}.`
      );
    } catch (error) {
      onNotify('error', formatRepairActionError(error, 'Não foi possível gerar novo link.'));
    } finally {
      setManagingLink(null);
    }
  };

  const handleChangeStatus = async (nextStatus: RepairStatus) => {
    if (nextStatus === repair.status && !customerNote.trim()) return;
    setUpdatingStatus(nextStatus);
    try {
      const wasDelivered = repair.status === 'entregue';
      const result = await updateRepairStatus(repair, nextStatus, customerNote, settings, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      setCustomerNote('');
      if (nextStatus === 'entregue') {
        setWarrantyModal({
          open: true,
          justDelivered: !wasDelivered,
          deliveredAtFallback: new Date(),
        });
      }
      if (result.warning) {
        onNotify('info', result.warning);
      } else if (nextStatus === 'entregue') {
        onNotify(
          'success',
          `${repair.orderCode} marcada como ENTREGUE! Certificado de garantia pronto para envio em PDF.`
        );
      } else if (nextStatus === 'pronto') {
        onNotify(
          'success',
          `${repair.orderCode} marcada como PRONTA! Agora você pode avisar o cliente no WhatsApp.`
        );
      } else {
        onNotify(
          'success',
          `Status de ${repair.orderCode} atualizado para ${REPAIR_STATUS_LABELS[nextStatus]}.`
        );
      }
    } catch (error) {
      onNotify('error', formatRepairActionError(error, 'Não foi possível atualizar o status.'));
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleDelete = async () => {
    if (!isAdmin) return;
    setDeleting(true);
    try {
      await deleteRepairOrder(repair, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onDeleted?.(repair.id);
      onNotify('success', `OS ${repair.orderCode} removida.`);
      onClose();
    } catch (error) {
      onNotify(
        'error',
        formatRepairActionError(error, 'Não foi possível remover a ordem de serviço.')
      );
    } finally {
      setDeleting(false);
    }
  };

  const timelineItems = [...(repair.timeline || [])].reverse();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-detail-title"
      onClick={() => !updatingStatus && !deleting && onClose()}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#26262E] flex items-start justify-between gap-3 shrink-0">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/35 text-[#D4AF37]">
                {repair.orderCode}
              </span>
              <RepairStatusBadge status={repair.status} />
            </div>
            <h2
              id="repair-detail-title"
              className="font-display text-lg font-bold text-white truncate"
            >
              {repair.deviceModel}
              {repair.deviceStorageGb ? ` · ${formatStorage(repair.deviceStorageGb)}` : ''}
            </h2>
            <p className="text-xs text-zinc-400">
              {repair.customerName}
              {repair.deviceColor ? ` · ${repair.deviceColor}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A20] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4 space-y-5">
          {/* Customer Tracking Link Card */}
          <div className="rounded-2xl bg-[#0D0D11] border border-[#D4AF37]/35 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#D4AF37]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                  Link exclusivo do cliente
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {isLegacyLink && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 font-medium">
                    Link legado
                  </span>
                )}
                {isRevoked ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/35 text-red-300 font-medium">
                    Revogado
                  </span>
                ) : isExpired ? (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 font-medium">
                    Expirado
                  </span>
                ) : (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-300 font-medium">
                    Ativo · Somente leitura
                  </span>
                )}
              </div>
            </div>

            {isLegacyLink ? (
              <>
                {canShareLegacyUrl ? (
                  <div className="flex items-center gap-2 rounded-xl bg-[#16161C] border border-[#26262E] px-3 py-2.5">
                    <span className="text-xs font-mono-tabular text-zinc-300 truncate flex-1 select-all">
                      {legacyTrackingUrl}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      aria-label="Copiar link"
                      className="shrink-0 min-h-[34px] px-3 rounded-lg bg-[#22222C] hover:bg-[#2C2C38] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3 py-2.5 text-xs text-red-200">
                    Este link legado está {isRevoked ? 'revogado' : 'expirado'} e não pode mais ser compartilhado.
                  </div>
                )}

                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-amber-100/90 leading-relaxed">
                    Esta OS foi criada antes da proteção por hash. O link antigo continua
                    funcionando para o cliente, ou você pode migrá-lo para um link seguro de
                    32 bytes (com validade e hash SHA-256).
                  </p>
                </div>
              </>
            ) : localTrackingUrl ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 rounded-xl bg-[#16161C] border border-[#26262E] px-3 py-2.5">
                  <span className="text-xs font-mono-tabular text-zinc-300 truncate flex-1 select-all">
                    {localTrackingUrl}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    aria-label="Copiar link"
                    className="shrink-0 min-h-[34px] px-3 rounded-lg bg-[#22222C] hover:bg-[#2C2C38] text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="rounded-xl bg-[#16161C] border border-[#26262E] px-3.5 py-2.5 space-y-0.5">
                  <p className="text-[11px] text-zinc-300 leading-relaxed">
                    <strong className="text-emerald-300">Salvo só neste aparelho</strong> — o link
                    completo não fica gravado no banco de dados por segurança.
                  </p>
                  {expiresDate && (
                    <p className="text-[11px] text-zinc-500 font-mono-tabular">
                      Validade: {formatDateTimeBR(expiresDate)}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[#16161C] border border-[#26262E] px-3.5 py-3 space-y-1">
                <p className="text-xs text-zinc-200 font-medium">
                  Token protegido por hash SHA-256 (salvo só no aparelho de origem)
                </p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {isRevoked
                    ? 'Este link foi revogado. Gere um novo link abaixo se precisar liberar acesso novamente.'
                    : isExpired
                      ? 'Este link expirou. Gere um novo link abaixo para continuar o acompanhamento.'
                      : 'Esta OS foi aberta em outro aparelho ou após limpeza do navegador. Para reenviar um link ao cliente, gere um novo abaixo (o anterior é desativado).'}
                </p>
                {expiresDate && (
                  <p className="text-[11px] text-zinc-500 font-mono-tabular pt-0.5">
                    Validade: {formatDateTimeBR(expiresDate)}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              {whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                    repair.status === 'pronto'
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                      : 'bg-emerald-600/90 hover:bg-emerald-500 text-white'
                  }`}
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {repair.status === 'pronto'
                      ? 'Avisar que ficou pronto'
                      : canShareUrl
                        ? 'Enviar no WhatsApp'
                        : 'Atualizar no WhatsApp'}
                  </span>
                </a>
              ) : (
                <span className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] text-zinc-500 text-xs flex items-center justify-center">
                  Sem WhatsApp
                </span>
              )}

              {canShareUrl ? (
                <a
                  href={activeTrackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#25252E] border border-[#26262E] text-zinc-200 text-xs font-medium flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" />
                  <span>Abrir visão do cliente</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={Boolean(managingLink)}
                  onClick={() => setConfirmLinkAction('rotate')}
                  className="min-h-[44px] px-3 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${managingLink === 'rotate' ? 'animate-spin' : ''}`} />
                  <span>{managingLink === 'rotate' ? 'Gerando...' : 'Gerar novo link'}</span>
                </button>
              )}
            </div>

            {confirmLinkAction && (
              <div className={`rounded-xl border p-3 space-y-2.5 ${
                confirmLinkAction === 'revoke'
                  ? 'bg-red-500/10 border-red-500/35'
                  : 'bg-amber-500/10 border-amber-500/35'
              }`}>
                <p className={`text-xs leading-relaxed ${
                  confirmLinkAction === 'revoke' ? 'text-red-100' : 'text-amber-100'
                }`}>
                  {confirmLinkAction === 'revoke'
                    ? 'Revogar este link imediatamente? O cliente perderá o acesso ao acompanhamento online.'
                    : isLegacyLink
                      ? 'Migrar esta OS para um novo link seguro SHA-256? O link legado atual será desativado.'
                      : 'Gerar um novo link seguro? O link anterior será desativado imediatamente.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(managingLink)}
                    onClick={confirmLinkAction === 'revoke' ? handleRevokeLink : handleRotateLink}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                      confirmLinkAction === 'revoke'
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-[#D4AF37] hover:bg-[#E5C158] text-black'
                    }`}
                  >
                    {confirmLinkAction === 'revoke'
                      ? 'Confirmar revogação'
                      : isLegacyLink
                        ? 'Confirmar migração'
                        : 'Confirmar novo link'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(managingLink)}
                    onClick={() => setConfirmLinkAction(null)}
                    className="min-h-[38px] px-3 rounded-lg bg-[#1A1A20] hover:bg-[#25252E] text-zinc-200 text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {canShareUrl && (
                <button
                  type="button"
                  disabled={Boolean(managingLink)}
                  onClick={() => setConfirmLinkAction('rotate')}
                  className="min-h-[40px] px-3 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${managingLink === 'rotate' ? 'animate-spin' : ''}`} />
                  <span>
                    {managingLink === 'rotate'
                      ? canShareLegacyUrl
                        ? 'Migrando...'
                        : 'Gerando...'
                      : canShareLegacyUrl
                        ? 'Migrar para link seguro'
                        : 'Gerar novo link'}
                  </span>
                </button>
              )}

              {!isRevoked && (
                <button
                  type="button"
                  disabled={Boolean(managingLink)}
                  onClick={() => setConfirmLinkAction('revoke')}
                  className={`min-h-[40px] px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60 ${
                    canShareUrl ? '' : 'sm:col-span-2'
                  }`}
                >
                  <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                  <span>{managingLink === 'revoke' ? 'Revogando...' : 'Revogar link'}</span>
                </button>
              )}
            </div>

            {repair.status === 'entregue' && (
              <button
                type="button"
                onClick={() =>
                  setWarrantyModal({
                    open: true,
                    justDelivered: false,
                    deliveredAtFallback: null,
                  })
                }
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/45 text-[#D4AF37] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Ver Garantia / PDF</span>
              </button>
            )}
          </div>

          {/* Update Status Section */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400 block">
              Atualizar status (reflete ao vivo no link)
            </label>

            <input
              type="text"
              maxLength={SCHEMA_LIMITS.REPAIR_NOTES_MAX}
              value={customerNote}
              onChange={(e) => setCustomerNote(e.target.value)}
              placeholder="Recado opcional ao cliente (ex: Tela trocada e testada)"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37]"
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {REPAIR_STATUS_ORDER.map((st) => {
                const style = REPAIR_STATUS_STYLES[st];
                const isCurrent = st === repair.status;
                const isSavingThis = updatingStatus === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={Boolean(updatingStatus)}
                    onClick={() => handleChangeStatus(st)}
                    className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-60 ${
                      isCurrent
                        ? `${style.bg} ${style.border} ${style.text} ring-1 ring-current`
                        : 'bg-[#0D0D11] border-[#26262E] text-zinc-400 hover:text-white hover:border-zinc-500'
                    }`}
                  >
                    {isSavingThis ? 'Salvando...' : REPAIR_STATUS_SHORT_LABELS[st]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* OS Info */}
          <div className="rounded-2xl bg-[#0D0D11] border border-[#26262E] p-4 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#26262E]">
              <div className="flex items-center gap-2 text-zinc-300">
                <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="font-mono-tabular text-xs">{repair.customerPhone}</span>
              </div>
              {displayedPrice !== undefined && displayedPrice > 0 && (
                <div className="text-right">
                  <span className="text-[11px] text-zinc-500 mr-1.5">
                    {repair.finalPrice !== undefined ? 'Final:' : 'Previsto:'}
                  </span>
                  <span className="font-mono-tabular font-bold text-[#D4AF37]">
                    {formatBRL(displayedPrice)}
                  </span>
                </div>
              )}
            </div>

            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                Defeito / serviço
              </p>
              <p className="text-zinc-200 leading-relaxed">{repair.problemDescription}</p>
            </div>

            {repair.publicNotes && (
              <div>
                <p className="text-[11px] uppercase tracking-wider text-emerald-400 mb-1">
                  Recado visível ao cliente
                </p>
                <p className="text-zinc-200 leading-relaxed">{repair.publicNotes}</p>
              </div>
            )}

            {(repair.internalNotes || repair.imei) && (
              <div className="rounded-xl bg-[#16161C] border border-[#26262E] p-3 space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                  <Lock className="w-3 h-3 text-zinc-500" />
                  <span>Dados internos (não visíveis ao cliente)</span>
                </p>
                {repair.imei && (
                  <p className="text-xs font-mono-tabular text-zinc-300">IMEI: {repair.imei}</p>
                )}
                {repair.internalNotes && (
                  <p className="text-xs text-zinc-300 leading-relaxed">{repair.internalNotes}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-3 text-xs text-zinc-400 pt-1">
              {repair.estimatedReadyLabel && <span>Previsão: {repair.estimatedReadyLabel}</span>}
              {repair.warrantyDays === undefined ? (
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  90 dias de garantia (padrão)
                </span>
              ) : repair.warrantyDays > 0 ? (
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  {repair.warrantyDays} dias de garantia
                </span>
              ) : null}
              <span>Aberta em {formatTimestamp(repair.createdAt)}</span>
            </div>

            <button
              type="button"
              onClick={() => setScrewMapOpen(true)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#16161C] hover:bg-[#1E1E26] border border-[#26262E] hover:border-[#D4AF37]/40 text-zinc-100 text-xs font-semibold flex items-center justify-between gap-2 transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <LayoutGrid className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Abrir mapa de parafusos ({repair.deviceModel})</span>
              </span>
              <span className="text-[11px] text-[#D4AF37] font-medium shrink-0">Bancada →</span>
            </button>
          </div>

          {/* Inspection Checklist (Entrada / Entrega) */}
          <RepairChecklistSection
            mode="live"
            repair={repair}
            actor={{
              uid: profile.uid,
              displayName: profile.displayName,
              role: profile.role,
            }}
            defaultTab={
              repair.status === 'entregue' || repair.status === 'pronto'
                ? 'entrega'
                : 'entrada'
            }
            onNotify={onNotify}
          />

          {/* Condition Photos */}
          <RepairPhotosSection
            mode="live"
            repair={repair}
            actor={{
              uid: profile.uid,
              displayName: profile.displayName,
              role: profile.role,
            }}
            defaultStage={
              repair.status === 'entregue' || repair.status === 'pronto'
                ? 'entrega'
                : repair.status === 'recebido'
                  ? 'entrada'
                  : 'bancada'
            }
            onNotify={onNotify}
          />

          {/* History */}
          {timelineItems.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Histórico
                </h3>
                <span className="text-[11px] text-zinc-500 font-mono-tabular">
                  {timelineItems.length}/{SCHEMA_LIMITS.REPAIR_TIMELINE_MAX}
                </span>
              </div>
              {timelineItems.length >= SCHEMA_LIMITS.REPAIR_TIMELINE_MAX && (
                <p className="text-[11px] text-amber-300/90 leading-relaxed">
                  Limite de {SCHEMA_LIMITS.REPAIR_TIMELINE_MAX} registros atingido — novas
                  atualizações podem compactar os registros intermediários mais antigos.
                </p>
              )}
              <div className="space-y-2">
                {timelineItems.map((entry, idx) => (
                  <div
                    key={`${entry.at}-${idx}`}
                    className="rounded-xl bg-[#0D0D11] border border-[#26262E] px-3.5 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{entry.label}</p>
                      {entry.note && <p className="text-xs text-zinc-400 mt-0.5">{entry.note}</p>}
                    </div>
                    <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0">
                      {new Intl.DateTimeFormat('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(entry.at))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Footer actions */}
          <div className="pt-2 border-t border-[#26262E] flex flex-wrap items-center justify-between gap-2.5">
            {isAdmin ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDelete}
                    className="min-h-[40px] px-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                  >
                    {deleting ? 'Excluindo...' : 'Confirmar exclusão'}
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#1A1A20] text-zinc-300 text-xs"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[40px] px-3.5 rounded-xl text-red-400 hover:bg-red-500/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir OS</span>
                </button>
              )
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => onEdit(repair)}
              className="min-h-[42px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242D] border border-[#26262E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Editar dados da OS</span>
            </button>
          </div>
        </div>
      </div>

      <RepairWarrantySheet
        repair={warrantyModal.open ? repair : null}
        settings={settings}
        justDelivered={warrantyModal.justDelivered}
        deliveredAtFallback={warrantyModal.deliveredAtFallback}
        onClose={() =>
          setWarrantyModal({ open: false, justDelivered: false, deliveredAtFallback: null })
        }
        onNotify={onNotify}
      />

      <ScrewMapModal
        open={screwMapOpen}
        deviceModel={repair.deviceModel}
        orderCode={repair.orderCode}
        repairId={repair.id}
        onClose={() => setScrewMapOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
