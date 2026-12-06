import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { DeviceItem, LabelStyleId, StoreSettings } from '../types';
import {
  formatBRL,
  formatDeviceModelName,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
} from '../utils/formatters';
import { getDeviceShortCode, LABEL_STYLES } from '../utils/niimbotLabelCanvas';
import {
  type BatchLabelUnit,
  buildLabelRows,
  DEFAULT_L42_CALIBRATION,
  generateL42Zpl,
  getL42PresetById,
  getL42RowWidthMm,
  L42_ROLL_PRESETS,
  type L42CalibrationConfig,
  loadL42Calibration,
  saveL42Calibration,
  toRenderLabelPreset,
} from '../utils/l42LabelPrinter';
import { buildBarcodeData, ThermalLabelMarkup } from './ThermalLabelCard';

interface BatchLabelSheetProps {
  open: boolean;
  devices: DeviceItem[];
  initialQuantities: Record<string, number>;
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export interface LabelVariantEntry {
  key: string;
  device: DeviceItem;
  color: string;
  stockQty: number;
}

export function buildLabelEntryKey(deviceId: string, color: string): string {
  return `${deviceId}::${color}`;
}

export function BatchLabelSheet({
  open,
  devices,
  initialQuantities,
  settings,
  onClose,
  onNotify,
}: BatchLabelSheetProps) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [showPicker, setShowPicker] = useState(false);
  const [showCalibration, setShowCalibration] = useState(false);

  const [styleId, setStyleId] = useState<LabelStyleId>(settings.defaultLabelStyleId);
  const [showStore, setShowStore] = useState(settings.labelShowStore);
  const [showPrice, setShowPrice] = useState(settings.labelShowPrice);
  const [showBarcode, setShowBarcode] = useState(settings.labelShowBarcode);
  const [skipInitialColumns, setSkipInitialColumns] = useState<0 | 1 | 2>(0);
  const [calibration, setCalibration] = useState<L42CalibrationConfig>(() =>
    loadL42Calibration()
  );

  useEffect(() => {
    if (!open) return;
    setQuantities({ ...initialQuantities });
    setStyleId(settings.defaultLabelStyleId);
    setShowStore(settings.labelShowStore);
    setShowPrice(settings.labelShowPrice);
    setShowBarcode(settings.labelShowBarcode);
    setSkipInitialColumns(0);
    setSearch('');
    const hasInitial = Object.values(initialQuantities).some((q) => q > 0);
    setShowPicker(!hasInitial);
  }, [open, initialQuantities, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const rollPreset = useMemo(
    () => getL42PresetById(calibration.presetId),
    [calibration.presetId]
  );
  const renderPreset = useMemo(() => toRenderLabelPreset(rollPreset), [rollPreset]);
  const rowWidthMm = useMemo(
    () => getL42RowWidthMm(rollPreset, calibration.gapMm),
    [rollPreset, calibration.gapMm]
  );

  // Build flat list of all printable device+color variants (available or reserved)
  const allEntries = useMemo<LabelVariantEntry[]>(() => {
    const entries: LabelVariantEntry[] = [];
    for (const d of devices) {
      if (d.status === 'vendido') continue;
      if (d.condition === 'lacrado') {
        const variants = getAvailableColorVariants(d);
        if (variants.length > 0) {
          for (const v of variants) {
            entries.push({
              key: buildLabelEntryKey(d.id, v.color),
              device: d,
              color: v.color,
              stockQty: v.quantity,
            });
          }
          continue;
        }
      }
      const fallbackColor =
        (d.status === 'reservado' && d.reservation?.reservedColor) ||
        formatTitleName(d.color);
      entries.push({
        key: buildLabelEntryKey(d.id, fallbackColor),
        device: d,
        color: fallbackColor,
        stockQty: 1,
      });
    }
    return entries;
  }, [devices]);

  const entryByKey = useMemo(() => {
    const map = new Map<string, LabelVariantEntry>();
    for (const e of allEntries) map.set(e.key, e);
    return map;
  }, [allEntries]);

  const selectedEntries = useMemo(() => {
    const list: { entry: LabelVariantEntry; qty: number }[] = [];
    for (const [key, qty] of Object.entries(quantities)) {
      if (qty <= 0) continue;
      const entry = entryByKey.get(key);
      if (entry) list.push({ entry, qty });
    }
    return list;
  }, [quantities, entryByKey]);

  const filteredPickerEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allEntries;
    return allEntries.filter(
      (e) =>
        e.device.model.toLowerCase().includes(q) ||
        e.color.toLowerCase().includes(q) ||
        String(e.device.storageGb).includes(q) ||
        (e.device.imei && e.device.imei.toLowerCase().includes(q))
    );
  }, [allEntries, search]);

  const flatUnits = useMemo<BatchLabelUnit[]>(() => {
    const out: BatchLabelUnit[] = [];
    for (const { entry, qty } of selectedEntries) {
      for (let i = 0; i < qty; i += 1) {
        out.push({
          unitKey: `${entry.key}#${i}`,
          device: { ...entry.device, color: entry.color },
          color: entry.color,
        });
      }
    }
    return out;
  }, [selectedEntries]);

  const rows = useMemo(
    () => buildLabelRows(flatUnits, rollPreset.columns, skipInitialColumns),
    [flatUnits, rollPreset.columns, skipInitialColumns]
  );

  const storeHeading = (settings.storeName || 'Lucca Cell').trim().toUpperCase() || 'LUCCA CELL';

  const barcodeCache = useMemo(() => {
    const map = new Map<string, { shortCode: string; bars: { x: number; w: number }[]; totalUnits: number }>();
    for (const { entry } of selectedEntries) {
      if (!map.has(entry.device.id)) {
        const shortCode = getDeviceShortCode(entry.device, settings.labelPrefix);
        const data = buildBarcodeData(shortCode);
        map.set(entry.device.id, { shortCode, ...data });
      }
    }
    return map;
  }, [selectedEntries, settings.labelPrefix]);

  if (!open) return null;

  const updateCalibration = (patch: Partial<L42CalibrationConfig>) => {
    setCalibration((prev) => {
      const next = { ...prev, ...patch };
      saveL42Calibration(next);
      return next;
    });
  };

  const handleSelectRollPreset = (presetId: string) => {
    const nextPreset = getL42PresetById(presetId);
    if (nextPreset.columns === 1) setSkipInitialColumns(0);
    updateCalibration({
      presetId: nextPreset.id,
      gapMm: nextPreset.defaultGapMm,
    });
  };

  const setItemQty = (key: string, nextQty: number) => {
    const clamped = Math.max(0, Math.min(200, Math.round(nextQty)));
    setQuantities((prev) => {
      if (clamped === 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: clamped };
    });
  };

  const handleMatchStockQuantities = () => {
    if (selectedEntries.length === 0) {
      const next: Record<string, number> = {};
      for (const e of allEntries) next[e.key] = Math.max(1, e.stockQty);
      setQuantities(next);
      onNotify('info', 'Quantidades preenchidas com todo o estoque disponível.');
      return;
    }
    setQuantities((prev) => {
      const next = { ...prev };
      for (const { entry } of selectedEntries) {
        next[entry.key] = Math.max(1, entry.stockQty);
      }
      return next;
    });
    onNotify('success', 'Quantidades ajustadas para 1 etiqueta por unidade em estoque.');
  };

  const handlePrint = () => {
    if (flatUnits.length === 0) {
      onNotify('error', 'Selecione pelo menos 1 etiqueta para imprimir.');
      return;
    }
    window.print();
  };

  const handleDownloadZpl = () => {
    if (rows.length === 0) {
      onNotify('error', 'Selecione pelo menos 1 etiqueta para gerar o ZPL.');
      return;
    }
    const zpl = generateL42Zpl(rows, rollPreset, calibration, {
      styleId,
      storeHeading,
      showStore,
      showPrice,
      showBarcode,
      labelPrefix: settings.labelPrefix,
    });
    const blob = new Blob([zpl], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `etiquetas-l42-${rollPreset.id}-${flatUnits.length}un.zpl`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify('success', `Arquivo ZPL (${flatUnits.length} etiquetas) baixado para Elgin L42 Pro.`);
  };

  // Preview scale factor so the full 3-col row (104mm) fits comfortably inside the mobile/desktop sheet
  const previewScalePxPerMm = rollPreset.columns === 3 ? 2.75 : rollPreset.columns === 2 ? 3.3 : 4.6;

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${rowWidthMm}mm ${rollPreset.heightMm}mm;
            margin: 0;
          }
        }
      `}</style>

      {/* Multi-row Thermal Print Area (1 row of 3 labels = 1 thermal page) */}
      {rows.length > 0 && (
        <div
          id="l42-batch-print-area"
          aria-hidden="true"
          className="hidden print:block bg-white text-black"
          style={{
            WebkitPrintColorAdjust: 'exact',
            printColorAdjust: 'exact',
          }}
        >
          {rows.map((row, rowIdx) => {
            const isLastRow = rowIdx === rows.length - 1;
            const safeRowHeightMm = Number((rollPreset.heightMm - 0.15).toFixed(2));
            return (
              <div
                key={rowIdx}
                style={{
                  width: `${rowWidthMm}mm`,
                  height: `${safeRowHeightMm}mm`,
                  maxHeight: `${rollPreset.heightMm}mm`,
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                  paddingLeft: calibration.offsetXMm !== 0 ? `${calibration.offsetXMm}mm` : undefined,
                  paddingTop: calibration.offsetYMm !== 0 ? `${calibration.offsetYMm}mm` : undefined,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${rollPreset.columns}, ${rollPreset.widthMm}mm)`,
                  columnGap: rollPreset.columns > 1 ? `${calibration.gapMm}mm` : undefined,
                  breakInside: 'avoid',
                  pageBreakInside: 'avoid',
                  breakAfter: isLastRow ? 'auto' : 'page',
                  pageBreakAfter: isLastRow ? 'auto' : 'always',
                }}
              >
                {row.map((unit, colIdx) => {
                  if (!unit) {
                    return (
                      <div
                        key={`empty-${rowIdx}-${colIdx}`}
                        style={{
                          width: `${rollPreset.widthMm}mm`,
                          height: `${safeRowHeightMm}mm`,
                        }}
                      />
                    );
                  }
                  const cached = barcodeCache.get(unit.device.id) || {
                    shortCode: getDeviceShortCode(unit.device, settings.labelPrefix),
                    ...buildBarcodeData(getDeviceShortCode(unit.device, settings.labelPrefix)),
                  };
                  return (
                    <div
                      key={unit.unitKey}
                      style={{
                        width: `${rollPreset.widthMm}mm`,
                        height: `${safeRowHeightMm}mm`,
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                        padding: styleId === 'minimal' ? '1.1mm 1.4mm' : '0.5mm',
                      }}
                    >
                      <ThermalLabelMarkup
                        device={unit.device}
                        preset={renderPreset}
                        styleId={styleId}
                        storeHeading={storeHeading}
                        showStore={showStore}
                        showPrice={showPrice}
                        showBarcode={showBarcode}
                        shortCode={cached.shortCode}
                        barcodeBars={cached.bars}
                        totalUnits={cached.totalUnits}
                        isPrintMode
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Batch Modal / Bottom Sheet */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="print:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="l42-sheet-title"
      >
        <div className="w-full sm:max-w-2xl bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden">
          <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="l42-sheet-title" className="font-display text-lg font-bold text-white truncate">
                  Etiquetas · Elgin L42 Pro Full
                </h2>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-[11px] font-mono-tabular font-semibold">
                  {rollPreset.shortTag}
                </span>
              </div>
              <p className="text-xs text-zinc-400 truncate">
                {flatUnits.length} {flatUnits.length === 1 ? 'etiqueta' : 'etiquetas'} · {rows.length}{' '}
                {rows.length === 1 ? 'carreira' : 'carreiras'} ({rowWidthMm} × {rollPreset.heightMm} mm)
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
            {/* Live Roll Preview (Carreira de 3 colunas) */}
            <div className="bg-[#09090B] border border-[#26262E] rounded-2xl p-3 sm:p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="font-medium">
                  Prévia da 1ª carreira no rolo ({rollPreset.columns}{' '}
                  {rollPreset.columns === 1 ? 'coluna' : 'colunas'})
                </span>
                <span className="font-mono-tabular text-zinc-500">
                  {rowWidthMm} × {rollPreset.heightMm} mm
                </span>
              </div>

              {rows.length === 0 ? (
                <div className="py-5 text-center text-xs text-zinc-500">
                  Selecione abaixo os aparelhos e quantidades para visualizar a carreira do rolo.
                </div>
              ) : (
                <div className="flex justify-center overflow-x-auto py-1">
                  <div
                    className="bg-zinc-200/90 p-2 rounded-xl border border-zinc-400/50 shadow-inner"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${rollPreset.columns}, ${Math.round(
                        rollPreset.widthMm * previewScalePxPerMm
                      )}px)`,
                      columnGap:
                        rollPreset.columns > 1
                          ? `${Math.max(4, Math.round(calibration.gapMm * previewScalePxPerMm))}px`
                          : undefined,
                    }}
                  >
                    {rows[0].map((unit, colIdx) => {
                      const cellW = Math.round(rollPreset.widthMm * previewScalePxPerMm);
                      const cellH = Math.round(rollPreset.heightMm * previewScalePxPerMm);
                      if (!unit) {
                        return (
                          <div
                            key={`preview-empty-${colIdx}`}
                            style={{ width: `${cellW}px`, height: `${cellH}px` }}
                            className="rounded-md border border-dashed border-zinc-400 bg-zinc-300/60 flex items-center justify-center text-[10px] text-zinc-500 font-medium"
                          >
                            Vazia
                          </div>
                        );
                      }
                      const cached = barcodeCache.get(unit.device.id) || {
                        shortCode: getDeviceShortCode(unit.device, settings.labelPrefix),
                        ...buildBarcodeData(getDeviceShortCode(unit.device, settings.labelPrefix)),
                      };
                      return (
                        <div
                          key={`preview-${colIdx}`}
                          style={{
                            width: `${cellW}px`,
                            height: `${cellH}px`,
                            padding: styleId === 'minimal' ? '4px 5px' : '2px',
                          }}
                          className="bg-white text-black rounded-md shadow-sm border border-zinc-300 overflow-hidden"
                        >
                          <ThermalLabelMarkup
                            device={unit.device}
                            preset={renderPreset}
                            styleId={styleId}
                            storeHeading={storeHeading}
                            showStore={showStore}
                            showPrice={showPrice}
                            showBarcode={showBarcode}
                            shortCode={cached.shortCode}
                            barcodeBars={cached.bars}
                            totalUnits={cached.totalUnits}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {rows.length > 1 && (
                <p className="text-[11px] text-center text-zinc-400">
                  + {rows.length - 1} {rows.length - 1 === 1 ? 'carreira adicional' : 'carreiras adicionais'} na fila de impressão
                </p>
              )}
            </div>

            {/* Selected Queue with Quick +/- Quantities */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-300">
                  Fila selecionada ({selectedEntries.length}{' '}
                  {selectedEntries.length === 1 ? 'item' : 'itens'})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMatchStockQuantities}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[11px] font-medium text-[#D4AF37] transition-colors"
                  >
                    Igualar ao estoque
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPicker((v) => !v)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[11px] font-medium text-white inline-flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>{showPicker ? 'Ocultar lista' : 'Adicionar / Buscar'}</span>
                  </button>
                  {selectedEntries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuantities({})}
                      className="min-h-[34px] px-2 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-red-300 transition-colors"
                    >
                      Limpar
                    </button>
                  )}
                </div>
              </div>

              {selectedEntries.length > 0 && (
                <div className="bg-[#09090B] border border-[#26262E] rounded-2xl divide-y divide-[#1E1E24] max-h-52 overflow-y-auto overscroll-contain">
                  {selectedEntries.map(({ entry, qty }) => (
                    <div
                      key={entry.key}
                      className="px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-white truncate">
                          {formatDeviceModelName(entry.device.model)} · {formatStorage(entry.device.storageGb)}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {entry.color} · {entry.device.condition === 'lacrado' ? 'Lacrado' : 'Seminovo'} ·{' '}
                          <span className="font-mono-tabular text-[#D4AF37]">
                            {formatBRL(entry.device.price)}
                          </span>
                          {entry.stockQty > 1 ? ` (est. ${entry.stockQty})` : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Diminuir etiquetas de ${entry.device.model}`}
                          onClick={() => setItemQty(entry.key, qty - 1)}
                          className="w-8 h-8 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 flex items-center justify-center transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={200}
                          value={qty}
                          onWheel={(e) => e.currentTarget.blur()}
                          onChange={(e) => setItemQty(entry.key, Number(e.target.value) || 0)}
                          aria-label="Quantidade de etiquetas"
                          className="w-11 h-8 text-center rounded-lg bg-[#121216] border border-[#26262E] text-xs font-mono-tabular font-bold text-white focus:outline-none focus:border-[#D4AF37]"
                        />
                        <button
                          type="button"
                          aria-label={`Aumentar etiquetas de ${entry.device.model}`}
                          onClick={() => setItemQty(entry.key, qty + 1)}
                          className="w-8 h-8 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 flex items-center justify-center transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Expandable Device Picker */}
            {showPicker && (
              <div className="bg-[#09090B] border border-[#26262E] rounded-2xl p-3 space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar aparelho, cor ou GB para incluir..."
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#121216] border border-[#26262E] text-white placeholder:text-zinc-500 text-xs focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="max-h-52 overflow-y-auto overscroll-contain divide-y divide-[#1E1E24]">
                  {filteredPickerEntries.length === 0 ? (
                    <p className="py-4 text-center text-xs text-zinc-500">
                      Nenhum aparelho disponível encontrado.
                    </p>
                  ) : (
                    filteredPickerEntries.map((entry) => {
                      const currentQty = quantities[entry.key] || 0;
                      const isSelected = currentQty > 0;
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => setItemQty(entry.key, isSelected ? 0 : 1)}
                          className="w-full py-2.5 px-1.5 flex items-center justify-between gap-2 text-left hover:bg-[#121216] rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                isSelected
                                  ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                                  : 'border-zinc-600 bg-[#121216]'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-white truncate">
                                {formatDeviceModelName(entry.device.model)} · {formatStorage(entry.device.storageGb)}
                              </p>
                              <p className="text-[11px] text-zinc-400 truncate">
                                {entry.color} · {formatBRL(entry.device.price)} · est. {entry.stockQty}
                              </p>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="px-2 py-0.5 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] font-mono-tabular text-[11px] font-bold shrink-0">
                              {currentQty}×
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Visual Style + Content Toggles */}
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-400">
                  Modelo Visual da Etiqueta
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {LABEL_STYLES.map((st) => {
                    const active = styleId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStyleId(st.id)}
                        className={`min-h-[44px] px-2.5 py-1.5 rounded-xl text-left border transition-colors ${
                          active
                            ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                            : 'bg-[#09090B] text-white border-[#26262E] hover:border-zinc-500'
                        }`}
                      >
                        <span className="block text-xs font-bold leading-tight truncate">{st.name}</span>
                        <span
                          className={`block text-[10px] leading-tight mt-0.5 truncate ${
                            active ? 'text-black/80' : 'text-zinc-400'
                          }`}
                        >
                          {st.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => setShowStore((v) => !v)}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    showStore
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                  }`}
                >
                  Nome Loja
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrice((v) => !v)}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    showPrice
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                  }`}
                >
                  Mostrar R$
                </button>
                <button
                  type="button"
                  onClick={() => setShowBarcode((v) => !v)}
                  className={`min-h-[42px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                    showBarcode
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                  }`}
                >
                  Cód. Barras
                </button>
              </div>
            </div>

            {/* Collapsible Roll & Calibration Settings */}
            <div className="bg-[#09090B] border border-[#26262E] rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCalibration((v) => !v)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#16161B] transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                  <SlidersHorizontal className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <span>Rolo & Calibração Elgin L42 Pro ({rollPreset.shortTag})</span>
                </span>
                {showCalibration ? (
                  <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                )}
              </button>

              {showCalibration && (
                <div className="px-3.5 pb-3.5 pt-2 border-t border-[#202028] space-y-3">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-zinc-400">
                      Medida do rolo na impressora
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {L42_ROLL_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectRollPreset(p.id)}
                          className={`min-h-[40px] px-2 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors ${
                            rollPreset.id === p.id
                              ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                              : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                          }`}
                        >
                          {p.shortTag}
                        </button>
                      ))}
                    </div>
                  </div>

                  {rollPreset.columns > 1 && (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-zinc-400">
                        Pular colunas já usadas na 1ª carreira
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([0, 1, 2] as const)
                          .filter((n) => n < rollPreset.columns)
                          .map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => setSkipInitialColumns(n)}
                              className={`min-h-[38px] px-2 rounded-xl text-xs font-medium border transition-colors ${
                                skipInitialColumns === n
                                  ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                                  : 'bg-[#121216] text-zinc-300 border-[#26262E]'
                              }`}
                            >
                              {n === 0 ? 'Nenhuma (0)' : `Pular ${n}`}
                            </button>
                          ))}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-1">
                      <span className="block text-[11px] text-zinc-400">Gap col. (mm)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={8}
                        disabled={rollPreset.columns === 1}
                        value={calibration.gapMm}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) =>
                          updateCalibration({ gapMm: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-xs disabled:opacity-40 focus:outline-none focus:border-[#D4AF37]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11px] text-zinc-400">Ajuste X (mm)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={-6}
                        max={6}
                        value={calibration.offsetXMm}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) =>
                          updateCalibration({ offsetXMm: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-xs focus:outline-none focus:border-[#D4AF37]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block text-[11px] text-zinc-400">Ajuste Y (mm)</span>
                      <input
                        type="number"
                        step="0.5"
                        min={-6}
                        max={6}
                        value={calibration.offsetYMm}
                        onWheel={(e) => e.currentTarget.blur()}
                        onChange={(e) =>
                          updateCalibration({ offsetYMm: Number(e.target.value) || 0 })
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[#121216] border border-[#26262E] text-white font-mono-tabular text-xs focus:outline-none focus:border-[#D4AF37]"
                      />
                    </label>
                  </div>

                  <div className="flex items-start justify-between gap-2 bg-[#121216] border border-[#26262E] rounded-xl p-2.5 text-[11px] text-zinc-400 leading-relaxed">
                    <div>
                      <strong className="text-zinc-200 block mb-0.5">
                        Configuração no driver da L42 Pro Full:
                      </strong>
                      Defina o papel no driver como{' '}
                      <span className="font-mono-tabular text-zinc-200">
                        {rowWidthMm} × {rollPreset.heightMm} mm
                      </span>
                      , margens <strong>Nenhuma (0)</strong>, escala <strong>100%</strong> e desmarque cabeçalhos/rodapés na janela de impressão.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        saveL42Calibration(DEFAULT_L42_CALIBRATION);
                        setCalibration({ ...DEFAULT_L42_CALIBRATION });
                        setSkipInitialColumns(0);
                      }}
                      title="Restaurar padrão 33×22"
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-zinc-300 flex items-center justify-center shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Action Footer */}
          <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadZpl}
                disabled={flatUnits.length === 0}
                title="Baixar código ZPL nativo para enviar pela L42 Pro Utility"
                className="min-h-[48px] px-3.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-zinc-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Baixar .ZPL</span>
              </button>

              <button
                type="button"
                onClick={handlePrint}
                disabled={flatUnits.length === 0}
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 active:scale-[0.99]"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span>
                  Imprimir na L42 Pro Full ({flatUnits.length})
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
