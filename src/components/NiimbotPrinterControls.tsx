import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Battery,
  Bluetooth,
  BluetoothConnected,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  SlidersHorizontal,
  Unplug,
  Usb,
} from 'lucide-react';
import {
  getNiimbotEnvironmentReason,
  isBluetoothBlockedByPolicy,
  isPermissionsPolicyError,
  isSerialBlockedByPolicy,
  isWebBluetoothSupported,
  isWebSerialSupported,
  loadNiimbotPrintPrefs,
  NIIMBOT_LABEL_TYPE_OPTIONS,
  NIIMBOT_TASK_OPTIONS,
  niimbotPrinter,
  saveNiimbotPrintPrefs,
  type NiimbotConnectionType,
  type NiimbotDirectionOverride,
  type NiimbotDpiOverride,
  type NiimbotPrinterSnapshot,
  type NiimbotPrintPreferences,
  type NiimbotTaskOverride,
} from '../utils/niimbotDirectPrinter';

export function useNiimbotPrinter() {
  const [snapshot, setSnapshot] = useState<NiimbotPrinterSnapshot>(() =>
    niimbotPrinter.getSnapshot()
  );
  const [prefs, setPrefsState] = useState<NiimbotPrintPreferences>(() =>
    loadNiimbotPrintPrefs()
  );

  useEffect(() => {
    return niimbotPrinter.subscribe(setSnapshot);
  }, []);

  const updatePrefs = (patch: Partial<NiimbotPrintPreferences>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...patch };
      saveNiimbotPrintPrefs(next);
      return next;
    });
  };

  return {
    snapshot,
    prefs,
    updatePrefs,
    bluetoothSupported: isWebBluetoothSupported(),
    serialSupported: isWebSerialSupported(),
    bluetoothBlocked: isBluetoothBlockedByPolicy(),
    serialBlocked: isSerialBlockedByPolicy(),
    envReason: getNiimbotEnvironmentReason(),
  };
}

interface NiimbotPrinterControlsProps {
  snapshot: NiimbotPrinterSnapshot;
  prefs: NiimbotPrintPreferences;
  bluetoothSupported: boolean;
  serialSupported: boolean;
  disabled?: boolean;
  onUpdatePrefs: (patch: Partial<NiimbotPrintPreferences>) => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function NiimbotPrinterControls({
  snapshot,
  prefs,
  bluetoothSupported,
  serialSupported,
  disabled = false,
  onUpdatePrefs,
  onNotify,
}: NiimbotPrinterControlsProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [policyBlockedAtRuntime, setPolicyBlockedAtRuntime] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const isConnected = snapshot.status === 'connected' || snapshot.status === 'printing';
  const isConnecting = snapshot.status === 'connecting';
  const isPrinting = snapshot.status === 'printing';
  const hasAnyDirectSupport = bluetoothSupported || serialSupported;
  const bluetoothBlocked = isBluetoothBlockedByPolicy();
  const serialBlocked = isSerialBlockedByPolicy();
  const envReason = getNiimbotEnvironmentReason();
  const isIosBlocked = envReason === 'ios';
  const isBlockedByIframePolicy =
    !isIosBlocked &&
    (policyBlockedAtRuntime || envReason === 'iframe_blocked');
  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      onNotify('success', 'Link copiado! Abra no Chrome ou Edge fora da prévia.');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o link.');
    }
  };

  const handleConnect = async (type: NiimbotConnectionType) => {
    try {
      const info = await niimbotPrinter.connect(type);
      setPolicyBlockedAtRuntime(false);
      onNotify(
        'success',
        `Conectado a ${info.modelName || info.deviceName || 'NIIMBOT'} via ${
          type === 'bluetooth' ? 'Bluetooth' : 'USB'
        }.`
      );
    } catch (err) {
      if (isPermissionsPolicyError(err)) {
        setPolicyBlockedAtRuntime(true);
      }
      const message = err instanceof Error ? err.message : 'Falha ao conectar impressora.';
      if (!message.toLowerCase().includes('cancelada')) {
        onNotify('error', message);
      }
    }
  };

  const handleDisconnect = async () => {
    await niimbotPrinter.disconnect();
    onNotify('info', 'Impressora desconectada.');
  };

  return (
    <div className="bg-[#09090B] border border-[#26262E] rounded-2xl p-3 sm:p-3.5 space-y-3">
      {/* Connection Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isConnected
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                : 'bg-[#1A1A20] text-[#D4AF37] border border-[#26262E]'
            }`}
          >
            {isConnecting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isConnected ? (
              snapshot.connectionType === 'serial' ? (
                <Usb className="w-4 h-4" />
              ) : (
                <BluetoothConnected className="w-4 h-4" />
              )
            ) : (
              <Usb className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              {isConnected
                ? snapshot.modelName || snapshot.deviceName || 'NIIMBOT conectada'
                : isConnecting
                  ? 'Conectando impressora...'
                  : 'Impressão direta B21 / B21S'}
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              {isConnected
                ? `${snapshot.connectionType === 'serial' ? 'USB' : 'Bluetooth'} · ${snapshot.dpi} DPI${
                    snapshot.taskType ? ` · ${snapshot.taskType}` : ''
                  }`
                : hasAnyDirectSupport
                  ? 'Padrão por cabo USB · sem limite de cópias'
                  : 'Navegador sem USB/Bluetooth direto'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isConnected && typeof snapshot.batteryPercent === 'number' && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#1A1A20] border border-[#26262E] text-[11px] font-mono-tabular text-zinc-200">
              <Battery className="w-3.5 h-3.5 text-emerald-400" />
              {snapshot.batteryPercent}%
            </span>
          )}
          {isConnected && (
            <button
              type="button"
              disabled={isPrinting || disabled}
              onClick={handleDisconnect}
              aria-label="Desconectar impressora"
              title="Desconectar"
              className="min-w-[36px] min-h-[36px] rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-300 hover:text-white flex items-center justify-center transition-colors disabled:opacity-40"
            >
              <Unplug className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Unsupported Browser / iOS Notice */}
      {!isConnected && (isIosBlocked || !hasAnyDirectSupport) && (
        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-snug">
          <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          {isIosBlocked ? (
            <span>
              No <strong>iPhone/iPad</strong> a Apple bloqueia Bluetooth e USB em{' '}
              <strong>todos os navegadores</strong> (até no Chrome). Use{' '}
              <strong>Imprimir / PDF em lote</strong> logo abaixo ou abra este site no{' '}
              <strong>computador (Chrome/Edge)</strong>.
            </span>
          ) : (
            <span>
              Este navegador não permite acesso direto ao <strong>Bluetooth/USB</strong>. Abra no{' '}
              <strong>Google Chrome</strong> ou <strong>Edge</strong> (computador ou Android) — ou
              use <strong>Imprimir / PDF em lote</strong> logo abaixo sem precisar de Bluetooth.
            </span>
          )}
        </div>
      )}

      {/* Blocked by iframe / Permissions Policy Notice */}
      {!isConnected && !isIosBlocked && isBlockedByIframePolicy && (
        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-100 leading-snug space-y-2">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Esta janela de prévia bloqueia o acesso ao <strong>Bluetooth/USB</strong> por
              política do navegador. Abra o site diretamente em uma nova aba do{' '}
              <strong>Chrome</strong> ou <strong>Edge</strong> — ou use{' '}
              <strong>Imprimir / PDF em lote</strong> abaixo.
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Abrir em nova aba</span>
            </a>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[34px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-white font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{copiedUrl ? 'Copiado' : 'Copiar link'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Pair Buttons (USB Cable as Default) */}
      {!isConnected && !isIosBlocked && hasAnyDirectSupport && !isBlockedByIframePolicy && (
        <div className="space-y-2">
          <div
            className={`grid gap-2 ${
              serialSupported && !serialBlocked && bluetoothSupported && !bluetoothBlocked
                ? 'grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {serialSupported && !serialBlocked && (
              <button
                type="button"
                disabled={isConnecting || disabled}
                onClick={() => handleConnect('serial')}
                className="min-h-[42px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
              >
                {isConnecting && snapshot.connectionType === 'serial' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Usb className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate">Conectar USB (cabo)</span>
              </button>
            )}
            {bluetoothSupported && !bluetoothBlocked && (
              <button
                type="button"
                disabled={isConnecting || disabled}
                onClick={() => handleConnect('bluetooth')}
                className={`min-h-[42px] px-3 rounded-xl disabled:opacity-60 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                  serialSupported && !serialBlocked
                    ? 'bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-white'
                    : 'bg-[#D4AF37] hover:bg-[#E5C158] text-black'
                }`}
              >
                {isConnecting && snapshot.connectionType === 'bluetooth' ? (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Bluetooth
                    className={`w-4 h-4 shrink-0 ${
                      serialSupported && !serialBlocked ? 'text-[#D4AF37]' : ''
                    }`}
                  />
                )}
                <span className="truncate">Bluetooth (opcional)</span>
              </button>
            )}
          </div>
          {serialSupported && !serialBlocked && (
            <p className="text-[11px] text-zinc-500 leading-snug">
              Plugue a B21S no cabo USB e clique em <strong>Conectar USB (cabo)</strong> para
              imprimir no Chrome ou Edge.
            </p>
          )}
        </div>
      )}

      {/* Density + Advanced Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-400 mr-0.5">Intensidade:</span>
          {[1, 2, 3, 4, 5].map((lvl) => {
            const active = prefs.density === lvl;
            return (
              <button
                key={lvl}
                type="button"
                disabled={isPrinting || disabled}
                onClick={() => onUpdatePrefs({ density: lvl })}
                className={`w-7 h-7 rounded-lg text-[11px] font-mono-tabular font-bold border transition-colors ${
                  active
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                }`}
              >
                {lvl}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-white py-1 px-2 rounded-lg hover:bg-[#1A1A20] transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Ajustes</span>
          {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Collapsible Advanced Hardware Overrides */}
      {showAdvanced && (
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#202028]">
          <label className="space-y-1">
            <span className="block text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              Tipo de etiqueta
            </span>
            <select
              value={prefs.labelType}
              disabled={isPrinting || disabled}
              onChange={(e) => onUpdatePrefs({ labelType: Number(e.target.value) })}
              className="w-full min-h-[38px] px-2 rounded-lg bg-[#121216] border border-[#26262E] text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {NIIMBOT_LABEL_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              Protocolo B21
            </span>
            <select
              value={prefs.taskOverride}
              disabled={isPrinting || disabled}
              onChange={(e) =>
                onUpdatePrefs({ taskOverride: e.target.value as NiimbotTaskOverride })
              }
              className="w-full min-h-[38px] px-2 rounded-lg bg-[#121216] border border-[#26262E] text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              {NIIMBOT_TASK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              Direção
            </span>
            <select
              value={prefs.directionOverride}
              disabled={isPrinting || disabled}
              onChange={(e) =>
                onUpdatePrefs({ directionOverride: e.target.value as NiimbotDirectionOverride })
              }
              className="w-full min-h-[38px] px-2 rounded-lg bg-[#121216] border border-[#26262E] text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="auto">Automático</option>
              <option value="top">Topo (padrão B21)</option>
              <option value="left">Lateral (90°)</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="block text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              Resolução (DPI)
            </span>
            <select
              value={prefs.dpiOverride}
              disabled={isPrinting || disabled}
              onChange={(e) => {
                const val = e.target.value;
                onUpdatePrefs({
                  dpiOverride: (val === '203' ? 203 : val === '300' ? 300 : 'auto') as NiimbotDpiOverride,
                });
              }}
              className="w-full min-h-[38px] px-2 rounded-lg bg-[#121216] border border-[#26262E] text-xs text-white focus:outline-none focus:border-[#D4AF37]"
            >
              <option value="auto">Automático</option>
              <option value="203">203 DPI (B21/B21S)</option>
              <option value="300">300 DPI (B21 Pro)</option>
            </select>
          </label>

          <button
            type="button"
            disabled={isPrinting || disabled}
            onClick={() => onUpdatePrefs({ flip180: !prefs.flip180 })}
            className={`col-span-2 min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors ${
              prefs.flip180
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
            }`}
          >
            Girar impressão 180° {prefs.flip180 ? '(ativo)' : '(desativado)'}
          </button>

          <div className="col-span-2 space-y-1.5 pt-1 border-t border-[#202028]">
            <div className="flex items-center justify-between text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              <span>Tamanho na etiqueta</span>
              <span className="font-mono-tabular text-[#D4AF37]">
                {Math.round(prefs.contentScale * 100)}%
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[0.74, 0.8, 0.86, 0.92, 1].map((scaleVal) => {
                const active = Math.abs(prefs.contentScale - scaleVal) < 0.01;
                return (
                  <button
                    key={scaleVal}
                    type="button"
                    disabled={isPrinting || disabled}
                    onClick={() => onUpdatePrefs({ contentScale: scaleVal })}
                    className={`min-h-[32px] rounded-lg text-[11px] font-mono-tabular font-semibold border transition-colors ${
                      active
                        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                        : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                    }`}
                  >
                    {Math.round(scaleVal * 100)}%
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              <span>Ajuste X</span>
              <span className="font-mono-tabular text-zinc-200">
                {prefs.offsetXmm > 0 ? `+${prefs.offsetXmm}` : prefs.offsetXmm}mm
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={isPrinting || disabled || prefs.offsetXmm <= -5}
                onClick={() =>
                  onUpdatePrefs({
                    offsetXmm: Math.max(-5, Math.round((prefs.offsetXmm - 0.5) * 10) / 10),
                  })
                }
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-xs font-bold text-white disabled:opacity-40"
                title="Mover para a esquerda"
              >
                ←
              </button>
              <button
                type="button"
                disabled={isPrinting || disabled}
                onClick={() => onUpdatePrefs({ offsetXmm: 0 })}
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-[10px] font-medium text-zinc-300 disabled:opacity-40"
              >
                0
              </button>
              <button
                type="button"
                disabled={isPrinting || disabled || prefs.offsetXmm >= 5}
                onClick={() =>
                  onUpdatePrefs({
                    offsetXmm: Math.min(5, Math.round((prefs.offsetXmm + 0.5) * 10) / 10),
                  })
                }
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-xs font-bold text-white disabled:opacity-40"
                title="Mover para a direita"
              >
                →
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10px] font-medium text-zinc-400 uppercase tracking-wide">
              <span>Ajuste Y</span>
              <span className="font-mono-tabular text-zinc-200">
                {prefs.offsetYmm > 0 ? `+${prefs.offsetYmm}` : prefs.offsetYmm}mm
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={isPrinting || disabled || prefs.offsetYmm <= -5}
                onClick={() =>
                  onUpdatePrefs({
                    offsetYmm: Math.max(-5, Math.round((prefs.offsetYmm - 0.5) * 10) / 10),
                  })
                }
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-xs font-bold text-white disabled:opacity-40"
                title="Mover para cima"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={isPrinting || disabled}
                onClick={() => onUpdatePrefs({ offsetYmm: 0 })}
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-[10px] font-medium text-zinc-300 disabled:opacity-40"
              >
                0
              </button>
              <button
                type="button"
                disabled={isPrinting || disabled || prefs.offsetYmm >= 5}
                onClick={() =>
                  onUpdatePrefs({
                    offsetYmm: Math.min(5, Math.round((prefs.offsetYmm + 0.5) * 10) / 10),
                  })
                }
                className="min-h-[32px] rounded-lg bg-[#121216] hover:bg-[#1E1E26] border border-[#26262E] text-xs font-bold text-white disabled:opacity-40"
                title="Mover para baixo"
              >
                ↓
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
