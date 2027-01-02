import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  Magnet,
  Printer,
  RotateCcw,
  RotateCw,
  Search,
  ZoomIn,
  ZoomOut,
  Minimize2,
} from 'lucide-react';
import {
  DEFAULT_SCREW_MAP_ID,
  getLengthColor,
  IPHONE_SCREW_MAPS,
  LENGTH_BUCKETS,
  SCREW_DRIVER_META,
  SCREW_ZONE_LABELS,
  SCREW_ZONE_ORDER,
  type IphoneScrewMapModel,
  type ScrewDriverType,
  type ScrewMapView,
  type ScrewSpec,
  type ScrewZoneId,
} from '../data/iphoneScrewMaps';

export type ScrewBenchState = 'installed' | 'removed' | 'reinstalled';

type ColorMode = 'driver' | 'length';
type TapMode = 'inspect' | 'mark_removed' | 'mark_reinstalled';

interface PersistedMapProgress {
  states: Record<string, ScrewBenchState>;
  notes: Record<string, string>;
  updatedAt: string;
}

const STORAGE_PREFIX = 'luccacell_screw_map_v1:';

function loadProgress(scopeKey: string, modelId: string): PersistedMapProgress {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${scopeKey}:${modelId}`);
    if (!raw) return { states: {}, notes: {}, updatedAt: '' };
    const parsed = JSON.parse(raw) as Partial<PersistedMapProgress>;
    return {
      states: parsed.states && typeof parsed.states === 'object' ? parsed.states : {},
      notes: parsed.notes && typeof parsed.notes === 'object' ? parsed.notes : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { states: {}, notes: {}, updatedAt: '' };
  }
}

function saveProgress(scopeKey: string, modelId: string, data: PersistedMapProgress): void {
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${scopeKey}:${modelId}`, JSON.stringify(data));
  } catch {
    // localStorage indisponível ou cheio — ignora silenciosamente
  }
}

function ScrewHeadIcon({
  type,
  cx,
  cy,
  r,
  stroke,
}: {
  type: ScrewDriverType;
  cx: number;
  cy: number;
  r: number;
  stroke: string;
}) {
  const sw = Math.max(0.42, r * 0.19);
  if (type === 'phillips') {
    const arm = r * 0.56;
    return (
      <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
        <line x1={cx - arm} y1={cy} x2={cx + arm} y2={cy} />
        <line x1={cx} y1={cy - arm} x2={cx} y2={cy + arm} />
      </g>
    );
  }
  if (type === 'tripoint') {
    const arm = r * 0.6;
    const pts = [90, 210, 330].map((deg) => {
      const rad = ((deg - 180) * Math.PI) / 180;
      return { x: cx + Math.cos(rad) * arm, y: cy + Math.sin(rad) * arm };
    });
    return (
      <g stroke={stroke} strokeWidth={sw} strokeLinecap="round">
        {pts.map((p, idx) => (
          <line key={idx} x1={cx} y1={cy} x2={p.x} y2={p.y} />
        ))}
      </g>
    );
  }
  if (type === 'pentalobe') {
    const outer = r * 0.56;
    const inner = r * 0.27;
    const d = Array.from({ length: 10 }, (_, i) => {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? outer : inner;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      return `${i === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`;
    }).join(' ');
    return <path d={`${d} Z`} fill={stroke} opacity={0.92} />;
  }
  // Standoff: anel hexagonal + fenda
  const hexR = r * 0.55;
  const hex = Array.from({ length: 6 }, (_, i) => {
    const ang = (i * Math.PI) / 3 - Math.PI / 6;
    return `${(cx + Math.cos(ang) * hexR).toFixed(2)},${(cy + Math.sin(ang) * hexR).toFixed(2)}`;
  }).join(' ');
  return (
    <g>
      <polygon points={hex} fill="none" stroke={stroke} strokeWidth={sw * 0.9} />
      <line
        x1={cx - r * 0.34}
        y1={cy}
        x2={cx + r * 0.34}
        y2={cy}
        stroke={stroke}
        strokeWidth={sw * 0.9}
        strokeLinecap="round"
      />
    </g>
  );
}

interface IphoneScrewMapProps {
  initialModelId?: string;
  /** Identificador de escopo para salvar a manta no localStorage (ex: "global" ou "os:<repairId>") */
  storageScope?: string;
  /** Título opcional exibido no topo quando aberto dentro de uma OS */
  contextLabel?: string;
  compactHeader?: boolean;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function IphoneScrewMap({
  initialModelId = DEFAULT_SCREW_MAP_ID,
  storageScope = 'global',
  contextLabel,
  compactHeader = false,
  onNotify,
}: IphoneScrewMapProps) {
  const [selectedModelId, setSelectedModelId] = useState<string>(initialModelId);
  const [modelSearch, setModelSearch] = useState('');
  const [activeView, setActiveView] = useState<ScrewMapView>('frente');
  const [zoneFilter, setZoneFilter] = useState<ScrewZoneId | 'todas'>('todas');
  const [driverFilter, setDriverFilter] = useState<ScrewDriverType | 'todos'>('todos');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [colorMode, setColorMode] = useState<ColorMode>('driver');
  const [tapMode, setTapMode] = useState<TapMode>('inspect');
  const [rotated, setRotated] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showAllLabels, setShowAllLabels] = useState(true);
  const [hoveredScrewId, setHoveredScrewId] = useState<string | null>(null);
  const [selectedScrewId, setSelectedScrewId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [progress, setProgress] = useState<PersistedMapProgress>(() =>
    loadProgress(storageScope, initialModelId)
  );

  const model: IphoneScrewMapModel = useMemo(
    () => IPHONE_SCREW_MAPS.find((m) => m.id === selectedModelId) || IPHONE_SCREW_MAPS[0],
    [selectedModelId]
  );

  useEffect(() => {
    setSelectedModelId(initialModelId);
  }, [initialModelId]);

  useEffect(() => {
    const loaded = loadProgress(storageScope, model.id);
    setProgress(loaded);
    setZoneFilter('todas');
    setDriverFilter('todos');
    setOnlyCritical(false);
    setConfirmReset(false);
    if (!model.dualEntry && activeView === 'traseira') {
      setActiveView('frente');
    }
    const firstScrew = model.screws.find((s) => s.view === 'frente') || model.screws[0];
    setSelectedScrewId(firstScrew?.id || null);
  }, [model.id, storageScope]);

  const persist = (next: PersistedMapProgress) => {
    setProgress(next);
    saveProgress(storageScope, model.id, next);
  };

  const getState = (screwId: string): ScrewBenchState => progress.states[screwId] || 'installed';

  const setScrewState = (screwId: string, state: ScrewBenchState) => {
    const nextStates = { ...progress.states };
    if (state === 'installed') delete nextStates[screwId];
    else nextStates[screwId] = state;
    persist({
      ...progress,
      states: nextStates,
      updatedAt: new Date().toISOString(),
    });
  };

  const setScrewNote = (screwId: string, note: string) => {
    const nextNotes = { ...progress.notes };
    if (!note.trim()) delete nextNotes[screwId];
    else nextNotes[screwId] = note.slice(0, 160);
    persist({
      ...progress,
      notes: nextNotes,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleResetBench = () => {
    persist({ states: {}, notes: progress.notes, updatedAt: new Date().toISOString() });
    setConfirmReset(false);
    onNotify?.('info', `Marcações de bancada do ${model.shortName} zeradas.`);
  };

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return IPHONE_SCREW_MAPS;
    return IPHONE_SCREW_MAPS.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.family.toLowerCase().includes(q) ||
        m.matchKeywords.some((k) => k.includes(q))
    );
  }, [modelSearch]);

  const viewScrews = useMemo(
    () => model.screws.filter((s) => s.view === activeView || (activeView === 'traseira' && s.zoneId === 'inferior')),
    [model.screws, activeView]
  );

  const availableZones = useMemo(() => {
    const present = new Set(viewScrews.map((s) => s.zoneId));
    return SCREW_ZONE_ORDER.filter((z) => present.has(z));
  }, [viewScrews]);

  const maxLengthMm = useMemo(
    () => Math.max(...model.screws.map((s) => s.lengthMm), 1),
    [model.screws]
  );

  const matchesFilter = (s: ScrewSpec) => {
    if (zoneFilter !== 'todas' && s.zoneId !== zoneFilter) return false;
    if (driverFilter !== 'todos' && s.type !== driverFilter) return false;
    if (onlyCritical && s.risk !== 'critico') return false;
    return true;
  };

  const stats = useMemo(() => {
    let removed = 0;
    let reinstalled = 0;
    let critical = 0;
    for (const s of model.screws) {
      const st = getState(s.id);
      if (st === 'removed') removed += 1;
      if (st === 'reinstalled') reinstalled += 1;
      if (s.risk === 'critico') critical += 1;
    }
    return {
      total: model.screws.length,
      removed,
      reinstalled,
      remainingToReinstall: removed,
      critical,
    };
  }, [model.screws, progress.states]);

  const selectedScrew = useMemo(
    () => model.screws.find((s) => s.id === selectedScrewId) || viewScrews[0] || null,
    [model.screws, selectedScrewId, viewScrews]
  );

  const handleScrewTap = (screw: ScrewSpec) => {
    setSelectedScrewId(screw.id);
    if (tapMode === 'mark_removed') {
      const cur = getState(screw.id);
      setScrewState(screw.id, cur === 'removed' ? 'installed' : 'removed');
    } else if (tapMode === 'mark_reinstalled') {
      const cur = getState(screw.id);
      setScrewState(screw.id, cur === 'reinstalled' ? 'removed' : 'reinstalled');
    }
  };

  const getMarkerColor = (s: ScrewSpec) =>
    colorMode === 'driver' ? SCREW_DRIVER_META[s.type].color : getLengthColor(s.lengthMm);

  const handlePrint = () => {
    window.print();
  };

  const markAllRemovedInView = () => {
    const nextStates = { ...progress.states };
    for (const s of viewScrews) {
      if (matchesFilter(s)) nextStates[s.id] = 'removed';
    }
    persist({ ...progress, states: nextStates, updatedAt: new Date().toISOString() });
    onNotify?.('success', 'Parafusos filtrados marcados como removidos na manta.');
  };

  const viewZones = useMemo(
    () => model.zones.filter((z) => z.view === activeView),
    [model.zones, activeView]
  );

  const svgRadiusForLength = (lengthMm: number) => {
    if (lengthMm >= 4.0) return 2.55;
    if (lengthMm >= 2.5) return 2.4;
    if (lengthMm >= 1.8) return 2.22;
    return 2.02;
  };

  const hoveredScrew = useMemo(
    () => (hoveredScrewId ? viewScrews.find((s) => s.id === hoveredScrewId) || null : null),
    [hoveredScrewId, viewScrews]
  );

  const zoneCounts = useMemo(() => {
    const map: Partial<Record<ScrewZoneId, number>> = {};
    for (const s of viewScrews) {
      map[s.zoneId] = (map[s.zoneId] || 0) + 1;
    }
    return map;
  }, [viewScrews]);

  return (
    <div id="screw-map-print-root" className="space-y-4">
      {/* Header / Title Bar */}
      {!compactHeader && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 print:hidden">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
              Mapa de Parafusos
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Guia visual de bancada com medidas, chaves e controle de desmontagem e montagem
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="h-10 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191F] border border-white/[0.09] text-zinc-200 text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>Imprimir mapa</span>
            </button>
          </div>
        </div>
      )}

      {/* Print-only title */}
      <div className="hidden print:block pb-3 border-b border-black/20 mb-3">
        <h1 className="text-xl font-bold text-black">
          Lucca Cell · Mapa de Parafusos — {model.name}
        </h1>
        <p className="text-xs text-neutral-700 mt-0.5">
          Abertura da tela: {model.screenOpens} · Porta: {model.portType} · Total: {model.screws.length} parafusos
          {contextLabel ? ` · ${contextLabel}` : ''}
        </p>
      </div>

      {/* Model Selector Bar */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-3 print:hidden">
        <div className="flex flex-col sm:flex-row gap-2.5 sm:items-center justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder="Buscar modelo (ex: 11, 13 pro, xr)..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#09090B] border border-white/[0.08] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]/70"
            />
          </div>

          <div className="flex items-center gap-3 text-xs text-zinc-400 font-mono-tabular">
            <span>
              <strong className="text-white">{stats.total}</strong> total
            </span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span>
              <strong className="text-amber-300">{stats.removed}</strong> na manta
            </span>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span>
              <strong className="text-emerald-300">{stats.reinstalled}</strong> de volta
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {filteredModels.map((m) => {
            const active = m.id === model.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedModelId(m.id)}
                className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  active
                    ? 'bg-[#D4AF37] border-[#E5C158] text-black font-semibold'
                    : 'bg-[#09090B] border-white/[0.08] text-zinc-300 hover:border-white/[0.2] hover:text-white'
                }`}
              >
                {m.shortName}
              </button>
            );
          })}
          {filteredModels.length === 0 && (
            <span className="text-xs text-zinc-500 py-1.5">Nenhum modelo encontrado.</span>
          )}
        </div>
      </div>

      {/* Model Summary & Critical Warning Strip */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-base sm:text-lg font-bold text-white">
              {model.name}
            </h3>
            {contextLabel && (
              <span className="text-xs text-[#EED06B] font-mono-tabular">· {contextLabel}</span>
            )}
          </div>
          <p className="text-xs text-zinc-400">
            Tela abre para a <strong className="text-zinc-200">{model.screenOpens}</strong>
            <span aria-hidden="true"> · </span>
            Conector <strong className="text-zinc-200">{model.portType}</strong>
            {model.dualEntry ? (
              <>
                <span aria-hidden="true"> · </span>
                <strong className="text-sky-300">Dupla abertura (frente e traseira)</strong>
              </>
            ) : null}
            <span aria-hidden="true"> · </span>
            <span className="font-mono-tabular">{model.year}</span>
          </p>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/[0.08] border border-amber-500/25 px-3 py-2 lg:max-w-md">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-[11px] sm:text-xs text-amber-100/90 leading-snug">
            {model.criticalWarning}
          </p>
        </div>
      </div>

      {/* Main Split Workspace: Controls/Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Center: Interactive Schematic Stage */}
        <div className="xl:col-span-7 rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden flex flex-col">
          {/* Canvas Toolbar */}
          <div className="px-3.5 py-2.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* View Switch (Frente / Traseira for dual entry) */}
              {model.dualEntry && (
                <div className="inline-flex rounded-lg bg-[#09090B] border border-white/[0.08] p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('frente');
                      setZoneFilter('todas');
                    }}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      activeView === 'frente'
                        ? 'bg-[#D4AF37] text-black font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Frente
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('traseira');
                      setZoneFilter('todas');
                    }}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      activeView === 'traseira'
                        ? 'bg-[#D4AF37] text-black font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Traseira
                  </button>
                </div>
              )}

              {/* Color Mode */}
              <div className="inline-flex rounded-lg bg-[#09090B] border border-white/[0.08] p-0.5">
                <button
                  type="button"
                  onClick={() => setColorMode('driver')}
                  className={`h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    colorMode === 'driver'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Por chave
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('length')}
                  className={`h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    colorMode === 'length'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Por mm
                </button>
              </div>
            </div>

            {/* Transform Controls */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowAllLabels((v) => !v)}
                title="Mostrar ou ocultar códigos em todos os parafusos"
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center transition-colors whitespace-nowrap ${
                  showAllLabels
                    ? 'bg-white/[0.1] border-white/[0.2] text-white'
                    : 'bg-[#09090B] border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                {showAllLabels ? 'Códigos: ON' : 'Códigos: OFF'}
              </button>
              <button
                type="button"
                onClick={() => setRotated((v) => !v)}
                aria-label="Girar 180 graus"
                title="Girar 180° (aparelho de cabeça para baixo)"
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  rotated
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#F0D372]'
                    : 'bg-[#09090B] border-white/[0.08] text-zinc-300 hover:text-white'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">180°</span>
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.85, +(z - 0.2).toFixed(2)))}
                aria-label="Diminuir zoom"
                className="w-8 h-8 rounded-lg bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2.45, +(z + 0.2).toFixed(2)))}
                aria-label="Aumentar zoom"
                className="w-8 h-8 rounded-lg bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  aria-label="Resetar zoom"
                  className="w-8 h-8 rounded-lg bg-[#09090B] border border-white/[0.08] text-zinc-300 hover:text-white flex items-center justify-center"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Tap Behavior Mode Bar */}
          <div className="px-3.5 py-2 border-b border-white/[0.06] bg-[#0C0C0F] flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] text-zinc-500 mr-1">Toque no mapa:</span>
              {(
                [
                  { id: 'inspect', label: 'Inspecionar' },
                  { id: 'mark_removed', label: 'Desmontar' },
                  { id: 'mark_reinstalled', label: 'Montar' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTapMode(opt.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors border ${
                    tapMode === opt.id
                      ? opt.id === 'mark_removed'
                        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                        : opt.id === 'mark_reinstalled'
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                          : 'bg-[#D4AF37]/20 border-[#D4AF37]/50 text-[#F0D372]'
                      : 'bg-transparent border-white/[0.07] text-zinc-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleResetBench}
                  className="h-7 px-2.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-[11px] font-semibold"
                >
                  Confirmar reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="h-7 px-2 rounded-md bg-white/[0.08] text-zinc-300 text-[11px]"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {tapMode === 'mark_removed' && (
                  <button
                    type="button"
                    onClick={markAllRemovedInView}
                    className="h-7 px-2 rounded-md text-[11px] font-medium text-amber-300 hover:bg-amber-500/10 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Magnet className="w-3 h-3" />
                    <span>Tirar visíveis</span>
                  </button>
                )}
                {(stats.removed > 0 || stats.reinstalled > 0) && (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="h-7 px-2 rounded-md text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Zerar</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* SVG Chassis Blueprint Viewport */}
          <div className="relative bg-[#09090B] overflow-auto flex p-4 sm:p-6 min-h-[520px] sm:min-h-[640px] print:bg-white print:min-h-0 print:p-2">
            {/* Hover HUD bar */}
            {hoveredScrew && (
              <div className="hidden sm:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#111114]/95 border border-white/[0.12] text-[11px] text-zinc-200 absolute top-3 left-3 z-10 pointer-events-none font-mono-tabular print:hidden">
                <strong className="text-[#F0D372]">{hoveredScrew.id}</strong>
                <span className="text-zinc-600">·</span>
                <span>{hoveredScrew.lengthMm.toFixed(1)} mm</span>
                <span className="text-zinc-600">·</span>
                <span>{hoveredScrew.driverLabel}</span>
                <span className="text-zinc-600">·</span>
                <span className="font-sans text-zinc-400">{hoveredScrew.label}</span>
              </div>
            )}

            {/* Subtle drafting grid */}
            <svg
              aria-hidden="true"
              className="absolute inset-0 w-full h-full pointer-events-none opacity-45 print:hidden"
            >
              <defs>
                <pattern id="bench-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="rgba(255,255,255,0.045)"
                    strokeWidth="0.7"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#bench-grid)" />
            </svg>

            <div
              className="relative m-auto shrink-0 transition-transform duration-200 ease-out"
              style={{
                width: `${Math.round(390 * zoom)}px`,
                maxWidth: zoom <= 1 ? '100%' : 'none',
              }}
            >
              <svg
                viewBox="0 0 100 185"
                className="w-full h-auto select-none overflow-visible"
                role="img"
                aria-label={`Esquema completo de parafusos do ${model.name}`}
              >
                <g transform={rotated ? 'rotate(180 50 92.5)' : undefined}>
                  {/* Side buttons silhouette */}
                  <rect x="3.2" y="34" width="1.6" height="8" rx="0.8" fill="#2A2A33" />
                  <rect x="3.2" y="47" width="1.6" height="14" rx="0.8" fill="#2A2A33" />
                  <rect x="3.2" y="65" width="1.6" height="14" rx="0.8" fill="#2A2A33" />
                  <rect x="95.2" y="48" width="1.6" height="22" rx="0.8" fill="#2A2A33" />

                  {/* Outer Chassis Frame */}
                  <rect
                    x="5"
                    y="4"
                    width="90"
                    height="177"
                    rx="14"
                    fill="#121216"
                    stroke="rgba(255,255,255,0.22)"
                    strokeWidth="0.85"
                    className="print:fill-white print:stroke-black"
                  />
                  {/* Inner cavity */}
                  <rect
                    x="8.2"
                    y="7.2"
                    width="83.6"
                    height="170.6"
                    rx="11.5"
                    fill="#0B0B0F"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="0.5"
                    className="print:fill-neutral-50 print:stroke-neutral-400"
                  />

                  {/* Top Cutout / Home Button Indicator */}
                  {activeView === 'frente' && model.topCutout === 'dynamic_island' && (
                    <rect
                      x="38"
                      y="9.5"
                      width="24"
                      height="4.4"
                      rx="2.2"
                      fill="#18181D"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="0.35"
                    />
                  )}
                  {activeView === 'frente' && model.topCutout === 'notch_narrow' && (
                    <rect
                      x="33"
                      y="7.2"
                      width="34"
                      height="5.2"
                      rx="2.4"
                      fill="#18181D"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="0.35"
                    />
                  )}
                  {activeView === 'frente' && model.topCutout === 'notch_wide' && (
                    <rect
                      x="28"
                      y="7.2"
                      width="44"
                      height="5.5"
                      rx="2.6"
                      fill="#18181D"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="0.35"
                    />
                  )}
                  {activeView === 'frente' && model.topCutout === 'home' && (
                    <circle
                      cx="50"
                      cy="167"
                      r="5.2"
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="0.45"
                    />
                  )}

                  {/* Battery Outline Bay (fitted between logic board & side buttons) */}
                  {activeView === 'frente' && (
                    <>
                      <rect
                        x={model.screenOpens === 'direita' ? 23.5 : 47.5}
                        y="56"
                        width="28.5"
                        height="71"
                        rx="3"
                        fill="rgba(255,255,255,0.025)"
                        stroke="rgba(255,255,255,0.09)"
                        strokeWidth="0.4"
                        strokeDasharray="1.8 1.3"
                      />
                      <text
                        x={model.screenOpens === 'direita' ? 37.7 : 61.7}
                        y="93"
                        textAnchor="middle"
                        fontSize="2.75"
                        fill="rgba(255,255,255,0.22)"
                        fontFamily="JetBrains Mono, monospace"
                        transform={
                          rotated
                            ? `rotate(180 ${model.screenOpens === 'direita' ? 37.7 : 61.7} 92)`
                            : undefined
                        }
                      >
                        BATERIA
                      </text>
                    </>
                  )}

                  {/* Rear View MagSafe Coil Visual */}
                  {activeView === 'traseira' && (
                    <g opacity="0.28">
                      <circle cx="50" cy="94" r="19" fill="none" stroke="#D4AF37" strokeWidth="1.2" strokeDasharray="3 1.5" />
                      <circle cx="50" cy="94" r="14.5" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.5" />
                      <line x1="50" y1="116" x2="50" y2="128" stroke="#D4AF37" strokeWidth="1.4" strokeLinecap="round" />
                    </g>
                  )}

                  {/* Charging Port Notch at bottom */}
                  <rect
                    x="43"
                    y="177.2"
                    width="14"
                    height="3.2"
                    rx="1.2"
                    fill="#1D1D24"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="0.45"
                  />
                  <text
                    x="50"
                    y="174.4"
                    textAnchor="middle"
                    fontSize="2.5"
                    fill="rgba(255,255,255,0.38)"
                    fontFamily="JetBrains Mono, monospace"
                    transform={rotated ? 'rotate(180 50 173.4)' : undefined}
                  >
                    {model.portType}
                  </text>

                  {/* Zone Brackets */}
                  {viewZones.map((zone) => {
                    const zx = zone.x;
                    const zy = (zone.y / 100) * 185;
                    const zw = zone.w;
                    const zh = (zone.h / 100) * 185;
                    const isActive = zoneFilter === zone.zoneId;
                    const isDimmed = zoneFilter !== 'todas' && !isActive;

                    return (
                      <g key={`${zone.zoneId}-${zone.label}`} opacity={isDimmed ? 0.25 : 1}>
                        <rect
                          x={zx}
                          y={zy}
                          width={zw}
                          height={zh}
                          rx={zone.rx ?? 2}
                          fill={
                            isActive
                              ? 'rgba(212, 175, 55, 0.12)'
                              : zone.dashed
                                ? 'rgba(255,255,255,0.015)'
                                : 'rgba(255,255,255,0.045)'
                          }
                          stroke={
                            isActive
                              ? 'rgba(212, 175, 55, 0.7)'
                              : zone.dashed
                                ? 'rgba(255,255,255,0.14)'
                                : 'rgba(255,255,255,0.24)'
                          }
                          strokeWidth={isActive ? 0.65 : 0.45}
                          strokeDasharray={zone.dashed ? '1.8 1.2' : undefined}
                          className="cursor-pointer transition-colors"
                          onClick={() =>
                            setZoneFilter((prev) => (prev === zone.zoneId ? 'todas' : zone.zoneId))
                          }
                        />
                        <text
                          x={zx + zw / 2}
                          y={zy + 2.8}
                          textAnchor="middle"
                          fontSize="1.85"
                          fontWeight="600"
                          fill={isActive ? '#F0D372' : 'rgba(255,255,255,0.34)'}
                          fontFamily="DM Sans, sans-serif"
                          className="pointer-events-none print:fill-neutral-700"
                          transform={
                            rotated ? `rotate(180 ${zx + zw / 2} ${zy + 2.2})` : undefined
                          }
                        >
                          {zone.label}
                        </text>
                      </g>
                    );
                  })}

                  {/* Screw Markers */}
                  {viewScrews.map((screw) => {
                    const cx = screw.x;
                    const cy = (screw.y / 100) * 185;
                    const r = svgRadiusForLength(screw.lengthMm);
                    const isSelected = selectedScrew?.id === screw.id;
                    const isHovered = hoveredScrewId === screw.id;
                    const isVisible = matchesFilter(screw);
                    const state = getState(screw.id);
                    const baseColor = getMarkerColor(screw);

                    const fillColor =
                      state === 'removed'
                        ? '#17130A'
                        : state === 'reinstalled'
                          ? '#0B1F16'
                          : '#141418';
                    const ringStroke =
                      state === 'removed'
                        ? '#F59E0B'
                        : state === 'reinstalled'
                          ? '#34D399'
                          : baseColor;

                    const showLabel =
                      showAllLabels || isSelected || isHovered || zoneFilter !== 'todas';
                    const labelWidth = Math.max(5.8, screw.id.length * 1.65 + 2.2);

                    return (
                      <g
                        key={screw.id}
                        opacity={isVisible ? 1 : 0.14}
                        className="cursor-pointer"
                        onClick={() => handleScrewTap(screw)}
                        onMouseEnter={() => setHoveredScrewId(screw.id)}
                        onMouseLeave={() => setHoveredScrewId(null)}
                      >
                        {/* Critical outer halo */}
                        {screw.risk === 'critico' && isVisible && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r + 1.05}
                            fill="none"
                            stroke="#F43F5E"
                            strokeWidth="0.38"
                            strokeDasharray="0.9 0.7"
                            opacity="0.9"
                          />
                        )}

                        {/* Selection focus ring */}
                        {(isSelected || isHovered) && (
                          <circle
                            cx={cx}
                            cy={cy}
                            r={r + 1.7}
                            fill="rgba(212,175,55,0.16)"
                            stroke="#D4AF37"
                            strokeWidth="0.6"
                          />
                        )}

                        {/* Screw body */}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={r}
                          fill={fillColor}
                          stroke={ringStroke}
                          strokeWidth={state === 'removed' ? 0.7 : 0.58}
                          strokeDasharray={state === 'removed' ? '1.0 0.65' : undefined}
                        />

                        {/* Driver socket icon */}
                        <ScrewHeadIcon
                          type={screw.type}
                          cx={cx}
                          cy={cy}
                          r={r}
                          stroke={
                            state === 'removed'
                              ? '#FBBF24'
                              : state === 'reinstalled'
                                ? '#34D399'
                                : baseColor
                          }
                        />

                        {/* Checkmark indicator when reinstalled */}
                        {state === 'reinstalled' && (
                          <circle cx={cx + r * 0.78} cy={cy - r * 0.78} r="1.0" fill="#10B981" />
                        )}

                        {/* Compact Screw Code Tag */}
                        {showLabel && (
                          <g transform={rotated ? `rotate(180 ${cx} ${cy + r + 1.9})` : undefined}>
                            <rect
                              x={cx - labelWidth / 2}
                              y={cy + r + 0.45}
                              width={labelWidth}
                              height="2.55"
                              rx="0.7"
                              fill="rgba(9,9,11,0.9)"
                              stroke={
                                isSelected ? 'rgba(212,175,55,0.8)' : 'rgba(255,255,255,0.14)'
                              }
                              strokeWidth="0.25"
                              className="print:fill-white print:stroke-black"
                            />
                            <text
                              x={cx}
                              y={cy + r + 2.3}
                              textAnchor="middle"
                              fontSize="1.7"
                              fontWeight="700"
                              fill={
                                state === 'removed'
                                  ? '#FBBF24'
                                  : state === 'reinstalled'
                                    ? '#34D399'
                                    : isSelected
                                      ? '#F0D372'
                                      : '#F4F4F5'
                              }
                              fontFamily="JetBrains Mono, monospace"
                              className="print:fill-black"
                            >
                              {screw.id}
                            </text>
                          </g>
                        )}

                        {/* Touch hit target */}
                        <circle cx={cx} cy={cy} r={r + 1.8} fill="transparent" />
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </div>

          {/* Zone & Driver Filters + Legend Footer */}
          <div className="px-3.5 py-3 border-t border-white/[0.07] space-y-2.5 bg-[#0C0C0F] print:hidden">
            {/* Zone Filters with counts */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setZoneFilter('todas')}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                  zoneFilter === 'todas'
                    ? 'bg-white/[0.12] border-white/[0.25] text-white'
                    : 'bg-transparent border-white/[0.08] text-zinc-400 hover:text-white'
                }`}
              >
                Todas ({viewScrews.length})
              </button>
              {availableZones.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoneFilter((prev) => (prev === z ? 'todas' : z))}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                    zoneFilter === z
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37]/45 text-[#F0D372]'
                      : 'bg-transparent border-white/[0.08] text-zinc-400 hover:text-white'
                  }`}
                >
                  {SCREW_ZONE_LABELS[z]}{' '}
                  <span className="font-mono-tabular opacity-65">({zoneCounts[z] || 0})</span>
                </button>
              ))}
            </div>

            {/* Driver Legend / Interactive Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {colorMode === 'driver' ? (
                  (['pentalobe', 'tripoint', 'phillips', 'standoff'] as ScrewDriverType[]).map(
                    (dt) => {
                      const meta = SCREW_DRIVER_META[dt];
                      const count = viewScrews.filter((s) => s.type === dt).length;
                      if (count === 0) return null;
                      const active = driverFilter === dt;
                      return (
                        <button
                          key={dt}
                          type="button"
                          onClick={() => setDriverFilter((prev) => (prev === dt ? 'todos' : dt))}
                          className={`h-7 px-2 rounded-md text-[11px] inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                            active
                              ? 'text-white border-white/40 bg-white/10'
                              : 'text-zinc-300 border-white/[0.07] bg-[#111114] hover:border-white/[0.18]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: meta.color }}
                          />
                          <span>{meta.shortLabel}</span>
                          <span className="font-mono-tabular text-zinc-500">{count}</span>
                        </button>
                      );
                    }
                  )
                ) : (
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-zinc-300 font-mono-tabular">
                    {LENGTH_BUCKETS.map((b) => (
                      <span key={b.id} className="inline-flex items-center gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        <span>{b.label}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOnlyCritical((v) => !v)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium border inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  onlyCritical
                    ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
                    : 'bg-[#111114] border-white/[0.08] text-zinc-400 hover:text-rose-200'
                }`}
              >
                <AlertTriangle className="w-3 h-3 text-rose-400" />
                <span>Só críticos ({stats.critical})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Screw Inspector + Quick Tips + Reference List */}
        <div className="xl:col-span-5 space-y-4">
          {/* Selected Screw Inspector */}
          {selectedScrew && (
            <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono-tabular text-sm font-bold text-[#F0D372]">
                      Posição {selectedScrew.id}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">·</span>
                    <span className="text-xs text-zinc-400">
                      {SCREW_ZONE_LABELS[selectedScrew.zoneId]}
                    </span>
                  </div>
                  <h4 className="font-display text-base font-bold text-white leading-snug">
                    {selectedScrew.label}
                  </h4>
                </div>
                <span
                  className="font-mono-tabular text-lg font-bold shrink-0"
                  style={{ color: getLengthColor(selectedScrew.lengthMm) }}
                >
                  {selectedScrew.lengthMm.toFixed(1)} <span className="text-xs font-medium text-zinc-400">mm</span>
                </span>
              </div>

              {/* Spec Row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/[0.06]">
                <div className="space-y-0.5">
                  <p className="text-[11px] text-zinc-500">Chave</p>
                  <p className="text-xs font-semibold text-zinc-100 inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: SCREW_DRIVER_META[selectedScrew.type].color }}
                    />
                    {selectedScrew.driverLabel}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] text-zinc-500">Risco</p>
                  <p
                    className={`text-xs font-semibold ${
                      selectedScrew.risk === 'critico'
                        ? 'text-rose-400'
                        : selectedScrew.risk === 'atencao'
                          ? 'text-amber-300'
                          : 'text-emerald-400'
                    }`}
                  >
                    {selectedScrew.risk === 'critico'
                      ? 'Crítico (LSD/Face ID)'
                      : selectedScrew.risk === 'atencao'
                        ? 'Atenção'
                        : 'Normal'}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <p className="text-[11px] text-zinc-500">Imã</p>
                  <p className="text-xs font-semibold text-zinc-200">
                    {selectedScrew.nonMagnetic ? 'Não magnético' : 'Magnético'}
                  </p>
                </div>
              </div>

              {/* Visual Length Comparison Ruler */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>Comparação de tamanho (neste modelo)</span>
                  <span className="font-mono-tabular text-zinc-300">
                    máx {maxLengthMm.toFixed(1)} mm
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#09090B] border border-white/[0.06] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{
                      width: `${Math.max(8, (selectedScrew.lengthMm / maxLengthMm) * 100)}%`,
                      backgroundColor: getLengthColor(selectedScrew.lengthMm),
                    }}
                  />
                </div>
              </div>

              {/* Technical Note */}
              {selectedScrew.note && (
                <p className="text-xs text-zinc-300 bg-[#09090B] border border-white/[0.07] rounded-xl px-3 py-2.5 leading-relaxed">
                  {selectedScrew.note}
                </p>
              )}

              {/* Bench Status Actions */}
              <div className="space-y-1.5 print:hidden">
                <span className="text-[11px] text-zinc-500 block">Status na bancada</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'installed', label: 'No aparelho', icon: Circle },
                      { id: 'removed', label: 'Na manta', icon: Magnet },
                      { id: 'reinstalled', label: 'Reinstalado', icon: CheckCircle2 },
                    ] as const
                  ).map((st) => {
                    const Icon = st.icon;
                    const active = getState(selectedScrew.id) === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setScrewState(selectedScrew.id, st.id)}
                        className={`h-10 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                          active
                            ? st.id === 'removed'
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                              : st.id === 'reinstalled'
                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                                : 'bg-white/[0.12] border-white/30 text-white'
                            : 'bg-[#09090B] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom Technician Note (localStorage) */}
              <div className="space-y-1.5 print:hidden">
                <label
                  htmlFor={`screw-note-${selectedScrew.id}`}
                  className="text-[11px] text-zinc-500 block"
                >
                  Anotação rápida desta posição (salva neste aparelho)
                </label>
                <input
                  id={`screw-note-${selectedScrew.id}`}
                  type="text"
                  maxLength={160}
                  value={progress.notes[selectedScrew.id] || ''}
                  onChange={(e) => setScrewNote(selectedScrew.id, e.target.value)}
                  placeholder="Ex: veio faltando na entrada / rosca espanada"
                  className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.08] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]/70"
                />
              </div>
            </div>
          )}

          {/* Opening & Repair Tips */}
          <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5">
            <h4 className="text-xs font-semibold text-zinc-200">
              Dicas rápidas · {model.shortName}
            </h4>
            <p className="text-xs text-zinc-400 leading-relaxed">{model.openingNote}</p>
            <ul className="space-y-1.5 pt-1">
              {model.quickTips.map((tip, i) => (
                <li key={i} className="text-xs text-zinc-300 flex items-start gap-2 leading-relaxed">
                  <span className="font-mono-tabular text-[11px] text-[#D4AF37] shrink-0 mt-0.5">
                    0{i + 1}.
                  </span>
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Complete Screw Table / Checklist */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] overflow-hidden">
        <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between gap-2 flex-wrap">
          <h4 className="text-sm font-display font-bold text-white">
            Tabela de posições ({activeView === 'frente' ? 'Frente aberta' : 'Tampa traseira'})
          </h4>
          <span className="text-xs text-zinc-500 font-mono-tabular">
            {viewScrews.filter(matchesFilter).length} de {viewScrews.length} posições
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-zinc-500">
                <th className="py-2.5 px-3 font-medium">Pos.</th>
                <th className="py-2.5 px-3 font-medium">Local / Área</th>
                <th className="py-2.5 px-3 font-medium">Chave</th>
                <th className="py-2.5 px-3 font-medium">Tamanho</th>
                <th className="py-2.5 px-3 font-medium print:hidden">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {viewScrews.filter(matchesFilter).map((screw) => {
                const st = getState(screw.id);
                const isSel = selectedScrew?.id === screw.id;
                const note = progress.notes[screw.id];
                return (
                  <tr
                    key={screw.id}
                    onClick={() => handleScrewTap(screw)}
                    className={`cursor-pointer transition-colors ${
                      isSel ? 'bg-[#D4AF37]/[0.08]' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono-tabular font-bold text-white whitespace-nowrap">
                      {screw.id}
                      {screw.risk === 'critico' && (
                        <span className="ml-1.5 text-rose-400" title="Crítico (LSD / Face ID)">
                          !
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 min-w-[180px]">
                      <p className="text-zinc-200 font-medium leading-tight">{screw.label}</p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">
                        {SCREW_ZONE_LABELS[screw.zoneId]}
                        {screw.nonMagnetic ? ' · Não magnético' : ''}
                      </p>
                      {note && (
                        <p className="text-[11px] text-[#EED06B] mt-0.5">Obs: {note}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-zinc-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: SCREW_DRIVER_META[screw.type].color }}
                        />
                        {screw.driverLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular font-semibold text-zinc-100 w-12">
                          {screw.lengthMm.toFixed(1)} mm
                        </span>
                        <div className="hidden sm:block w-20 h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(10, (screw.lengthMm / maxLengthMm) * 100)}%`,
                              backgroundColor: getLengthColor(screw.lengthMm),
                            }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap print:hidden">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next: ScrewBenchState =
                            st === 'installed'
                              ? 'removed'
                              : st === 'removed'
                                ? 'reinstalled'
                                : 'installed';
                          setScrewState(screw.id, next);
                        }}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-medium border inline-flex items-center gap-1 transition-colors ${
                          st === 'removed'
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                            : st === 'reinstalled'
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                              : 'bg-[#09090B] border-white/[0.08] text-zinc-400 hover:text-white'
                        }`}
                      >
                        {st === 'reinstalled' && <Check className="w-3 h-3" />}
                        {st === 'installed'
                          ? 'No aparelho'
                          : st === 'removed'
                            ? 'Na manta'
                            : 'De volta'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Honest technical reference note */}
      <p className="text-[11px] text-zinc-500 leading-relaxed">
        Referência rápida de bancada baseada nas blindagens padrão Apple. Em aparelhos já abertos
        anteriormente, sempre confirme o comprimento com paquímetro antes de apertar o parafuso.
      </p>
    </div>
  );
}
