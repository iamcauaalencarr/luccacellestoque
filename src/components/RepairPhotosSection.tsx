import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type RepairOrder,
  type RepairPhoto,
  type RepairPhotoStage,
  type UserRole,
} from '../types';
import {
  captureCompressedPhotoFromVideo,
  compressRepairPhotoFile,
  REPAIR_PHOTO_MAX_PER_ORDER,
} from '../utils/imageCompressor';
import {
  addRepairPhoto,
  deleteRepairPhoto,
  REPAIR_PHOTO_STAGE_LABELS,
  REPAIR_PHOTO_STAGE_ORDER,
  subscribeRepairPhotos,
  toggleRepairPhotoVisibility,
} from '../services/repairPhotoService';

export interface PendingRepairPhoto {
  tempId: string;
  stage: RepairPhotoStage;
  caption: string;
  dataUrl: string;
  visibleToCustomer: boolean;
}

interface ActorContext {
  uid: string;
  displayName: string;
  role: UserRole;
}

interface RepairPhotosSectionBaseProps {
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
  defaultStage?: RepairPhotoStage;
}

interface LivePhotosProps extends RepairPhotosSectionBaseProps {
  mode: 'live';
  repair: RepairOrder;
  actor: ActorContext;
}

interface DraftPhotosProps extends RepairPhotosSectionBaseProps {
  mode: 'draft';
  pendingPhotos: PendingRepairPhoto[];
  onChangePending: React.Dispatch<React.SetStateAction<PendingRepairPhoto[]>>;
  disabled?: boolean;
}

type RepairPhotosSectionProps = LivePhotosProps | DraftPhotosProps;

export function RepairPhotosSection(props: RepairPhotosSectionProps) {
  const { mode, onNotify, defaultStage = 'entrada' } = props;
  const repairId = mode === 'live' ? props.repair.id : '';

  const [livePhotos, setLivePhotos] = useState<RepairPhoto[]>([]);
  const [loadingLive, setLoadingLive] = useState(mode === 'live');
  const [stage, setStage] = useState<RepairPhotoStage>(defaultStage);
  const [caption, setCaption] = useState('');
  const [visibleToCustomer, setVisibleToCustomer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    dataUrl: string;
    stage: RepairPhotoStage;
    caption?: string;
  } | null>(null);

  // Desktop / inline webcam capture state
  const [webcamOpen, setWebcamOpen] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setStage(defaultStage);
  }, [defaultStage, repairId]);

  useEffect(() => {
    if (mode !== 'live' || !repairId) return;
    setLoadingLive(true);
    const unsub = subscribeRepairPhotos(
      repairId,
      (list) => {
        setLivePhotos(list);
        setLoadingLive(false);
      },
      () => {
        setLoadingLive(false);
      }
    );
    return () => unsub();
  }, [mode, repairId]);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    if (!webcamOpen) {
      stopWebcam();
      return;
    }
    let cancelled = false;
    const startCamera = async () => {
      setWebcamError(null);
      stopWebcam();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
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
      } catch {
        setWebcamError(
          'Não foi possível acessar a câmera aqui. Use "Galeria / Arquivo" ou permita a câmera no navegador.'
        );
      }
    };
    startCamera();
    return () => {
      cancelled = true;
      stopWebcam();
    };
  }, [webcamOpen, facingMode]);

  const currentCount = mode === 'live' ? livePhotos.length : props.pendingPhotos.length;
  const maxReached = currentCount >= REPAIR_PHOTO_MAX_PER_ORDER;
  const isDisabled = (mode === 'draft' && Boolean(props.disabled)) || busy;

  const commitCapturedDataUrl = async (dataUrl: string) => {
    if (currentCount >= REPAIR_PHOTO_MAX_PER_ORDER) {
      onNotify('info', `Limite de ${REPAIR_PHOTO_MAX_PER_ORDER} fotos por OS atingido.`);
      return;
    }

    const cleanCaption = caption.trim().slice(0, SCHEMA_LIMITS.REPAIR_PHOTO_CAPTION_MAX);

    if (mode === 'draft') {
      props.onChangePending((prev) => [
        ...prev,
        {
          tempId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          stage,
          caption: cleanCaption,
          dataUrl,
          visibleToCustomer,
        },
      ]);
      setCaption('');
      onNotify('success', 'Foto adicionada! Ela será salva ao abrir a OS.');
      return;
    }

    await addRepairPhoto(
      props.repair,
      {
        stage,
        caption: cleanCaption,
        dataUrl,
        visibleToCustomer,
      },
      props.actor
    );
    setCaption('');
    onNotify(
      'success',
      visibleToCustomer
        ? 'Foto salva na OS e liberada no link do cliente!'
        : 'Foto salva na OS (visível só para a equipe).'
    );
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = REPAIR_PHOTO_MAX_PER_ORDER - currentCount;
    if (remaining <= 0) {
      onNotify('info', `Limite de ${REPAIR_PHOTO_MAX_PER_ORDER} fotos por OS atingido.`);
      return;
    }

    const toProcess = files.slice(0, remaining);
    setBusy(true);
    try {
      for (const file of toProcess) {
        const compressed = await compressRepairPhotoFile(file);
        await commitCapturedDataUrl(compressed.dataUrl);
      }
      if (files.length > remaining) {
        onNotify(
          'info',
          `Apenas ${remaining} foto(s) adicionada(s) (limite de ${REPAIR_PHOTO_MAX_PER_ORDER} por OS).`
        );
      }
    } catch (err) {
      onNotify(
        'error',
        err instanceof Error ? err.message : 'Não foi possível salvar a foto.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCamera = () => {
    if (maxReached) {
      onNotify('info', `Limite de ${REPAIR_PHOTO_MAX_PER_ORDER} fotos por OS atingido.`);
      return;
    }
    const isCoarsePointer =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    if (isCoarsePointer || typeof navigator?.mediaDevices?.getUserMedia !== 'function') {
      cameraInputRef.current?.click();
      return;
    }
    setWebcamOpen(true);
  };

  const handleSnapWebcam = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    setBusy(true);
    try {
      const compressed = captureCompressedPhotoFromVideo(video);
      setWebcamOpen(false);
      await commitCapturedDataUrl(compressed.dataUrl);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao capturar foto.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleVisibility = async (photo: RepairPhoto) => {
    if (mode !== 'live') return;
    setTogglingId(photo.id);
    try {
      await toggleRepairPhotoVisibility(props.repair, photo, !photo.visibleToCustomer);
      onNotify(
        'info',
        !photo.visibleToCustomer
          ? 'Foto agora visível no link do cliente.'
          : 'Foto ocultada do link do cliente (só equipe).'
      );
    } catch {
      onNotify('error', 'Não foi possível alterar a visibilidade da foto.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteLive = async (photoId: string) => {
    if (mode !== 'live') return;
    setDeletingId(photoId);
    try {
      await deleteRepairPhoto(props.repair, photoId);
      onNotify('success', 'Foto removida da OS.');
    } catch {
      onNotify('error', 'Não foi possível remover a foto.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteDraft = (tempId: string) => {
    if (mode !== 'draft') return;
    props.onChangePending((prev) => prev.filter((p) => p.tempId !== tempId));
  };

  const handleToggleDraftVisibility = (tempId: string) => {
    if (mode !== 'draft') return;
    props.onChangePending((prev) =>
      prev.map((p) =>
        p.tempId === tempId ? { ...p, visibleToCustomer: !p.visibleToCustomer } : p
      )
    );
  };

  return (
    <div className="space-y-3">
      {/* Hidden File Inputs */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilesSelected}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Fotos do aparelho</span>
        </span>
        <span className="text-[11px] font-mono-tabular text-zinc-500">
          {currentCount}/{REPAIR_PHOTO_MAX_PER_ORDER}
        </span>
      </div>

      {/* Capture Controls */}
      {!maxReached && (
        <div className="rounded-2xl bg-[#0D0D11] border border-[#26262E] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {REPAIR_PHOTO_STAGE_ORDER.map((st) => {
              const active = stage === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => setStage(st)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    active
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#16161C] text-zinc-400 border-[#26262E] hover:text-white'
                  }`}
                >
                  {REPAIR_PHOTO_STAGE_LABELS[st]}
                </button>
              );
            })}

            <button
              type="button"
              disabled={isDisabled}
              onClick={() => setVisibleToCustomer((v) => !v)}
              className={`ml-auto min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 transition-colors ${
                visibleToCustomer
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#16161C] border-[#26262E] text-zinc-400 hover:text-white'
              }`}
            >
              {visibleToCustomer ? (
                <>
                  <Eye className="w-3 h-3" />
                  <span>Cliente vê</span>
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Só equipe</span>
                </>
              )}
            </button>
          </div>

          <input
            type="text"
            maxLength={SCHEMA_LIMITS.REPAIR_PHOTO_CAPTION_MAX}
            disabled={isDisabled}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Legenda opcional (ex: risco na lateral, tela trincada)"
            className="w-full min-h-[38px] px-3 rounded-xl bg-[#16161C] border border-[#26262E] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isDisabled}
              onClick={handleOpenCamera}
              className="min-h-[42px] px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-50 text-black text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              ) : (
                <Camera className="w-4 h-4 shrink-0" />
              )}
              <span>Tirar foto</span>
            </button>
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[42px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242D] disabled:opacity-50 border border-[#26262E] text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <ImagePlus className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Galeria</span>
            </button>
          </div>
        </div>
      )}

      {/* Gallery Grid */}
      {mode === 'live' && loadingLive ? (
        <div className="flex items-center justify-center py-4 gap-2 text-xs text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
          <span>Carregando fotos...</span>
        </div>
      ) : currentCount === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-2">
          Nenhuma foto registrada ainda. Registre o estado do aparelho na entrada.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {mode === 'live'
            ? livePhotos.map((photo) => {
                const canDelete =
                  props.actor.role === 'admin' || photo.takenBy === props.actor.uid;
                return (
                  <div
                    key={photo.id}
                    className="rounded-xl bg-[#0D0D11] border border-[#26262E] overflow-hidden flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxPhoto({
                          dataUrl: photo.dataUrl,
                          stage: photo.stage,
                          caption: photo.caption,
                        })
                      }
                      className="relative aspect-[4/3] w-full bg-black overflow-hidden group"
                    >
                      <img
                        src={photo.dataUrl}
                        alt={photo.caption || `Foto ${REPAIR_PHOTO_STAGE_LABELS[photo.stage]}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-[10px] font-semibold text-white">
                        {REPAIR_PHOTO_STAGE_LABELS[photo.stage]}
                      </span>
                      <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-black/65 text-white flex items-center justify-center opacity-80 group-hover:opacity-100">
                        <ZoomIn className="w-3.5 h-3.5" />
                      </span>
                    </button>
                    <div className="p-2 space-y-1.5 flex-1 flex flex-col justify-between">
                      {photo.caption && (
                        <p className="text-[11px] text-zinc-300 line-clamp-2 leading-tight">
                          {photo.caption}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-1 pt-0.5">
                        <button
                          type="button"
                          disabled={togglingId === photo.id}
                          onClick={() => handleToggleVisibility(photo)}
                          title={
                            photo.visibleToCustomer
                              ? 'Ocultar do link do cliente'
                              : 'Mostrar no link do cliente'
                          }
                          className={`min-h-[28px] px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                            photo.visibleToCustomer
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                              : 'bg-[#1A1A20] border-[#26262E] text-zinc-400 hover:text-white'
                          }`}
                        >
                          {photo.visibleToCustomer ? (
                            <>
                              <Eye className="w-3 h-3" />
                              <span>Cliente</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="w-3 h-3" />
                              <span>Equipe</span>
                            </>
                          )}
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            disabled={deletingId === photo.id}
                            onClick={() => handleDeleteLive(photo.id)}
                            aria-label="Excluir foto"
                            className="w-7 h-7 rounded-lg bg-[#1A1A20] hover:bg-red-500/20 text-zinc-400 hover:text-red-300 flex items-center justify-center transition-colors"
                          >
                            {deletingId === photo.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            : props.pendingPhotos.map((photo) => (
                <div
                  key={photo.tempId}
                  className="rounded-xl bg-[#0D0D11] border border-[#D4AF37]/40 overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxPhoto({
                        dataUrl: photo.dataUrl,
                        stage: photo.stage,
                        caption: photo.caption,
                      })
                    }
                    className="relative aspect-[4/3] w-full bg-black overflow-hidden"
                  >
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || `Foto ${REPAIR_PHOTO_STAGE_LABELS[photo.stage]}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-[10px] font-semibold text-white">
                      {REPAIR_PHOTO_STAGE_LABELS[photo.stage]}
                    </span>
                  </button>
                  <div className="p-2 space-y-1.5 flex-1 flex flex-col justify-between">
                    {photo.caption && (
                      <p className="text-[11px] text-zinc-300 line-clamp-2 leading-tight">
                        {photo.caption}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleDraftVisibility(photo.tempId)}
                        className={`min-h-[28px] px-2 rounded-lg text-[10px] font-semibold inline-flex items-center gap-1 border transition-colors ${
                          photo.visibleToCustomer
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-[#1A1A20] border-[#26262E] text-zinc-400'
                        }`}
                      >
                        {photo.visibleToCustomer ? (
                          <>
                            <Eye className="w-3 h-3" />
                            <span>Cliente</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3 h-3" />
                            <span>Equipe</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDraft(photo.tempId)}
                        aria-label="Remover foto"
                        className="w-7 h-7 rounded-lg bg-[#1A1A20] hover:bg-red-500/20 text-zinc-400 hover:text-red-300 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
        </div>
      )}

      {/* Desktop Live Webcam Capture Modal */}
      {webcamOpen && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setWebcamOpen(false)}
        >
          <div
            className="w-full max-w-md bg-[#121216] border border-[#26262E] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#26262E] flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Capturar foto · {REPAIR_PHOTO_STAGE_LABELS[stage]}
              </h3>
              <button
                type="button"
                onClick={() => setWebcamOpen(false)}
                aria-label="Fechar câmera"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A20]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black relative aspect-[4/3] flex items-center justify-center">
              {webcamError ? (
                <p className="text-xs text-amber-200 text-center px-6 leading-relaxed">
                  {webcamError}
                </p>
              ) : (
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-3.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                }
                aria-label="Trocar câmera"
                className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242D] text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Inverter</span>
              </button>
              <button
                type="button"
                disabled={Boolean(webcamError) || busy}
                onClick={handleSnapWebcam}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-black font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Camera className="w-4 h-4" />
                <span>Fotografar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[80] bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-3"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Fechar visualização"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-[#1A1A20] border border-[#26262E] text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.caption || 'Foto do aparelho'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[78dvh] rounded-2xl object-contain border border-[#26262E]"
          />
          <div className="text-center space-y-0.5 max-w-md" onClick={(e) => e.stopPropagation()}>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
              {REPAIR_PHOTO_STAGE_LABELS[lightboxPhoto.stage]}
            </p>
            {lightboxPhoto.caption && (
              <p className="text-sm text-zinc-200">{lightboxPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
