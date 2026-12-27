import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  FileDown,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Square,
  Usb,
  X,
} from 'lucide-react';
import type { DeviceItem, LabelPresetId, LabelStyleId, StoreSettings } from '../types';
import {
  formatBRL,
  formatDeviceModelName,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
} from '../utils/formatters';
import {
  getDeviceShortCode,
  getElo12xLabelInfo,
  LABEL_STYLES,
  type LabelPreset,
  NIIMBOT_PRESETS,
  renderLabelForThermalPrint,
} from '../utils/niimbotLabelCanvas';
import {
  niimbotPrinter,
  type NiimbotPrintJob,
  type NiimbotQueueProgress,
} from '../utils/niimbotDirectPrinter';
import { NiimbotPrinterControls, useNiimbotPrinter } from './NiimbotPrinterControls';
import { buildBarcodeData, ThermalLabelMarkup } from './ThermalLabelCard';

interface NiimbotBatchSheetProps {
  open: boolean;
  devices: DeviceItem[];
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface BatchEntry {
  key: string;
  device: DeviceItem;
  color: string;
  stockQty: number;
  displayModel: string;
}

function buildEntries(devices: DeviceItem[]): BatchEntry[] {
  const active = devices.filter((d) => d.status === 'disponivel' || d.status === 'reservado');
  const entries: BatchEntry[] = [];
  for (const device of active) {
    const model = formatDeviceModelName(device.model);
    if (device.condition === 'lacrado') {
      const variants = getAvailableColorVariants(device);
      if (variants.length > 0) {
        for (const v of variants) {
          entries.push({
            key: `${device.id}::${v.color}`,
            device,
            color: v.color,
            stockQty: Math.max(1, v.quantity),
            displayModel: model,
          });
        }
        continue;
      }
    }
    entries.push({
      key: `${device.id}::${formatTitleName(device.color)}`,
      device,
      color: formatTitleName(device.color),
      stockQty: 1,
      displayModel: model,
    });
  }
  return entries;
}

export function NiimbotBatchSheet({
  open,
  devices,
  settings,
  onClose,
  onNotify,
}: NiimbotBatchSheetProps) {
  const {
    snapshot,
    prefs,
    updatePrefs,
    bluetoothSupported,
    serialSupported,
    bluetoothBlocked,
    serialBlocked,
    envReason,
  } = useNiimbotPrinter();

  const [search, setSearch] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [presetId, setPresetId] = useState<LabelPresetId>(settings.defaultLabelPresetId);
  const [styleId, setStyleId] = useState<LabelStyleId>(settings.defaultLabelStyleId);
  const [showStore, setShowStore] = useState(settings.labelShowStore);
  const [showPrice, setShowPrice] = useState(settings.labelShowPrice);
  const [showBarcode, setShowBarcode] = useState(settings.labelShowBarcode);
  const [isPrinting, setIsPrinting] = useState(false);
  const [progress, setProgress] = useState<NiimbotQueueProgress | null>(null);
  const [failedKeys, setFailedKeys] = useState<string[]>([]);
  const cancelRef = useRef(false);

  const entries = useMemo(() => buildEntries(devices), [devices]);

  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setPresetId(settings.defaultLabelPresetId);
    setStyleId(settings.defaultLabelStyleId);
    setShowStore(settings.labelShowStore);
    setShowPrice(settings.labelShowPrice);
    setShowBarcode(
      settings.defaultLabelPresetId === '50x15' || settings.defaultLabelPresetId === '40x12'
        ? false
        : settings.labelShowBarcode
    );
    setFailedKeys([]);
    setProgress(null);
    cancelRef.current = false;
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPrinting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isPrinting, onClose]);

  const preset = useMemo(
    () => NIIMBOT_PRESETS.find((p) => p.id === presetId) || NIIMBOT_PRESETS[0],
    [presetId]
  );

  const filteredEntries = useMemo(() => {
    const normalize = (s: string) =>
      s
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const q = normalize(search.trim());
    if (!q) return entries;
    return entries.filter(
      (entry) =>
        normalize(entry.displayModel).includes(q) ||
        normalize(entry.color).includes(q) ||
        String(entry.device.storageGb).includes(q) ||
        (entry.device.imei && normalize(entry.device.imei).includes(q))
    );
  }, [entries, search]);

  const selectedCount = useMemo(
    () => entries.reduce((acc, e) => acc + ((quantities[e.key] || 0) > 0 ? 1 : 0), 0),
    [entries, quantities]
  );

  const totalLabels = useMemo(
    () => entries.reduce((acc, e) => acc + Math.max(0, quantities[e.key] || 0), 0),
    [entries, quantities]
  );

  const storeHeading = (settings.storeName || 'Lucca Cell').trim().toUpperCase() || 'LUCCA CELL';

  const previewTarget = useMemo(() => {
    const firstSelected = entries.find((e) => (quantities[e.key] || 0) > 0) || entries[0];
    if (!firstSelected) return null;
    const effectiveDevice: DeviceItem = { ...firstSelected.device, color: firstSelected.color };
    const shortCode = getDeviceShortCode(effectiveDevice, settings.labelPrefix);
    const barcodeData = buildBarcodeData(shortCode);
    const elo12xInfo = getElo12xLabelInfo(effectiveDevice.price, {
      installmentRates: settings.installmentRates,
      passCardFeeToCustomer: settings.passCardFeeToCustomer,
      cardFeeCalculationMode: settings.cardFeeCalculationMode,
    });
    return {
      entry: firstSelected,
      device: effectiveDevice,
      shortCode,
      barcodeBars: barcodeData.bars,
      totalUnits: barcodeData.totalUnits,
      elo12xFormatted: elo12xInfo.formattedValue,
      elo12xTotalFormatted: elo12xInfo.formattedTotal,
      elo12xRatePercent: elo12xInfo.ratePercent,
    };
  }, [
    entries,
    quantities,
    settings.labelPrefix,
    settings.installmentRates,
    settings.passCardFeeToCustomer,
    settings.cardFeeCalculationMode,
  ]);

  const printablePages = useMemo(() => {
    if (!open || totalLabels === 0) return [];
    const pages: {
      pageKey: string;
      device: DeviceItem;
      shortCode: string;
      barcodeBars: ReturnType<typeof buildBarcodeData>['bars'];
      totalUnits: number;
      elo12xFormatted: string;
      elo12xTotalFormatted: string;
    }[] = [];
    let remaining = 200;
    for (const entry of entries) {
      if (remaining <= 0) break;
      const qty = Math.min(remaining, Math.max(0, quantities[entry.key] || 0));
      if (qty <= 0) continue;
      remaining -= qty;
      const effectiveDevice: DeviceItem = { ...entry.device, color: entry.color };
      const shortCode = getDeviceShortCode(effectiveDevice, settings.labelPrefix);
      const barcodeData = buildBarcodeData(shortCode);
      const elo12xInfo = getElo12xLabelInfo(effectiveDevice.price, {
        installmentRates: settings.installmentRates,
        passCardFeeToCustomer: settings.passCardFeeToCustomer,
        cardFeeCalculationMode: settings.cardFeeCalculationMode,
      });
      for (let i = 0; i < qty; i++) {
        pages.push({
          pageKey: `${entry.key}-${i}`,
          device: effectiveDevice,
          shortCode,
          barcodeBars: barcodeData.bars,
          totalUnits: barcodeData.totalUnits,
          elo12xFormatted: elo12xInfo.formattedValue,
          elo12xTotalFormatted: elo12xInfo.formattedTotal,
        });
      }
    }
    return pages;
  }, [
    open,
    totalLabels,
    entries,
    quantities,
    settings.labelPrefix,
    settings.installmentRates,
    settings.passCardFeeToCustomer,
    settings.cardFeeCalculationMode,
  ]);

  if (!open) return null;

  const isConnected = snapshot.status === 'connected' || snapshot.status === 'printing';
  const canUseDirectConnection =
    envReason !== 'ios' &&
    ((bluetoothSupported && !bluetoothBlocked) || (serialSupported && !serialBlocked));

  const handleSystemBatchPrint = () => {
    if (totalLabels === 0) {
      onNotify('info', 'Defina pelo menos 1 etiqueta para gerar o PDF/impressão.');
      return;
    }
    if (totalLabels > 200) {
      onNotify('info', 'Impressão PDF limitada a 200 páginas por vez (as primeiras 200 foram preparadas).');
    }
    window.print();
  };

  const setQty = (key: string, next: number) => {
    const clean = Math.max(0, Math.min(999, Math.floor(next) || 0));
    setQuantities((prev) => ({ ...prev, [key]: clean }));
  };

  const handleSelectStockQtyAll = () => {
    const next: Record<string, number> = {};
    for (const entry of filteredEntries) {
      next[entry.key] = entry.stockQty;
    }
    setQuantities((prev) => ({ ...prev, ...next }));
  };

  const handleSelectOneEach = () => {
    const next: Record<string, number> = {};
    for (const entry of filteredEntries) {
      next[entry.key] = 1;
    }
    setQuantities((prev) => ({ ...prev, ...next }));
  };

  const handleClearAll = () => {
    setQuantities({});
    setFailedKeys([]);
  };

  const handleSelectPreset = (nextPreset: LabelPreset) => {
    setPresetId(nextPreset.id);
    setShowBarcode(nextPreset.compact ? false : settings.labelShowBarcode);
  };

  const runPrintBatch = async (targetKeys?: string[]) => {
    if (!isConnected) {
      onNotify('info', 'Conecte a impressora NIIMBOT pelo cabo USB (ou Bluetooth) primeiro.');
      return;
    }

    const filterSet = targetKeys ? new Set(targetKeys) : null;
    const jobs: NiimbotPrintJob[] = [];
    for (const entry of entries) {
      const qty = quantities[entry.key] || 0;
      if (qty <= 0) continue;
      if (filterSet && !filterSet.has(entry.key)) continue;

      const effectiveDevice: DeviceItem = {
        ...entry.device,
        color: entry.color,
      };
      jobs.push({
        id: entry.key,
        label: `${entry.displayModel} ${formatStorage(entry.device.storageGb)} · ${entry.color}`,
        copies: qty,
        renderCanvas: (dpi, flip180) =>
          renderLabelForThermalPrint(effectiveDevice, preset, {
            styleId,
            showStore,
            showPrice,
            showBarcode,
            storeName: settings.storeName,
            labelPrefix: settings.labelPrefix,
            dpi,
            flip180,
            contentScale: prefs.contentScale,
            offsetXmm: prefs.offsetXmm,
            offsetYmm: prefs.offsetYmm,
            installmentRates: settings.installmentRates,
            passCardFeeToCustomer: settings.passCardFeeToCustomer,
            cardFeeCalculationMode: settings.cardFeeCalculationMode,
          }),
      });
    }

    if (jobs.length === 0) {
      onNotify('info', 'Defina pelo menos 1 etiqueta para imprimir.');
      return;
    }

    cancelRef.current = false;
    setIsPrinting(true);
    setFailedKeys([]);
    setProgress({
      currentJobIndex: 0,
      totalJobs: jobs.length,
      currentJobLabel: jobs[0].label,
      printedCopies: 0,
      totalCopies: jobs.reduce((a, j) => a + j.copies, 0),
      packetPercent: 0,
    });

    try {
      const result = await niimbotPrinter.printQueue(jobs, prefs, {
        onProgress: (p) => setProgress(p),
        shouldCancel: () => cancelRef.current,
      });

      setFailedKeys(result.failedJobIds);

      if (result.cancelled) {
        onNotify(
          'info',
          `Impressão interrompida (${result.printedCopies} etiqueta(s) impressas).`
        );
      } else if (result.failedJobIds.length > 0) {
        onNotify(
          'error',
          `${result.printedCopies} impressas, ${result.failedJobIds.length} modelo(s) falharam${
            result.errorMessage ? `: ${result.errorMessage}` : '.'
          }`
        );
      } else {
        onNotify(
          'success',
          `${result.printedCopies} ${
            result.printedCopies === 1 ? 'etiqueta impressa' : 'etiquetas impressas'
          } na NIIMBOT!`
        );
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Erro ao enviar fila de impressão.'
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const progressPct = progress
    ? Math.min(
        100,
        Math.round(
          ((progress.printedCopies + (progress.packetPercent / 100) * 0.5) /
            Math.max(1, progress.totalCopies)) *
            100
        )
      )
    : 0;

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: ${preset.widthMm}mm ${preset.heightMm}mm;
            margin: 0;
          }
        }
      `}</style>

      {/* Printable Multi-Page Thermal Batch Area (works on Safari, iOS, Firefox, Chrome) */}
      {printablePages.length > 0 && (
        <div id="niimbot-batch-print-area" aria-hidden="true" className="hidden bg-white text-black">
          {printablePages.map((pg) => (
            <div
              key={pg.pageKey}
              className="niimbot-batch-page"
              style={{
                width: `${preset.widthMm}mm`,
                height: `${preset.heightMm}mm`,
              }}
            >
              <div
                style={{
                  width: `${(preset.widthMm * prefs.contentScale).toFixed(2)}mm`,
                  height: `${(preset.heightMm * prefs.contentScale).toFixed(2)}mm`,
                  transform:
                    prefs.offsetXmm !== 0 || prefs.offsetYmm !== 0
                      ? `translate(${prefs.offsetXmm}mm, ${prefs.offsetYmm}mm)`
                      : undefined,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <ThermalLabelMarkup
                  device={pg.device}
                  preset={preset}
                  styleId={styleId}
                  storeHeading={storeHeading}
                  showStore={showStore}
                  showPrice={showPrice}
                  showBarcode={showBarcode}
                  shortCode={pg.shortCode}
                  barcodeBars={pg.barcodeBars}
                  totalUnits={pg.totalUnits}
                  elo12xFormatted={pg.elo12xFormatted}
                  elo12xTotalFormatted={pg.elo12xTotalFormatted}
                  isPrintMode
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !isPrinting) onClose();
        }}
        className="print:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="niimbot-batch-title"
      >
        <div className="w-full sm:max-w-2xl bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
          <div className="min-w-0">
            <h2 id="niimbot-batch-title" className="font-display text-lg font-bold text-white">
              Impressão em Lote · NIIMBOT
            </h2>
            <p className="text-xs text-zinc-400 truncate">
              Escolha quantas etiquetas quiser · {preset.label}
            </p>
          </div>
          <button
            type="button"
            disabled={isPrinting}
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
          {/* Live Batch Preview */}
          {previewTarget && (() => {
            const previewPxPerMm = preset.widthMm <= 35 ? 7.2 : 4.8;
            const previewW = Math.min(260, preset.widthMm * previewPxPerMm);
            const actualScaleFactor = previewW / preset.widthMm;
            const previewH = Math.max(72, preset.heightMm * actualScaleFactor);
            return (
              <div className="bg-[#09090B] border border-[#26262E] rounded-2xl p-3 flex flex-col items-center justify-center gap-2 overflow-hidden">
                <div
                  className="relative bg-white text-black rounded-lg shadow-md border border-dashed border-zinc-400 overflow-hidden transition-all max-w-full flex items-center justify-center"
                  style={{
                    width: `${previewW}px`,
                    height: `${previewH}px`,
                  }}
                >
                  <div
                    className="transition-all duration-150"
                    style={{
                      width: `${Math.round(prefs.contentScale * 100)}%`,
                      height: `${Math.round(prefs.contentScale * 100)}%`,
                      transform:
                        prefs.offsetXmm !== 0 || prefs.offsetYmm !== 0
                          ? `translate(${(prefs.offsetXmm * actualScaleFactor).toFixed(1)}px, ${(prefs.offsetYmm * actualScaleFactor).toFixed(1)}px)`
                          : undefined,
                    }}
                  >
                    <ThermalLabelMarkup
                      device={previewTarget.device}
                      preset={preset}
                      styleId={styleId}
                      storeHeading={storeHeading}
                      showStore={showStore}
                      showPrice={showPrice}
                      showBarcode={showBarcode}
                      shortCode={previewTarget.shortCode}
                      barcodeBars={previewTarget.barcodeBars}
                      totalUnits={previewTarget.totalUnits}
                      elo12xFormatted={previewTarget.elo12xFormatted}
                      elo12xTotalFormatted={previewTarget.elo12xTotalFormatted}
                    />
                  </div>
                </div>
                <p className="text-[11px] text-zinc-400 font-mono-tabular text-center truncate max-w-full">
                  Prévia: {previewTarget.entry.displayModel} · {preset.id.replace('x', '×')} mm ·{' '}
                  <span className="text-[#D4AF37] font-semibold">
                    {Math.round(prefs.contentScale * 100)}%
                  </span>
                  {prefs.offsetXmm !== 0 || prefs.offsetYmm !== 0
                    ? ` · X ${prefs.offsetXmm > 0 ? `+${prefs.offsetXmm}` : prefs.offsetXmm} / Y ${prefs.offsetYmm > 0 ? `+${prefs.offsetYmm}` : prefs.offsetYmm} mm`
                    : ' · Centralizada'}
                  {styleId === 'boutique_elo'
                    ? ` · Elo 12x: ${previewTarget.elo12xRatePercent.toFixed(2).replace('.', ',')}%`
                    : ''}
                </p>
              </div>
            );
          })()}

          {/* Printer Connection & Density */}
          <NiimbotPrinterControls
            snapshot={snapshot}
            prefs={prefs}
            bluetoothSupported={bluetoothSupported}
            serialSupported={serialSupported}
            disabled={isPrinting}
            onUpdatePrefs={updatePrefs}
            onNotify={onNotify}
          />

          {/* Compact Label Format Controls */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {LABEL_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  disabled={isPrinting}
                  onClick={() => setStyleId(st.id)}
                  className={`min-h-[40px] px-2 rounded-xl text-[11px] font-semibold border transition-colors truncate ${
                    styleId === st.id
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                  }`}
                >
                  {st.name}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {NIIMBOT_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isPrinting}
                  onClick={() => handleSelectPreset(p)}
                  className={`min-h-[36px] px-1.5 rounded-lg text-[11px] font-mono-tabular font-semibold border transition-colors whitespace-nowrap ${
                    presetId === p.id
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                  }`}
                >
                  {p.id.replace('x', '×')}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={isPrinting}
                onClick={() => setShowStore((v) => !v)}
                className={`min-h-[36px] px-2 rounded-lg text-xs font-medium border transition-colors ${
                  showStore
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                }`}
              >
                Nome Loja
              </button>
              <button
                type="button"
                disabled={isPrinting}
                onClick={() => setShowPrice((v) => !v)}
                className={`min-h-[36px] px-2 rounded-lg text-xs font-medium border transition-colors ${
                  showPrice
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                }`}
              >
                Mostrar R$
              </button>
              <button
                type="button"
                disabled={isPrinting}
                onClick={() => setShowBarcode((v) => !v)}
                className={`min-h-[36px] px-2 rounded-lg text-xs font-medium border transition-colors ${
                  showBarcode
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                }`}
              >
                Cód. Barras
              </button>
            </div>
          </div>

          {/* Search & Quick Batch Helpers */}
          <div className="space-y-2 pt-1 border-t border-[#202028]">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar aparelho, cor, GB ou IMEI..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#09090B] border border-[#26262E] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-zinc-400 font-mono-tabular">
                {selectedCount} {selectedCount === 1 ? 'item' : 'itens'} ·{' '}
                <strong className="text-[#D4AF37]">{totalLabels}</strong>{' '}
                {totalLabels === 1 ? 'etiqueta' : 'etiquetas'}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={handleSelectOneEach}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-[11px] font-medium text-zinc-200 transition-colors"
                >
                  1 de cada
                </button>
                <button
                  type="button"
                  disabled={isPrinting}
                  onClick={handleSelectStockQtyAll}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-[11px] font-medium text-[#D4AF37] transition-colors"
                >
                  Qtd. do estoque
                </button>
                {totalLabels > 0 && (
                  <button
                    type="button"
                    disabled={isPrinting}
                    onClick={handleClearAll}
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-[11px] font-medium text-zinc-400 hover:text-white transition-colors"
                  >
                    Zerar
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Devices List */}
          <div className="space-y-1.5">
            {filteredEntries.length === 0 ? (
              <p className="text-center text-xs text-zinc-500 py-8">
                Nenhum aparelho disponível ou reservado encontrado.
              </p>
            ) : (
              filteredEntries.map((entry) => {
                const qty = quantities[entry.key] || 0;
                const isSelected = qty > 0;
                const hasFailed = failedKeys.includes(entry.key);
                return (
                  <div
                    key={entry.key}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2.5 transition-colors ${
                      hasFailed
                        ? 'bg-red-950/30 border-red-500/50'
                        : isSelected
                          ? 'bg-[#17150F] border-[#D4AF37]/60'
                          : 'bg-[#09090B] border-[#26262E]'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isPrinting}
                      onClick={() => setQty(entry.key, isSelected ? 0 : 1)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                    >
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                            : 'border-zinc-600 bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-white truncate">
                          {entry.displayModel} · {formatStorage(entry.device.storageGb)}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {entry.color} · {formatBRL(entry.device.price)} ·{' '}
                          {entry.device.condition === 'lacrado'
                            ? `${entry.stockQty} un. estoque`
                            : `Bat. ${entry.device.batteryHealth}%`}
                          {hasFailed ? ' · Falhou' : ''}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isPrinting || qty <= 0}
                        onClick={() => setQty(entry.key, qty - 1)}
                        aria-label="Diminuir cópias"
                        className="w-8 h-8 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-35 text-white flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        max={999}
                        disabled={isPrinting}
                        value={qty}
                        onChange={(e) => setQty(entry.key, Number(e.target.value))}
                        aria-label={`Cópias de ${entry.displayModel} ${entry.color}`}
                        className="w-12 h-8 rounded-lg bg-[#121216] border border-[#26262E] text-center text-xs font-mono-tabular font-bold text-white focus:outline-none focus:border-[#D4AF37]"
                      />
                      <button
                        type="button"
                        disabled={isPrinting}
                        onClick={() => setQty(entry.key, qty + 1)}
                        aria-label="Aumentar cópias"
                        className="w-8 h-8 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-35 text-white flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] space-y-2.5 shrink-0">
          {isPrinting && progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-zinc-200 truncate">
                  Imprimindo {progress.currentJobIndex + 1}/{progress.totalJobs}:{' '}
                  <strong>{progress.currentJobLabel}</strong>
                </span>
                <span className="font-mono-tabular text-[#D4AF37] shrink-0">
                  {progress.printedCopies}/{progress.totalCopies}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#09090B] overflow-hidden border border-[#26262E]">
                <div
                  className="h-full bg-[#D4AF37] transition-all duration-200"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          {failedKeys.length > 0 && !isPrinting && (
            <button
              type="button"
              onClick={() => runPrintBatch(failedKeys)}
              className="w-full min-h-[42px] px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reimprimir {failedKeys.length} item(ns) com falha</span>
            </button>
          )}

          <div className="space-y-2">
            {isPrinting ? (
              <button
                type="button"
                onClick={() => {
                  cancelRef.current = true;
                  onNotify('info', 'Cancelando após a etiqueta atual...');
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Square className="w-4 h-4 fill-current shrink-0" />
                <span>Cancelar fila</span>
              </button>
            ) : canUseDirectConnection ? (
              <>
                {!isConnected ? (
                  <button
                    type="button"
                    disabled={snapshot.status === 'connecting'}
                    onClick={async () => {
                      try {
                        const useSerial = serialSupported && !serialBlocked;
                        const info = await niimbotPrinter.connect(useSerial ? 'serial' : 'bluetooth');
                        onNotify(
                          'success',
                          `Conectado a ${info.modelName || info.deviceName || 'NIIMBOT'}!`
                        );
                      } catch (err) {
                        const msg = err instanceof Error ? err.message : 'Erro ao conectar.';
                        if (!msg.toLowerCase().includes('cancelada')) onNotify('error', msg);
                      }
                    }}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {snapshot.status === 'connecting' ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : serialSupported && !serialBlocked ? (
                      <Usb className="w-4 h-4 shrink-0" />
                    ) : (
                      <Bluetooth className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {serialSupported && !serialBlocked
                        ? `Conectar USB e imprimir (${totalLabels})`
                        : `Conectar NIIMBOT para imprimir (${totalLabels})`}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={totalLabels === 0}
                    onClick={() => runPrintBatch()}
                    className="w-full min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Printer className="w-4 h-4 shrink-0" />
                    <span>
                      Imprimir {totalLabels}{' '}
                      {totalLabels === 1 ? 'etiqueta' : 'etiquetas'} na NIIMBOT
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={totalLabels === 0}
                  onClick={handleSystemBatchPrint}
                  className="w-full min-h-[40px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-40 border border-[#26262E] text-zinc-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <FileDown className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <span>
                    Imprimir / Salvar PDF em lote ({totalLabels}) — sem cabo
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={totalLabels === 0}
                onClick={handleSystemBatchPrint}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <FileDown className="w-4 h-4 shrink-0" />
                <span>
                  Imprimir / Salvar PDF em lote ({totalLabels}{' '}
                  {totalLabels === 1 ? 'etiqueta' : 'etiquetas'})
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
