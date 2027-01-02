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

export type QuoteMode = 'single' | 'multi' | 'catalog';
export type QuoteThemeId = 'royal_blue' | 'lucca_gold' | 'emerald' | 'graphite';
export type CatalogTemplateId = 'ticket' | 'editorial' | 'grid' | 'compact' | 'dark_premium';
export type PhoneVisualStyle = 'illustration' | 'photo' | 'none';
export type ValidityHours = 0 | 2 | 6 | 12 | 24 | 48;
export type CatalogPriceLabel = 'à vista' | 'no Pix' | 'Pix / à vista';

export interface CatalogTemplateMeta {
  id: CatalogTemplateId;
  label: string;
  description: string;
}

export const CATALOG_TEMPLATES: CatalogTemplateMeta[] = [
  {
    id: 'ticket',
    label: 'Clássico',
    description: 'Card em ticket colorido com destaque recortado',
  },
  {
    id: 'editorial',
    label: 'Editorial',
    description: 'Fundo claro de vitrine com linhas finas e visual boutique',
  },
  {
    id: 'grid',
    label: 'Vitrine',
    description: 'Grade de 2 colunas com fotos em destaque para redes sociais',
  },
  {
    id: 'compact',
    label: 'Compacto',
    description: 'Lista em tabela densa ideal para estoques maiores',
  },
  {
    id: 'dark_premium',
    label: 'Dark',
    description: 'Fundo escuro estilo showroom com preços em alto contraste',
  },
];

export const CATALOG_TEMPLATE_IDS: CatalogTemplateId[] = CATALOG_TEMPLATES.map((t) => t.id);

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
  darkAccent: string;
  darkGlow: string;
  darkSoftBg: string;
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
    darkAccent: '#60A5FA',
    darkGlow: 'rgba(37, 99, 235, 0.28)',
    darkSoftBg: 'rgba(59, 130, 246, 0.12)',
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
    darkAccent: '#E8C55A',
    darkGlow: 'rgba(212, 175, 55, 0.24)',
    darkSoftBg: 'rgba(212, 175, 55, 0.11)',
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
    darkAccent: '#34D399',
    darkGlow: 'rgba(16, 185, 129, 0.25)',
    darkSoftBg: 'rgba(16, 185, 129, 0.12)',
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
    darkAccent: '#E2E8F0',
    darkGlow: 'rgba(148, 163, 184, 0.20)',
    darkSoftBg: 'rgba(226, 232, 240, 0.09)',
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

export interface QuoteCatalogItem {
  id: string;
  deviceId?: string;
  model: string;
  storageGb: number;
  colors: string;
  price: number;
  featured?: boolean;
  tag?: string;
}

export interface QuoteCatalogData {
  templateId?: CatalogTemplateId;
  items: QuoteCatalogItem[];
  catalogCondition?: 'lacrado' | 'seminovo';
  installmentCount: number; // 0 = hide installment column
  cardBrand: 'visa' | 'elo';
  applyCardFee: boolean;
  customHeadline?: string;
  warrantyNote?: string;
  priceLabel: CatalogPriceLabel;
  showColorDots: boolean;
  showDevicePhotos: boolean;
  featuredSectionTitle?: string;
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
  catalogItems?: QuoteCatalogItem[];
  catalogCondition?: 'lacrado' | 'seminovo';
  catalogHeadline?: string;
  catalogWarrantyNote?: string;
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

const KNOWN_COLOR_SWATCHES: Array<{ pattern: RegExp; hex: string; border?: boolean }> = [
  { pattern: /\b(preto|black|meia[\s-]*noite|midnight|grafite|graphite|espacial|space\s*black|obsidian|jet\s*black|ônix|onix)\b/i, hex: '#1C1C1E' },
  { pattern: /\b(branco|white|estelar|starlight|pérola|perola|snow)\b/i, hex: '#F3F4F6', border: true },
  { pattern: /\b(prata|silver|tit[aâ]nio\s*branco|alum[ií]nio|cinza|gray|grey|cromo)\b/i, hex: '#C7CCD4', border: true },
  { pattern: /\b(tit[aâ]nio\s*natural|natural|areia|titanium\s*natural)\b/i, hex: '#B9B3A9', border: true },
  { pattern: /\b(deserto|desert|dourado|gold|ouro|champagne|bronze|cobre)\b/i, hex: '#C8A575' },
  { pattern: /\b(bord[oô]|borgonha|burgundy|vinho|marsala|rubi|cereja|vermelho|red|coral|crimson)\b/i, hex: '#8E1D3B' },
  { pattern: /\b(azul\s*sierra|sierra|azul\s*claro|ice\s*blue|celeste|sky|pacific)\b/i, hex: '#6FA1CA' },
  { pattern: /\b(ultramarino|ultramarine|azul\s*escuro|navy|marinho|indigo)\b/i, hex: '#263F8C' },
  { pattern: /\b(azul|blue|teal|turquesa|ciano|cobalto)\b/i, hex: '#2563EB' },
  { pattern: /\b(verde\s*alpino|verde\s*escuro|floresta|moss|oliva|olive|esmeralda)\b/i, hex: '#2F5D47' },
  { pattern: /\b(verde|green|menta|mint|s[aá]lvia|sage)\b/i, hex: '#65A382' },
  { pattern: /\b(rosa|pink|ros[eé]|rose\s*gold|blush|salm[aã]o)\b/i, hex: '#E69FB5' },
  { pattern: /\b(laranja|orange|p[eê]ssego|peach|tangerina|cosmic\s*orange)\b/i, hex: '#D96B27' },
  { pattern: /\b(amarelo|yellow|lim[aã]o|lemon|creme|cream)\b/i, hex: '#E7C547' },
  { pattern: /\b(roxo|purple|lil[aá]s|lavanda|lavender|violeta|plum)\b/i, hex: '#7C5CA8' },
];

export function resolveColorDotHex(colorName: string): { hex: string; border?: boolean } | null {
  const clean = colorName.trim();
  if (!clean) return null;
  for (const entry of KNOWN_COLOR_SWATCHES) {
    if (entry.pattern.test(clean)) {
      return { hex: entry.hex, border: entry.border };
    }
  }
  return null;
}

function splitColorNames(raw: string): string[] {
  return raw
    .split(/[,/|·;]+/)
    .map((s) => formatTitleName(s))
    .filter(Boolean);
}

/** Measures the wrapped lines of color tokens (optional dot + color name) so long lists never clip. */
function layoutColorTokens(
  ctx: CanvasRenderingContext2D,
  tokens: string[],
  maxWidth: number,
  fontSize: number,
  showDots: boolean
): Array<Array<{ label: string; dot: { hex: string; border?: boolean } | null; width: number }>> {
  if (tokens.length === 0) return [];
  ctx.font = `500 ${fontSize}px ${BODY_FONT}`;
  const dotW = showDots ? Math.round(fontSize * 0.56) : 0;
  const dotGap = showDots ? 9 : 0;
  const sepW = showDots ? 20 : 18;

  const lines: Array<
    Array<{ label: string; dot: { hex: string; border?: boolean } | null; width: number }>
  > = [];
  let current: Array<{
    label: string;
    dot: { hex: string; border?: boolean } | null;
    width: number;
  }> = [];
  let currentW = 0;

  for (const label of tokens) {
    const dot = showDots ? resolveColorDotHex(label) : null;
    const textW = ctx.measureText(label).width;
    const tokenW = (dot ? dotW + dotGap : 0) + textW;
    const addedW = current.length === 0 ? tokenW : sepW + tokenW;

    if (current.length > 0 && currentW + addedW > maxWidth && lines.length < 2) {
      lines.push(current);
      current = [{ label, dot, width: tokenW }];
      currentW = tokenW;
    } else {
      current.push({ label, dot, width: tokenW });
      currentW += addedW;
    }
  }
  if (current.length > 0) lines.push(current);
  return lines;
}

function drawColorTokenLines(
  ctx: CanvasRenderingContext2D,
  lines: Array<
    Array<{ label: string; dot: { hex: string; border?: boolean } | null; width: number }>
  >,
  x: number,
  startY: number,
  lineHeight: number,
  fontSize: number,
  mutedColor: string,
  sepColor: string,
  darkSurface = false
) {
  ctx.font = `500 ${fontSize}px ${BODY_FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const dotR = Math.round(fontSize * 0.28);
  const dotGap = 9;
  const sepW = 20;

  lines.forEach((line, lineIdx) => {
    let cx = x;
    const ly = startY + lineIdx * lineHeight;
    line.forEach((tok, tokIdx) => {
      if (tokIdx > 0) {
        ctx.fillStyle = sepColor;
        ctx.fillText('·', cx + 5, ly);
        cx += sepW;
      }
      if (tok.dot) {
        const dy = ly - Math.round(fontSize * 0.34);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + dotR, dy, dotR, 0, Math.PI * 2);
        ctx.fillStyle = tok.dot.hex;
        ctx.fill();
        if (darkSurface) {
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
          ctx.stroke();
        } else if (tok.dot.border) {
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
          ctx.stroke();
        }
        ctx.restore();
        cx += dotR * 2 + dotGap;
      }
      ctx.fillStyle = mutedColor;
      ctx.fillText(tok.label, cx, ly);
      cx += ctx.measureText(tok.label).width;
    });
  });
}

function drawCatalogDeviceThumbnail(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  isFeatured: boolean,
  theme: QuoteTheme,
  darkSurface = false
) {
  const radius = 16;
  const hasPhoto = Boolean(img && img.naturalWidth > 0 && img.naturalHeight > 0);

  // Soft backing tile: white for real studio photos, subtle dark glass for missing-photo fallback on dark template
  ctx.save();
  drawRoundRect(ctx, x, y, w, h, radius);
  if (darkSurface && !hasPhoto) {
    ctx.fillStyle = isFeatured ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isFeatured ? 'rgba(255, 255, 255, 0.20)' : 'rgba(255, 255, 255, 0.12)';
    ctx.stroke();
  } else {
    ctx.fillStyle = isFeatured ? '#FFFFFF' : '#F8FAFC';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = isFeatured ? 'rgba(15, 23, 42, 0.08)' : 'rgba(15, 23, 42, 0.06)';
    ctx.stroke();
  }
  ctx.restore();

  if (hasPhoto && img) {
    const pad = 6;
    const availW = w - pad * 2;
    const availH = h - pad * 2;
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;

    ctx.save();
    drawRoundRect(ctx, x + 2, y + 2, w - 4, h - 4, radius - 2);
    ctx.clip();
    ctx.drawImage(img, x + (w - drawW) / 2, y + (h - drawH) / 2, drawW, drawH);
    ctx.restore();
  } else {
    // Minimal clean smartphone silhouette fallback (zero broken frames)
    const pw = w * 0.48;
    const ph = h * 0.68;
    const px = x + (w - pw) / 2;
    const py = y + (h - ph) / 2;
    ctx.save();
    drawRoundRect(ctx, px, py, pw, ph, pw * 0.22);
    ctx.fillStyle = darkSurface ? 'rgba(255, 255, 255, 0.10)' : theme.accentSoft;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = darkSurface ? 'rgba(255, 255, 255, 0.28)' : 'rgba(15, 23, 42, 0.16)';
    ctx.stroke();
    // Dynamic island pill inside fallback silhouette
    drawRoundRect(ctx, px + pw * 0.3, py + ph * 0.1, pw * 0.4, ph * 0.05, 4);
    ctx.fillStyle = darkSurface ? 'rgba(255, 255, 255, 0.36)' : 'rgba(15, 23, 42, 0.20)';
    ctx.fill();
    ctx.restore();
  }
}

function drawCatalogRow(
  ctx: CanvasRenderingContext2D,
  item: QuoteCatalogItem,
  photo: HTMLImageElement | null,
  top: number,
  rowH: number,
  xLeft: number,
  xRight: number,
  innerW: number,
  compact: boolean,
  data: QuoteCatalogData,
  theme: QuoteTheme,
  common: QuoteCommonConfig,
  rates: InstallmentRates,
  showDividerBelow: boolean
) {
  const showInst = data.installmentCount > 0;
  const showPhoto = data.showDevicePhotos;
  const thumbW = showPhoto ? (compact ? 76 : 90) : 0;
  const thumbH = showPhoto ? (compact ? 90 : 106) : 0;
  const thumbGap = showPhoto ? 22 : 0;

  if (showPhoto) {
    drawCatalogDeviceThumbnail(
      ctx,
      photo,
      xLeft,
      top + (rowH - thumbH) / 2,
      thumbW,
      thumbH,
      Boolean(item.featured),
      theme
    );
  }

  const textLeft = xLeft + thumbW + thumbGap;
  const textAreaW = innerW - thumbW - thumbGap;
  const colorTokens = splitColorNames(item.colors || '');
  const rightColW = showInst ? Math.min(340, innerW * 0.36) : Math.min(270, innerW * 0.3);
  const leftColW = Math.max(210, textAreaW - rightColW - 18);

  const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
  const colorFontSize = compact ? 21 : 23;
  const colorLines = layoutColorTokens(ctx, colorTokens, leftColW, colorFontSize, data.showColorDots);

  // Vertically balance left block (title + optional tag + color lines)
  const titleFontStart = compact ? 29 : 33;
  const titleSize = fitFontSize(ctx, modelLabel, 800, DISPLAY_FONT, titleFontStart, 22, leftColW);
  const colorBlockH = colorLines.length > 0 ? 11 + colorLines.length * (compact ? 28 : 31) : 0;
  const leftBlockH = titleSize + colorBlockH;
  const leftStartY = top + (rowH - leftBlockH) / 2 + titleSize * 0.84;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${titleSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.cardText;
  ctx.fillText(modelLabel, textLeft, leftStartY, leftColW);

  if (item.tag?.trim()) {
    const titleMeasured = Math.min(leftColW, ctx.measureText(modelLabel).width);
    const tagText = item.tag.trim().toUpperCase();
    ctx.font = `700 17px ${DISPLAY_FONT}`;
    const tagTextW = ctx.measureText(tagText).width;
    const tagPadX = 10;
    const tagW = tagTextW + tagPadX * 2;
    if (titleMeasured + 14 + tagW <= leftColW) {
      const tagX = textLeft + titleMeasured + 14;
      const tagH = 28;
      const tagY = leftStartY - tagH + 4;
      drawRoundRect(ctx, tagX, tagY, tagW, tagH, 8);
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();
      ctx.fillStyle = theme.accentSoftText;
      ctx.fillText(tagText, tagX + tagPadX, leftStartY - 3);
    }
  }

  if (colorLines.length > 0) {
    drawColorTokenLines(
      ctx,
      colorLines,
      textLeft,
      leftStartY + (compact ? 31 : 34),
      compact ? 28 : 31,
      colorFontSize,
      theme.cardMuted,
      theme.dividerColor
    );
  }

  // Right side: Cash price (gold/accent) + Installment stacked or side-by-side cleanly
  const priceStr = formatQuoteBRL(item.price);
  if (showInst) {
    const inst = calculateInstallment(
      item.price,
      data.installmentCount,
      rates,
      data.applyCardFee,
      common.cardFeeCalculationMode
    );
    const instStr = `${inst.count}× ${formatQuoteBRL(inst.installmentValue, true)}`;

    const labelStr = data.priceLabel || 'à vista';
    const priceFontStart = compact ? 37 : 42;
    ctx.font = `500 ${compact ? 18 : 20}px ${BODY_FONT}`;
    const labelW = ctx.measureText(labelStr).width;
    const priceSize = fitFontSize(
      ctx,
      priceStr,
      800,
      DISPLAY_FONT,
      priceFontStart,
      25,
      rightColW - labelW - 10
    );

    const priceY = top + rowH * 0.44 + (compact ? 2 : 1);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `500 ${compact ? 18 : 20}px ${BODY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.fillText(labelStr, xRight, priceY - 3);

    ctx.font = `800 ${priceSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(priceStr, xRight - labelW - 10, priceY);

    const instSize = fitFontSize(ctx, instStr, 800, DISPLAY_FONT, compact ? 24 : 27, 19, rightColW);
    ctx.font = `800 ${instSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.cardText;
    ctx.fillText(instStr, xRight, top + rowH * 0.77);
  } else {
    const priceSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, compact ? 40 : 46, 26, rightColW);
    const midY = top + rowH / 2;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${priceSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(priceStr, xRight, midY + 4);

    ctx.font = `500 20px ${BODY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.fillText(data.priceLabel || 'à vista', xRight, midY + 34);
  }

  if (showDividerBelow) {
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = theme.dividerColor;
    ctx.moveTo(xLeft, top + rowH);
    ctx.lineTo(xRight, top + rowH);
    ctx.stroke();
    ctx.restore();
  }
}

async function renderCatalogTicketCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;

  const validItems = data.items.filter((i) => i.model.trim() && i.price > 0);
  const regularItems = validItems.filter((i) => !i.featured);
  const featuredItems = validItems.filter((i) => i.featured);
  const totalCount = validItems.length;
  const compact = totalCount >= 9;

  const cardMarginX = 54;
  const cardW = W - cardMarginX * 2;
  const innerPadX = 46;
  const innerW = cardW - innerPadX * 2;
  const xLeft = cardMarginX + innerPadX;
  const xRight = cardMarginX + innerPadX + innerW;

  const hasWarrantyNote = Boolean(data.warrantyNote?.trim());
  const topHeaderH = hasWarrantyNote ? 412 : 368;
  const colHeaderH = validItems.length > 0 ? 64 : 0;

  // Dynamic row heights accounting for wrapped color lines and device thumbnail height
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  const showPhoto = data.showDevicePhotos;
  const thumbReserve = showPhoto ? (compact ? 98 : 112) : 0;
  const rightColW = data.installmentCount > 0 ? Math.min(340, innerW * 0.36) : Math.min(270, innerW * 0.3);
  const leftColW = Math.max(210, innerW - thumbReserve - rightColW - 18);

  const getRowH = (item: QuoteCatalogItem): number => {
    const base = showPhoto ? (compact ? 124 : 146) : compact ? 118 : 138;
    if (!measureCtx) return base;
    const tokens = splitColorNames(item.colors || '');
    const lines = layoutColorTokens(
      measureCtx,
      tokens,
      leftColW,
      compact ? 21 : 23,
      data.showColorDots
    );
    if (lines.length >= 3) return base + 40;
    if (lines.length === 2) return base + 18;
    return base;
  };

  const regularHeights = regularItems.map(getRowH);
  const featuredHeights = featuredItems.map(getRowH);
  const regularBlockH = regularHeights.reduce((a, b) => a + b, 0);
  const featuredBlockH = featuredHeights.reduce((a, b) => a + b, 0);

  const hasBothSections = regularItems.length > 0 && featuredItems.length > 0;
  const featuredHeaderH = featuredItems.length > 0 ? 68 : 0;
  const sectionGapH = hasBothSections ? 34 : 0;

  const footerH = 112;
  const footerAreaH = 26 + footerH + 46;
  const cardTopPad = 14;
  const cardH =
    validItems.length === 0
      ? 260 + footerAreaH
      : cardTopPad +
        colHeaderH +
        regularBlockH +
        sectionGapH +
        featuredHeaderH +
        featuredBlockH +
        footerAreaH;
  const H = topHeaderH + cardH + 64;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Load logo + all device photos in parallel
  const [logoImg, photoResults] = await Promise.all([
    loadBrandLogoImage(),
    showPhoto
      ? Promise.all(
          validItems.map((item) => {
            const firstColor = splitColorNames(item.colors || '')[0];
            return loadDevicePhoto(item.model, firstColor);
          })
        )
      : Promise.resolve(validItems.map(() => null)),
  ]);

  const photoMap = new Map<string, HTMLImageElement | null>();
  validItems.forEach((item, idx) => {
    photoMap.set(item.id, photoResults[idx] || null);
  });

  // 1. Background
  drawBackground(ctx, W, H, theme);

  // 2. Store brand lockup
  drawStoreHeader(
    ctx,
    logoImg,
    cardMarginX,
    60,
    common.storeName,
    common.storeSubtitle,
    theme,
    cardW
  );

  // 3. Bold Display Headline ("Tabela de Lacrados" / "Tabela de Seminovos")
  const isSeminovoCatalog = data.catalogCondition === 'seminovo';
  const headline =
    data.customHeadline?.trim() || (isSeminovoCatalog ? 'Tabela de\nSeminovos' : 'Tabela de\nLacrados');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const headlineLines = wrapTextLines(ctx, headline, cardW, 2);
  let hy = 250;
  const headlineSize = headlineLines.length === 1 ? 74 : 66;
  ctx.font = `800 ${headlineSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  for (const line of headlineLines) {
    ctx.fillText(line, cardMarginX, hy, cardW);
    hy += headlineSize + 10;
  }

  if (hasWarrantyNote) {
    ctx.font = `500 26px ${BODY_FONT}`;
    ctx.fillStyle = theme.headerMuted;
    ctx.fillText(data.warrantyNote!.trim(), cardMarginX, hy - 14, cardW);
  }

  // 4. White Ticket Card
  const cardY = topHeaderH;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.20)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundRect(ctx, cardMarginX, cardY, cardW, cardH, 48);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.restore();

  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  if (validItems.length === 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 30px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.fillText('Adicione aparelhos para montar a tabela', W / 2, cardY + 130);
  } else {
    let cursorY = cardY + cardTopPad;

    // Quiet Column Header
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 19px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.cardMuted;
    ctx.textAlign = 'left';
    ctx.fillText(isSeminovoCatalog ? 'MODELO, COR E BATERIA' : 'MODELO E CORES', xLeft, cursorY + 38);
    ctx.textAlign = 'right';
    ctx.fillText(
      data.installmentCount > 0
        ? `À VISTA / ${data.installmentCount}× CARTÃO`
        : (data.priceLabel || 'À VISTA').toUpperCase(),
      xRight,
      cursorY + 38
    );

    cursorY += colHeaderH;
    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
    ctx.moveTo(xLeft, cursorY);
    ctx.lineTo(xRight, cursorY);
    ctx.stroke();

    // Regular items
    regularItems.forEach((item, idx) => {
      const rowH = regularHeights[idx];
      drawCatalogRow(
        ctx,
        item,
        photoMap.get(item.id) || null,
        cursorY,
        rowH,
        xLeft,
        xRight,
        innerW,
        compact,
        data,
        theme,
        common,
        rates,
        idx < regularItems.length - 1
      );
      cursorY += rowH;
    });

    // Featured / Lançamentos Section with signature perforated ticket cutout!
    if (featuredItems.length > 0) {
      if (hasBothSections) {
        const perfY = cursorY + sectionGapH / 2;
        drawPerforatedDivider(ctx, cardMarginX, cardW, perfY, theme);
        cursorY += sectionGapH;
      }

      const sectionTitle = (data.featuredSectionTitle?.trim() || 'Lançamentos').toUpperCase();
      ctx.save();
      drawRoundRect(
        ctx,
        xLeft - 14,
        cursorY + 8,
        innerW + 28,
        featuredHeaderH + featuredBlockH - 12,
        28
      );
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 22px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.accentSoftText;
      ctx.fillText(sectionTitle, xLeft + 8, cursorY + 46);
      cursorY += featuredHeaderH;

      featuredItems.forEach((item, idx) => {
        const rowH = featuredHeights[idx];
        drawCatalogRow(
          ctx,
          item,
          photoMap.get(item.id) || null,
          cursorY,
          rowH,
          xLeft + 8,
          xRight - 8,
          innerW - 16,
          compact,
          data,
          theme,
          common,
          rates,
          idx < featuredItems.length - 1
        );
        cursorY += rowH;
      });
    }
  }

  // Footer CTA Banner
  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  const footerY = cardY + cardH - footerH - 46;
  drawFooterBanner(
    ctx,
    xLeft,
    footerY,
    innerW,
    footerH,
    common.footerCta,
    validityText,
    theme
  );
}

/** Helper to preload the brand logo and (optionally) product thumbnails for catalog templates. */
async function loadCatalogAssets(validItems: QuoteCatalogItem[], showPhoto: boolean) {
  const [logoImg, photoResults] = await Promise.all([
    loadBrandLogoImage(),
    showPhoto
      ? Promise.all(
          validItems.map((item) => {
            const firstColor = splitColorNames(item.colors || '')[0];
            return loadDevicePhoto(item.model, firstColor);
          })
        )
      : Promise.resolve(validItems.map(() => null)),
  ]);
  const photoMap = new Map<string, HTMLImageElement | null>();
  validItems.forEach((item, idx) => {
    photoMap.set(item.id, photoResults[idx] || null);
  });
  return { logoImg, photoMap };
}

/** Helper to draw clean centered emblem circle for Editorial / Grid headers. */
function drawCircularLogo(
  ctx: CanvasRenderingContext2D,
  logoImg: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  storeName: string,
  accentColor: string,
  ringColor?: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  if (ringColor) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = ringColor;
    ctx.stroke();
  }
  ctx.restore();

  if (logoImg) {
    const aspect = logoImg.width && logoImg.height ? logoImg.width / logoImg.height : 0.86;
    const drawH = radius * 1.32;
    const drawW = drawH * aspect;
    ctx.drawImage(logoImg, cx - drawW / 2, cy - drawH / 2, drawW, drawH);
  } else {
    ctx.font = `800 ${Math.round(radius * 0.62)}px ${DISPLAY_FONT}`;
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((storeName.trim().slice(0, 2) || 'LC').toUpperCase(), cx, cy + 2);
  }
}

/**
 * Template 2: EDITORIAL (Luxo / Boutique)
 * Light off-white gallery aesthetic, thin accent top stripe, centered serif-inspired spacing,
 * crisp hairline row dividers, framed featured spotlight block.
 */
async function renderCatalogEditorialCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;
  const pageBg = '#FAF9F6';
  const ink = '#141418';
  const muted = '#64666E';
  const hairline = 'rgba(20, 20, 24, 0.12)';

  const validItems = data.items.filter((i) => i.model.trim() && i.price > 0);
  const regularItems = validItems.filter((i) => !i.featured);
  const featuredItems = validItems.filter((i) => i.featured);
  const compact = validItems.length >= 9;
  const isSeminovo = data.catalogCondition === 'seminovo';

  const padX = 72;
  const innerW = W - padX * 2;
  const xLeft = padX;
  const xRight = W - padX;
  const showPhoto = data.showDevicePhotos;
  const showInst = data.installmentCount > 0;
  const hasWarranty = Boolean(data.warrantyNote?.trim());

  const topAccentH = 14;
  const headerH = hasWarranty ? 404 : 362;

  const measureCtx = document.createElement('canvas').getContext('2d');
  const thumbW = showPhoto ? (compact ? 68 : 80) : 0;
  const thumbGap = showPhoto ? 24 : 0;
  const numReserve = 50;
  const rightColW = showInst ? 270 : 220;
  const leftColW = Math.max(200, innerW - numReserve - thumbW - thumbGap - rightColW - 20);

  const getRowH = (item: QuoteCatalogItem): number => {
    const base = showPhoto ? (compact ? 116 : 134) : compact ? 104 : 118;
    if (!measureCtx) return base;
    const lines = layoutColorTokens(
      measureCtx,
      splitColorNames(item.colors || ''),
      leftColW,
      compact ? 20 : 22,
      data.showColorDots
    );
    if (lines.length >= 3) return base + 38;
    if (lines.length === 2) return base + 18;
    return base;
  };

  const regHeights = regularItems.map(getRowH);
  const featHeights = featuredItems.map(getRowH);
  const regBlockH = regHeights.reduce((a, b) => a + b, 0);
  const featBlockH = featHeights.reduce((a, b) => a + b, 0);
  const featBoxH = featuredItems.length > 0 ? 74 + featBlockH + 14 : 0;
  const sectionGap = regularItems.length > 0 && featuredItems.length > 0 ? 44 : 0;
  const colHeaderH = validItems.length > 0 ? 48 : 0;
  const footerH = 104;
  const bottomPad = 60;

  const H =
    topAccentH +
    headerH +
    (validItems.length === 0 ? 220 : colHeaderH + regBlockH + sectionGap + featBoxH) +
    52 +
    footerH +
    bottomPad;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { logoImg, photoMap } = await loadCatalogAssets(validItems, showPhoto);

  // Canvas & outer hairline gallery frame
  ctx.fillStyle = pageBg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, 0, W, topAccentH);

  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(20, 20, 24, 0.08)';
  ctx.strokeRect(28, 34, W - 56, H - 62);
  ctx.restore();

  // Centered brand header
  const logoR = 46;
  const logoCy = topAccentH + 86;
  drawCircularLogo(ctx, logoImg, W / 2, logoCy, logoR, common.storeName, theme.accent, hairline);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const storeName = formatTitleName(common.storeName || 'Lucca Cell').toUpperCase();
  ctx.font = `700 21px ${DISPLAY_FONT}`;
  ctx.fillStyle = ink;
  ctx.fillText(storeName, W / 2, logoCy + logoR + 36, innerW);

  if (common.storeSubtitle?.trim()) {
    ctx.font = `400 20px ${BODY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText(common.storeSubtitle.trim(), W / 2, logoCy + logoR + 66, innerW);
  }

  // Thin ornamental hairline rule under store identity
  const ruleY = logoCy + logoR + 94;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 44, ruleY);
  ctx.lineTo(W / 2 + 44, ruleY);
  ctx.stroke();

  // Headline (single crisp centered line if possible)
  const rawHeadline = (
    data.customHeadline?.trim() || (isSeminovo ? 'Tabela de Seminovos' : 'Tabela de Lacrados')
  ).replace(/\n+/g, ' ');
  const headlineSize = fitFontSize(ctx, rawHeadline, 800, DISPLAY_FONT, 58, 36, innerW);
  ctx.font = `800 ${headlineSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = ink;
  ctx.fillText(rawHeadline, W / 2, ruleY + 68, innerW);

  if (hasWarranty) {
    ctx.font = `500 22px ${BODY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText(data.warrantyNote!.trim(), W / 2, ruleY + 110, innerW);
  }

  let cursorY = topAccentH + headerH;
  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  const drawEditorialRow = (
    item: QuoteCatalogItem,
    indexLabel: string,
    rowTop: number,
    rowH: number,
    leftX: number,
    rightX: number,
    showBottomRule: boolean,
    isFeaturedRow: boolean
  ) => {
    const availW = rightX - leftX;
    const textX = leftX + numReserve + thumbW + thumbGap;
    const rowLeftColW = Math.max(190, availW - numReserve - thumbW - thumbGap - rightColW - 20);
    const midY = rowTop + rowH / 2;

    // Editorial index number
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 20px ${BODY_FONT}`;
    ctx.fillStyle = isFeaturedRow ? theme.accentSoftText : '#9CA3AF';
    ctx.fillText(indexLabel, leftX, midY + 7);

    // Optional sharp framed product photo
    if (showPhoto) {
      const th = compact ? 80 : 94;
      drawCatalogDeviceThumbnail(
        ctx,
        photoMap.get(item.id) || null,
        leftX + numReserve,
        rowTop + (rowH - th) / 2,
        thumbW,
        th,
        isFeaturedRow,
        theme
      );
    }

    // Model + colors
    const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
    const colorFontSize = compact ? 20 : 22;
    const colorLines = layoutColorTokens(
      ctx,
      splitColorNames(item.colors || ''),
      rowLeftColW,
      colorFontSize,
      data.showColorDots
    );
    const titleSize = fitFontSize(ctx, modelLabel, 700, DISPLAY_FONT, compact ? 28 : 31, 22, rowLeftColW);
    const colorBlockH = colorLines.length > 0 ? 10 + colorLines.length * (compact ? 26 : 29) : 0;
    const blockH = titleSize + colorBlockH;
    const titleY = rowTop + (rowH - blockH) / 2 + titleSize * 0.84;

    ctx.textAlign = 'left';
    ctx.font = `700 ${titleSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = ink;
    ctx.fillText(modelLabel, textX, titleY, rowLeftColW);

    if (colorLines.length > 0) {
      drawColorTokenLines(
        ctx,
        colorLines,
        textX,
        titleY + (compact ? 29 : 32),
        compact ? 26 : 29,
        colorFontSize,
        muted,
        '#CBD5E1'
      );
    }

    // Price block right aligned
    const priceStr = formatQuoteBRL(item.price);
    ctx.textAlign = 'right';
    if (showInst) {
      const inst = calculateInstallment(
        item.price,
        data.installmentCount,
        rates,
        data.applyCardFee,
        common.cardFeeCalculationMode
      );
      const priceSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, compact ? 34 : 38, 24, rightColW);
      ctx.font = `800 ${priceSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(priceStr, rightX, midY - 4);

      const subStr = `${data.priceLabel || 'à vista'}  ·  ${inst.count}× ${formatQuoteBRL(inst.installmentValue, true)}`;
      const subSize = fitFontSize(ctx, subStr, 500, BODY_FONT, 19, 15, rightColW);
      ctx.font = `500 ${subSize}px ${BODY_FONT}`;
      ctx.fillStyle = muted;
      ctx.fillText(subStr, rightX, midY + 26);
    } else {
      const priceSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, compact ? 38 : 42, 26, rightColW);
      ctx.font = `800 ${priceSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(priceStr, rightX, midY + 4);
      ctx.font = `500 19px ${BODY_FONT}`;
      ctx.fillStyle = muted;
      ctx.fillText(data.priceLabel || 'à vista', rightX, midY + 32);
    }

    if (showBottomRule) {
      ctx.beginPath();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = hairline;
      ctx.moveTo(leftX, rowTop + rowH);
      ctx.lineTo(rightX, rowTop + rowH);
      ctx.stroke();
    }
  };

  if (validItems.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = `600 28px ${DISPLAY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText('Adicione aparelhos para montar a tabela', W / 2, cursorY + 110);
  } else {
    // Column headers
    ctx.textAlign = 'left';
    ctx.font = `700 17px ${DISPLAY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText(isSeminovo ? 'MODELO · COR · BATERIA' : 'MODELO E CORES', xLeft, cursorY + 24);
    ctx.textAlign = 'right';
    ctx.fillText(
      showInst ? `VALOR / ${data.installmentCount}×` : (data.priceLabel || 'À VISTA').toUpperCase(),
      xRight,
      cursorY + 24
    );
    cursorY += colHeaderH;

    ctx.beginPath();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ink;
    ctx.moveTo(xLeft, cursorY);
    ctx.lineTo(xRight, cursorY);
    ctx.stroke();

    let seq = 1;
    regularItems.forEach((item, idx) => {
      const rh = regHeights[idx];
      drawEditorialRow(
        item,
        String(seq++).padStart(2, '0'),
        cursorY,
        rh,
        xLeft,
        xRight,
        idx < regularItems.length - 1,
        false
      );
      cursorY += rh;
    });

    if (featuredItems.length > 0) {
      cursorY += sectionGap;
      const boxX = xLeft - 18;
      const boxW = innerW + 36;
      ctx.save();
      drawRoundRect(ctx, boxX, cursorY, boxW, featBoxH, 12);
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.28;
      ctx.stroke();
      ctx.restore();

      const secTitle = (data.featuredSectionTitle?.trim() || 'Lançamentos').toUpperCase();
      ctx.textAlign = 'center';
      ctx.font = `800 19px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.accentSoftText;
      const labelW = ctx.measureText(secTitle).width;
      const titleY = cursorY + 42;
      ctx.fillText(secTitle, W / 2, titleY);

      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(xLeft + 12, titleY - 6);
      ctx.lineTo(W / 2 - labelW / 2 - 20, titleY - 6);
      ctx.moveTo(W / 2 + labelW / 2 + 20, titleY - 6);
      ctx.lineTo(xRight - 12, titleY - 6);
      ctx.stroke();
      ctx.globalAlpha = 1;

      cursorY += 68;
      featuredItems.forEach((item, idx) => {
        const rh = featHeights[idx];
        drawEditorialRow(
          item,
          String(seq++).padStart(2, '0'),
          cursorY,
          rh,
          xLeft + 10,
          xRight - 10,
          idx < featuredItems.length - 1,
          true
        );
        cursorY += rh;
      });
    }
  }

  // Minimal sharp footer
  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  drawFooterBanner(ctx, xLeft, H - bottomPad - footerH, innerW, footerH, common.footerCta, validityText, theme);
}

/**
 * Template 3: GRID / VITRINE (Grade de 2 Colunas)
 * Visual showcase catalog with 2-column product cards and wide spotlight banners for featured items.
 */
async function renderCatalogGridCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;
  const pageBg = '#F1F3F7';
  const cardBg = '#FFFFFF';
  const ink = '#0F172A';
  const muted = '#64748B';

  const validItems = data.items.filter((i) => i.model.trim() && i.price > 0);
  const featuredItems = validItems.filter((i) => i.featured);
  const regularItems = validItems.filter((i) => !i.featured);
  const showPhoto = data.showDevicePhotos;
  const showInst = data.installmentCount > 0;
  const isSeminovo = data.catalogCondition === 'seminovo';

  const padX = 48;
  const innerW = W - padX * 2;
  const gap = 24;
  const colW = (innerW - gap) / 2;

  const headerH = 264;
  const featBannerH = showPhoto ? 228 : 178;
  const featHeaderH = featuredItems.length > 0 ? 52 : 0;
  const featGap = 20;
  const featTotalH =
    featuredItems.length > 0
      ? featHeaderH + featuredItems.length * featBannerH + (featuredItems.length - 1) * featGap + 30
      : 0;

  // Regular items paired into rows; if odd count, final item renders as a wide horizontal card
  const hasOddTail = regularItems.length % 2 === 1;
  const pairedItems = hasOddTail ? regularItems.slice(0, -1) : regularItems;
  const oddTailItem = hasOddTail ? regularItems[regularItems.length - 1] : null;
  const pairRows = pairedItems.length / 2;
  const pairCardH = showPhoto ? (showInst ? 406 : 368) : showInst ? 252 : 216;
  const tailCardH = showPhoto ? 216 : 168;

  const regTotalH =
    pairRows * pairCardH +
    Math.max(0, pairRows - 1) * gap +
    (oddTailItem ? (pairRows > 0 ? gap : 0) + tailCardH : 0);

  const footerH = 108;
  const H =
    padX +
    headerH +
    30 +
    (validItems.length === 0 ? 240 : featTotalH + regTotalH) +
    34 +
    footerH +
    padX;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { logoImg, photoMap } = await loadCatalogAssets(validItems, showPhoto);

  // Soft neutral canvas
  ctx.fillStyle = pageBg;
  ctx.fillRect(0, 0, W, H);

  // Hero Rounded Gradient Header Banner
  const hx = padX;
  const hy = padX;
  ctx.save();
  drawRoundRect(ctx, hx, hy, innerW, headerH, 36);
  const hGrad = ctx.createLinearGradient(hx, hy, hx + innerW, hy + headerH);
  hGrad.addColorStop(0, theme.bgTop);
  hGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = hGrad;
  ctx.fill();
  ctx.restore();

  // Subtle decorative glow inside banner
  ctx.save();
  drawRoundRect(ctx, hx, hy, innerW, headerH, 36);
  ctx.clip();
  const glow = ctx.createRadialGradient(hx + innerW * 0.85, hy + 40, 20, hx + innerW * 0.85, hy + 40, 420);
  glow.addColorStop(0, 'rgba(255,255,255,0.14)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(hx, hy, innerW, headerH);
  ctx.restore();

  // Store logo + info left, badge/count right
  drawCircularLogo(ctx, logoImg, hx + 82, hy + 72, 38, common.storeName, theme.accent);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 26px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  ctx.fillText(formatTitleName(common.storeName || 'Lucca Cell'), hx + 136, hy + 68, innerW - 360);
  if (common.storeSubtitle?.trim()) {
    ctx.font = `400 19px ${BODY_FONT}`;
    ctx.fillStyle = theme.headerMuted;
    ctx.fillText(common.storeSubtitle.trim(), hx + 136, hy + 96, innerW - 360);
  }

  if (validItems.length > 0) {
    const countText = `${validItems.length} ${validItems.length === 1 ? 'modelo' : 'modelos'}`;
    ctx.font = `700 19px ${DISPLAY_FONT}`;
    const cw = ctx.measureText(countText).width + 32;
    drawRoundRect(ctx, hx + innerW - 36 - cw, hy + 50, cw, 44, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(countText, hx + innerW - 36 - cw / 2, hy + 72);
  }

  // Big title inside header banner
  const headline = (
    data.customHeadline?.trim() || (isSeminovo ? 'Vitrine de Seminovos' : 'Vitrine de Lacrados')
  ).replace(/\n+/g, ' ');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const hSize = fitFontSize(ctx, headline, 800, DISPLAY_FONT, 54, 34, innerW - 88);
  ctx.font = `800 ${hSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  ctx.fillText(headline, hx + 44, hy + 188, innerW - 88);

  if (data.warrantyNote?.trim()) {
    ctx.font = `500 22px ${BODY_FONT}`;
    ctx.fillStyle = theme.headerMuted;
    ctx.fillText(data.warrantyNote.trim(), hx + 44, hy + 228, innerW - 88);
  }

  let cursorY = hy + headerH + 30;
  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  const drawWideCard = (item: QuoteCatalogItem, top: number, cardH: number, isFeaturedCard: boolean) => {
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
    drawRoundRect(ctx, padX, top, innerW, cardH, 28);
    ctx.fillStyle = isFeaturedCard ? '#FFFFFF' : cardBg;
    ctx.fill();
    if (isFeaturedCard) {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
    } else {
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.stroke();
    }
    ctx.restore();

    const innerPad = 24;
    const thumbSizeW = showPhoto ? 156 : 0;
    const thumbSizeH = showPhoto ? cardH - innerPad * 2 : 0;
    if (showPhoto) {
      drawCatalogDeviceThumbnail(
        ctx,
        photoMap.get(item.id) || null,
        padX + innerPad,
        top + innerPad,
        thumbSizeW,
        thumbSizeH,
        isFeaturedCard,
        theme
      );
    }

    const tx = padX + innerPad + (showPhoto ? thumbSizeW + 26 : 0);
    const rightColW = 280;
    const txMaxW = innerW - innerPad * 2 - (showPhoto ? thumbSizeW + 26 : 0) - rightColW - 18;
    const midY = top + cardH / 2;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    if (isFeaturedCard) {
      const badge = (item.tag?.trim() || data.featuredSectionTitle?.trim() || 'Destaque').toUpperCase();
      ctx.font = `800 16px ${DISPLAY_FONT}`;
      const bw = ctx.measureText(badge).width + 20;
      drawRoundRect(ctx, tx, top + 34, bw, 28, 8);
      ctx.fillStyle = theme.accentSoft;
      ctx.fill();
      ctx.fillStyle = theme.accentSoftText;
      ctx.fillText(badge, tx + 10, top + 54);
    }

    const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
    const mSize = fitFontSize(ctx, modelLabel, 800, DISPLAY_FONT, 34, 24, txMaxW);
    ctx.font = `800 ${mSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = ink;
    const modelY = isFeaturedCard ? top + 108 : midY - 6;
    ctx.fillText(modelLabel, tx, modelY, txMaxW);

    const colorLines = layoutColorTokens(
      ctx,
      splitColorNames(item.colors || ''),
      txMaxW,
      21,
      data.showColorDots
    );
    if (colorLines.length > 0) {
      drawColorTokenLines(
        ctx,
        colorLines.slice(0, 2),
        tx,
        modelY + 34,
        28,
        21,
        muted,
        '#CBD5E1'
      );
    }

    // Price right side
    const rx = padX + innerW - innerPad - 8;
    ctx.textAlign = 'right';
    const priceStr = formatQuoteBRL(item.price);
    const pSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, 46, 30, rightColW);
    ctx.font = `800 ${pSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(priceStr, rx, midY + (showInst ? -6 : 6));

    if (showInst) {
      const inst = calculateInstallment(
        item.price,
        data.installmentCount,
        rates,
        data.applyCardFee,
        common.cardFeeCalculationMode
      );
      ctx.font = `500 19px ${BODY_FONT}`;
      ctx.fillStyle = muted;
      ctx.fillText(data.priceLabel || 'à vista', rx, midY + 24);
      ctx.font = `800 25px ${DISPLAY_FONT}`;
      ctx.fillStyle = ink;
      ctx.fillText(`${inst.count}× ${formatQuoteBRL(inst.installmentValue, true)}`, rx, midY + 58);
    } else {
      ctx.font = `500 20px ${BODY_FONT}`;
      ctx.fillStyle = muted;
      ctx.fillText(data.priceLabel || 'à vista', rx, midY + 36);
    }
  };

  if (validItems.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = `600 28px ${DISPLAY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText('Adicione aparelhos para montar a vitrine', W / 2, cursorY + 120);
  } else {
    if (featuredItems.length > 0) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 22px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.accentSoftText;
      ctx.fillText((data.featuredSectionTitle?.trim() || 'Lançamentos').toUpperCase(), padX + 4, cursorY + 30);
      cursorY += featHeaderH;

      featuredItems.forEach((item, idx) => {
        drawWideCard(item, cursorY, featBannerH, true);
        cursorY += featBannerH + (idx < featuredItems.length - 1 ? featGap : 30);
      });
    }

    for (let i = 0; i < pairedItems.length; i += 2) {
      const pair = [pairedItems[i], pairedItems[i + 1]];
      pair.forEach((item, colIdx) => {
        const cx = padX + colIdx * (colW + gap);
        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.055)';
        ctx.shadowBlur = 18;
        ctx.shadowOffsetY = 6;
        drawRoundRect(ctx, cx, cursorY, colW, pairCardH, 26);
        ctx.fillStyle = cardBg;
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
        ctx.stroke();
        ctx.restore();

        const cPad = 24;
        const innerCardW = colW - cPad * 2;
        let iy = cursorY + cPad;

        if (showPhoto) {
          const thumbH = 172;
          drawCatalogDeviceThumbnail(
            ctx,
            photoMap.get(item.id) || null,
            cx + cPad,
            iy,
            innerCardW,
            thumbH,
            false,
            theme
          );
          iy += thumbH + 22;
        } else {
          // Clean subtle accent bar at top of card when photos are hidden
          drawRoundRect(ctx, cx + cPad, iy, 48, 6, 3);
          ctx.fillStyle = theme.accent;
          ctx.fill();
          iy += 30;
        }

        const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
        const mSize = fitFontSize(ctx, modelLabel, 800, DISPLAY_FONT, 28, 21, innerCardW);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `800 ${mSize}px ${DISPLAY_FONT}`;
        ctx.fillStyle = ink;
        ctx.fillText(modelLabel, cx + cPad, iy + 18, innerCardW);

        const colorLines = layoutColorTokens(
          ctx,
          splitColorNames(item.colors || ''),
          innerCardW,
          19,
          data.showColorDots
        );
        if (colorLines.length > 0) {
          drawColorTokenLines(
            ctx,
            colorLines.slice(0, 2),
            cx + cPad,
            iy + 48,
            25,
            19,
            muted,
            '#CBD5E1'
          );
        }

        // Hairline divider near card footer
        const divY = cursorY + pairCardH - (showInst ? 104 : 76);
        ctx.beginPath();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.07)';
        ctx.moveTo(cx + cPad, divY);
        ctx.lineTo(cx + colW - cPad, divY);
        ctx.stroke();

        const priceStr = formatQuoteBRL(item.price);
        const labelStr = data.priceLabel || 'à vista';
        ctx.font = `500 18px ${BODY_FONT}`;
        const labelW = ctx.measureText(labelStr).width;
        const pSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, 38, 26, innerCardW - labelW - 10);

        const priceY = divY + 46;
        ctx.textAlign = 'left';
        ctx.font = `800 ${pSize}px ${DISPLAY_FONT}`;
        ctx.fillStyle = theme.accent;
        ctx.fillText(priceStr, cx + cPad, priceY);
        const actualPriceW = ctx.measureText(priceStr).width;

        ctx.font = `500 18px ${BODY_FONT}`;
        ctx.fillStyle = muted;
        ctx.fillText(labelStr, cx + cPad + actualPriceW + 8, priceY - 3);

        if (showInst) {
          const inst = calculateInstallment(
            item.price,
            data.installmentCount,
            rates,
            data.applyCardFee,
            common.cardFeeCalculationMode
          );
          ctx.font = `700 21px ${DISPLAY_FONT}`;
          ctx.fillStyle = ink;
          ctx.fillText(`${inst.count}× ${formatQuoteBRL(inst.installmentValue, true)}`, cx + cPad, divY + 80);
        }
      });
      cursorY += pairCardH + (i + 2 < pairedItems.length || oddTailItem ? gap : 0);
    }

    if (oddTailItem) {
      drawWideCard(oddTailItem, cursorY, tailCardH, false);
    }
  }

  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  drawFooterBanner(ctx, padX, H - padX - footerH, innerW, footerH, common.footerCta, validityText, theme);
}

/**
 * Template 4: COMPACTO (Lista Rápida)
 * High-density zebra-striped price table built for large stocks (10–25+ devices).
 */
async function renderCatalogCompactCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;
  const pageBg = '#ECEFF4';
  const ink = '#0F172A';
  const muted = '#64748B';

  const validItems = data.items.filter((i) => i.model.trim() && i.price > 0);
  const regularItems = validItems.filter((i) => !i.featured);
  const featuredItems = validItems.filter((i) => i.featured);
  const showPhoto = data.showDevicePhotos;
  const showInst = data.installmentCount > 0;
  const isSeminovo = data.catalogCondition === 'seminovo';

  const padX = 36;
  const tableW = W - padX * 2;
  const headerH = 190;
  const colBarH = 54;
  const rowH = showPhoto ? 82 : 70;
  const featBarH = featuredItems.length > 0 ? 44 : 0;
  const footerH = 88;
  const bottomPad = 36;

  const contentH =
    validItems.length === 0
      ? 200
      : colBarH + regularItems.length * rowH + featBarH + featuredItems.length * rowH;

  const H = padX + headerH + 18 + contentH + 20 + footerH + bottomPad;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { logoImg, photoMap } = await loadCatalogAssets(validItems, showPhoto);

  ctx.fillStyle = pageBg;
  ctx.fillRect(0, 0, W, H);

  // Compact horizontal gradient header bar
  ctx.save();
  drawRoundRect(ctx, padX, padX, tableW, headerH, 24);
  const hGrad = ctx.createLinearGradient(padX, padX, padX + tableW, padX + headerH);
  hGrad.addColorStop(0, theme.bgTop);
  hGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = hGrad;
  ctx.fill();
  ctx.restore();

  drawCircularLogo(ctx, logoImg, padX + 68, padX + headerH / 2, 42, common.storeName, theme.accent);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const leftTextX = padX + 128;
  ctx.font = `700 22px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerMuted;
  ctx.fillText(
    `${formatTitleName(common.storeName || 'Lucca Cell')}${common.storeSubtitle?.trim() ? ` · ${common.storeSubtitle.trim()}` : ''}`,
    leftTextX,
    padX + 66,
    tableW - 160
  );

  const headline = (
    data.customHeadline?.trim() || (isSeminovo ? 'Lista de Seminovos' : 'Lista de Lacrados')
  ).replace(/\n+/g, ' ');
  const hSize = fitFontSize(ctx, headline, 800, DISPLAY_FONT, 44, 28, tableW - 160);
  ctx.font = `800 ${hSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = theme.headerText;
  ctx.fillText(headline, leftTextX, padX + 120, tableW - 160);

  if (data.warrantyNote?.trim()) {
    ctx.font = `500 19px ${BODY_FONT}`;
    ctx.fillStyle = theme.headerMuted;
    ctx.fillText(data.warrantyNote.trim(), leftTextX, padX + 154, tableW - 160);
  }

  // Table Container
  const tableY = padX + headerH + 18;
  ctx.save();
  drawRoundRect(ctx, padX, tableY, tableW, contentH, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.clip();

  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  // Column x coordinates
  const cLeft = padX + 26;
  const cRight = padX + tableW - 26;
  const cashRightX = showInst ? cRight - 178 : cRight;
  const modelColMaxW = showInst ? 340 : 400;
  const detailsLeftX = cLeft + modelColMaxW + 14;
  const detailsMaxW = Math.max(120, cashRightX - 150 - detailsLeftX);

  if (validItems.length === 0) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 26px ${DISPLAY_FONT}`;
    ctx.fillStyle = muted;
    ctx.fillText('Adicione aparelhos para montar a lista', W / 2, tableY + contentH / 2);
  } else {
    // Header Strip
    ctx.fillStyle = theme.footerBg;
    ctx.fillRect(padX, tableY, tableW, colBarH);

    ctx.textBaseline = 'middle';
    ctx.font = `700 16px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText('MODELO', cLeft, tableY + colBarH / 2);
    ctx.fillText(isSeminovo ? 'COR / BATERIA' : 'CORES', detailsLeftX, tableY + colBarH / 2);
    ctx.textAlign = 'right';
    ctx.fillText((data.priceLabel || 'À VISTA').toUpperCase(), cashRightX, tableY + colBarH / 2);
    if (showInst) {
      ctx.fillText(`${data.installmentCount}× CARTÃO`, cRight, tableY + colBarH / 2);
    }

    let cy = tableY + colBarH;

    const drawCompactRow = (item: QuoteCatalogItem, idx: number, isFeat: boolean) => {
      if (isFeat) {
        ctx.fillStyle = theme.accentSoft;
      } else {
        ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
      }
      ctx.fillRect(padX, cy, tableW, rowH);

      const midY = cy + rowH / 2;
      let tx = cLeft;
      let availModelW = modelColMaxW;
      if (showPhoto) {
        const tw = 44;
        const th = 52;
        drawCatalogDeviceThumbnail(ctx, photoMap.get(item.id) || null, tx, midY - th / 2, tw, th, isFeat, theme);
        tx += tw + 14;
        availModelW -= tw + 14;
      }

      const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
      const mSize = fitFontSize(ctx, modelLabel, 700, DISPLAY_FONT, 24, 18, availModelW);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${mSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = ink;
      ctx.fillText(modelLabel, tx, midY + 1, availModelW);

      // Single-line compact colors / battery details
      const tokens = splitColorNames(item.colors || '');
      if (tokens.length > 0) {
        const lines = layoutColorTokens(ctx, tokens, detailsMaxW, 18, data.showColorDots);
        drawColorTokenLines(
          ctx,
          [lines[0]],
          detailsLeftX,
          midY + 6,
          20,
          18,
          isFeat ? theme.accentSoftText : muted,
          '#CBD5E1'
        );
      }

      // Cash price
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const priceStr = formatQuoteBRL(item.price);
      const pSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, 25, 19, 148);
      ctx.font = `800 ${pSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = isFeat ? theme.accentSoftText : theme.accent;
      ctx.fillText(priceStr, cashRightX, midY + 1);

      // Installment price
      if (showInst) {
        const inst = calculateInstallment(
          item.price,
          data.installmentCount,
          rates,
          data.applyCardFee,
          common.cardFeeCalculationMode
        );
        const instStr = formatQuoteBRL(inst.installmentValue, true);
        const iSize = fitFontSize(ctx, instStr, 700, DISPLAY_FONT, 22, 17, 160);
        ctx.font = `700 ${iSize}px ${DISPLAY_FONT}`;
        ctx.fillStyle = ink;
        ctx.fillText(instStr, cRight, midY + 1);
      }

      // Hairline bottom divider
      ctx.beginPath();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.moveTo(padX, cy + rowH);
      ctx.lineTo(padX + tableW, cy + rowH);
      ctx.stroke();

      cy += rowH;
    };

    regularItems.forEach((item, idx) => drawCompactRow(item, idx, false));

    if (featuredItems.length > 0) {
      ctx.fillStyle = theme.accent;
      ctx.fillRect(padX, cy, tableW, featBarH);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `800 16px ${DISPLAY_FONT}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText((data.featuredSectionTitle?.trim() || 'Lançamentos').toUpperCase(), cLeft, cy + featBarH / 2);
      cy += featBarH;
      featuredItems.forEach((item, idx) => drawCompactRow(item, idx, true));
    }
  }

  ctx.restore();

  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  drawFooterBanner(ctx, padX, H - bottomPad - footerH, tableW, footerH, common.footerCta, validityText, theme);
}

/**
 * Template 5: DARK PREMIUM (Showroom OLED)
 * Deep dark obsidian canvas with ambient theme glow, glass-like row cards, luminous prices.
 */
async function renderCatalogDarkPremiumCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const theme = QUOTE_THEMES[common.themeId];
  const W = 1080;
  const bgTop = '#08090D';
  const bgBottom = '#11131A';
  const rowBg = 'rgba(255, 255, 255, 0.045)';
  const rowBorder = 'rgba(255, 255, 255, 0.10)';
  const textMain = '#FAFAFA';
  const textMuted = '#A1A1AA';

  const validItems = data.items.filter((i) => i.model.trim() && i.price > 0);
  const regularItems = validItems.filter((i) => !i.featured);
  const featuredItems = validItems.filter((i) => i.featured);
  const compact = validItems.length >= 9;
  const showPhoto = data.showDevicePhotos;
  const showInst = data.installmentCount > 0;
  const isSeminovo = data.catalogCondition === 'seminovo';

  const padX = 52;
  const innerW = W - padX * 2;
  const rowGap = compact ? 12 : 16;

  const hasWarranty = Boolean(data.warrantyNote?.trim());
  const topHeaderH = hasWarranty ? 368 : 326;

  const measureCtx = document.createElement('canvas').getContext('2d');
  const thumbW = showPhoto ? (compact ? 74 : 86) : 0;
  const thumbGap = showPhoto ? 22 : 0;
  const rightColW = showInst ? 320 : 250;
  const leftColW = Math.max(200, innerW - 52 - thumbW - thumbGap - rightColW - 16);

  const getRowH = (item: QuoteCatalogItem): number => {
    const base = showPhoto ? (compact ? 116 : 132) : compact ? 104 : 118;
    if (!measureCtx) return base;
    const lines = layoutColorTokens(
      measureCtx,
      splitColorNames(item.colors || ''),
      leftColW,
      compact ? 20 : 22,
      data.showColorDots
    );
    if (lines.length >= 3) return base + 36;
    if (lines.length === 2) return base + 18;
    return base;
  };

  const regHeights = regularItems.map(getRowH);
  const featHeights = featuredItems.map(getRowH);
  const regBlockH =
    regHeights.reduce((a, b) => a + b, 0) + Math.max(0, regularItems.length - 1) * rowGap;
  const featHeaderH = featuredItems.length > 0 ? 54 : 0;
  const featBlockH =
    featHeights.reduce((a, b) => a + b, 0) + Math.max(0, featuredItems.length - 1) * rowGap;
  const sectionGap = regularItems.length > 0 && featuredItems.length > 0 ? 34 : 0;

  const footerH = 108;
  const bottomPad = 56;
  const H =
    topHeaderH +
    (validItems.length === 0 ? 220 : regBlockH + sectionGap + featHeaderH + featBlockH) +
    40 +
    footerH +
    bottomPad;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { logoImg, photoMap } = await loadCatalogAssets(validItems, showPhoto);

  // Obsidian gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, bgTop);
  bgGrad.addColorStop(1, bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Ambient theme glow top right
  const glow = ctx.createRadialGradient(W * 0.82, 160, 40, W * 0.82, 160, 620);
  glow.addColorStop(0, theme.darkGlow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle top accent hairline
  ctx.fillStyle = theme.darkAccent;
  ctx.fillRect(0, 0, W, 6);

  // Header brand lockup
  drawCircularLogo(ctx, logoImg, padX + 46, 108, 46, common.storeName, theme.accent);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 32px ${DISPLAY_FONT}`;
  ctx.fillStyle = textMain;
  ctx.fillText(formatTitleName(common.storeName || 'Lucca Cell'), padX + 114, 102, innerW - 140);
  if (common.storeSubtitle?.trim()) {
    ctx.font = `400 22px ${BODY_FONT}`;
    ctx.fillStyle = textMuted;
    ctx.fillText(common.storeSubtitle.trim(), padX + 114, 134, innerW - 140);
  }

  // Headline + luminous accent bar
  const headline = (
    data.customHeadline?.trim() || (isSeminovo ? 'Tabela de Seminovos' : 'Tabela de Lacrados')
  ).replace(/\n+/g, ' ');
  const hSize = fitFontSize(ctx, headline, 800, DISPLAY_FONT, 62, 36, innerW);
  ctx.font = `800 ${hSize}px ${DISPLAY_FONT}`;
  ctx.fillStyle = textMain;
  ctx.fillText(headline, padX, 248, innerW);

  drawRoundRect(ctx, padX, 268, 72, 5, 2.5);
  ctx.fillStyle = theme.darkAccent;
  ctx.fill();

  if (hasWarranty) {
    ctx.font = `500 24px ${BODY_FONT}`;
    ctx.fillStyle = textMuted;
    ctx.fillText(data.warrantyNote!.trim(), padX, 316, innerW);
  }

  let cursorY = topHeaderH;
  const rates = getCardBrandRates(common.installmentRates, data.cardBrand);

  const drawDarkRow = (item: QuoteCatalogItem, rowH: number, isFeat: boolean) => {
    ctx.save();
    drawRoundRect(ctx, padX, cursorY, innerW, rowH, 24);
    ctx.fillStyle = isFeat ? theme.darkSoftBg : rowBg;
    ctx.fill();
    ctx.lineWidth = isFeat ? 2 : 1.25;
    ctx.strokeStyle = isFeat ? theme.darkAccent : rowBorder;
    if (isFeat) ctx.globalAlpha = 0.72;
    ctx.stroke();
    ctx.restore();

    const rxPad = 26;
    const xL = padX + rxPad;
    const xR = padX + innerW - rxPad;

    if (showPhoto) {
      const th = compact ? 86 : 98;
      drawCatalogDeviceThumbnail(
        ctx,
        photoMap.get(item.id) || null,
        xL,
        cursorY + (rowH - th) / 2,
        thumbW,
        th,
        isFeat,
        theme,
        true
      );
    }

    const tx = xL + thumbW + thumbGap;
    const modelLabel = `${formatDeviceModelName(item.model)} ${formatStorageCompact(item.storageGb || 128)}`;
    const cFontSize = compact ? 20 : 22;
    const colorLines = layoutColorTokens(
      ctx,
      splitColorNames(item.colors || ''),
      leftColW,
      cFontSize,
      data.showColorDots
    );

    const tSize = fitFontSize(ctx, modelLabel, 800, DISPLAY_FONT, compact ? 28 : 32, 22, leftColW);
    const cBlockH = colorLines.length > 0 ? 10 + colorLines.length * (compact ? 26 : 29) : 0;
    const blockH = tSize + cBlockH;
    const titleY = cursorY + (rowH - blockH) / 2 + tSize * 0.84;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 ${tSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = textMain;
    ctx.fillText(modelLabel, tx, titleY, leftColW);

    if (colorLines.length > 0) {
      drawColorTokenLines(
        ctx,
        colorLines,
        tx,
        titleY + (compact ? 29 : 32),
        compact ? 26 : 29,
        cFontSize,
        textMuted,
        'rgba(255,255,255,0.28)',
        true
      );
    }

    // Right price & installment
    const priceStr = formatQuoteBRL(item.price);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    if (showInst) {
      const inst = calculateInstallment(
        item.price,
        data.installmentCount,
        rates,
        data.applyCardFee,
        common.cardFeeCalculationMode
      );
      const labelStr = data.priceLabel || 'à vista';
      const labelFontSize = compact ? 17 : 19;
      ctx.font = `500 ${labelFontSize}px ${BODY_FONT}`;
      const lw = ctx.measureText(labelStr).width;
      const pSize = fitFontSize(
        ctx,
        priceStr,
        800,
        DISPLAY_FONT,
        compact ? 36 : 40,
        24,
        Math.max(120, rightColW - lw - 10)
      );
      const py = cursorY + rowH * 0.44 + 2;
      // Restore label font because fitFontSize mutates ctx.font while measuring priceStr
      ctx.font = `500 ${labelFontSize}px ${BODY_FONT}`;
      ctx.fillStyle = textMuted;
      ctx.fillText(labelStr, xR, py - 2);
      ctx.font = `800 ${pSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.darkAccent;
      ctx.fillText(priceStr, xR - lw - 10, py);

      const instStr = `${inst.count}× ${formatQuoteBRL(inst.installmentValue, true)}`;
      const iSize = fitFontSize(ctx, instStr, 700, DISPLAY_FONT, compact ? 23 : 26, 18, rightColW);
      ctx.font = `700 ${iSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = '#E4E4E7';
      ctx.fillText(instStr, xR, cursorY + rowH * 0.77);
    } else {
      const pSize = fitFontSize(ctx, priceStr, 800, DISPLAY_FONT, compact ? 40 : 44, 26, rightColW);
      ctx.font = `800 ${pSize}px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.darkAccent;
      ctx.fillText(priceStr, xR, cursorY + rowH / 2 + 4);
      ctx.font = `500 19px ${BODY_FONT}`;
      ctx.fillStyle = textMuted;
      ctx.fillText(data.priceLabel || 'à vista', xR, cursorY + rowH / 2 + 34);
    }

    cursorY += rowH;
  };

  if (validItems.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = `600 28px ${DISPLAY_FONT}`;
    ctx.fillStyle = textMuted;
    ctx.fillText('Adicione aparelhos para montar a tabela', W / 2, cursorY + 110);
  } else {
    regularItems.forEach((item, idx) => {
      drawDarkRow(item, regHeights[idx], false);
      if (idx < regularItems.length - 1) cursorY += rowGap;
    });

    if (featuredItems.length > 0) {
      cursorY += sectionGap;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `800 20px ${DISPLAY_FONT}`;
      ctx.fillStyle = theme.darkAccent;
      ctx.fillText((data.featuredSectionTitle?.trim() || 'Lançamentos').toUpperCase(), padX + 4, cursorY + 32);
      cursorY += featHeaderH;

      featuredItems.forEach((item, idx) => {
        drawDarkRow(item, featHeights[idx], true);
        if (idx < featuredItems.length - 1) cursorY += rowGap;
      });
    }
  }

  // Dark glass footer bar
  const footerY = H - bottomPad - footerH;
  const validityText =
    common.validityLabelOverride !== undefined
      ? common.validityLabelOverride
      : formatValidityDeadline(common.validityHours);
  ctx.save();
  drawRoundRect(ctx, padX, footerY, innerW, footerH, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.stroke();
  ctx.restore();

  ctx.textBaseline = 'middle';
  const fPad = 34;
  if (validityText) {
    ctx.textAlign = 'right';
    ctx.font = `500 20px ${BODY_FONT}`;
    ctx.fillStyle = textMuted;
    ctx.fillText('Válido até', padX + innerW - fPad, footerY + footerH / 2 - 15);
    ctx.font = `700 24px ${DISPLAY_FONT}`;
    ctx.fillStyle = theme.darkAccent;
    ctx.fillText(validityText, padX + innerW - fPad, footerY + footerH / 2 + 17);

    const ctaMaxW = innerW - fPad * 2 - 220;
    ctx.textAlign = 'left';
    const ctaText = common.footerCta.trim() || 'Qualquer dúvida, me chama!';
    const ctaSize = fitFontSize(ctx, ctaText, 700, DISPLAY_FONT, 29, 21, ctaMaxW);
    ctx.font = `700 ${ctaSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = textMain;
    ctx.fillText(ctaText, padX + fPad, footerY + footerH / 2 + 1, ctaMaxW);
  } else {
    ctx.textAlign = 'center';
    const ctaText = common.footerCta.trim() || 'Qualquer dúvida, me chama!';
    const ctaSize = fitFontSize(ctx, ctaText, 700, DISPLAY_FONT, 30, 22, innerW - fPad * 2);
    ctx.font = `700 ${ctaSize}px ${DISPLAY_FONT}`;
    ctx.fillStyle = textMain;
    ctx.fillText(ctaText, padX + innerW / 2, footerY + footerH / 2 + 1, innerW - fPad * 2);
  }
}

export async function renderCatalogQuoteCanvas(
  canvas: HTMLCanvasElement,
  common: QuoteCommonConfig,
  data: QuoteCatalogData
): Promise<void> {
  const tpl: CatalogTemplateId = data.templateId || 'ticket';
  switch (tpl) {
    case 'editorial':
      return renderCatalogEditorialCanvas(canvas, common, data);
    case 'grid':
      return renderCatalogGridCanvas(canvas, common, data);
    case 'compact':
      return renderCatalogCompactCanvas(canvas, common, data);
    case 'dark_premium':
      return renderCatalogDarkPremiumCanvas(canvas, common, data);
    case 'ticket':
    default:
      return renderCatalogTicketCanvas(canvas, common, data);
  }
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
  model?: string,
  catalogCondition?: 'lacrado' | 'seminovo',
  catalogTemplate?: CatalogTemplateId
): string {
  const slugify = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);

  if (mode === 'catalog') {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const slug = catalogCondition === 'seminovo' ? 'seminovos' : 'lacrados';
    const tplSuffix = catalogTemplate && catalogTemplate !== 'ticket' ? `-${catalogTemplate.replace('_', '-')}` : '';
    return `tabela-${slug}${tplSuffix}-${dd}-${mm}.png`;
  }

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
