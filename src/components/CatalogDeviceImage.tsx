import { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { resolveAppleDeviceImage } from '../utils/appleImages';
import { isAppleModel } from '../utils/formatters';

interface CatalogDeviceImageProps {
  model: string;
  color?: string;
  overrideUrl?: string | null;
  variant?: 'card' | 'modal';
  className?: string;
}

export function CatalogDeviceImage({
  model,
  color,
  overrideUrl,
  variant = 'card',
  className = '',
}: CatalogDeviceImageProps) {
  const isApple = isAppleModel(model);
  const resolved = !overrideUrl && isApple ? resolveAppleDeviceImage(model, color) : null;
  const [srcStage, setSrcStage] = useState<'primary' | 'fallback' | 'error'>('primary');
  const [loadedUrl, setLoadedUrl] = useState<string>('');
  const imgRef = useRef<HTMLImageElement | null>(null);

  const primaryUrl = resolved?.primaryUrl || '';
  const fallbackUrl = resolved?.fallbackUrl || '';

  useEffect(() => {
    setSrcStage('primary');
  }, [primaryUrl, overrideUrl]);

  const activeUrl = overrideUrl
    ? overrideUrl
    : srcStage === 'primary'
      ? primaryUrl
      : srcStage === 'fallback'
        ? fallbackUrl
        : '';

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !activeUrl) return;
    if (img.complete) {
      if (img.naturalWidth === 0) {
        if (!overrideUrl && srcStage === 'primary' && fallbackUrl) {
          setSrcStage('fallback');
        } else if (!overrideUrl) {
          setSrcStage('error');
        }
      } else {
        setLoadedUrl(activeUrl);
      }
    }
  }, [activeUrl, srcStage, fallbackUrl, overrideUrl]);

  if (overrideUrl) {
    const isLoaded = loadedUrl === overrideUrl;
    return (
      <div
        className={`w-full h-full relative bg-[#0B0B0E] flex items-center justify-center overflow-hidden ${className}`}
      >
        <img
          ref={imgRef}
          key={overrideUrl}
          src={overrideUrl}
          alt={`Foto real de ${model}${color ? ` na cor ${color}` : ''}`}
          loading={variant === 'card' ? 'lazy' : 'eager'}
          decoding="async"
          onLoad={() => setLoadedUrl(overrideUrl)}
          className={`w-full h-full object-cover select-none transition-all duration-300 ${
            variant === 'card' ? 'group-hover:scale-[1.03]' : ''
          } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
        />
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[10px] font-medium text-[#F3D576] pointer-events-none">
          Foto real
        </span>
      </div>
    );
  }

  if (!resolved || !activeUrl || srcStage === 'error') {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#18181D] to-[#0B0B0E] text-zinc-500 p-6 text-center ${className}`}
      >
        <Smartphone
          className={`${variant === 'modal' ? 'w-11 h-11' : 'w-9 h-9'} text-[#D4AF37]/75`}
        />
        <span className="text-xs font-medium text-zinc-300 line-clamp-2">{model}</span>
      </div>
    );
  }

  const isLoaded = loadedUrl === activeUrl;
  const paddingClass = variant === 'modal' ? 'p-6 sm:p-7' : 'p-5 sm:p-6';

  return (
    <div
      className={`w-full h-full relative flex items-center justify-center overflow-hidden ${paddingClass} bg-[radial-gradient(circle_at_50%_38%,#F6F6F8_0%,#DFDFE6_100%)] shadow-[inset_0_-20px_30px_rgba(0,0,0,0.12)] ${className}`}
    >
      <img
        ref={imgRef}
        key={activeUrl}
        src={activeUrl}
        alt={`${model}${color ? ` na cor ${color}` : ''}`}
        referrerPolicy="no-referrer"
        loading={variant === 'card' ? 'lazy' : 'eager'}
        decoding="async"
        onLoad={() => setLoadedUrl(activeUrl)}
        onError={() => {
          if (srcStage === 'primary' && fallbackUrl) {
            setSrcStage('fallback');
          } else {
            setSrcStage('error');
          }
        }}
        className={`w-full h-full object-contain mix-blend-multiply drop-shadow-[0_12px_20px_rgba(0,0,0,0.18)] select-none transition-all duration-300 ${
          variant === 'card' ? 'group-hover:scale-[1.05]' : ''
        } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
      />
      {!isLoaded && (
        <div
          className="absolute inset-0 bg-[#E6E6EB] animate-pulse pointer-events-none"
          aria-hidden="true"
        />
      )}
    </div>
  );
}
