import React, { useMemo, useState } from 'react';
import { History, Loader2, Search, X } from 'lucide-react';
import type { AuditLogRecord } from '../types';
import { AUDIT_ACTION_LABELS, formatTimestamp } from '../utils/formatters';
import { useBoundedWait, useDebouncedValue } from '../hooks/useUx';
import { AuditSkeleton, BoundedWaitBanner, EmptyStateCard } from './UxPrimitives';

interface AuditViewProps {
  logs: AuditLogRecord[];
  loading: boolean;
  onRetryLoad?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

type ActionGroup = 'todas' | 'vendas' | 'estoque' | 'reparos' | 'sistema';

export function AuditView({ logs, loading, onRetryLoad, searchInputRef }: AuditViewProps) {
  const [group, setGroup] = useState<ActionGroup>('todas');
  const [search, setSearch] = useState('');
  const { debouncedValue: debouncedSearch, isPending: isSearchPending } = useDebouncedValue(
    search,
    250
  );
  const boundedWait = useBoundedWait(loading, 4500, 10000);

  const filteredLogs = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return logs.filter((log) => {
      if (group === 'vendas' && log.action !== 'REGISTER_SALE') return false;
      if (
        group === 'reparos' &&
        !['CREATE_REPAIR', 'UPDATE_REPAIR', 'DELETE_REPAIR'].includes(log.action)
      ) {
        return false;
      }
      if (
        group === 'estoque' &&
        ![
          'CREATE_DEVICE',
          'UPDATE_DEVICE',
          'DELETE_DEVICE',
          'RESERVE_DEVICE',
          'RELEASE_RESERVATION',
        ].includes(log.action)
      ) {
        return false;
      }
      if (
        group === 'sistema' &&
        !['CREATE_USER', 'UPDATE_USER_STATUS', 'DELETE_USER', 'UPDATE_SETTINGS'].includes(log.action)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        log.actorName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        AUDIT_ACTION_LABELS[log.action].toLowerCase().includes(q)
      );
    });
  }, [logs, group, debouncedSearch]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-tight">
          Log de Auditoria
        </h1>
        <p className="text-xs sm:text-sm text-zinc-400">
          Registro cronológico imutável de vendas, estoque e controle de acessos
        </p>
      </div>

      <div className="flex flex-col md:flex-row gap-2.5 md:items-center md:justify-between">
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
            placeholder="Filtrar por usuário ou evento... (/)"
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

        <div className="flex items-center gap-1 p-1 bg-[#111114] border border-white/[0.07] rounded-xl overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'todas', label: 'Tudo' },
              { id: 'vendas', label: 'Vendas' },
              { id: 'estoque', label: 'Estoque' },
              { id: 'reparos', label: 'Reparos' },
              { id: 'sistema', label: 'Sistema' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setGroup(item.id)}
              className={`h-9 px-3 rounded-lg text-xs transition-all duration-150 whitespace-nowrap shrink-0 ${
                group === item.id
                  ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] ring-1 ring-inset ring-[#D4AF37]/30 font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200 font-medium'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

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
          <AuditSkeleton count={5} />
        </div>
      ) : filteredLogs.length === 0 ? (
        <EmptyStateCard
          icon={History}
          title={logs.length === 0 ? 'Nenhum evento registrado' : 'Nenhum evento encontrado'}
          description={
            logs.length === 0
              ? 'Todas as movimentações da loja aparecerão aqui em tempo real.'
              : 'Nenhum registro corresponde ao filtro ou termo buscado.'
          }
          secondaryAction={
            logs.length > 0 && (search || group !== 'todas')
              ? {
                  label: 'Limpar filtros',
                  onClick: () => {
                    setSearch('');
                    setGroup('todas');
                  },
                }
              : undefined
          }
        />
      ) : (
        <div className="bg-[#111114] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.06]">
          {filteredLogs.map((log) => (
            <div key={log.id} className="p-4 sm:p-5 space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                  <span
                    className={`font-semibold ${
                      log.action === 'REGISTER_SALE'
                        ? 'text-[#EED06B]'
                        : log.action === 'DELETE_DEVICE' || log.action === 'UPDATE_USER_STATUS'
                          ? 'text-amber-300'
                          : log.action === 'DELETE_USER'
                            ? 'text-red-300'
                            : 'text-white'
                    }`}
                  >
                    {AUDIT_ACTION_LABELS[log.action]}
                  </span>
                  <span className="text-zinc-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-zinc-300 font-medium">{log.actorName}</span>
                  <span className="text-zinc-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-zinc-400">
                    {log.actorRole === 'admin' ? 'Admin' : 'Vendedor'}
                  </span>
                </div>

                <span className="font-mono-tabular text-[11px] sm:text-xs text-zinc-500 whitespace-nowrap">
                  {formatTimestamp(log.createdAt, true)}
                </span>
              </div>

              <p className="text-sm text-zinc-200 leading-relaxed break-words">{log.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
