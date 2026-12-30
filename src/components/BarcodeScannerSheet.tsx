import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser';
import { Camera, ImagePlus, Keyboard, Loader2, ScanLine, X } from 'lucide-react';
import { formatImei } from '../utils/formatters';
import { SCHEMA_LIMITS } from '../types';

interface BarcodeScannerSheetProps {
  open: boolean;
  title?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export function BarcodeScannerSheet({
  open,
  title = 'Escanear IMEI / Serial',
  onDetected,
  onClose,
}: BarcodeScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingControlsRef = useRef<IScannerControls | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const onDetectedRef = useRef(onDetected);
  const onCloseRef = useRef(onClose);
  onDetectedRef.current = onDetected;
  onCloseRef.current = onClose;

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scannerSupported, setScannerSupported] = useState<boolean>(true);
  const [photoDecoding, setPhotoDecoding] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (!open) return;
    setCameraError(null);
    setPhotoError(null);
    setManualCode('');

    const canUseCamera = Boolean(navigator.mediaDevices?.getUserMedia);
    if (!canUseCamera) {
      setScannerSupported(false);
      return;
    }
    setScannerSupported(true);

    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    let cancelled = false;
    let rafId = 0;

    const handleHit = (raw: string) => {
      const cleaned = formatImei(raw);
      if (cleaned.length >= 4 && !cancelled) {
        cancelled = true;
        onDetectedRef.current(cleaned);
        onCloseRef.current();
      }
    };

    const startWithNativeDetector = async () => {
      let detector: BarcodeDetectorLike;
      try {
        detector = new ctor!({
          formats: ['code_128', 'ean_13', 'ean_8', 'code_39', 'itf', 'qr_code'],
        });
      } catch {
        detector = new ctor!();
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }

      let lastScan = 0;
      const loop = async (ts: number) => {
        if (cancelled) return;
        if (videoRef.current && videoRef.current.readyState >= 2 && ts - lastScan >= 180) {
          lastScan = ts;
          try {
            const results = await detector.detect(videoRef.current);
            const hit = results.find((r) => r.rawValue && r.rawValue.trim().length >= 4);
            if (hit?.rawValue) {
              handleHit(hit.rawValue);
              return;
            }
          } catch {
            // Ignore transient frame read failures
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    };

    const startWithZxing = async () => {
      if (!videoRef.current) return;
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromConstraints(
        {
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        },
        videoRef.current,
        (result) => {
          if (cancelled || !result) return;
          const text = result.getText();
          if (text && text.trim().length >= 4) {
            handleHit(text);
          }
        }
      );

      if (cancelled) {
        controls.stop();
        return;
      }
      zxingControlsRef.current = controls;
    };

    const startCamera = async () => {
      try {
        if (ctor) {
          await startWithNativeDetector();
        } else {
          await startWithZxing();
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Não foi possível acessar a câmera ao vivo. Tire uma foto do código ou digite o IMEI abaixo.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (zxingControlsRef.current) {
        try {
          zxingControlsRef.current.stop();
        } catch {
          // Ignore stop race
        }
        zxingControlsRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!open) return null;

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError(null);
    setPhotoDecoding(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const reader = new BrowserMultiFormatReader();
      const result = await reader.decodeFromImageUrl(objectUrl);
      const text = result.getText();
      const cleaned = formatImei(text);
      if (cleaned.length >= 4) {
        onDetectedRef.current(cleaned);
        onCloseRef.current();
      } else {
        setPhotoError('Código detectado é muito curto. Tente outra foto ou digite abaixo.');
      }
    } catch {
      setPhotoError(
        'Não foi possível ler o código nessa foto. Tente aproximar com boa luz ou digite o IMEI abaixo.'
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setPhotoDecoding(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = formatImei(manualCode);
    if (!cleaned) return;
    onDetected(cleaned);
    onClose();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-sheet-title"
    >
      <div className="w-full sm:max-w-md bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-zinc-700 rounded-full mx-auto mt-3 shrink-0" />

        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#26262E] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ScanLine className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h2
              id="scanner-sheet-title"
              className="font-display text-base sm:text-lg font-bold text-white truncate"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitor"
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center text-zinc-400 hover:text-white rounded-xl"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain">
          {scannerSupported && !cameraError ? (
            <div className="relative rounded-2xl overflow-hidden bg-black border border-[#26262E] aspect-[4/3]">
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center p-6">
                <div className="w-full max-w-[260px] h-24 rounded-xl border-2 border-[#D4AF37]/90 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] flex items-center justify-center">
                  <div className="w-full h-0.5 bg-[#D4AF37]/80" />
                </div>
                <span className="mt-3 text-xs font-medium text-white bg-black/75 px-3 py-1 rounded-lg">
                  Aponte para o código de barras da caixa ou *#06#
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#09090B] border border-[#26262E] p-4 space-y-1.5 text-center">
              <Camera className="w-6 h-6 text-[#D4AF37] mx-auto" />
              <p className="text-sm font-medium text-white">Câmera ao vivo indisponível</p>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {cameraError ||
                  'Use o botão abaixo para ler por foto ou digite o IMEI / Serial manualmente.'}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handlePhotoFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={photoDecoding}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {photoDecoding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Lendo código da foto...</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-4 h-4 text-[#D4AF37]" />
                  <span>Ler código por foto / galeria</span>
                </>
              )}
            </button>
            {photoError && <p className="text-[11px] text-amber-300 leading-relaxed">{photoError}</p>}
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2.5">
            <label
              htmlFor="manual-imei-input"
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-400"
            >
              <Keyboard className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Digitar ou colar IMEI / Serial</span>
            </label>
            <div className="flex items-center gap-2">
              <input
                id="manual-imei-input"
                type="text"
                maxLength={SCHEMA_LIMITS.IMEI_MAX}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Ex: 356985114829012"
                className="flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] text-white font-mono-tabular uppercase placeholder:text-zinc-600 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="min-h-[46px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-45 text-black font-semibold text-sm whitespace-nowrap transition-colors"
              >
                Usar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
