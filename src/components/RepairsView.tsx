import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import type { RepairOrder, RepairStatus, StoreSettings } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { formatRepairActionError, updateRepairStatus } from '../services/repairService';
import {
  buildRepairTrackingUrl,
  buildRepairWhatsAppMessage,
  buildWhatsAppUrl,
  formatBRL,
  formatShortDate,
  formatStorage,
  REPAIR_STATUS_LABELS,
} from '../utils/formatters';
import { NEXT_REPAIR_STATUS, RepairStatusBadge } from './RepairStatusBadge';
import { isTrackingExpired } from '../utils/trackingSecurity';
import { getLocalRepairTrackingUrl } from '../utils/localRepairLinks';

type RepairFilter = 'abertos' | 'aguardando_peca' | 'prontos' | 'entregues' | 'cancelados' | 'todos';

interface RepairsViewProps {
  repairs: RepairOrder[];
  settings: StoreSettings;
  loading: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onAddRepair: () => void;
  onSelectRepair: (repair: RepairOrder) => void;
  onDelivered?: (repair: RepairOrder) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function RepairsView({
  repairs,
  settings,
  loading,
  hasMore = false,
  onLoadMore,
  onAddRepair,
  onSelectRepair,
  onDelivered,
  onNotify,
}: RepairsViewProps) {
  const { profile } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RepairFilter>('abertos');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let abertos = 0;
    let aguardandoPeca = 0;
    let prontos = 0;
    let entregues = 0;
    let cancelados = 0;

    for (const r of repairs) {
      if (r.status === 'pronto') {
        prontos += 1;
        abertos += 1;
      } else if (r.status === 'entregue') {
        entregues += 1;
      } else if (r.status === 'cancelado') {
        cancelados += 1;
      } else {
        abertos += 1;
        if (r.status === 'aguardando_peca') aguardandoPeca += 1;
      }
    }
    return { abertos, aguardandoPeca, prontos, entregues, cancelados, todos: repairs.length };
  }, [repairs]);

  const filteredRepairs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return repairs.filter((r) => {
      if (filter === 'abertos' && (r.status === 'entregue' || r.status === 'cancelado')) {
        return false;
      }
      if (filter === 'aguardando_peca' && r.status !== 'aguardando_peca') return false;
      if (filter === 'prontos' && r.status !== 'pronto') return false;
      if (filter === 'entregues' && r.status !== 'entregue') return false;
      if (filter === 'cancelados' && r.status !== 'cancelado') return false;

      if (!q) return true;
      return (
        r.orderCode.toLowerCase().includes(q) ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerPhone.toLowerCase().includes(q) ||
        r.deviceModel.toLowerCase().includes(q) ||
        r.problemDescription.toLowerCase().includes(q) ||
        (r.imei || '').toLowerCase().includes(q)
      );
    });
  }, [repairs, search, filter]);

  const getResolvedTrackingUrl = (repair: RepairOrder): string | null => {
    const isBlocked =
      repair.trackingRevoked === true || isTrackingExpired({ expiresAt: repair.trackingExpiresAt });
    if (isBlocked) return null;
    if (repair.trackingTokenHash) {
      return getLocalRepairTrackingUrl(repair.id);
    }
    return repair.trackingToken ? buildRepairTrackingUrl(repair.trackingToken) : null;
  };

  const handleCopyLink = async (repair: RepairOrder, e: React.MouseEvent) => {
    e.stopPropagation();
    const url = getResolvedTrackingUrl(repair);
    if (!url) {
      onSelectRepair(repair);
      onNotify(
        'info',
        repair.trackingRevoked || isTrackingExpired({ expiresAt: repair.trackingExpiresAt })
          ? 'Link anterior revogado ou expirado. Abra a OS para gerar um novo link seguro.'
          : 'Por segurança, o link fica salvo só no aparelho que o criou. Abra a OS para gerar um novo.'
      );
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(repair.id);
      onNotify('success', `Link de ${repair.orderCode} copiado!`);
      setTimeout(() => setCopiedId((prev) => (prev === repair.id ? null : prev)), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o link.');
    }
  };

  const handleQuickAdvance = async (
    repair: RepairOrder,
    nextStatus: RepairStatus,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (!profile) return;
    setAdvancingId(repair.id);
    try {
      const result = await updateRepairStatus(repair, nextStatus, '', settings, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      if (nextStatus === 'entregue') {
        onDelivered?.({ ...repair, status: 'entregue' });
      }
      if (result.warning) {
        onNotify('info', result.warning);
      } else {
        onNotify(
          'success',
          nextStatus === 'entregue'
            ? `${repair.orderCode} marcada como ENTREGUE! Certificado de garantia pronto.`
            : nextStatus === 'pronto'
              ? `${repair.orderCode} marcada como PRONTA para retirada!`
              : `${repair.orderCode} atualizada para ${REPAIR_STATUS_LABELS[nextStatus]}.`
        );
      }
    } catch (error) {
      onNotify('error', formatRepairActionError(error, 'Não foi possível atualizar o status.'));
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            Reparos & Assistência
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Cadastre ordens de serviço e envie um link exclusivo ao cliente
          </p>
        </div>
        <button
          type="button"
          onClick={onAddRepair}
          className="min-h-[46px] px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.98] shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Nova OS</span>
        </button>
      </div>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setFilter('abertos')}
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            filter === 'abertos'
              ? 'bg-[#D4AF37]/12 border-[#D4AF37]/45'
              : 'bg-[#121216] border-[#26262E] hover:border-zinc-600'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[11px] font-medium">Em aberto</span>
            <Wrench className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-white">{counts.abertos}</p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('prontos')}
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            filter === 'prontos'
              ? 'bg-emerald-500/12 border-emerald-500/45'
              : 'bg-[#121216] border-[#26262E] hover:border-zinc-600'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[11px] font-medium">Prontos</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-emerald-300">{counts.prontos}</p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((prev) => (prev === 'aguardando_peca' ? 'abertos' : 'aguardando_peca'))
          }
          aria-pressed={filter === 'aguardando_peca'}
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            filter === 'aguardando_peca'
              ? 'bg-amber-500/12 border-amber-500/45'
              : 'bg-[#121216] border-[#26262E] hover:border-zinc-600'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[11px] font-medium">Aguard. peça</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-amber-300">
            {counts.aguardandoPeca}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('entregues')}
          className={`rounded-xl border p-3.5 text-left transition-colors ${
            filter === 'entregues'
              ? 'bg-zinc-700/25 border-zinc-500/60'
              : 'bg-[#121216] border-[#26262E] hover:border-zinc-600'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[11px] font-medium">Entregues</span>
            <Check className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-zinc-200">{counts.entregues}</p>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col md:flex-row gap-2.5 md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por OS, cliente, telefone, modelo ou defeito..."
            className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#121216] border border-[#26262E] text-white placeholder:text-zinc-500 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Limpar busca"
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              { id: 'abertos', label: 'Abertos', count: counts.abertos },
              { id: 'aguardando_peca', label: 'Aguard. peça', count: counts.aguardandoPeca },
              { id: 'prontos', label: 'Prontos', count: counts.prontos },
              { id: 'entregues', label: 'Entregues', count: counts.entregues },
              { id: 'cancelados', label: 'Cancelados', count: counts.cancelados },
              { id: 'todos', label: 'Todos', count: counts.todos },
            ] as { id: RepairFilter; label: string; count: number }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium whitespace-nowrap transition-colors border ${
                filter === item.id
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37] font-semibold'
                  : 'bg-[#121216] text-zinc-400 border-[#26262E] hover:text-white'
              }`}
            >
              {item.label} <span className="opacity-75 font-mono-tabular">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Repair Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-40 rounded-2xl bg-[#121216] border border-[#26262E] animate-pulse"
            />
          ))}
        </div>
      ) : filteredRepairs.length === 0 ? (
        <div className="rounded-2xl bg-[#121216] border border-[#26262E] p-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#1A1A20] border border-[#26262E] flex items-center justify-center text-[#D4AF37]">
            <Wrench className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              Nenhuma ordem de serviço aqui
            </h2>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              {search
                ? 'Tente ajustar o termo de busca ou o filtro selecionado.'
                : 'Abra uma nova OS para gerar o link exclusivo de acompanhamento para o cliente.'}
            </p>
          </div>
          {!search && (
            <button
              type="button"
              onClick={onAddRepair}
              className="mt-2 min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Abrir primeira OS</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredRepairs.map((repair) => {
            const displayedPrice = repair.finalPrice ?? repair.estimatedPrice;
            const nextStatus = NEXT_REPAIR_STATUS[repair.status];
            const resolvedTrackingUrl = getResolvedTrackingUrl(repair);
            const canShareUrl = Boolean(resolvedTrackingUrl);
            const waUrl = buildWhatsAppUrl(
              repair.customerPhone,
              buildRepairWhatsAppMessage(
                {
                  ...repair,
                  trackingToken:
                    canShareUrl && !repair.trackingTokenHash ? repair.trackingToken : undefined,
                },
                settings.storeName || 'Lucca Cell',
                settings.storeAddress,
                resolvedTrackingUrl || undefined
              )
            );
            const isCopied = copiedId === repair.id;
            const isAdvancing = advancingId === repair.id;

            return (
              <article
                key={repair.id}
                onClick={() => onSelectRepair(repair)}
                className="group cursor-pointer rounded-2xl bg-[#121216] hover:bg-[#16161C] border border-[#26262E] hover:border-[#D4AF37]/40 p-4 space-y-3 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37]">
                        {repair.orderCode}
                      </span>
                      <RepairStatusBadge status={repair.status} compact />
                    </div>
                    <h2 className="font-display text-base font-bold text-white truncate">
                      {repair.deviceModel}
                      {repair.deviceStorageGb ? (
                        <span className="text-zinc-400 font-medium text-xs ml-1.5">
                          {formatStorage(repair.deviceStorageGb)}
                        </span>
                      ) : null}
                    </h2>
                    <p className="text-xs text-zinc-400 truncate">
                      {repair.customerName} · <span className="font-mono-tabular">{repair.customerPhone}</span>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    {displayedPrice !== undefined && displayedPrice > 0 ? (
                      <p className="font-mono-tabular text-sm font-bold text-[#D4AF37]">
                        {formatBRL(displayedPrice)}
                      </p>
                    ) : (
                      <p className="text-[11px] text-zinc-500">Orçamento</p>
                    )}
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {formatShortDate(repair.createdAt)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                  {repair.problemDescription}
                </p>

                <div className="pt-2 border-t border-[#26262E] flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => handleCopyLink(repair, e)}
                    className="min-h-[36px] px-3 rounded-lg bg-[#1A1A20] hover:bg-[#25252E] border border-[#26262E] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    {canShareUrl ? (
                      isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar link</span>
                        </>
                      )
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Gerenciar link</span>
                      </>
                    )}
                  </button>

                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        repair.status === 'pronto'
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                          : 'bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/35 text-emerald-300'
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{repair.status === 'pronto' ? 'Avisar pronto' : 'WhatsApp'}</span>
                    </a>
                  )}

                  {nextStatus && (
                    <button
                      type="button"
                      disabled={isAdvancing}
                      onClick={(e) => handleQuickAdvance(repair, nextStatus, e)}
                      className="ml-auto min-h-[36px] px-3 rounded-lg bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 border border-[#D4AF37]/35 text-[#E5C158] text-xs font-semibold transition-colors disabled:opacity-60"
                    >
                      {isAdvancing
                        ? '...'
                        : nextStatus === 'pronto'
                          ? 'Marcar pronto'
                          : `→ ${REPAIR_STATUS_LABELS[nextStatus]}`}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-[#121216] border border-[#26262E] px-4 py-3">
          <p className="text-xs text-zinc-400">
            Exibindo as <strong className="text-white">{repairs.length}</strong> ordens de serviço mais recentes.
          </p>
          <button
            type="button"
            onClick={onLoadMore}
            className="min-h-[40px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[#D4AF37] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            Carregar mais OS
          </button>
        </div>
      )}
    </div>
  );
}
