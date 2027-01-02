import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  SlidersHorizontal,
  Wrench,
  X,
} from 'lucide-react';
import { useBoundedWait, useDebouncedValue } from '../hooks/useUx';
import { BoundedWaitBanner, EmptyStateCard, RepairsSkeleton } from './UxPrimitives';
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
import { ScrewMapHub } from './ScrewMapHub';
import { TechLibraryView } from './TechLibraryView';

type RepairsSubTab = 'os' | 'mapa_parafusos' | 'biblioteca';

type RepairFilter = 'abertos' | 'aguardando_peca' | 'prontos' | 'entregues' | 'cancelados' | 'todos';
type RepairSort = 'recentes' | 'antigas' | 'maior_valor' | 'menor_valor' | 'cliente';
type RepairPriceFilter = 'todos' | 'com_valor' | 'sem_valor';
type RepairLinkFilter = 'todos' | 'ativo' | 'inativo';

interface RepairsViewProps {
  repairs: RepairOrder[];
  settings: StoreSettings;
  loading: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onRetryLoad?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  toggleFilterSignal?: number;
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
  onRetryLoad,
  searchInputRef,
  toggleFilterSignal = 0,
  onAddRepair,
  onSelectRepair,
  onDelivered,
  onNotify,
}: RepairsViewProps) {
  const { profile } = useAuth();
  const [subTab, setSubTab] = useState<RepairsSubTab>('os');
  const [search, setSearch] = useState('');
  const { debouncedValue: debouncedSearch, isPending: isSearchPending } = useDebouncedValue(
    search,
    250
  );
  const [filter, setFilter] = useState<RepairFilter>('abertos');
  const [sortBy, setSortBy] = useState<RepairSort>('recentes');
  const [priceFilter, setPriceFilter] = useState<RepairPriceFilter>('todos');
  const [linkFilter, setLinkFilter] = useState<RepairLinkFilter>('todos');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [optimisticStatuses, setOptimisticStatuses] = useState<Record<string, RepairStatus>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [advancingId, setAdvancingId] = useState<string | null>(null);

  const boundedWait = useBoundedWait(loading, 4500, 10000);

  useEffect(() => {
    if (toggleFilterSignal > 0) {
      setShowAdvancedFilters((prev) => !prev);
    }
  }, [toggleFilterSignal]);

  const effectiveRepairs = useMemo(
    () =>
      Object.keys(optimisticStatuses).length === 0
        ? repairs
        : repairs.map((r) =>
            optimisticStatuses[r.id] ? { ...r, status: optimisticStatuses[r.id] } : r
          ),
    [repairs, optimisticStatuses]
  );

  const advancedFilterCount =
    (priceFilter !== 'todos' ? 1 : 0) +
    (linkFilter !== 'todos' ? 1 : 0) +
    (sortBy !== 'recentes' ? 1 : 0);

  const hasAnyActiveFilter =
    Boolean(search.trim()) || filter !== 'abertos' || advancedFilterCount > 0;

  const clearAllFilters = () => {
    setSearch('');
    setFilter('abertos');
    setPriceFilter('todos');
    setLinkFilter('todos');
    setSortBy('recentes');
  };

  const counts = useMemo(() => {
    let abertos = 0;
    let aguardandoPeca = 0;
    let prontos = 0;
    let entregues = 0;
    let cancelados = 0;

    for (const r of effectiveRepairs) {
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
    return { abertos, aguardandoPeca, prontos, entregues, cancelados, todos: effectiveRepairs.length };
  }, [effectiveRepairs]);

  const filteredRepairs = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = effectiveRepairs.filter((r) => {
      if (filter === 'abertos' && (r.status === 'entregue' || r.status === 'cancelado')) {
        return false;
      }
      if (filter === 'aguardando_peca' && r.status !== 'aguardando_peca') return false;
      if (filter === 'prontos' && r.status !== 'pronto') return false;
      if (filter === 'entregues' && r.status !== 'entregue') return false;
      if (filter === 'cancelados' && r.status !== 'cancelado') return false;

      const displayedPrice = r.finalPrice ?? r.estimatedPrice ?? 0;
      if (priceFilter === 'com_valor' && displayedPrice <= 0) return false;
      if (priceFilter === 'sem_valor' && displayedPrice > 0) return false;

      if (linkFilter !== 'todos') {
        const isInactive =
          r.trackingRevoked === true || isTrackingExpired({ expiresAt: r.trackingExpiresAt });
        if (linkFilter === 'ativo' && isInactive) return false;
        if (linkFilter === 'inativo' && !isInactive) return false;
      }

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

    if (sortBy === 'antigas') {
      return [...list].reverse();
    }
    if (sortBy === 'maior_valor') {
      return [...list].sort(
        (a, b) => (b.finalPrice ?? b.estimatedPrice ?? 0) - (a.finalPrice ?? a.estimatedPrice ?? 0)
      );
    }
    if (sortBy === 'menor_valor') {
      return [...list].sort(
        (a, b) => (a.finalPrice ?? a.estimatedPrice ?? 0) - (b.finalPrice ?? b.estimatedPrice ?? 0)
      );
    }
    if (sortBy === 'cliente') {
      return [...list].sort((a, b) =>
        a.customerName.localeCompare(b.customerName, 'pt-BR', { sensitivity: 'base' })
      );
    }
    return list;
  }, [effectiveRepairs, debouncedSearch, filter, priceFilter, linkFilter, sortBy]);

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

  // Interface otimista: atualiza o status na tela em <100ms e só desfaz se houver erro
  const handleQuickAdvance = async (
    repair: RepairOrder,
    nextStatus: RepairStatus,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    if (!profile) return;
    setAdvancingId(repair.id);
    setOptimisticStatuses((prev) => ({ ...prev, [repair.id]: nextStatus }));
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
      setOptimisticStatuses((prev) => {
        const next = { ...prev };
        delete next[repair.id];
        return next;
      });
      onNotify('error', formatRepairActionError(error, 'Não foi possível atualizar o status.'));
    } finally {
      setOptimisticStatuses((prev) => {
        const next = { ...prev };
        delete next[repair.id];
        return next;
      });
      setAdvancingId(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3.5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-tight">
            Reparos & Assistência
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Cadastre ordens de serviço e envie um link exclusivo ao cliente
          </p>
        </div>
        <button
          type="button"
          onClick={onAddRepair}
          className="w-full sm:w-auto h-11 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] shrink-0 shadow-sm shadow-[#D4AF37]/15"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Nova OS</span>
        </button>
      </div>

      {/* Sub-navigation: Ordens de Serviço | Mapa de Parafusos | Biblioteca Técnica */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08] w-fit max-w-full overflow-x-auto no-scrollbar print:hidden">
        <button
          type="button"
          onClick={() => setSubTab('os')}
          className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'os'
              ? 'bg-[#D4AF37] text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Wrench className="w-3.5 h-3.5 shrink-0" />
          <span>Ordens de Serviço</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('mapa_parafusos')}
          className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'mapa_parafusos'
              ? 'bg-[#D4AF37] text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
          <span>Mapa de Parafusos</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('biblioteca')}
          className={`h-9 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
            subTab === 'biblioteca'
              ? 'bg-[#D4AF37] text-black'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Biblioteca Técnica</span>
        </button>
      </div>

      {subTab === 'mapa_parafusos' ? (
        <ScrewMapHub storageScope="global" onNotify={onNotify} />
      ) : subTab === 'biblioteca' ? (
        <TechLibraryView
          onOpenScrewMap={() => setSubTab('mapa_parafusos')}
          onNotify={onNotify}
        />
      ) : (
        <>
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setFilter('abertos')}
          className={`rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99] ${
            filter === 'abertos'
              ? 'bg-[#D4AF37]/[0.08] border-[#D4AF37]/45'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-xs font-medium">Em aberto</span>
            <Wrench className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-white tracking-tight">
            {counts.abertos}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('prontos')}
          className={`rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99] ${
            filter === 'prontos'
              ? 'bg-emerald-500/[0.09] border-emerald-500/40'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-xs font-medium">Prontos</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-emerald-300 tracking-tight">
            {counts.prontos}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setFilter((prev) => (prev === 'aguardando_peca' ? 'abertos' : 'aguardando_peca'))
          }
          aria-pressed={filter === 'aguardando_peca'}
          className={`rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99] ${
            filter === 'aguardando_peca'
              ? 'bg-amber-500/[0.09] border-amber-500/40'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-xs font-medium">Aguard. peça</span>
            <Clock className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-amber-300 tracking-tight">
            {counts.aguardandoPeca}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter('entregues')}
          className={`rounded-2xl border p-4 text-left transition-all duration-150 active:scale-[0.99] ${
            filter === 'entregues'
              ? 'bg-white/[0.07] border-white/[0.22]'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between text-zinc-400 mb-1.5">
            <span className="text-xs font-medium">Entregues</span>
            <Check className="w-3.5 h-3.5 text-zinc-400" />
          </div>
          <p className="font-mono-tabular text-2xl font-bold text-zinc-100 tracking-tight">
            {counts.entregues}
          </p>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="space-y-2.5">
        <div className="flex flex-col md:flex-row gap-2.5 md:items-center">
          <div className="relative flex-1">
            {isSearchPending ? (
              <Loader2 className="w-4 h-4 text-[#D4AF37] animate-spin absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && search) {
                  e.stopPropagation();
                  setSearch('');
                }
              }}
              placeholder="Buscar por OS, cliente, telefone, modelo ou defeito... (/)"
              className="w-full h-11 pl-10 pr-20 rounded-xl bg-[#111114] border border-white/[0.08] text-white placeholder:text-zinc-500 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]/70 focus:ring-2 focus:ring-[#D4AF37]/15 transition-all"
            />
            {isSearchPending && (
              <span className="hidden sm:inline text-[11px] text-[#EED06B] absolute right-11 top-1/2 -translate-y-1/2 pointer-events-none">
                Buscando...
              </span>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-zinc-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
            aria-expanded={showAdvancedFilters}
            className={`h-11 px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
              showAdvancedFilters || advancedFilterCount > 0
                ? 'bg-[#D4AF37]/[0.12] border-[#D4AF37]/45 text-[#F0D372]'
                : 'bg-[#111114] border-white/[0.08] text-zinc-200 hover:border-white/[0.18]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Filtros</span>
            {advancedFilterCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-md bg-[#D4AF37] text-black text-[11px] font-mono-tabular font-bold inline-flex items-center justify-center">
                {advancedFilterCount}
              </span>
            )}
          </button>
        </div>

        {showAdvancedFilters && (
          <div className="rounded-2xl bg-[#111114] border border-white/[0.09] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">Ordenação</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as RepairSort)}
                className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.08] text-xs text-zinc-100 focus:outline-none focus:border-[#D4AF37]"
              >
                <option value="recentes">Mais recentes</option>
                <option value="antigas">Mais antigas</option>
                <option value="maior_valor">Maior valor</option>
                <option value="menor_valor">Menor valor</option>
                <option value="cliente">Cliente (A–Z)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">Orçamento</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#09090B] border border-white/[0.08] rounded-xl">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'com_valor', label: 'Com valor' },
                    { id: 'sem_valor', label: 'Sem valor' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPriceFilter(opt.id)}
                    className={`h-8 rounded-lg text-[11px] font-medium transition-all ${
                      priceFilter === opt.id
                        ? 'bg-[#D4AF37]/[0.18] text-[#F0D372]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">Link de rastreio</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#09090B] border border-white/[0.08] rounded-xl">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'ativo', label: 'Ativos' },
                    { id: 'inativo', label: 'Inativos' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLinkFilter(opt.id)}
                    className={`h-8 rounded-lg text-[11px] font-medium transition-all ${
                      linkFilter === opt.id
                        ? 'bg-[#D4AF37]/[0.18] text-[#F0D372]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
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
              className={`h-9 px-3 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all duration-150 ring-1 ring-inset ${
                filter === item.id
                  ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] ring-[#D4AF37]/35 font-semibold'
                  : 'bg-[#111114] text-zinc-400 ring-white/[0.07] hover:text-white hover:ring-white/[0.16] font-medium'
              }`}
            >
              {item.label} <span className="opacity-70 font-mono-tabular">({item.count})</span>
            </button>
          ))}
        </div>
      </div>

      {/* Repair Cards */}
      {loading ? (
        <div className="space-y-4">
          <BoundedWaitBanner
            isSlow={boundedWait.isSlow}
            isTimedOut={boundedWait.isTimedOut}
            elapsedSec={boundedWait.elapsedSec}
            onRetry={
              onRetryLoad
                ? () => {
                    boundedWait.resetWait();
                    onRetryLoad();
                  }
                : undefined
            }
          />
          <RepairsSkeleton count={4} />
        </div>
      ) : filteredRepairs.length === 0 ? (
        <EmptyStateCard
          icon={Wrench}
          title={
            effectiveRepairs.length === 0
              ? 'Nenhuma ordem de serviço cadastrada'
              : 'Nenhuma ordem de serviço encontrada'
          }
          description={
            effectiveRepairs.length === 0
              ? 'Abra uma nova OS para gerar o link exclusivo de acompanhamento para o cliente.'
              : 'Tente limpar a busca ou mudar os filtros avançados para ver outras ordens de serviço.'
          }
          secondaryAction={
            effectiveRepairs.length > 0 && hasAnyActiveFilter
              ? { label: 'Limpar filtros', onClick: clearAllFilters }
              : undefined
          }
          primaryAction={{ label: 'Nova OS', onClick: onAddRepair }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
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
                className="group cursor-pointer rounded-2xl bg-[#111114] hover:bg-[#151519] border border-white/[0.07] hover:border-white/[0.15] p-4 sm:p-5 space-y-3.5 transition-all duration-150"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#D4AF37]/[0.12] text-[#EED06B]">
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
                      <p className="font-mono-tabular text-sm font-bold text-[#EED06B]">
                        {formatBRL(displayedPrice)}
                      </p>
                    ) : (
                      <p className="text-xs text-zinc-500">Orçamento</p>
                    )}
                    <p className="text-[11px] text-zinc-500 mt-0.5 font-mono-tabular">
                      {formatShortDate(repair.createdAt)}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-300 line-clamp-2 leading-relaxed">
                  {repair.problemDescription}
                </p>

                <div className="pt-3 border-t border-white/[0.06] flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={(e) => handleCopyLink(repair, e)}
                    className="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.07] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.97]"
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
                      className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all duration-150 active:scale-[0.97] ${
                        repair.status === 'pronto'
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-black'
                          : 'bg-emerald-500/[0.12] hover:bg-emerald-500/[0.2] ring-1 ring-inset ring-emerald-500/30 text-emerald-300'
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
                      className="ml-auto h-9 px-3.5 rounded-xl bg-[#D4AF37]/[0.14] hover:bg-[#D4AF37]/[0.22] ring-1 ring-inset ring-[#D4AF37]/30 text-[#F0D372] text-xs font-semibold transition-all duration-150 disabled:opacity-60 active:scale-[0.97]"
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
        </>
      )}
    </div>
  );
}
