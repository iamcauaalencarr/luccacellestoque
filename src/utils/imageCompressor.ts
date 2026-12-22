export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  approxBytes: number;
  mimeType: 'image/webp' | 'image/jpeg';
}

export const REPAIR_PHOTO_MAX_DATA_URL_LENGTH = 200000;
export const REPAIR_PHOTO_MAX_PER_ORDER = 6;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler esta imagem.'));
    };
    img.src = objectUrl;
  });
}

function detectWebpSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    return canvas.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

function encodeScaled(
  source: HTMLImageElement | HTMLVideoElement,
  naturalW: number,
  naturalH: number,
  maxSide: number,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number
): { dataUrl: string; width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH));
  const width = Math.max(1, Math.round(naturalW * scale));
  const height = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível processar a imagem neste navegador.');
  }

  ctx.fillStyle = '#09090B';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);

  return {
    dataUrl: canvas.toDataURL(mimeType, quality),
    width,
    height,
  };
}

function compressSource(
  source: HTMLImageElement | HTMLVideoElement,
  naturalW: number,
  naturalH: number
): CompressedImageResult {
  if (naturalW <= 0 || naturalH <= 0) {
    throw new Error('Dimensões de imagem inválidas.');
  }

  const preferredMime: 'image/webp' | 'image/jpeg' = detectWebpSupport()
    ? 'image/webp'
    : 'image/jpeg';

  const attempts: Array<{ maxSide: number; quality: number; mime: 'image/webp' | 'image/jpeg' }> = [
    { maxSide: 960, quality: 0.72, mime: preferredMime },
    { maxSide: 960, quality: 0.58, mime: preferredMime },
    { maxSide: 800, quality: 0.62, mime: preferredMime },
    { maxSide: 720, quality: 0.5, mime: preferredMime },
    { maxSide: 640, quality: 0.45, mime: 'image/jpeg' },
    { maxSide: 540, quality: 0.4, mime: 'image/jpeg' },
  ];

  for (const step of attempts) {
    const { dataUrl, width, height } = encodeScaled(
      source,
      naturalW,
      naturalH,
      step.maxSide,
      step.mime,
      step.quality
    );
    if (
      dataUrl.length <= REPAIR_PHOTO_MAX_DATA_URL_LENGTH &&
      /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)
    ) {
      return {
        dataUrl,
        width,
        height,
        approxBytes: Math.round((dataUrl.length * 3) / 4),
        mimeType: step.mime,
      };
    }
  }

  throw new Error('A foto ficou grande demais mesmo após compressão. Tente outra imagem.');
}

export async function compressRepairPhotoFile(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione apenas arquivos de imagem (JPG, PNG, WebP ou HEIC).');
  }
  const img = await loadImageFromFile(file);
  return compressSource(img, img.naturalWidth, img.naturalHeight);
}

export function captureCompressedPhotoFromVideo(
  video: HTMLVideoElement
): CompressedImageResult {
  return compressSource(video, video.videoWidth, video.videoHeight);
}

export function formatApproxFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}
