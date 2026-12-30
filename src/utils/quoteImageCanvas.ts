import type {
  CardFeeCalculationMode,
  DeviceCondition,
  InstallmentRates,
  StoreSettings,
} from '../types';
import { resolveAppleDeviceImage } from './appleImages';
import {
  calculateInstallment,
  formatDeviceModelName,
  formatStorage,
  formatTitleName,
  getCardBrandRates,
  isAppleModel,
} from './formatters';

export type QuoteMode = 'single' | 'multi';
export type QuoteThemeId = 'royal_blue' | 'lucca_gold' | 'emerald' | 'graphite';
export type PhoneVisualStyle = 'illustration' | 'photo' | 'none';
export type ValidityHours = 0 | 2 | 6 | 12 | 24 | 48;

export interface QuoteTheme {
  id: QuoteThemeId;
  label: string;
  swatch: string;
  bgTop: string;
  bgBottom: string;
  headerText: string;
  headerMuted: string;
  cardBg: string;
  cardText: string;
  cardMuted: string;
  accent: string;
  accentSoft: string;
  accentSoftText: string;
  dividerColor: string;
  footerBg: string;
  footerText: string;
  footerMuted: string;
  phoneBezelOuter: string;
  phoneBezelInner: string;
  phoneWaveTop: string;
  phoneWaveMid: string;
  phoneWaveBottom: string;
  phoneWaveLight: string;
}

export const QUOTE_THEMES: Record<QuoteThemeId, QuoteTheme> = {
  royal_blue: {
    id: 'royal_blue',
    label: 'Azul Royal',
    swatch: '#1045D6',
    bgTop: '#114AE0',
    bgBottom: '#0C3CC0',
    headerText: '#FFFFFF',
    headerMuted: 'rgba(255, 255, 255, 0.82)',
    cardBg: '#FFFFFF',
    cardText: '#0A1022',
    cardMuted: '#64748B',
    accent: '#1045D6',
    accentSoft: '#ECF1FF',
    accentSoftText: '#1045D6',
    dividerColor: '#CBD5E1',
    footerBg: '#091024',
    footerText: '#FFFFFF',
    footerMuted: 'rgba(255, 255, 255, 0.72)',
    phoneBezelOuter: '#B8C2D6',
    phoneBezelInner: '#090D18',
    phoneWaveTop: '#071B57',
    phoneWaveMid: '#2458E6',
    phoneWaveBottom: '#4E8EFF',
    phoneWaveLight: '#8CB8FF',
  },
  lucca_gold: {
    id: 'lucca_gold',
    label: 'Preto & Ouro',
    swatch: '#D4AF37',
    bgTop: '#17161B',
    bgBottom: '#0B0B0E',
    headerText: '#FFFFFF',
    headerMuted: 'rgba(244, 244, 245, 0.74)',
    cardBg: '#FFFFFF',
    cardText: '#111115',
    cardMuted: '#6B7280',
    accent: '#A87E0F',
    accentSoft: '#FAF5E4',
    accentSoftText: '#8C6708',
    dividerColor: '#D6D3C9',
    footerBg: '#121216',
    footerText: '#FFFFFF',
    footerMuted: 'rgba(255, 255, 255, 0.72)',
    phoneBezelOuter: '#C8B070',
    phoneBezelInner: '#0B0B0E',
    phoneWaveTop: '#1D180E',
    phoneWaveMid: '#8C6C1F',
    phoneWaveBottom: '#C99F32',
    phoneWaveLight: '#EED27B',
  },
  emerald: {
    id: 'emerald',
    label: 'Esmeralda',
    swatch: '#047857',
    bgTop: '#05815C',
    bgBottom: '#046247',
    headerText: '#FFFFFF',
    headerMuted: 'rgba(255, 255, 255, 0.82)',
    cardBg: '#FFFFFF',
    cardText: '#081C15',
    cardMuted: '#5C6F68',
    accent: '#047857',
    accentSoft: '#EAF7F2',
    accentSoftText: '#046C4E',
    dividerColor: '#C4D9D0',
    footerBg: '#062019',
    footerText: '#FFFFFF',
    footerMuted: 'rgba(255, 255, 255, 0.72)',
    phoneBezelOuter: '#A7C4BA',
    phoneBezelInner: '#061A14',
    phoneWaveTop: '#063326',
    phoneWaveMid: '#0D7D5B',
    phoneWaveBottom: '#29B288',
    phoneWaveLight: '#7ADDC0',
  },
  graphite: {
    id: 'graphite',
    label: 'Grafite',
    swatch: '#1F2937',
    bgTop: '#242936',
    bgBottom: '#13161E',
    headerText: '#FFFFFF',
    headerMuted: 'rgba(255, 255, 255, 0.78)',
    cardBg: '#FFFFFF',
    cardText: '#0F172A',
    cardMuted: '#64748B',
    accent: '#1E293B',
    accentSoft: '#F1F5F9',
    accentSoftText: '#1E293B',
    dividerColor: '#CBD5E1',
    footerBg: '#0F172A',
    footerText: '#FFFFFF',
    footerMuted: 'rgba(255, 255, 255, 0.72)',
    phoneBezelOuter: '#9CA3AF',
    phoneBezelInner: '#0B0F19',
    phoneWaveTop: '#0F172A',
    phoneWaveMid: '#334155',
    phoneWaveBottom: '#64748B',
    phoneWaveLight: '#94A3B8',
  },
};

export interface QuoteSingleData {
  model: string;
  storageGb: number;
  condition: DeviceCondition;
  batteryHealth?: number;
  color?: string;
  price: number;
  withTradeIn: boolean;
  tradeInModel: string;
  tradeInStorageGb: number;
  tradeInValue: number;
  downPayment: number;
  cardBrand: 'visa' | 'elo';
  applyCardFee: boolean;
  installmentCounts: number[];
  phoneVisual: PhoneVisualStyle;
}

export interface QuoteMultiOption {
  id: string;
  deviceId?: string;
  model: string;
  storageGb: number;
  subtitle: string;
  price: number;
  color?: string;
}

export interface QuoteMultiData {
  options: QuoteMultiOption[];
  installmentCount: number; // 0 = hide installment column
  cardBrand: 'visa' | 'elo';
  applyCardFee: boolean;
  customHeadline?: string;
}

export interface QuoteCommonConfig {
  storeName: string;
  storeSubtitle: string;
  customerName: string;
  footerCta: string;
  validityHours: ValidityHours;
  validityLabelOverride?: string;
  themeId: QuoteThemeId;
  installmentRates: InstallmentRates;
  cardFeeCalculationMode: CardFeeCalculationMode;
}

export interface QuoteInitialPayload {
  mode?: QuoteMode;
  single?: Partial<QuoteSingleData>;
  multiOptions?: QuoteMultiOption[];
  customerName?: string;
}

// Inline Lucca Cell logo SVG so canvas export NEVER taints (no external fetch)
const LUCCA_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1160" width="240" height="278" fill="none">
  <defs>
    <linearGradient id="lcGold" x1="200" y1="900" x2="880" y2="120" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#E59A00"/>
      <stop offset="28%" stop-color="#F7BA2A"/>
      <stop offset="52%" stop-color="#FFE680"/>
      <stop offset="76%" stop-color="#E69600"/>
      <stop offset="100%" stop-color="#C86D00"/>
    </linearGradient>
    <linearGradient id="lcSilver" x1="40" y1="1080" x2="780" y2="520" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#7D8087"/>
      <stop offset="35%" stop-color="#A6A9B0"/>
      <stop offset="68%" stop-color="#C5C8CE"/>
      <stop offset="100%" stop-color="#8F9299"/>
    </linearGradient>
  </defs>
  <path fill="url(#lcGold)" d="M214 402 C256 362 316 340 384 334 C394 218 486 108 712 40 C754 146 710 276 588 352 C666 340 760 342 830 378 C886 406 928 450 952 486 C958 495 955 506 946 512 C886 550 830 572 800 598 C772 622 768 654 786 692 C806 734 868 784 948 824 C956 828 959 838 954 846 L864 1004 C859 1012 848 1014 840 1008 L786 966 C779 960 777 950 781 942 L836 854 C762 812 708 764 686 706 C666 654 676 594 720 546 C748 516 786 492 832 474 C764 438 666 432 560 448 C508 456 462 466 420 462 L512 554 C554 540 606 544 644 574 C664 590 676 610 680 630 C681 638 674 644 666 642 L606 626 C590 622 574 634 574 652 C574 668 584 680 600 684 L658 692 C666 693 671 702 666 710 C650 738 622 758 588 764 C544 772 496 754 468 716 C450 692 442 662 444 632 L214 402 Z"/>
  <path fill="url(#lcSilver)" d="M174 424 L224 474 C156 548 122 642 126 742 C132 886 218 1012 346 1054 C396 1070 448 1068 502 1052 C542 1040 584 1038 626 1046 L544 964 C534 954 532 938 540 924 L362 746 C332 762 296 752 278 724 L262 698 C258 692 260 684 266 680 L292 664 C298 660 306 662 312 666 L342 694 C362 712 380 712 396 704 L574 882 C588 874 606 876 618 888 L800 1070 C818 1088 814 1118 790 1128 C726 1156 648 1146 584 1122 C546 1108 506 1106 466 1118 C406 1136 346 1148 288 1132 C164 1098 76 986 46 846 C18 712 48 566 146 454 L174 424 Z"/>
</svg>`;

const DISPLAY_FONT = "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
const BODY_FONT = "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

/** Formats BRL like the competitor cards: drops `,00` for clean punchy prices (`R$ 2.399`), keeps cents when needed (`R$ 168,54`). */
export function formatQuoteBRL(value: number, forceCents = false): string {
  const safe = Number.isFinite(value) ? value : 0;
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;
  const digits = forceCents || !isWhole ? 2 : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
    .format(safe)
    .replace(/\u00A0/g, ' ');
}

export function formatStorageCompact(gb: number): string {
  if (gb >= 1024 && gb % 1024 === 0) return `${gb / 1024}TB`;
  return `${gb}GB`;
}

export function formatValidityDeadline(hours: ValidityHours): string {
  if (!hours) return '';
  const target = new Date(Date.now() + hours * 60 * 60 * 1000);
  const dd = String(target.getDate()).padStart(2, '0');
  const mm = String(target.getMonth() + 1).padStart(2, '0');
  const hh = String(target.getHours()).padStart(2, '0');
  const min = String(target.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}, ${hh}:${min}`;
}

export function getDefaultStoreSubtitle(settings: StoreSettings): string {
  if (settings.storeAddress?.trim()) return settings.storeAddress.trim();
  if (settings.storeTagline?.trim()) return settings.storeTagline.trim();
  if (settings.storePhone?.trim()) return settings.storePhone.trim();
  return 'Aparelhos Lacrados e Seminovos';
}

function getCustomerFirstName(fullName: string): string {
  const clean = fullName.trim().split(/\s+/).filter(Boolean)[0] || '';
  return clean ? formatTitleName(clean) : '';
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const rawLines = text.split('\n');
  const out: string[] = [];

  for (const raw of rawLines) {
    const words = raw.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) out.push(current);
        current = word;
        if (out.length >= maxLines) break;
      }
    }
    if (current && out.length < maxLines) {
      out.push(current);
    }
    if (out.length >= maxLines) break;
  }

  return out;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number | string,
  family: string,
  startSize: number,
  minSize: number,
  maxWidth: number
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
    size -= 2;
  }
  return minSize;
}

let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;

function loadBrandLogoImage(): Promise<HTMLImageElement | null> {
  if (!cachedLogoPromise) {
    cachedLogoPromise = new Promise((resolve) => {
      try {
        const img = new Image();
        const encoded = encodeURIComponent(LUCCA_LOGO_SVG);
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = `data:image/svg+xml;charset=utf-8,${encoded}`;
      } catch {
        resolve(null);
      }
    });
  }
  return cachedLogoPromise;
}

const photoCache = new Map<string, HTMLImageElement | null>();

function loadCorsImageWithTimeout(url: string, timeoutMs = 4500): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img.naturalWidth > 0 ? img : null);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

async function loadDevicePhoto(model: string, color?: string): Promise<HTMLImageElement | null> {
  if (!isAppleModel(model)) return null;
  const resolved = resolveAppleDeviceImage(model, color);
  if (!resolved) return null;

  const cacheKey = resolved.primaryUrl;
  if (photoCache.has(cacheKey)) {
    return photoCache.get(cacheKey) || null;
  }

  let img = await loadCorsImageWithTimeout(resolved.primaryUrl);
  if (!img && resolved.fallbackUrl) {
    img = await loadCorsImageWithTimeout(resolved.fallbackUrl);
  }
  photoCache.set(cacheKey, img);
  return img;
}

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, theme: QuoteTheme) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle top radial glow to give crisp depth without clutter
  const glow = ctx.createRadialGradient(w * 0.78, h * 0.14, 20, w * 0.78, h * 0.14, w * 0.65);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.10)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawStoreHeader(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  x: number,
  y: number,
  storeName: string,
  storeSubtitle: string,
  theme: QuoteTheme,
  maxWidth: number
) {
  const circleRadius = 56;
  const cx = x + circleRadius;
  const cy = y + circleRadius;

  // Soft shadow behind white emblem circle
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, circleRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  if (logoImg) {
    const aspect = logoImg.width && logoImg.height ? logoImg.width / logoImg.height : 0.86;
    const drawH = 74;
    const drawW = drawH * aspect;
    ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    ctx.font = `800 36px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((storeName.trim().slice(0, 2) || 'LC').toUpperCase(), cx, cy + 2);
  }

  const textX = x + circleRadius * 2 + 28;
  const textMaxW = Math.max(200, maxWidth - (circleRadius * 2 + 28));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const cleanStore = formatTitleName(storeName || 'Lucca Cell');
  const titleSize = fitFontSize(ctx, cleanStore, 800, DISPLAY_FONT, 38, 26, textMaxW);
  ctx.font = `800 ${titleSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  ctx.fillText(cleanStore, textX, y + 48, textMaxW);

  const sub = storeSubtitle.trim();
  if (sub) {
    ctx.font = `500 25px ${BODY_FONT}`;
    ctx.fillStyle = theme.headerMuted;
    ctx.fillText(sub, textX, y + 86, textMaxW);
  }
}

/** Draws the tilted sleek modern iPhone illustration just like screenshot 1. */
function drawTiltedPhoneIllustration(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  phoneW: number,
  phoneH: number,
  theme: QuoteTheme
) {
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((7.5 * Math.PI) / 180);

  const x = -phoneW / 2;
  const y = -phoneH / 2;

  // Ambient shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetX = -10;
  ctx.shadowOffsetY = 26;
  drawRoundRect(ctx, x, y, phoneW, phoneH, phoneW * 0.175);
  ctx.fillStyle = theme.phoneBezelOuter;
  ctx.fill();
  ctx.restore();

  // Outer metallic titanium frame
  const frameGrad = ctx.createLinearGradient(x, y, x + phoneW, y + phoneH);
  frameGrad.addColorStop(0, '#E2E8F0');
  frameGrad.addColorStop(0.25, theme.phoneBezelOuter);
  frameGrad.addColorStop(0.75, '#64748B');
  frameGrad.addColorStop(1, '#CBD5E1');
  drawRoundRect(ctx, x, y, phoneW, phoneH, phoneW * 0.175);
  ctx.fillStyle = frameGrad;
  ctx.fill();

  // Side buttons (subtle relief)
  ctx.fillStyle = theme.phoneBezelOuter;
  drawRoundRect(ctx, x - 4, y + phoneH * 0.19, 5, phoneH * 0.055, 2);
  ctx.fill();
  drawRoundRect(ctx, x - 4, y + phoneH * 0.27, 5, phoneH * 0.085, 2);
  ctx.fill();
  drawRoundRect(ctx, x + phoneW - 1, y + phoneH * 0.25, 5, phoneH * 0.11, 2);
  ctx.fill();

  // Inner black screen bezel
  const bezel = phoneW * 0.036;
  drawRoundRect(ctx, x + bezel, y + bezel, phoneW - bezel * 2, phoneH - bezel * 2, phoneW * 0.145);
  ctx.fillStyle = theme.phoneBezelInner;
  ctx.fill();

  // Screen content clipped
  const sx = x + bezel * 1.9;
  const sy = y + bezel * 1.9;
  const sw = phoneW - bezel * 3.8;
  const sh = phoneH - bezel * 3.8;
  const sr = phoneW * 0.12;

  ctx.save();
  drawRoundRect(ctx, sx, sy, sw, sh, sr);
  ctx.clip();

  // Deep wallpaper base
  const wpGrad = ctx.createLinearGradient(sx, sy, sx + sw * 0.4, sy + sh);
  wpGrad.addColorStop(0, theme.phoneWaveTop);
  wpGrad.addColorStop(0.55, theme.phoneWaveMid);
  wpGrad.addColorStop(1, theme.phoneWaveBottom);
  ctx.fillStyle = wpGrad;
  ctx.fillRect(sx, sy, sw, sh);

  // Sculptural flowing Apple-style waves
  ctx.beginPath();
  ctx.moveTo(sx - 20, sy + sh * 0.48);
  ctx.bezierCurveTo(
    sx + sw * 0.28,
    sy + sh * 0.30,
    sx + sw * 0.65,
    sy + sh * 0.42,
    sx + sw + 20,
    sy + sh * 0.16
  );
  ctx.lineTo(sx + sw + 20, sy + sh + 20);
  ctx.lineTo(sx - 20, sy + sh + 20);
  ctx.closePath();
  const wave1 = ctx.createLinearGradient(sx, sy + sh * 0.3, sx + sw, sy + sh * 0.7);
  wave1.addColorStop(0, 'rgba(255,255,255,0.22)');
  wave1.addColorStop(0.5, theme.phoneWaveBottom);
  wave1.addColorStop(1, theme.phoneWaveMid);
  ctx.fillStyle = wave1;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(sx - 20, sy + sh * 0.68);
  ctx.bezierCurveTo(
    sx + sw * 0.25,
    sy + sh * 0.44,
    sx + sw * 0.70,
    sy + sh * 0.56,
    sx + sw + 20,
    sy + sh * 0.36
  );
  ctx.lineTo(sx + sw + 20, sy + sh + 20);
  ctx.lineTo(sx - 20, sy + sh + 20);
  ctx.closePath();
  const wave2 = ctx.createLinearGradient(sx, sy + sh * 0.45, sx + sw, sy + sh);
  wave2.addColorStop(0, theme.phoneWaveLight);
  wave2.addColorStop(0.45, theme.phoneWaveBottom);
  wave2.addColorStop(1, theme.phoneWaveTop);
  ctx.globalAlpha = 0.68;
  ctx.fillStyle = wave2;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(sx - 20, sy + sh * 0.88);
  ctx.bezierCurveTo(
    sx + sw * 0.35,
    sy + sh * 0.66,
    sx + sw * 0.70,
    sy + sh * 0.72,
    sx + sw + 20,
    sy + sh * 0.54
  );
  ctx.lineTo(sx + sw + 20, sy + sh + 20);
  ctx.lineTo(sx - 20, sy + sh + 20);
  ctx.closePath();
  const wave3 = ctx.createLinearGradient(sx, sy + sh * 0.65, sx + sw, sy + sh);
  wave3.addColorStop(0, 'rgba(255,255,255,0.42)');
  wave3.addColorStop(0.55, theme.phoneWaveLight);
  wave3.addColorStop(1, theme.phoneWaveMid);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = wave3;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Dynamic Island
  const diW = sw * 0.30;
  const diH = sh * 0.043;
  drawRoundRect(ctx, sx + (sw - diW) / 2, sy + sh * 0.03, diW, diH, diH / 2);
  ctx.fillStyle = '#05070B';
  ctx.fill();

  // Status bar icons (minimal white time bar + signal + battery)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  drawRoundRect(ctx, sx + sw * 0.11, sy + sh * 0.046, sw * 0.12, sh * 0.011, 4);
  ctx.fill();

  // Signal bars
  for (let i = 0; i < 3; i++) {
    const bh = sh * (0.008 + i * 0.004);
    ctx.fillRect(
      sx + sw * 0.71 + i * (sw * 0.025),
      sy + sh * 0.056 - bh,
      sw * 0.016,
      bh
    );
  }
  // Battery icon
  drawRoundRect(ctx, sx + sw * 0.80, sy + sh * 0.041, sw * 0.095, sh * 0.017, 4);
  ctx.fill();

  // Bottom home indicator bar
  drawRoundRect(ctx, sx + sw * 0.32, sy + sh * 0.96, sw * 0.36, sh * 0.01, 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.fill();

  // Diagonal subtle screen glass sheen
  const sheen = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh * 0.6);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(sx, sy, sw, sh);

  ctx.restore();
  ctx.restore();
}

/** Draws a real Apple product photo cleanly inside a tilted studio card. */
function drawRealProductPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  centerX: number,
  centerY: number,
  boxW: number,
  boxH: number
) {
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate((4 * Math.PI) / 180);

  const x = -boxW / 2;
  const y = -boxH / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.26)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 22;
  drawRoundRect(ctx, x, y, boxW, boxH, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  const pad = 20;
  const availW = boxW - pad * 2;
  const availH = boxH - pad * 2;
  const ratio = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
  const drawW = img.naturalWidth * ratio;
  const drawH = img.naturalHeight * ratio;

  ctx.save();
  drawRoundRect(ctx, x + 4, y + 4, boxW - 8, boxH - 8, 32);
  ctx.clip();
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  ctx.restore();
}

function drawPerforatedDivider(
  ctx: CanvasRenderingContext2D,
  cardX: number,
  cardW: number,
  y: number,
  theme: QuoteTheme
) {
  const notchR = 23;

  // Left semicircular cutout matching the background gradient
  ctx.save();
  ctx.beginPath();
  ctx.arc(cardX, y, notchR, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fillStyle = theme.bgBottom;
  ctx.fill();

  // Right semicircular cutout matching the background gradient
  ctx.beginPath();
  ctx.arc(cardX + cardW, y, notchR, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();
  ctx.fillStyle = theme.bgBottom;
  ctx.fill();

  // Crisp dashed perforation line between notches
  ctx.beginPath();
  ctx.setLineDash([12, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = theme.dividerColor;
  ctx.moveTo(cardX + notchR + 18, y);
  ctx.lineTo(cardX + cardW - notchR - 18, y);
  ctx.stroke();
  ctx.restore();
}

function drawTradeInSwapIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  bg: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Right arrow (top)
  const w = radius * 0.44;
  const dy = radius * 0.2;
  ctx.beginPath();
  ctx.moveTo(cx - w, cy - dy);
  ctx.lineTo(cx + w, cy - dy);
  ctx.moveTo(cx + w * 0.42, cy - dy - radius * 0.2);
  ctx.lineTo(cx + w, cy - dy);
  ctx.lineTo(cx + w * 0.42, cy - dy + radius * 0.2);
  ctx.stroke();

  // Left arrow (bottom)
  ctx.beginPath();
  ctx.moveTo(cx + w, cy + dy);
  ctx.lineTo(cx - w, cy + dy);
  ctx.moveTo(cx - w * 0.42, cy + dy - radius * 0.2);
  ctx.lineTo(cx - w, cy + dy);
  ctx.lineTo(cx - w * 0.42, cy + dy + radius * 0.2);
  ctx.stroke();

  ctx.restore();
}

function drawFooterBanner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cta: string,
  validityText: string,
  theme: QuoteTheme
) {
  drawRoundRect(ctx, x, y, w, h, 28);
  ctx.fillStyle = theme.footerBg;
  ctx.fill();

  const padX = 36;
  ctx.textBaseline = 'middle';

  if (validityText) {
    ctx.textAlign = 'right';
    ctx.font = `500 22px ${BODY_FONT}`;
    ctx.fillStyle = theme.footerMuted;
    ctx.fillText('Válido até', x + w - padX, y + h / 2 - 16);

    ctx.font = `700 25px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.footerText;
    ctx.fillText(validityText, x + w - padX, y + h / 2 + 18);

    const ctaMaxW = w - padX * 2 - 220;
    ctx.textAlign = 'left';
    const ctaText = cta.trim() || 'Qualquer dúvida, me chama!';
    const ctaSize = fitFontSize(ctx, ctaText, 700, DISPLAY_FONT, 30, 22, ctaMaxW);
    ctx.font = `700 ${ctaSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.footerText;
    ctx.fillText(ctaText, x + padX, y + h / 2 + 1, ctaMaxW);
  } else {
    ctx.textAlign = 'center';
    const ctaText = cta.trim() || 'Qualquer dúvida, me chama!';
    const ctaSize = fitFontSize(ctx, ctaText, 700, DISPLAY_FONT, 31, 22, w - padX * 2);
    ctx.font = `700 ${ctaSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.footerText;
    ctx.fillText(ctaText, x + w / 2, y + h / 2 + 1, w - padX * 2);
  }
}

export async function ensureQuoteFontsReady(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    } catch {
      // Ignore font loading failures
    }
  }
}

export async function renderSingleQuoteCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteSingleData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;

  const hasTradeIn = data.withTradeIn && data.tradeInValue > 0;
  const effectiveTradeIn = hasTradeIn ? Math.min(data.price, data.tradeInValue) : 0;
  const afterTradeIn = Math.max(0, Math.round((data.price - effectiveTradeIn) * 100) / 100);
  const effectiveDownPayment = Math.min(afterTradeIn, Math.max(0, data.downPayment));
  const financedBalance = Math.max(
    0,
    Math.round((afterTradeIn - effectiveDownPayment) * 100) / 100
  );

  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);
  const sortedCounts =
    financedBalance > 0
      ? [...data.installmentCounts]
          .filter((n) => n >= 1 && n <= 12)
          .sort((a, b) => b - a)
          .slice(0, 4)
      : [];

  const installmentRows = sortedCounts.map((count) =>
    calculateInstallment(
      financedBalance,
      count,
      rates,
      data.applyCardFee,
      common.cardFeeCalculationMode
    )
  );

  // Measure dynamic card height so layout stays balanced whether trade-in/down payment/installments are on or off
  const topHeaderH = 606;
  const cardMarginX = 54;
  const cardW = W - cardMarginX * 2;
  const innerPadX = 52;
  const innerW = cardW - innerPadX * 2;

  let cardTopBlockH = 44 + 48; // top pad + main device row
  if (hasTradeIn) cardTopBlockH += 24 + 132;
  if (effectiveDownPayment > 0) cardTopBlockH += 20 + 62;
  cardTopBlockH += 44; // space before perforation

  let cardBottomBlockH = 54 + 40 + 138; // label + big price
  if (installmentRows.length > 0) {
    cardBottomBlockH += 26;
    cardBottomBlockH += installmentRows.length === 1 ? 66 : 66 + (installmentRows.length - 1) * 62;
  }
  const footerH = 112;
  cardBottomBlockH += 42 + footerH + 46;

  const cardH = cardTopBlockH + cardBottomBlockH;
  const H = topHeaderH + cardH + 64;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Load images in parallel
  const [logoImg, productPhoto] = await Promise.all([
    loadBrandLogoImage(),
    data.phoneVisual === 'photo' ? loadDevicePhoto(data.model, data.color) : Promise.resolve(null),
  ]);

  // 1. Background
  drawBackground(ctx, W, H, theme);

  // 2. Store brand lockup
  drawStoreHeader(
    ctx,
    logoImg,
    cardMarginX,
    70,
    common.storeName,
    common.storeSubtitle,
    theme,
    data.phoneVisual === 'none' ? cardW : 540
  );

  // 3. Greeting + Hero device title
  const firstName = getCustomerFirstName(common.customerName);
  const greetingText = firstName
    ? `${firstName}, obrigado por\nescolher a gente!`
    : `Obrigado por\nescolher a gente!`;

  const leftColMaxW = data.phoneVisual === 'none' ? cardW : 510;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 32px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  const greetLines = wrapTextLines(ctx, greetingText, leftColMaxW, 2);
  let cursorY = 258;
  for (const line of greetLines) {
    ctx.fillText(line, cardMarginX, cursorY);
    cursorY += 42;
  }

  const modelName = formatDeviceModelName(data.model || 'iPhone');
  const storageCompact = formatStorageCompact(data.storageGb || 128);
  const modelFontSize = fitFontSize(ctx, modelName, 800, DISPLAY_FONT, 72, 46, leftColMaxW);
  ctx.font = `800 ${modelFontSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  cursorY += 46;
  ctx.fillText(modelName, cardMarginX, cursorY, leftColMaxW);

  cursorY += Math.round(modelFontSize * 1.06);
  ctx.font = `800 ${Math.min(modelFontSize, 70)}px ${DISPLAY_FONT}`;
  ctx.fillText(storageCompact, cardMarginX, cursorY, leftColMaxW);

  // Subtitle (condition, battery if seminovo, color)
  const condParts = [data.condition === 'lacrado' ? 'Lacrado' : 'Seminovo'];
  if (data.condition === 'seminovo' && data.batteryHealth) {
    condParts.push(`Bat. ${data.batteryHealth}%`);
  } else if (data.color?.trim()) {
    condParts.push(formatTitleName(data.color));
  }
  cursorY += 54;
  ctx.font = `500 28px ${BODY_FONT}`;
  ctx.fillStyle = theme.headerMuted;
  ctx.fillText(condParts.join(' · '), cardMarginX, cursorY, leftColMaxW);

  // 4. Right side hero phone visual
  if (data.phoneVisual === 'photo' && productPhoto) {
    drawRealProductPhoto(ctx, productPhoto, 818, 326, 330, 405);
  } else if (data.phoneVisual !== 'none') {
    drawTiltedPhoneIllustration(ctx, 822, 326, 260, 488, theme);
  }

  // 5. White Ticket Card
  const cardY = topHeaderH;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundRect(ctx, cardMarginX, cardY, cardW, cardH, 48);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  // Top section content
  let innerY = cardY + 76;
  const fullDeviceLabel = `${modelName} ${storageCompact}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const rowTitleSize = fitFontSize(ctx, fullDeviceLabel, 700, DISPLAY_FONT, 32, 24, innerW - 220);
  ctx.font = `700 ${rowTitleSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.cardText;
  ctx.fillText(fullDeviceLabel, cardMarginX + innerPadX, innerY, innerW - 220);

  ctx.textAlign = 'right';
  ctx.font = `800 36px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.cardText;
  ctx.fillText(formatQuoteBRL(data.price), cardMarginX + innerPadX + innerW, innerY);

  // Trade-in Highlight Box
  if (hasTradeIn) {
    const boxY = cardY + 114;
    const boxH = 132;
    drawRoundRect(ctx, cardMarginX + innerPadX, boxY, innerW, boxH, 28);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();

    drawTradeInSwapIcon(
      ctx,
      cardMarginX + innerPadX + 58,
      boxY + boxH / 2,
      32,
      theme.accent
    );

    const tiTextX = cardMarginX + innerPadX + 112;
    const tiName = `Seu ${formatDeviceModelName(data.tradeInModel || 'Aparelho')} ${formatStorageCompact(data.tradeInStorageGb || 128)}`;
    ctx.textAlign = 'left';
    ctx.font = `500 24px ${BODY_FONT}`;
    ctx.fillStyle = theme.accentSoftText;
    ctx.fillText('Você dá na troca', tiTextX, boxY + 52);

    const tiSize = fitFontSize(ctx, tiName, 700, DISPLAY_FONT, 31, 22, innerW - 350);
    ctx.font = `700 ${tiSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.cardText;
    ctx.fillText(tiName, tiTextX, boxY + 94, innerW - 350);

    ctx.textAlign = 'right';
    ctx.font = `800 40px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accentSoftText;
    ctx.fillText(`- ${formatQuoteBRL(effectiveTradeIn)}`, cardMarginX + innerPadX + innerW - 28, boxY + 79);
  }

  // Optional Down Payment Row
  if (effectiveDownPayment > 0) {
    const dpY = hasTradeIn ? cardY + 276 : cardY + 132;
    ctx.textAlign = 'left';
    ctx.font = `500 28px ${BODY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.fillText('Entrada (Pix / Dinheiro)', cardMarginX + innerPadX, dpY + 24);
    ctx.textAlign = 'right';
    ctx.font = `700 32px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accentSoftText;
    ctx.fillText(`- ${formatQuoteBRL(effectiveDownPayment)}`, cardMarginX + innerPadX + innerW, dpY + 24);
  }

  // Perforated cutout line
  const perfY = cardY + cardTopBlockH;
  drawPerforatedDivider(ctx, cardMarginX, cardW, perfY, theme);

  // Middle Hero Price
  let priceLabel = 'À vista (Pix ou Dinheiro)';
  if (hasTradeIn && effectiveDownPayment > 0) {
    priceLabel = 'Saldo restante após troca e entrada';
  } else if (hasTradeIn) {
    priceLabel = 'Com a sua troca, você paga à vista';
  } else if (effectiveDownPayment > 0) {
    priceLabel = 'Saldo restante para parcelar';
  }

  const labelY = perfY + 74;
  ctx.textAlign = 'left';
  ctx.font = `700 31px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.cardText;
  ctx.fillText(priceLabel, cardMarginX + innerPadX, labelY, innerW);

  const heroValue =
    effectiveDownPayment > 0 ? financedBalance : afterTradeIn;
  const heroPriceText = heroValue <= 0 ? 'Quitado na troca!' : formatQuoteBRL(heroValue);
  const heroPriceSize = fitFontSize(ctx, heroPriceText, 800, DISPLAY_FONT, 108, 60, innerW);
  ctx.font = `800 ${heroPriceSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText(heroPriceText, cardMarginX + innerPadX, labelY + 114, innerW);

  // Installments list
  let rowY = labelY + 168;
  if (installmentRows.length > 0) {
    installmentRows.forEach((row, index) => {
      const isPrimary = index === 0;
      const lineTop = rowY;
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 2;
      ctx.moveTo(cardMarginX + innerPadX, lineTop - 22);
      ctx.lineTo(cardMarginX + innerPadX + innerW, lineTop - 22);
      ctx.stroke();

      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = `${isPrimary ? 800 : 700} ${isPrimary ? 44 : 33}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.cardText;
      ctx.fillText(`${row.count}x`, cardMarginX + innerPadX, lineTop + (isPrimary ? 24 : 18));

      ctx.textAlign = 'right';
      ctx.font = `${isPrimary ? 800 : 700} ${isPrimary ? 46 : 35}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.cardText;
      ctx.fillText(
        formatQuoteBRL(row.installmentValue, true),
        cardMarginX + innerPadX + innerW,
        lineTop + (isPrimary ? 24 : 18)
      );

      rowY += isPrimary ? 66 : 62;
    });
  }

  // Footer CTA Pill
  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  const footerY = cardY + cardH - footerH - 46;
  drawFooterBanner(
    ctx,
    cardMarginX + innerPadX,
    footerY,
    innerW,
    footerH,
    common.footerCta,
    validityText,
    theme
  );
}

export async function renderMultiQuoteCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteMultiData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;

  const validOptions = data.options.filter((o) => o.model.trim() && o.price > 0).slice(0, 6);
  const count = Math.max(1, validOptions.length);

  const cardMarginX = 54;
  const cardW = W - cardMarginX * 2;
  const innerPadX = 52;
  const innerW = cardW - innerPadX * 2;

  const topHeaderH = 382;
  const itemBlockH = count >= 5 ? 210 : 238;
  const footerH = 112;
  const footerAreaH = 24 + footerH + 46;
  const cardH = validOptions.length * itemBlockH + footerAreaH;
  const H = topHeaderH + cardH + 64;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const logoImg = await loadBrandLogoImage();

  // 1. Background
  drawBackground(ctx, W, H, theme);

  // 2. Store brand lockup
  drawStoreHeader(
    ctx,
    logoImg,
    cardMarginX,
    62,
    common.storeName,
    common.storeSubtitle,
    theme,
    cardW
  );

  // 3. Headline ("Paulo, separei 3 opções para você")
  const firstName = getCustomerFirstName(common.customerName);
  const defaultHeadline = firstName
    ? `${firstName}, separei\n${validOptions.length} ${validOptions.length === 1 ? 'opção' : 'opções'} para você`
    : `Separei ${validOptions.length}\n${validOptions.length === 1 ? 'opção' : 'opções'} para você`;
  const headline = data.customHeadline?.trim() || defaultHeadline;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 66px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  const headlineLines = wrapTextLines(ctx, headline, cardW, 2);
  let hy = 256;
  for (const line of headlineLines) {
    ctx.fillText(line, cardMarginX, hy, cardW);
    hy += 76;
  }

  // 4. White Multi-Ticket Card
  const cardY = topHeaderH;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  drawRoundRect(ctx, cardMarginX, cardY, cardW, cardH, 48);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  validOptions.forEach((opt, idx) => {
    const blockTop = cardY + idx * itemBlockH;
    const modelLabel = `${formatDeviceModelName(opt.model)} ${formatStorageCompact(opt.storageGb || 128)}`;
    const xLeft = cardMarginX + innerPadX;
    const xRight = cardMarginX + innerPadX + innerW;

    const titleY = blockTop + (count >= 5 ? 64 : 74);
    const titleSize = fitFontSize(ctx, modelLabel, 800, DISPLAY_FONT, 38, 26, innerW);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${titleSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.cardText;
    ctx.fillText(modelLabel, xLeft, titleY, innerW);

    if (opt.subtitle?.trim()) {
      ctx.font = `500 26px ${BODY_FONT}`;
      ctx.fillStyle = theme.cardMuted;
      ctx.fillText(opt.subtitle.trim(), xLeft, titleY + 42, innerW);
    }

    const priceY = blockTop + (count >= 5 ? 170 : 188);
    const priceStr = formatQuoteBRL(opt.price);
    const priceSize = fitFontSize(
      ctx,
      priceStr,
      800,
      DISPLAY_FONT,
      count >= 5 ? 62 : 70,
      44,
      innerW * 0.56
    );
    ctx.font = `800 ${priceSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'left';
    ctx.fillText(priceStr, xLeft, priceY);

    const priceW = ctx.measureText(priceStr).width;
    ctx.font = `500 26px ${BODY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.fillText('à vista', xLeft + priceW + 14, priceY - 4);

    if (data.installmentCount > 0) {
      const inst = calculateInstallment(
        opt.price,
        data.installmentCount,
        rates,
        data.applyCardFee,
        common.cardFeeCalculationMode
      );
      const instStr = `${inst.count}x ${formatQuoteBRL(inst.installmentValue, true)}`;
      const instSize = fitFontSize(ctx, instStr, 800, DISPLAY_FONT, 34, 24, innerW * 0.44);
      ctx.textAlign = 'right';
      ctx.font = `800 ${instSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.cardText;
      ctx.fillText(instStr, xRight, priceY - 2);
    }

    // Perforated ticket cutout between options
    if (idx < validOptions.length - 1) {
      drawPerforatedDivider(ctx, cardMarginX, cardW, blockTop + itemBlockH, theme);
    }
  });

  // Footer CTA Banner
  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  const footerY = cardY + cardH - footerH - 46;
  drawFooterBanner(
    ctx,
    cardMarginX + innerPadX,
    footerY,
    innerW,
    footerH,
    common.footerCta,
    validityText,
    theme
  );
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Falha ao gerar imagem PNG.'));
        }
      }, 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

export function buildQuoteFilename(
  mode: QuoteMode,
  customerName: string,
  model?: string
): string {
  const slugify = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

  const parts = ['orcamento'];
  if (mode === 'single' && model) {
    parts.push(slugify(model));
  } else {
    parts.push('opcoes');
  }
  const cust = slugify(customerName);
  if (cust) parts.push(cust);
  return `${parts.filter(Boolean).join('-')}.png`;
}

export async function downloadQuotePng(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await canvasToPngBlob(canvas);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareQuotePng(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await canvasToPngBlob(canvas);
  const file = new File([blob], filename, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title,
        files: [file],
      });
      return 'shared';
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return 'cancelled';
      }
      throw err;
    }
  }

  await downloadQuotePng(canvas, filename);
  return 'downloaded';
}

export async function copyQuotePngToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  const blob = await canvasToPngBlob(canvas);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
  return true;
}
