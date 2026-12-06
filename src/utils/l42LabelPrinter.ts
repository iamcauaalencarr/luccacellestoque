import type { DeviceItem, LabelStyleId } from '../types';
import { formatBRL, formatDeviceModelName, formatStorage, formatTitleName } from './formatters';
import { getDeviceShortCode, type LabelPreset } from './niimbotLabelCanvas';

export interface L42RollPreset {
  id: string;
  label: string;
  shortTag: string;
  description: string;
  widthMm: number;
  heightMm: number;
  columns: 1 | 2 | 3;
  defaultGapMm: number;
}

export const L42_ROLL_PRESETS: L42RollPreset[] = [
  {
    id: '33x22-3col',
    label: '33 × 22 mm · 3 colunas',
    shortTag: '33×22 (3 col)',
    description: 'Rolo padrão 3 colunas Elgin L42 Pro / Argox',
    widthMm: 33,
    heightMm: 22,
    columns: 3,
    defaultGapMm: 2.5,
  },
  {
    id: '33x21-3col',
    label: '33 × 21 mm · 3 colunas',
    shortTag: '33×21 (3 col)',
    description: 'Rolo 3 colunas compacto (33×21 mm)',
    widthMm: 33,
    heightMm: 21,
    columns: 3,
    defaultGapMm: 2.5,
  },
  {
    id: '30x20-3col',
    label: '30 × 20 mm · 3 colunas',
    shortTag: '30×20 (3 col)',
    description: 'Rolo 3 colunas mini (30×20 mm)',
    widthMm: 30,
    heightMm: 20,
    columns: 3,
    defaultGapMm: 2.5,
  },
  {
    id: '40x25-2col',
    label: '40 × 25 mm · 2 colunas',
    shortTag: '40×25 (2 col)',
    description: 'Rolo 2 colunas médio (40×25 mm)',
    widthMm: 40,
    heightMm: 25,
    columns: 2,
    defaultGapMm: 3,
  },
  {
    id: '50x30-1col',
    label: '50 × 30 mm · 1 coluna',
    shortTag: '50×30 (1 col)',
    description: 'Rolo 1 coluna padrão (50×30 mm)',
    widthMm: 50,
    heightMm: 30,
    columns: 1,
    defaultGapMm: 0,
  },
  {
    id: '60x40-1col',
    label: '60 × 40 mm · 1 coluna',
    shortTag: '60×40 (1 col)',
    description: 'Rolo 1 coluna grande (60×40 mm)',
    widthMm: 60,
    heightMm: 40,
    columns: 1,
    defaultGapMm: 0,
  },
];

export interface L42CalibrationConfig {
  presetId: string;
  gapMm: number;
  offsetXMm: number;
  offsetYMm: number;
}

const STORAGE_KEY = 'luccacell_l42_calibration_v1';

export const DEFAULT_L42_CALIBRATION: L42CalibrationConfig = {
  presetId: '33x22-3col',
  gapMm: 2.5,
  offsetXMm: 0,
  offsetYMm: 0,
};

export function loadL42Calibration(): L42CalibrationConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_L42_CALIBRATION };
    const parsed = JSON.parse(raw) as Partial<L42CalibrationConfig>;
    const validPreset = L42_ROLL_PRESETS.some((p) => p.id === parsed.presetId);
    return {
      presetId: validPreset && parsed.presetId ? parsed.presetId : DEFAULT_L42_CALIBRATION.presetId,
      gapMm:
        typeof parsed.gapMm === 'number' && Number.isFinite(parsed.gapMm)
          ? Math.max(0, Math.min(8, parsed.gapMm))
          : DEFAULT_L42_CALIBRATION.gapMm,
      offsetXMm:
        typeof parsed.offsetXMm === 'number' && Number.isFinite(parsed.offsetXMm)
          ? Math.max(-6, Math.min(6, parsed.offsetXMm))
          : 0,
      offsetYMm:
        typeof parsed.offsetYMm === 'number' && Number.isFinite(parsed.offsetYMm)
          ? Math.max(-6, Math.min(6, parsed.offsetYMm))
          : 0,
    };
  } catch {
    return { ...DEFAULT_L42_CALIBRATION };
  }
}

export function saveL42Calibration(config: L42CalibrationConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function getL42PresetById(id: string): L42RollPreset {
  return L42_ROLL_PRESETS.find((p) => p.id === id) || L42_ROLL_PRESETS[0];
}

export function toRenderLabelPreset(l42: L42RollPreset): LabelPreset {
  return {
    id: '30x20',
    label: l42.label,
    modelHint: l42.description,
    widthMm: l42.widthMm,
    heightMm: l42.heightMm,
    compact: false,
  };
}

export function getL42RowWidthMm(preset: L42RollPreset, gapMm: number): number {
  const effectiveGap = preset.columns > 1 ? gapMm : 0;
  return Number((preset.widthMm * preset.columns + effectiveGap * (preset.columns - 1)).toFixed(2));
}

export interface BatchLabelUnit {
  unitKey: string;
  device: DeviceItem;
  color: string;
}

export function buildLabelRows(
  units: BatchLabelUnit[],
  columns: 1 | 2 | 3,
  skipInitialColumns = 0
): (BatchLabelUnit | null)[][] {
  if (units.length === 0) return [];
  const safeSkip = columns > 1 ? Math.max(0, Math.min(columns - 1, skipInitialColumns)) : 0;
  const padded: (BatchLabelUnit | null)[] = [
    ...Array.from({ length: safeSkip }, () => null),
    ...units,
  ];
  const rows: (BatchLabelUnit | null)[][] = [];
  for (let i = 0; i < padded.length; i += columns) {
    const slice = padded.slice(i, i + columns);
    while (slice.length < columns) {
      slice.push(null);
    }
    rows.push(slice);
  }
  return rows;
}

function zplSafe(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\^~\\]/g, ' ')
    .trim();
}

/**
 * Gera comandos ZPL2 (203 dpi = 8 dots/mm) compatíveis nativamente com Elgin L42 Pro Full.
 */
export function generateL42Zpl(
  rows: (BatchLabelUnit | null)[][],
  preset: L42RollPreset,
  calibration: L42CalibrationConfig,
  options: {
    styleId: LabelStyleId;
    storeHeading: string;
    showStore: boolean;
    showPrice: boolean;
    showBarcode: boolean;
    labelPrefix: string;
  }
): string {
  const dotsPerMm = 8; // 203 dpi
  const labelW = Math.round(preset.widthMm * dotsPerMm);
  const labelH = Math.round(preset.heightMm * dotsPerMm);
  const gapDots = preset.columns > 1 ? Math.round(calibration.gapMm * dotsPerMm) : 0;
  const rowWidthDots = labelW * preset.columns + gapDots * Math.max(0, preset.columns - 1);
  const offsetX = Math.round(calibration.offsetXMm * dotsPerMm);
  const offsetY = Math.round(calibration.offsetYMm * dotsPerMm);
  const isMini = preset.widthMm <= 35;

  const blocks: string[] = [];

  for (const row of rows) {
    const lines: string[] = [
      '^XA',
      '^CI28',
      `^PW${rowWidthDots}`,
      `^LL${labelH}`,
      `^LH${Math.max(0, offsetX)},${Math.max(0, offsetY)}`,
    ];

    row.forEach((unit, colIdx) => {
      if (!unit) return;
      const x0 = colIdx * (labelW + gapDots);
      const pad = isMini ? 10 : 14;
      const innerW = labelW - pad * 2;
      const effectiveDevice: DeviceItem = { ...unit.device, color: unit.color };
      const model = zplSafe(formatDeviceModelName(effectiveDevice.model));
      const cond = effectiveDevice.condition === 'lacrado' ? 'LACRADO' : 'SEMINOVO';
      const specs = zplSafe(
        `${formatStorage(effectiveDevice.storageGb)} - ${formatTitleName(effectiveDevice.color)} - Bat ${effectiveDevice.batteryHealth}%`
      );
      const price = zplSafe(formatBRL(effectiveDevice.price));
      const shortCode = zplSafe(getDeviceShortCode(effectiveDevice, options.labelPrefix));
      const headerLeft = zplSafe(options.showStore ? options.storeHeading : shortCode);

      if (options.styleId === 'boutique' || options.styleId === 'vitrine' || options.styleId === 'ficha') {
        lines.push(`^FO${x0 + 4},4^GB${labelW - 8},${labelH - 8},2,B,4^FS`);
      }

      if (options.styleId === 'boutique') {
        const barH = isMini ? 24 : 28;
        lines.push(`^FO${x0 + 4},4^GB${labelW - 8},${barH},${barH},B,0^FS`);
        lines.push(`^FO${x0 + pad},9^FR^A0N,16,16^FD${headerLeft.slice(0, 16)}^FS`);
        lines.push(`^FO${x0 + labelW - pad - 74},10^FR^A0N,14,14^FD${cond}^FS`);
      } else {
        lines.push(`^FO${x0 + pad},10^A0N,15,15^FD${headerLeft.slice(0, 16)}^FS`);
        lines.push(`^FO${x0 + labelW - pad - 74},10^A0N,14,14^FD${cond}^FS`);
      }

      const modelY = options.styleId === 'boutique' ? 34 : 30;
      lines.push(`^FO${x0 + pad},${modelY}^A0N,22,22^FB${innerW},1,0,L,0^FD${model}^FS`);
      lines.push(`^FO${x0 + pad},${modelY + 24}^A0N,15,15^FB${innerW},1,0,L,0^FD${specs}^FS`);

      if (options.showPrice) {
        const priceY = options.showBarcode ? modelY + 46 : labelH - 44;
        if (options.styleId === 'vitrine') {
          lines.push(`^FO${x0 + pad},${priceY - 2}^GB${innerW},30,30,B,4^FS`);
          lines.push(`^FO${x0 + pad},${priceY + 4}^FR^A0N,22,22^FB${innerW},1,0,C,0^FD${price}^FS`);
        } else {
          lines.push(`^FO${x0 + pad},${priceY}^A0N,26,26^FD${price}^FS`);
        }
      }

      if (options.showBarcode) {
        const barY = labelH - (isMini ? 48 : 58);
        const barH = isMini ? 26 : 36;
        lines.push(`^FO${x0 + pad + 8},${barY}^BY1,2,${barH}^BCN,${barH},Y,N,N^FD${shortCode}^FS`);
      }
    });

    lines.push('^XZ');
    blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n');
}
