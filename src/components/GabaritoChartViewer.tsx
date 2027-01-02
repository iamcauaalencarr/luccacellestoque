import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  ExternalLink,
  Hand,
  MapPin,
  Maximize2,
  Minimize2,
  Printer,
  RotateCw,
  Ruler,
  Search,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  GABARITO_CHARTS,
  GABARITO_FAMILIES,
  GABARITO_PDF_URL,
  GABARITO_REMOVAL_ORDER,
  type GabaritoFamily,
} from '../data/gabaritoCharts';

type PinStatus = 'removed' | 'replaced';
type ToolMode = 'view' | 'mark_removed' | 'mark_replaced' | 'erase';

interface GabaritoPin {
  id: string;
  xPct: number;
  yPct: number;
  status: PinStatus;
  number: number;
}

interface GabaritoChartViewerProps {
  initialChartId?: string;
  storageScope?: string;
  contextLabel?: string;
  onSelectChartChange?: (chartId: string, screwMapId: string) => void;
  onOpenTechnicalMap?: (screwMapId: string) => void;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

const STORAGE_PREFIX = 'luccacell_gabarito_pins_v1';
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.35;

function getStorageKey(scope: string, chartId: string): string {
  return `${STORAGE_PREFIX}:${scope}:${chartId}`;
}

function loadPins(scope: string, chartId: string): GabaritoPin[] {
  try {
    const raw = localStorage.getItem(getStorageKey(scope, chartId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is GabaritoPin =>
        p &&
        typeof p.id === 'string' &&
        typeof p.xPct === 'number' &&
        typeof p.yPct === 'number' &&
        (p.status === 'removed' || p.status === 'replaced') &&
        typeof p.number === 'number'
    );
  } catch {
    return [];
  }
}

function savePins(scope: string, chartId: string, pins: GabaritoPin[]): void {
  try {
    if (pins.length === 0) {
      localStorage.removeItem(getStorageKey(scope, chartId));
    } else {
      localStorage.setItem(getStorageKey(scope, chartId), JSON.stringify(pins));
    }
  } catch {
    // Ignora erros de cota em navegadores restritivos
  }
}

export function GabaritoChartViewer({
  initialChartId,
  storageScope = 'global',
  contextLabel,
  onSelectChartChange,
  onOpenTechnicalMap,
  onNotify,
}: GabaritoChartViewerProps) {
  const [selectedId, setSelectedId] = useState<string>(initialChartId || 'ip-13-pro');
  const [familyFilter, setFamilyFilter] = useState<'todos' | GabaritoFamily>('todos');
  const [search, setSearch] = useState('');
  const [toolMode, setToolMode] = useState<ToolMode>('view');
  const [zoom, setZoom] = useState(1);
  const [rotated, setRotated] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showLegend, setShowLegend] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 800, h: 946 });
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 860, h: 680 });
  const [pins, setPins] = useState<GabaritoPin[]>(() =>
    loadPins(storageScope, initialChartId || 'ip-13-pro')
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasBoxRef = useRef<HTMLDivElement | null>(null);
  const dragScrollRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    startScrollTop: number;
  } | null>(null);

  useEffect(() => {
    if (initialChartId && initialChartId !== selectedId) {
      setSelectedId(initialChartId);
    }
  }, [initialChartId]);

  const currentChart = useMemo(
    () => GABARITO_CHARTS.find((c) => c.id === selectedId) || GABARITO_CHARTS[0],
    [selectedId]
  );

  useEffect(() => {
    setPins(loadPins(storageScope, currentChart.id));
    setConfirmClear(false);
    setImageError(false);
    setZoom(1);
    onSelectChartChange?.(currentChart.id, currentChart.screwMapId);
  }, [currentChart.id, currentChart.screwMapId, storageScope]);

  // Fecha tela cheia ao pressionar Esc (sem fechar o modal por baixo)
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [isFullscreen]);

  // Mede dinamicamente a área útil do stage para ajustar a imagem sem cortar nunca
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    update();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [isFullscreen]);

  // Reseta scroll ao voltar para 100% ou trocar tela cheia / modelo
  useEffect(() => {
    if (zoom <= 1 && stageRef.current) {
      stageRef.current.scrollTo({ left: 0, top: 0 });
    }
  }, [zoom, isFullscreen, currentChart.id]);

  const persistPins = (next: GabaritoPin[]) => {
    setPins(next);
    savePins(storageScope, currentChart.id, next);
  };

  const filteredCharts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GABARITO_CHARTS.filter((chart) => {
      if (familyFilter !== 'todos' && chart.family !== familyFilter) return false;
      if (!q) return true;
      return (
        chart.name.toLowerCase().includes(q) ||
        chart.shortName.toLowerCase().includes(q) ||
        chart.matchKeywords.some((kw) => kw.includes(q))
      );
    });
  }, [familyFilter, search]);

  const removedCount = useMemo(() => pins.filter((p) => p.status === 'removed').length, [pins]);
  const replacedCount = useMemo(() => pins.filter((p) => p.status === 'replaced').length, [pins]);

  // Calcula largura exata para que a prancha inteira caiba em 100% (tanto normal quanto tela cheia)
  const fittedSize = useMemo(() => {
    const padX = isFullscreen ? 24 : 20;
    const padY = isFullscreen ? 24 : 20;
    const availW = Math.max(220, stageSize.w - padX * 2);
    const maxInlineH = Math.max(320, Math.min(window.innerHeight - 160, 780));
    const availH = isFullscreen ? Math.max(240, stageSize.h - padY * 2) : maxInlineH;

    const aspect = naturalSize.w / Math.max(1, naturalSize.h);
    let baseW = availW;
    let baseH = baseW / aspect;

    if (baseH > availH) {
      baseH = availH;
      baseW = baseH * aspect;
    }

    // Limite máximo confortável no modo normal para não exagerar em monitores ultrawide
    if (!isFullscreen && baseW > 760) {
      baseW = 760;
      baseH = baseW / aspect;
    }

    return {
      width: Math.round(baseW * zoom),
      height: Math.round(baseH * zoom),
    };
  }, [isFullscreen, stageSize.w, stageSize.h, naturalSize.w, naturalSize.h, zoom]);

  const handleZoomChange = useCallback((nextZoom: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
  }, []);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setRotated(false);
    stageRef.current?.scrollTo({ left: 0, top: 0 });
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = stageRef.current;
    if (!el) return;
    const canDrag =
      (toolMode === 'view' && (zoom > 1 || el.scrollWidth > el.clientWidth + 4 || el.scrollHeight > el.clientHeight + 4)) ||
      e.button === 1;
    if (!canDrag || e.pointerType === 'touch') return;
    el.setPointerCapture(e.pointerId);
    dragScrollRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: el.scrollLeft,
      startScrollTop: el.scrollTop,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragScrollRef.current;
    const el = stageRef.current;
    if (!state || !state.active || !el || state.pointerId !== e.pointerId) return;
    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;
    el.scrollLeft = state.startScrollLeft - dx;
    el.scrollTop = state.startScrollTop - dy;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragScrollRef.current;
    if (state && state.pointerId === e.pointerId) {
      dragScrollRef.current = null;
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (toolMode !== 'mark_removed' && toolMode !== 'mark_replaced') return;
    const box = canvasBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    let xPct = ((e.clientX - rect.left) / rect.width) * 100;
    let yPct = ((e.clientY - rect.top) / rect.height) * 100;

    if (rotated) {
      xPct = 100 - xPct;
      yPct = 100 - yPct;
    }

    if (xPct < 0 || xPct > 100 || yPct < 0 || yPct > 100) return;

    const nextNumber = pins.length === 0 ? 1 : Math.max(...pins.map((p) => p.number)) + 1;

    const newPin: GabaritoPin = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      xPct: Number(xPct.toFixed(2)),
      yPct: Number(yPct.toFixed(2)),
      status: toolMode === 'mark_removed' ? 'removed' : 'replaced',
      number: nextNumber,
    };

    persistPins([...pins, newPin]);
    setConfirmClear(false);
  };

  const handlePinClick = (pin: GabaritoPin, e: React.MouseEvent) => {
    e.stopPropagation();
    if (toolMode === 'erase') {
      persistPins(pins.filter((p) => p.id !== pin.id));
      return;
    }
    const nextStatus: PinStatus = pin.status === 'removed' ? 'replaced' : 'removed';
    persistPins(pins.map((p) => (p.id === pin.id ? { ...p, status: nextStatus } : p)));
  };

  const handleClearPins = () => {
    persistPins([]);
    setConfirmClear(false);
    onNotify?.('info', `Marcações de ${currentChart.name} zeradas.`);
  };

  const renderToolButtons = (compact = false) => (
    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#09090B] border border-white/[0.08] overflow-x-auto no-scrollbar max-w-full">
      {(
        [
          { id: 'view', label: 'Navegar', short: 'Mover', icon: Hand },
          { id: 'mark_removed', label: 'Marcar removido', short: 'Removido', icon: MapPin },
          { id: 'mark_replaced', label: 'Marcar recolocado', short: 'Recolocado', icon: Check },
          { id: 'erase', label: 'Apagar', short: 'Apagar', icon: Trash2 },
        ] as const
      ).map((item) => {
        const Icon = item.icon;
        const active = toolMode === item.id;
        const activeColor =
          item.id === 'mark_removed'
            ? 'bg-amber-500 text-black'
            : item.id === 'mark_replaced'
              ? 'bg-emerald-500 text-black'
              : item.id === 'erase'
                ? 'bg-rose-500 text-white'
                : 'bg-[#D4AF37] text-black';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setToolMode(item.id)}
            className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              active ? activeColor : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{compact ? item.short : item.label}</span>
          </button>
        );
      })}
    </div>
  );

  const renderTransformControls = (fullscreenBtnMode: 'expand' | 'collapse') => (
    <div className="flex items-center gap-1.5 flex-wrap">
      <div className="inline-flex items-center gap-0.5 rounded-xl bg-[#09090B] border border-white/[0.08] p-0.5 shrink-0">
        <button
          type="button"
          onClick={() => handleZoomChange(zoom - ZOOM_STEP)}
          disabled={zoom <= MIN_ZOOM}
          aria-label="Diminuir zoom"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleResetView}
          title="Resetar zoom e rotação"
          className="h-8 px-2 rounded-lg text-[11px] font-mono-tabular font-semibold text-zinc-200 hover:bg-white/[0.08] whitespace-nowrap"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => handleZoomChange(zoom + ZOOM_STEP)}
          disabled={zoom >= MAX_ZOOM}
          aria-label="Aumentar zoom"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.08] disabled:opacity-35"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setRotated((prev) => !prev)}
        aria-pressed={rotated}
        className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
          rotated
            ? 'bg-[#D4AF37]/[0.16] border-[#D4AF37]/45 text-[#F0D372]'
            : 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.08]'
        }`}
      >
        <RotateCw className="w-3.5 h-3.5 shrink-0" />
        <span>180°</span>
      </button>

      <button
        type="button"
        onClick={() => setIsFullscreen(fullscreenBtnMode === 'expand')}
        className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0 ${
          fullscreenBtnMode === 'expand'
            ? 'bg-[#D4AF37]/[0.14] border-[#D4AF37]/40 text-[#F0D372] hover:bg-[#D4AF37]/[0.22]'
            : 'bg-white/[0.08] border-white/[0.14] text-white hover:bg-white/[0.14]'
        }`}
      >
        {fullscreenBtnMode === 'expand' ? (
          <>
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Tela cheia</span>
          </>
        ) : (
          <>
            <Minimize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Sair</span>
          </>
        )}
      </button>

      {fullscreenBtnMode === 'expand' && (
        <button
          type="button"
          onClick={() => window.print()}
          className="h-9 px-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0"
        >
          <Printer className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <span className="hidden sm:inline">Imprimir</span>
        </button>
      )}

      {pins.length > 0 &&
        (confirmClear ? (
          <div className="inline-flex items-center gap-1 rounded-xl bg-rose-500/[0.14] border border-rose-500/35 px-2 h-9 shrink-0">
            <span className="text-[11px] text-rose-200 font-medium whitespace-nowrap">
              Zerar?
            </span>
            <button
              type="button"
              onClick={handleClearPins}
              className="h-6 px-2 rounded-md bg-rose-500 text-white text-[11px] font-semibold whitespace-nowrap"
            >
              Sim
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="h-6 px-2 rounded-md bg-white/[0.08] text-zinc-200 text-[11px] font-medium whitespace-nowrap"
            >
              Não
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="h-9 px-2.5 rounded-xl bg-white/[0.04] hover:bg-rose-500/[0.12] border border-white/[0.08] hover:border-rose-500/30 text-zinc-300 hover:text-rose-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Zerar pins</span>
          </button>
        ))}
    </div>
  );

  // Palco da prancha (usa overflow-auto + m-auto shrink-0 para nunca cortar em nenhum lado)
  const renderChartStage = (fullscreenMode: boolean) => (
    <div
      ref={stageRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative flex overflow-auto select-none print:overflow-visible print:border-0 print:rounded-none print:bg-white ${
        fullscreenMode
          ? 'flex-1 min-h-0 w-full bg-[#09090B] p-3 sm:p-5'
          : 'rounded-2xl border border-white/[0.09] bg-[#0B0B0E] p-3 sm:p-5 min-h-[340px] max-h-[82dvh]'
      } ${
        toolMode === 'mark_removed' || toolMode === 'mark_replaced'
          ? 'cursor-crosshair'
          : toolMode === 'erase'
            ? 'cursor-pointer'
            : zoom > 1
              ? 'cursor-grab active:cursor-grabbing'
              : 'cursor-default'
      }`}
    >
      <div
        ref={canvasBoxRef}
        onClick={handleCanvasClick}
        className="relative m-auto shrink-0 rounded-xl bg-white shadow-2xl shadow-black/60 print:shadow-none print:rounded-none"
        style={{
          width: `${fittedSize.width}px`,
          height: `${fittedSize.height}px`,
          transform: rotated ? 'rotate(180deg)' : undefined,
          transformOrigin: 'center center',
        }}
      >
        {imageError ? (
          <div className="w-full h-full min-h-[260px] flex flex-col items-center justify-center gap-2 p-6 text-center bg-zinc-100 text-zinc-700 rounded-xl">
            <p className="text-sm font-semibold">
              Não foi possível carregar a imagem de {currentChart.name}.
            </p>
            <a
              href={GABARITO_PDF_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-amber-700 underline"
            >
              Abrir PDF completo (página {currentChart.pdfPage})
            </a>
          </div>
        ) : (
          <img
            src={currentChart.imageUrl}
            alt={`Gabarito real de parafusos ${currentChart.name}`}
            draggable={false}
            referrerPolicy="no-referrer"
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
              }
            }}
            onError={() => setImageError(true)}
            className="block w-full h-full object-contain rounded-xl print:rounded-none"
          />
        )}

        {/* Pins interativos de bancada */}
        {pins.map((pin) => {
          const isReplaced = pin.status === 'replaced';
          return (
            <button
              key={pin.id}
              type="button"
              onClick={(e) => handlePinClick(pin, e)}
              title={
                toolMode === 'erase'
                  ? `Apagar pin #${pin.number}`
                  : isReplaced
                    ? `Parafuso #${pin.number} recolocado (toque para alternar)`
                    : `Parafuso #${pin.number} removido (toque para marcar recolocado)`
              }
              aria-label={`Pin ${pin.number} ${isReplaced ? 'recolocado' : 'removido'}`}
              className={`absolute w-6 h-6 rounded-full border-2 border-white shadow-md flex items-center justify-center font-mono-tabular text-[10px] font-bold transition-colors print:shadow-none ${
                isReplaced ? 'bg-emerald-500 text-white' : 'bg-amber-500 text-black'
              } ${toolMode === 'erase' ? 'hover:bg-rose-500 hover:text-white' : ''}`}
              style={{
                left: `${pin.xPct}%`,
                top: `${pin.yPct}%`,
                transform: `translate(-50%, -50%) rotate(${rotated ? 180 : 0}deg)`,
              }}
            >
              {isReplaced ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : pin.number}
            </button>
          );
        })}
      </div>
    </div>
  );

  // Portal de tela cheia (evita qualquer corte por sidebar, modal ou backdrop-blur)
  const fullscreenOverlay =
    isFullscreen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#09090B] flex flex-col w-screen h-[100dvh] print:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={`Tela cheia — ${currentChart.name}`}
          >
            <div className="shrink-0 px-3 sm:px-5 py-2.5 bg-[#111114] border-b border-white/[0.1] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                  {currentChart.name}
                </h2>
                <span className="hidden sm:inline text-xs text-zinc-400 font-mono-tabular whitespace-nowrap">
                  Pág. {currentChart.pdfPage}
                  {(removedCount > 0 || replacedCount > 0) &&
                    ` · ${removedCount} rem. / ${replacedCount} rec.`}
                </span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {renderToolButtons(true)}
                {renderTransformControls('collapse')}
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  aria-label="Fechar tela cheia"
                  className="w-9 h-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 hover:text-white inline-flex items-center justify-center shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {renderChartStage(true)}
          </div>,
          document.body
        )
      : null;

  return (
    <div id="gabarito-print-root" className="space-y-3.5">
      {/* Seletor de modelos */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-3 sm:p-4 space-y-2.5 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar modelo (ex: 16 Pro Max, 13, XS Max, 7 Plus, 6s)..."
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-[#09090B] border border-white/[0.08] text-white placeholder:text-zinc-500 text-xs sm:text-sm focus:outline-none focus:border-[#D4AF37]/70"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca de modelo"
                className="w-9 h-9 flex items-center justify-center text-zinc-400 hover:text-white absolute right-0.5 top-1/2 -translate-y-1/2"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {onOpenTechnicalMap && (
              <button
                type="button"
                onClick={() => onOpenTechnicalMap(currentChart.screwMapId)}
                className="h-10 px-3 rounded-xl bg-[#D4AF37]/[0.12] hover:bg-[#D4AF37]/[0.2] border border-[#D4AF37]/35 text-[#F0D372] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Ruler className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {currentChart.hasExactSvgMap ? 'Ver medidas (mm)' : 'Mapa técnico (mm)'}
                </span>
              </button>
            )}

            <a
              href={GABARITO_PDF_URL}
              download="Gabarito-iPhones-6-ao-16-Pro-Max.pdf"
              className="h-10 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>PDF (37 pág.)</span>
            </a>

            <a
              href={GABARITO_PDF_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Abrir PDF original em nova aba"
              className="h-10 w-10 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 hover:text-white inline-flex items-center justify-center transition-colors shrink-0"
              aria-label="Abrir PDF original em nova aba"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Famílias */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {GABARITO_FAMILIES.map((fam) => (
            <button
              key={fam.id}
              type="button"
              onClick={() => setFamilyFilter(fam.id)}
              className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                familyFilter === fam.id
                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                  : 'bg-[#09090B] text-zinc-400 border-white/[0.07] hover:text-white hover:border-white/[0.18]'
              }`}
            >
              {fam.label}
            </button>
          ))}
        </div>

        {/* Modelos */}
        {filteredCharts.length === 0 ? (
          <p className="text-xs text-zinc-400 py-1">
            Nenhum modelo encontrado para &ldquo;{search}&rdquo;.
          </p>
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {filteredCharts.map((chart) => {
              const isActive = chart.id === currentChart.id;
              return (
                <button
                  key={chart.id}
                  type="button"
                  onClick={() => setSelectedId(chart.id)}
                  className={`h-9 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                    isActive
                      ? 'bg-[#D4AF37]/[0.16] text-[#F0D372] border-[#D4AF37]/50 font-semibold'
                      : 'bg-white/[0.03] text-zinc-300 border-white/[0.07] hover:bg-white/[0.07] hover:text-white'
                  }`}
                >
                  {chart.shortName}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Cabeçalho apenas para impressão */}
      <div className="hidden print:flex items-baseline justify-between border-b border-zinc-300 pb-2 mb-2">
        <div>
          <h2 className="text-lg font-bold text-black">
            Gabarito de Parafusos — {currentChart.name}
          </h2>
          {contextLabel && <p className="text-xs text-zinc-600">{contextLabel}</p>}
        </div>
        <p className="text-[11px] text-zinc-600 font-mono-tabular">
          Pág. {currentChart.pdfPage} · Removidos: {removedCount} · Recolocados: {replacedCount}
        </p>
      </div>

      {/* Barra de ferramentas */}
      <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-2.5 sm:p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 print:hidden">
        {renderToolButtons(false)}
        {renderTransformControls('expand')}
      </div>

      {/* Info + Legenda */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 print:hidden">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="font-display text-base sm:text-lg font-bold text-white">
            {currentChart.name}
          </h2>
          <span className="text-xs text-zinc-400 font-mono-tabular">
            Gabarito real · Pág. {currentChart.pdfPage}
          </span>
          {(removedCount > 0 || replacedCount > 0) && (
            <span className="text-xs font-mono-tabular text-zinc-300">
              <strong className="text-amber-300">{removedCount}</strong> removidos ·{' '}
              <strong className="text-emerald-300">{replacedCount}</strong> recolocados
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowLegend((prev) => !prev)}
          className="text-[11px] text-zinc-400 hover:text-[#EED06B] transition-colors self-start sm:self-auto whitespace-nowrap"
        >
          {showLegend ? 'Ocultar ordem de cores' : 'Mostrar ordem de cores'}
        </button>
      </div>

      {showLegend && (
        <div className="rounded-xl bg-[#111114] border border-white/[0.07] px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 print:bg-white print:border-zinc-300">
          <span className="text-[11px] font-semibold text-zinc-300 print:text-black whitespace-nowrap">
            Ordem de remoção:
          </span>
          {GABARITO_REMOVAL_ORDER.map((step) => (
            <span
              key={step.label}
              className="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 print:text-zinc-800 whitespace-nowrap"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/20"
                style={{ backgroundColor: step.color }}
              />
              {step.label}
            </span>
          ))}
        </div>
      )}

      {/* Palco inline (quando não está em tela cheia) */}
      {!isFullscreen && renderChartStage(false)}

      {/* Dica discreta */}
      <p className="text-[11px] text-zinc-500 leading-relaxed px-1 print:hidden">
        {toolMode === 'mark_removed'
          ? 'Toque exatamente sobre o furo do gabarito para marcar cada parafuso removido. As marcações ficam salvas neste aparelho.'
          : toolMode === 'mark_replaced'
            ? 'Toque sobre o furo para marcar o parafuso como recolocado. Toque num pin existente para alternar o status.'
            : toolMode === 'erase'
              ? 'Toque em qualquer pin numerado para removê-lo do gabarito.'
              : 'Use "Tela cheia" para ver o gabarito ocupando o monitor todo sem cortes. Com zoom acima de 100%, role ou arraste para navegar.'}
      </p>

      {fullscreenOverlay}
    </div>
  );
}
