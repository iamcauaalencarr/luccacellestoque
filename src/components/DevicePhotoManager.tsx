import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { SCHEMA_LIMITS, type DevicePhoto, type UserRole } from '../types';
import {
  addDevicePhoto,
  deleteDevicePhoto,
  fetchStaffDevicePhotos,
} from '../services/devicePhotoService';
import { compressRepairPhotoFile } from '../utils/imageCompressor';

interface ActorContext {
  uid: string;
  displayName: string;
  role: UserRole;
}

interface DevicePhotoManagerProps {
  deviceId: string | null;
  isAvailable: boolean;
  actor: ActorContext | null;
  pendingDataUrls: string[];
  onPendingChange: (next: string[]) => void;
  onNotifyError: (message: string) => void;
}

export function DevicePhotoManager({
  deviceId,
  isAvailable,
  actor,
  pendingDataUrls,
  onPendingChange,
  onNotifyError,
}: DevicePhotoManagerProps) {
  const [savedPhotos, setSavedPhotos] = useState<DevicePhoto[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!deviceId) {
      setSavedPhotos([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchStaffDevicePhotos(deviceId)
      .then((list) => {
        if (!cancelled) setSavedPhotos(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [deviceId]);

  const maxCount = SCHEMA_LIMITS.DEVICE_PHOTO_MAX_COUNT;
  const currentCount = deviceId ? savedPhotos.length : pendingDataUrls.length;
  const remainingSlots = Math.max(0, maxCount - currentCount);

  const handleFilesSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0 || remainingSlots <= 0) return;

    const picked = files.slice(0, remainingSlots);
    setUploading(true);
    try {
      const nextPending = [...pendingDataUrls];
      let nextOrder = savedPhotos.reduce((max, p) => Math.max(max, p.sortOrder + 1), 0);

      for (const file of picked) {
        const compressed = await compressRepairPhotoFile(file);
        if (deviceId && actor) {
          const saved = await addDevicePhoto(
            deviceId,
            isAvailable,
            compressed.dataUrl,
            nextOrder,
            actor
          );
          nextOrder += 1;
          setSavedPhotos((prev) => [...prev, saved]);
        } else {
          nextPending.push(compressed.dataUrl);
        }
      }

      if (!deviceId) {
        onPendingChange(nextPending.slice(0, maxCount));
      }
    } catch (err) {
      onNotifyError(
        err instanceof Error ? err.message : 'Não foi possível adicionar a foto do aparelho.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteSaved = async (photo: DevicePhoto) => {
    if (!deviceId || deletingId) return;
    setDeletingId(photo.id);
    try {
      const remaining = savedPhotos.filter((p) => p.id !== photo.id);
      await deleteDevicePhoto(deviceId, photo.id, remaining.length, isAvailable);
      setSavedPhotos(remaining);
    } catch {
      onNotifyError('Não foi possível remover a foto.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeletePending = (index: number) => {
    onPendingChange(pendingDataUrls.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2.5 pt-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Camera className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          <span className="text-xs font-medium text-zinc-300">
            Fotos reais na vitrine (opcional · {currentCount}/{maxCount})
          </span>
        </div>
        {remainingSlots > 0 && (
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[34px] px-3 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-xs font-medium text-[#E5C158] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImagePlus className="w-3.5 h-3.5" />
            )}
            <span>{uploading ? 'Enviando...' : 'Adicionar foto'}</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      {loading ? (
        <div className="h-20 rounded-xl bg-[#09090B] border border-[#26262E] flex items-center justify-center text-xs text-zinc-500">
          <Loader2 className="w-4 h-4 animate-spin mr-2" />
          Carregando fotos...
        </div>
      ) : deviceId ? (
        savedPhotos.length > 0 ? (
          <div className="grid grid-cols-4 gap-2">
            {savedPhotos.map((photo, idx) => (
              <div
                key={photo.id}
                className="relative aspect-square rounded-xl overflow-hidden bg-[#09090B] border border-[#26262E] group"
              >
                <img
                  src={photo.dataUrl}
                  alt={`Foto real ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                {idx === 0 && (
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-medium text-[#E5C158]">
                    Capa
                  </span>
                )}
                <button
                  type="button"
                  disabled={deletingId === photo.id}
                  onClick={() => handleDeleteSaved(photo)}
                  aria-label="Remover foto"
                  className="absolute top-1 right-1 w-6 h-6 rounded-md bg-black/75 hover:bg-red-600 text-white flex items-center justify-center transition-colors disabled:opacity-60"
                >
                  {deletingId === photo.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Trash2 className="w-3 h-3" />
                  )}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Ideal para seminovos e Android. Sem foto enviada, a vitrine exibe a imagem oficial do modelo (quando Apple).
          </p>
        )
      ) : pendingDataUrls.length > 0 ? (
        <div className="grid grid-cols-4 gap-2">
          {pendingDataUrls.map((url, idx) => (
            <div
              key={`${idx}-${url.slice(-12)}`}
              className="relative aspect-square rounded-xl overflow-hidden bg-[#09090B] border border-[#26262E]"
            >
              <img
                src={url}
                alt={`Nova foto ${idx + 1}`}
                className="w-full h-full object-cover"
              />
              {idx === 0 && (
                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-medium text-[#E5C158]">
                  Capa
                </span>
              )}
              <button
                type="button"
                onClick={() => handleDeletePending(idx)}
                aria-label="Remover foto"
                className="absolute top-1 right-1 w-6 h-6 rounded-md bg-black/75 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-zinc-500 leading-relaxed">
          Ideal para seminovos e Android. As fotos são comprimidas automaticamente antes de publicar na vitrine.
        </p>
      )}
    </div>
  );
}
