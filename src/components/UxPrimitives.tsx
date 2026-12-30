import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Keyboard,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type { AppTab } from '../types';
import { formatDraftSavedTime } from '../utils/postel';

/* -------------------------------------------------------------------------- */
/*  Inline Validation Feedback (Validação na hora)                            */
/* -------------------------------------------------------------------------- */

export function InlineFeedback({
  error,
  valid,
  hint,
  id,
}: {
  error?: string | null;
  valid?: string | null;
  hint?: string | null;
  id?: string;
}) {
  if (error) {
    return (
      <p
        id={id}
        role="alert"
        className="flex items-start gap-1.5 text-[11px] font-medium text-red-300 leading-snug pt-0.5"
      >
        <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-[1px]" aria-hidden="true" />
        <span>{error}</span>
      </p>
    );
  }
  if (valid) {
    return (
      <p
        id={id}
        className="flex items-start gap-1.5 text-[11px] font-medium text-emerald-300/90 leading-snug pt-0.5"
      >
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-[1px]" aria-hidden="true" />
        <span>{valid}</span>
      </p>
    );
  }
  if (hint) {
    return (
      <p id={id} className="text-[11px] text-zinc-500 leading-snug pt-0.5">
        {hint}
      </p>
    );
  }
  return null;
}

/* -------------------------------------------------------------------------- */
/*  Draft Persistence Indicator & Restore Banner (Sair sem perder os dados)   */
/* -------------------------------------------------------------------------- */

export function DraftSavedLabel({ savedAt }: { savedAt: number | null }) {
  if (!savedAt) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300/90 font-mono-tabular whitespace-nowrap">
      <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" aria-hidden="true" />
      <span>Rascunho salvo às {formatDraftSavedTime(savedAt)}</span>
    </span>
  );
}

export function DraftRestoreBanner({
  savedAt,
  onRestore,
  onDiscard,
}: {
  savedAt: number;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  return (
    <div
      role="status"
      className="rounded-xl bg-[#D4AF37]/[0.09] border border-[#D4AF37]/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-[#F0D372]">
          Rascunho encontrado ({formatDraftSavedTime(savedAt)})
        </p>
        <p className="text-[11px] text-zinc-300 leading-snug">
          Você saiu antes de salvar. Deseja recuperar o que já digitou?
        </p>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onDiscard}
          className="h-8 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white text-xs font-medium transition-all active:scale-[0.97]"
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={onRestore}
          className="h-8 px-3 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-semibold inline-flex items-center gap-1 transition-all active:scale-[0.97]"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Recuperar</span>
        </button>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Bounded Wait Banner (Espera com prazo)                                    */
/* -------------------------------------------------------------------------- */

export function BoundedWaitBanner({
  isSlow,
  isTimedOut,
  elapsedSec,
  onRetry,
}: {
  isSlow: boolean;
  isTimedOut: boolean;
  elapsedSec: number;
  onRetry?: () => void;
}) {
  if (!isSlow && !isTimedOut) return null;
  return (
    <div
      role="status"
      className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
        isTimedOut
          ? 'bg-amber-500/[0.09] border-amber-500/40 text-amber-100'
          : 'bg-[#111114] border-white/[0.12] text-zinc-200'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Clock
          className={`w-4 h-4 shrink-0 mt-0.5 ${isTimedOut ? 'text-amber-400' : 'text-[#D4AF37]'}`}
          aria-hidden="true"
        />
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs sm:text-sm font-semibold">
            {isTimedOut
              ? 'O carregamento passou do tempo esperado'
              : 'Carregando mais devagar que o normal'}
          </p>
          <p className="text-xs text-zinc-400">
            {isTimedOut
              ? `Aguardando há ${elapsedSec}s. Verifique sua conexão ou tente recarregar os dados.`
              : `Aguardando resposta há ${elapsedSec}s. Você ainda pode aguardar ou tentar novamente.`}
          </p>
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="h-9 px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.97] whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Tentar novamente</span>
        </button>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Skeleton Screens (Tela de carregamento / Tela esqueleto)                  */
/* -------------------------------------------------------------------------- */

export function InventorySkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando aparelhos do estoque"
      className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 sm:gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl p-4 sm:p-5 bg-[#111114] border border-white/[0.07] space-y-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="w-14 h-16 rounded-xl skeleton-shimmer shrink-0" />
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="h-5 w-36 rounded-md skeleton-shimmer" />
                <div className="h-5 w-20 rounded-md skeleton-shimmer" />
              </div>
              <div className="h-3.5 w-44 rounded-md skeleton-shimmer" />
              <div className="h-3 w-28 rounded-md skeleton-shimmer" />
            </div>
          </div>
          <div className="pt-3.5 border-t border-white/[0.06] flex items-center gap-2">
            <div className="h-10 flex-1 rounded-xl skeleton-shimmer" />
            <div className="h-10 w-9 rounded-xl skeleton-shimmer shrink-0" />
            <div className="h-10 w-9 rounded-xl skeleton-shimmer shrink-0" />
            <div className="h-10 w-9 rounded-xl skeleton-shimmer shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function RepairsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando ordens de serviço"
      className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-2xl p-4 sm:p-5 bg-[#111114] border border-white/[0.07] space-y-3.5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <div className="h-5 w-16 rounded-md skeleton-shimmer" />
                <div className="h-5 w-24 rounded-md skeleton-shimmer" />
              </div>
              <div className="h-5 w-44 rounded-md skeleton-shimmer" />
              <div className="h-3.5 w-48 rounded-md skeleton-shimmer" />
            </div>
            <div className="space-y-1.5 items-end flex flex-col">
              <div className="h-4 w-20 rounded-md skeleton-shimmer" />
              <div className="h-3 w-12 rounded-md skeleton-shimmer" />
            </div>
          </div>
          <div className="h-3.5 w-5/6 rounded-md skeleton-shimmer" />
          <div className="pt-3 border-t border-white/[0.06] flex items-center gap-2">
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
            <div className="h-9 w-28 rounded-xl skeleton-shimmer ml-auto" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ReportsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando relatórios" className="space-y-6">
      <div className="space-y-2">
        <div className="h-7 w-64 rounded-lg skeleton-shimmer" />
        <div className="h-4 w-80 max-w-full rounded-md skeleton-shimmer" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-44 rounded-2xl bg-[#111114] border border-white/[0.07] p-5 space-y-4">
          <div className="h-4 w-32 rounded-md skeleton-shimmer" />
          <div className="h-9 w-44 rounded-md skeleton-shimmer" />
          <div className="h-3 w-52 rounded-md skeleton-shimmer" />
        </div>
        <div className="h-44 rounded-2xl bg-[#111114] border border-white/[0.07] p-5 space-y-4">
          <div className="h-4 w-36 rounded-md skeleton-shimmer" />
          <div className="h-9 w-40 rounded-md skeleton-shimmer" />
          <div className="h-3 w-48 rounded-md skeleton-shimmer" />
        </div>
      </div>
      <div className="rounded-2xl bg-[#111114] border border-white/[0.07] p-5 space-y-3">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-12 rounded-xl skeleton-shimmer" />
        ))}
      </div>
    </div>
  );
}

export function AuditSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando registros de auditoria"
      className="bg-[#111114] border border-white/[0.07] rounded-2xl divide-y divide-white/[0.06]"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="h-3.5 w-48 rounded-md skeleton-shimmer" />
            <div className="h-3.5 w-24 rounded-md skeleton-shimmer" />
          </div>
          <div className="h-4 w-3/4 rounded-md skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Empty State (Tela de vazio acionável)                                     */
/* -------------------------------------------------------------------------- */

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
}) {
  return (
    <div className="rounded-2xl bg-[#111114] border border-white/[0.07] px-6 py-10 sm:py-12 text-center space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-white/[0.04] ring-1 ring-inset ring-white/[0.08] text-[#D4AF37] flex items-center justify-center mx-auto">
        <Icon className="w-5 h-5" />
      </div>
      <div className="space-y-1.5 max-w-md mx-auto">
        <h2 className="font-display font-semibold text-white text-base sm:text-lg">
          {title}
        </h2>
        <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">{description}</p>
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="h-10 px-4 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] ring-1 ring-inset ring-white/[0.09] text-zinc-200 hover:text-white text-xs sm:text-sm font-medium transition-all active:scale-[0.97]"
            >
              {secondaryAction.label}
            </button>
          )}
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="h-10 px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs sm:text-sm font-semibold transition-all active:scale-[0.97]"
            >
              {primaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Keyboard Shortcuts Help Modal (Atalhos de teclado)                        */
/* -------------------------------------------------------------------------- */

const SHORTCUT_GROUPS: ReadonlyArray<{
  title: string;
  items: ReadonlyArray<{ keys: string[]; label: string }>;
}> = [
  {
    title: 'Navegação rápida',
    items: [
      { keys: ['1'], label: 'Ir para Estoque' },
      { keys: ['2'], label: 'Ir para Reparos & OS' },
      { keys: ['3'], label: 'Ir para Relatórios' },
      { keys: ['4'], label: 'Ir para Equipe (Admin)' },
      { keys: ['5'], label: 'Ir para Auditoria (Admin)' },
      { keys: ['6'], label: 'Ir para Configurações' },
    ],
  },
  {
    title: 'Ações e busca',
    items: [
      { keys: ['Ctrl', 'K'], label: 'Abrir paleta de comandos' },
      { keys: ['/'], label: 'Focar campo de busca da tela' },
      { keys: ['F'], label: 'Abrir ou fechar filtros avançados' },
      { keys: ['N'], label: 'Novo aparelho (Estoque) ou Nova OS (Reparos)' },
      { keys: ['S'], label: 'Abrir simulador de venda' },
      { keys: ['?'], label: 'Mostrar esta lista de atalhos' },
      { keys: ['Esc'], label: 'Fechar janelas ou limpar busca' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#111114] border border-white/[0.1] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.07] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-[#D4AF37]" />
            <h2 id="shortcuts-modal-title" className="font-display text-base font-bold text-white">
              Atalhos de teclado
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar atalhos"
            className="w-9 h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-400 hover:text-white transition-all active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75dvh] overflow-y-auto">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-xs font-semibold text-zinc-400">{group.title}</h3>
              <div className="divide-y divide-white/[0.06] rounded-xl bg-[#0C0C0F] border border-white/[0.06]">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <span className="text-zinc-200">{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={k}>
                          <kbd className="min-w-[24px] h-6 px-1.5 rounded-md bg-white/[0.07] border border-white/[0.12] text-[#F0D372] font-mono-tabular text-[11px] font-semibold inline-flex items-center justify-center">
                            {k}
                          </kbd>
                          {idx < item.keys.length - 1 && (
                            <span className="text-zinc-600 text-[10px]">+</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Command Palette (Ctrl+K / Cmd+K)                                          */
/* -------------------------------------------------------------------------- */

export interface CommandPaletteAction {
  id: string;
  label: string;
  section: string;
  shortcut?: string;
  keywords?: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  tabTarget?: AppTab;
}

export function CommandPalette({
  open,
  actions,
  onClose,
}: {
  open: boolean;
  actions: CommandPaletteAction[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = query
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => {
      const hay = `${a.label} ${a.section} ${a.keywords || ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [filtered.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-start justify-center pt-[12dvh] bg-black/75 backdrop-blur-sm px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#111114] border border-white/[0.12] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative flex items-center border-b border-white/[0.07]">
          <Search className="w-4 h-4 text-zinc-500 ml-4 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ir para tela, criar OS, simular venda..."
            className="w-full h-12 px-3 bg-transparent text-white placeholder:text-zinc-500 text-sm focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="mr-2 px-2 h-7 rounded-md bg-white/[0.06] text-zinc-400 hover:text-white text-[11px] font-mono-tabular transition-colors"
          >
            Esc
          </button>
        </div>

        <div className="max-h-[55dvh] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-400">
              Nenhum comando encontrado para "{query}".
            </p>
          ) : (
            <div className="space-y-0.5">
              {filtered.map((action, idx) => {
                const Icon = action.icon;
                const active = idx === activeIndex;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      action.onSelect();
                      onClose();
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all active:scale-[0.99] ${
                      active
                        ? 'bg-[#D4AF37]/[0.15] text-white'
                        : 'text-zinc-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[#D4AF37]' : 'text-zinc-500'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{action.label}</p>
                        <p className="text-[11px] text-zinc-500 truncate">{action.section}</p>
                      </div>
                    </div>
                    {action.shortcut && (
                      <kbd className="min-w-[24px] h-6 px-1.5 rounded-md bg-white/[0.07] border border-white/[0.1] text-[#F0D372] font-mono-tabular text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                        {action.shortcut}
                      </kbd>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
