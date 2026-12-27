import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bluetooth,
  Check,
  Copy,
  Download,
  Loader2,
  Minus,
  Plus,
  Printer,
  Share2,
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
  type NiimbotQueueProgress,
} from '../utils/niimbotDirectPrinter';
import { NiimbotPrinterControls, useNiimbotPrinter } from './NiimbotPrinterControls';
import { buildBarcodeData, ThermalLabelMarkup } from './ThermalLabelCard';

interface NiimbotLabelSheetProps {
  device: DeviceItem | null;
  settings: StoreSettings;
  onClose: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function NiimbotLabelSheet({
  device,
  settings,
  onClose,
  onNotify,
}: NiimbotLabelSheetProps) {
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
  const [presetId, setPresetId] = useState<LabelPresetId>(settings.defaultLabelPresetId);
  const [styleId, setStyleId] = useState<LabelStyleId>(settings.defaultLabelStyleId);
  const [showStore, setShowStore] = useState(settings.labelShowStore);
  const [showPrice, setShowPrice] = useState(settings.labelShowPrice);
  const [showBarcode, setShowBarcode] = useState(settings.labelShowBarcode);
  const [selectedColor, setSelectedColor] = useState('');
  const [copies, setCopies] = useState(1);
  const [isPrintingDirect, setIsPrintingDirect] = useState(false);
  const [printProgress, setPrintProgress] = useState<NiimbotQueueProgress | null>(null);
  const cancelRef = useRef(false);
  const [copied, setCopied] = useState(false);

  const availableColors = useMemo(
    () => (device ? getAvailableColorVariants(device) : []),
    [device]
  );

  const lastDeviceIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!device) {
      lastDeviceIdRef.current = null;
      return;
    }
    if (lastDeviceIdRef.current === device.id) return;
    lastDeviceIdRef.current = device.id;

    setPresetId(settings.defaultLabelPresetId);
    setStyleId(settings.defaultLabelStyleId);
    setShowStore(settings.labelShowStore);
    setShowPrice(settings.labelShowPrice);
    setSelectedColor(availableColors[0]?.color || formatTitleName(device.color));
    setCopies(1);
    setPrintProgress(null);
    cancelRef.current = false;
    setShowBarcode(
      settings.defaultLabelPresetId === '50x15' || settings.defaultLabelPresetId === '40x12'
        ? false
        : settings.labelShowBarcode
    );
  }, [device, settings, availableColors]);

  useEffect(() => {
    if (!device) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isPrintingDirect) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [device, isPrintingDirect, onClose]);

  const preset = useMemo(
    () => NIIMBOT_PRESETS.find((p) => p.id === presetId) || NIIMBOT_PRESETS[0],
    [presetId]
  );

  const effectiveDevice = useMemo(() => {
    if (!device) return null;
    return {
      ...device,
      color: selectedColor || availableColors[0]?.color || formatTitleName(device.color),
    };
  }, [device, selectedColor, availableColors]);

  const storeHeading = (settings.storeName || 'Lucca Cell').trim().toUpperCase() || 'LUCCA CELL';
  const shortCode = effectiveDevice ? getDeviceShortCode(effectiveDevice, settings.labelPrefix) : '';
  const barcodeData = useMemo(() => buildBarcodeData(shortCode), [shortCode]);
  const barcodeBars = barcodeData.bars;
  const elo12xInfo = useMemo(() => {
    if (!effectiveDevice) return null;
    return getElo12xLabelInfo(effectiveDevice.price, {
      installmentRates: settings.installmentRates,
      passCardFeeToCustomer: settings.passCardFeeToCustomer,
      cardFeeCalculationMode: settings.cardFeeCalculationMode,
    });
  }, [
    effectiveDevice,
    settings.installmentRates,
    settings.passCardFeeToCustomer,
    settings.cardFeeCalculationMode,
  ]);
  const elo12xFormatted = elo12xInfo?.formattedValue;
  const elo12xTotalFormatted = elo12xInfo?.formattedTotal;

  if (!effectiveDevice) return null;

  const canShareFiles =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleSelectPreset = (nextPreset: LabelPreset) => {
    setPresetId(nextPreset.id);
    if (nextPreset.compact) {
      setShowBarcode(false);
    } else {
      setShowBarcode(settings.labelShowBarcode);
    }
  };

  const handleDownloadPng = async () => {
    try {
      const canvas = renderLabelForThermalPrint(effectiveDevice, preset, {
        styleId,
        showStore,
        showPrice,
        showBarcode,
        storeName: settings.storeName,
        labelPrefix: settings.labelPrefix,
        dpi: 300,
        contentScale: prefs.contentScale,
        offsetXmm: prefs.offsetXmm,
        offsetYmm: prefs.offsetYmm,
        installmentRates: settings.installmentRates,
        passCardFeeToCustomer: settings.passCardFeeToCustomer,
        cardFeeCalculationMode: settings.cardFeeCalculationMode,
      });
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const slug = effectiveDevice.model.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `etiqueta-niimbot-${slug}-${styleId}-${preset.id}.png`;
      link.href = dataUrl;
      link.click();
      onNotify('success', 'Imagem PNG da etiqueta baixada! Abra no app NIIMBOT para imprimir.');
    } catch {
      onNotify('error', 'Não foi possível gerar a imagem da etiqueta.');
    }
  };

  const handleShareToNiimbot = async () => {
    try {
      const canvas = renderLabelForThermalPrint(effectiveDevice, preset, {
        styleId,
        showStore,
        showPrice,
        showBarcode,
        storeName: settings.storeName,
        labelPrefix: settings.labelPrefix,
        dpi: 300,
        contentScale: prefs.contentScale,
        offsetXmm: prefs.offsetXmm,
        offsetYmm: prefs.offsetYmm,
        installmentRates: settings.installmentRates,
        passCardFeeToCustomer: settings.passCardFeeToCustomer,
        cardFeeCalculationMode: settings.cardFeeCalculationMode,
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) throw new Error('Falha ao gerar PNG');

      const file = new File([blob], `etiqueta-${shortCode}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Etiqueta ${effectiveDevice.model}`,
          files: [file],
        });
      } else {
        await handleDownloadPng();
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        await handleDownloadPng();
      }
    }
  };

  const handleDirectPrint = () => {
    window.print();
  };

  const isPrinterConnected = snapshot.status === 'connected' || snapshot.status === 'printing';
  const hasDirectSupport =
    envReason !== 'ios' &&
    ((bluetoothSupported && !bluetoothBlocked) || (serialSupported && !serialBlocked));

  const setSafeCopies = (next: number) => {
    setCopies(Math.max(1, Math.min(999, Math.floor(next) || 1)));
  };

  const handleNiimbotDirectPrint = async () => {
    if (!isPrinterConnected) {
      try {
        const useSerial = serialSupported && !serialBlocked;
        await niimbotPrinter.connect(useSerial ? 'serial' : 'bluetooth');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Falha ao conectar impressora.';
        if (!msg.toLowerCase().includes('cancelada')) onNotify('error', msg);
        return;
      }
    }

    cancelRef.current = false;
    setIsPrintingDirect(true);
    setPrintProgress({
      currentJobIndex: 0,
      totalJobs: 1,
      currentJobLabel: `${formatDeviceModelName(effectiveDevice.model)} ${formatStorage(
        effectiveDevice.storageGb
      )}`,
      printedCopies: 0,
      totalCopies: copies,
      packetPercent: 0,
    });

    try {
      const result = await niimbotPrinter.printQueue(
        [
          {
            id: effectiveDevice.id,
            label: `${formatDeviceModelName(effectiveDevice.model)} ${formatStorage(
              effectiveDevice.storageGb
            )}`,
            copies,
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
          },
        ],
        prefs,
        {
          onProgress: (p) => setPrintProgress(p),
          shouldCancel: () => cancelRef.current,
        }
      );

      if (result.cancelled) {
        onNotify('info', 'Impressão cancelada.');
      } else if (result.failedJobIds.length > 0) {
        onNotify('error', result.errorMessage || 'Falha ao imprimir na NIIMBOT.');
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
        err instanceof Error ? err.message : 'Erro ao imprimir diretamente na NIIMBOT.'
      );
    } finally {
      setIsPrintingDirect(false);
    }
  };

  const handleCopyText = async () => {
    const condLabel = effectiveDevice.condition === 'lacrado' ? 'LACRADO' : 'SEMINOVO';
    const lines = [
      showStore ? storeHeading : null,
      `${formatDeviceModelName(effectiveDevice.model)} (${condLabel})`,
      `${formatStorage(effectiveDevice.storageGb)} · ${formatTitleName(effectiveDevice.color)} · Bat. ${effectiveDevice.batteryHealth}%`,
      showPrice ? formatBRL(effectiveDevice.price) : null,
      effectiveDevice.notes ? effectiveDevice.notes : null,
      `Cód: ${shortCode}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      onNotify('success', 'Texto da etiqueta copiado.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o texto.');
    }
  };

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

      {/* Printable Hidden-On-Screen Thermal Node */}
      <div
        id="niimbot-print-area"
        aria-hidden="true"
        className="hidden print:flex print:items-center print:justify-center bg-white text-black"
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
            device={effectiveDevice}
            preset={preset}
            styleId={styleId}
            storeHeading={storeHeading}
            showStore={showStore}
            showPrice={showPrice}
            showBarcode={showBarcode}
            shortCode={shortCode}
            barcodeBars={barcodeBars}
            totalUnits={barcodeData.totalUnits}
            elo12xFormatted={elo12xFormatted}
            elo12xTotalFormatted={elo12xTotalFormatted}
            isPrintMode
          />
        </div>
      </div>

      {/* Screen Modal / Bottom Sheet */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !isPrintingDirect) onClose();
        }}
        className="print:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="niimbot-sheet-title"
      >
        <div className="w-full sm:max-w-lg bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
          <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

          <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
            <div className="min-w-0">
              <h2 id="niimbot-sheet-title" className="font-display text-lg font-bold text-white">
                Etiqueta NIIMBOT
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                Prévia térmica · {preset.label} · {preset.modelHint}
              </p>
            </div>
            <button
              type="button"
              disabled={isPrintingDirect}
              onClick={() => {
                if (!isPrintingDirect) onClose();
              }}
              aria-label="Fechar"
              className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-40 rounded-xl shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-4">
            {/* Live Monochrome Thermal Label Preview */}
            {(() => {
              const previewPxPerMm = preset.widthMm <= 35 ? 8.2 : 5.4;
              const previewW = Math.min(284, preset.widthMm * previewPxPerMm);
              const actualScaleFactor = previewW / preset.widthMm;
              const previewH = Math.max(78, preset.heightMm * actualScaleFactor);
              return (
                <div className="bg-[#09090B] border border-[#26262E] rounded-2xl p-3.5 sm:p-4 flex flex-col items-center justify-center gap-2 overflow-hidden">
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
                        device={effectiveDevice}
                        preset={preset}
                        styleId={styleId}
                        storeHeading={storeHeading}
                        showStore={showStore}
                        showPrice={showPrice}
                        showBarcode={showBarcode}
                        shortCode={shortCode}
                        barcodeBars={barcodeBars}
                        totalUnits={barcodeData.totalUnits}
                        elo12xFormatted={elo12xFormatted}
                        elo12xTotalFormatted={elo12xTotalFormatted}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-zinc-400 font-mono-tabular text-center">
                    Adesivo {preset.id.replace('x', '×')} mm · Arte{' '}
                    <span className="text-[#D4AF37] font-semibold">
                      {Math.round(prefs.contentScale * 100)}%
                    </span>
                    {prefs.offsetXmm !== 0 || prefs.offsetYmm !== 0
                      ? ` · X ${prefs.offsetXmm > 0 ? `+${prefs.offsetXmm}` : prefs.offsetXmm} / Y ${prefs.offsetYmm > 0 ? `+${prefs.offsetYmm}` : prefs.offsetYmm} mm`
                      : ' · Centralizada'}
                    {styleId === 'boutique_elo' && elo12xInfo
                      ? ` · Elo 12x: ${elo12xInfo.ratePercent.toFixed(2).replace('.', ',')}%`
                      : ''}
                  </p>
                </div>
              );
            })()}

            {/* Direct NIIMBOT B21/B21S Connection & Copies */}
            <NiimbotPrinterControls
              snapshot={snapshot}
              prefs={prefs}
              bluetoothSupported={bluetoothSupported}
              serialSupported={serialSupported}
              disabled={isPrintingDirect}
              onUpdatePrefs={updatePrefs}
              onNotify={onNotify}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#09090B] border border-[#26262E] rounded-2xl px-3.5 py-2.5">
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-white">Cópias</span>
                <span className="block text-[11px] text-zinc-400">Sem limite de 1 por vez</span>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 2, 5, 10].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    disabled={isPrintingDirect}
                    onClick={() => setSafeCopies(quick)}
                    className={`hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-lg text-[11px] font-mono-tabular font-bold border transition-colors ${
                      copies === quick
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                    }`}
                  >
                    {quick}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={isPrintingDirect || copies <= 1}
                  onClick={() => setSafeCopies(copies - 1)}
                  aria-label="Diminuir cópias"
                  className="w-9 h-9 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-40 text-white flex items-center justify-center"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  max={999}
                  disabled={isPrintingDirect}
                  value={copies}
                  onChange={(e) => setSafeCopies(Number(e.target.value))}
                  aria-label="Quantidade de cópias"
                  className="w-14 h-9 rounded-xl bg-[#121216] border border-[#26262E] text-center text-sm font-mono-tabular font-bold text-white focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="button"
                  disabled={isPrintingDirect}
                  onClick={() => setSafeCopies(copies + 1)}
                  aria-label="Aumentar cópias"
                  className="w-9 h-9 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] disabled:opacity-40 text-white flex items-center justify-center"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {availableColors.length > 1 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-400">
                  Cor impressa na etiqueta
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {availableColors.map((v) => {
                    const active = effectiveDevice.color === v.color;
                    return (
                      <button
                        key={v.color}
                        type="button"
                        onClick={() => setSelectedColor(v.color)}
                        className={`min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border transition-colors truncate ${
                          active
                            ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                            : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                        }`}
                      >
                        {v.color}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Visual Style Selector (5 Templates) */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-400">
                Modelo Visual da Etiqueta
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {LABEL_STYLES.map((st) => {
                  const active = styleId === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStyleId(st.id)}
                      className={`min-h-[48px] px-3 py-2 rounded-xl text-left border transition-colors ${
                        active
                          ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                          : 'bg-[#09090B] text-white border-[#26262E] hover:border-zinc-500'
                      }`}
                    >
                      <span className="block text-xs font-bold leading-tight">{st.name}</span>
                      <span
                        className={`block text-[11px] leading-tight mt-0.5 ${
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

            {/* Label Size Presets */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-400">
                Tamanho da Etiqueta NIIMBOT
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {NIIMBOT_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p)}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-mono-tabular font-semibold border transition-colors whitespace-nowrap ${
                      presetId === p.id
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-[#09090B] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Content Toggles */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setShowStore((v) => !v)}
                className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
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
                className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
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
                className={`min-h-[44px] px-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                  showBarcode
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#09090B] text-zinc-400 border-[#26262E]'
                }`}
              >
                Cód. Barras
              </button>
            </div>
          </div>

          {/* Sticky Action Footer */}
          <div className="px-4 sm:px-5 py-3.5 pb-safe border-t border-[#26262E] bg-[#121216] space-y-2 shrink-0">
            {isPrintingDirect && printProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-200 truncate">
                    Enviando {copies} {copies === 1 ? 'etiqueta' : 'etiquetas'} para NIIMBOT...
                  </span>
                  <span className="font-mono-tabular text-[#D4AF37]">
                    {Math.round(printProgress.packetPercent)}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#09090B] overflow-hidden border border-[#26262E]">
                  <div
                    className="h-full bg-[#D4AF37] transition-all duration-150"
                    style={{ width: `${Math.max(6, printProgress.packetPercent)}%` }}
                  />
                </div>
              </div>
            )}

            {hasDirectSupport && (
              isPrintingDirect ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelRef.current = true;
                    onNotify('info', 'Cancelando impressão...');
                  }}
                  className="w-full min-h-[48px] px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Square className="w-4 h-4 fill-current shrink-0" />
                  <span>Cancelar</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={snapshot.status === 'connecting'}
                  onClick={handleNiimbotDirectPrint}
                  className="w-full min-h-[48px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  {snapshot.status === 'connecting' ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : isPrinterConnected ? (
                    <Printer className="w-4 h-4 shrink-0" />
                  ) : serialSupported && !serialBlocked ? (
                    <Usb className="w-4 h-4 shrink-0" />
                  ) : (
                    <Bluetooth className="w-4 h-4 shrink-0" />
                  )}
                  <span className="truncate">
                    {isPrinterConnected
                      ? `Imprimir ${copies} ${copies === 1 ? 'etiqueta' : 'etiquetas'} na NIIMBOT`
                      : serialSupported && !serialBlocked
                        ? `Conectar USB e imprimir (${copies}x)`
                        : `Conectar e imprimir (${copies}x)`}
                  </span>
                </button>
              )
            )}

            <div className="grid grid-cols-2 gap-2">
              {canShareFiles ? (
                <button
                  type="button"
                  onClick={handleShareToNiimbot}
                  className={`min-h-[44px] px-3 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                    hasDirectSupport
                      ? 'bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200'
                      : 'bg-[#D4AF37] hover:bg-[#E5C158] text-black'
                  }`}
                >
                  <Share2 className="w-4 h-4 shrink-0" />
                  <span className="truncate">App NIIMBOT</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className={`min-h-[44px] px-3 rounded-xl font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors ${
                    hasDirectSupport
                      ? 'bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200'
                      : 'bg-[#D4AF37] hover:bg-[#E5C158] text-black'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span className="truncate">Baixar PNG</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDirectPrint}
                className="min-h-[44px] px-3 rounded-xl bg-white hover:bg-zinc-200 text-black font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4 shrink-0" />
                <span className="truncate">Sistema</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="min-h-[40px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Baixar PNG
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyText}
                className={`min-h-[40px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                  canShareFiles ? '' : 'col-span-2'
                }`}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">{copied ? 'Copiado' : 'Copiar texto'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
