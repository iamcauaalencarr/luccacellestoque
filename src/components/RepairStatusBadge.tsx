import React from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  PackageCheck,
  SearchCheck,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { RepairStatus } from '../types';
import { REPAIR_STATUS_LABELS, REPAIR_STATUS_SHORT_LABELS } from '../utils/formatters';

export const REPAIR_STATUS_STYLES: Record<
  RepairStatus,
  {
    bg: string;
    border: string;
    text: string;
    dot: string;
    icon: React.ComponentType<{ className?: string }>;
    pulse?: boolean;
  }
> = {
  recebido: {
    bg: 'bg-sky-500/12',
    border: 'border-sky-500/35',
    text: 'text-sky-300',
    dot: 'bg-sky-400',
    icon: ClipboardCheck,
  },
  em_analise: {
    bg: 'bg-indigo-500/12',
    border: 'border-indigo-500/35',
    text: 'text-indigo-300',
    dot: 'bg-indigo-400',
    icon: SearchCheck,
  },
  aguardando_peca: {
    bg: 'bg-amber-500/12',
    border: 'border-amber-500/35',
    text: 'text-amber-300',
    dot: 'bg-amber-400',
    icon: Clock,
  },
  em_reparo: {
    bg: 'bg-[#D4AF37]/15',
    border: 'border-[#D4AF37]/45',
    text: 'text-[#E5C158]',
    dot: 'bg-[#D4AF37]',
    icon: Wrench,
    pulse: true,
  },
  pronto: {
    bg: 'bg-emerald-500/15',
    border: 'border-emerald-500/45',
    text: 'text-emerald-300',
    dot: 'bg-emerald-400',
    icon: CheckCircle2,
    pulse: true,
  },
  entregue: {
    bg: 'bg-zinc-500/12',
    border: 'border-zinc-600/40',
    text: 'text-zinc-300',
    dot: 'bg-zinc-400',
    icon: PackageCheck,
  },
  cancelado: {
    bg: 'bg-red-500/12',
    border: 'border-red-500/35',
    text: 'text-red-300',
    dot: 'bg-red-400',
    icon: XCircle,
  },
};

export function RepairStatusBadge({
  status,
  compact = false,
}: {
  status: RepairStatus;
  compact?: boolean;
}) {
  const style = REPAIR_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold tracking-tight whitespace-nowrap ${style.bg} ${style.border} ${style.text}`}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        {style.pulse && (
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${style.dot}`}
          />
        )}
        <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${style.dot}`} />
      </span>
      <span>{compact ? REPAIR_STATUS_SHORT_LABELS[status] : REPAIR_STATUS_LABELS[status]}</span>
    </span>
  );
}

export const NEXT_REPAIR_STATUS: Partial<Record<RepairStatus, RepairStatus>> = {
  recebido: 'em_analise',
  em_analise: 'em_reparo',
  aguardando_peca: 'em_reparo',
  em_reparo: 'pronto',
  pronto: 'entregue',
};
