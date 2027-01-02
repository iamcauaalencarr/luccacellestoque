export type ScrewDriverType = 'pentalobe' | 'tripoint' | 'phillips' | 'standoff';

export type ScrewRiskLevel = 'normal' | 'atencao' | 'critico';

export type ScrewZoneId =
  | 'inferior'
  | 'bateria'
  | 'display'
  | 'frontal'
  | 'camera'
  | 'placa'
  | 'taptic'
  | 'alto_falante'
  | 'dock_carga'
  | 'antenas'
  | 'botoes'
  | 'traseira';

export type ScrewMapView = 'frente' | 'traseira';

export interface ScrewSpec {
  id: string;
  /** Coordenada horizontal (0–100) relativa ao chassi do desenho */
  x: number;
  /** Coordenada vertical (0–100) relativa ao chassi do desenho */
  y: number;
  view: ScrewMapView;
  zoneId: ScrewZoneId;
  type: ScrewDriverType;
  driverLabel: string;
  lengthMm: number;
  label: string;
  risk: ScrewRiskLevel;
  note?: string;
  nonMagnetic?: boolean;
}

export interface ChassisZoneRect {
  zoneId: ScrewZoneId;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  view: ScrewMapView;
  dashed?: boolean;
}

export interface IphoneScrewMapModel {
  id: string;
  name: string;
  shortName: string;
  family: '16' | '15' | '14' | '13' | '12' | '11' | 'X/XS/XR' | '8/SE';
  year: string;
  screenOpens: 'esquerda' | 'direita';
  dualEntry?: boolean;
  portType: 'Lightning' | 'USB-C';
  topCutout: 'home' | 'notch_wide' | 'notch_narrow' | 'dynamic_island';
  cameraLayout: 'single' | 'dual_vert' | 'dual_diag' | 'triple';
  openingNote: string;
  criticalWarning: string;
  quickTips: string[];
  matchKeywords: string[];
  zones: ChassisZoneRect[];
  screws: ScrewSpec[];
}

export const SCREW_DRIVER_META: Record<
  ScrewDriverType,
  {
    label: string;
    shortLabel: string;
    bitSize: string;
    color: string;
    bg: string;
    border: string;
    description: string;
  }
> = {
  pentalobe: {
    label: 'Pentalobe P2',
    shortLabel: 'P2',
    bitSize: '0.8 mm',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.45)',
    description: 'Estrela de 5 pontas — parafusos externos inferiores.',
  },
  tripoint: {
    label: 'Tri-point Y000',
    shortLabel: 'Y000',
    bitSize: '0.6 mm',
    color: '#38BDF8',
    bg: 'rgba(56, 189, 248, 0.16)',
    border: 'rgba(56, 189, 248, 0.45)',
    description: 'Chave Y de 3 pontas — blindagens internas, câmera e algumas travas.',
  },
  phillips: {
    label: 'Phillips PH000',
    shortLabel: 'PH000',
    bitSize: '1.2–1.5 mm',
    color: '#A78BFA',
    bg: 'rgba(167, 139, 250, 0.16)',
    border: 'rgba(167, 139, 250, 0.45)',
    description: 'Chave cruzada fina — placa lógica, dock de carga, Taptic, falante e botões.',
  },
  standoff: {
    label: 'Standoff',
    shortLabel: 'Standoff',
    bitSize: 'Fenda / Bucha',
    color: '#34D399',
    bg: 'rgba(52, 211, 153, 0.16)',
    border: 'rgba(52, 211, 153, 0.45)',
    description: 'Parafuso-bucha (rosca dupla) que prende a placa ao chassi.',
  },
};

export const SCREW_ZONE_LABELS: Record<ScrewZoneId, string> = {
  inferior: 'Externos (P2)',
  bateria: 'Bateria',
  display: 'Display',
  frontal: 'Sensor / Face ID',
  camera: 'Câmera',
  placa: 'Placa Lógica',
  taptic: 'Taptic Engine',
  alto_falante: 'Alto-falante',
  dock_carga: 'Dock de Carga',
  antenas: 'Antenas / Wi-Fi',
  botoes: 'Botões / Flexes',
  traseira: 'Tampa Traseira',
};

export const SCREW_ZONE_ORDER: ScrewZoneId[] = [
  'inferior',
  'bateria',
  'display',
  'frontal',
  'placa',
  'camera',
  'taptic',
  'alto_falante',
  'dock_carga',
  'antenas',
  'botoes',
  'traseira',
];

export const LENGTH_BUCKETS: {
  id: string;
  label: string;
  min: number;
  max: number;
  color: string;
}[] = [
  { id: 'micro', label: '≤ 1.3 mm', min: 0, max: 1.35, color: '#38BDF8' },
  { id: 'short', label: '1.4–1.8 mm', min: 1.35, max: 1.85, color: '#34D399' },
  { id: 'medium', label: '1.9–2.5 mm', min: 1.85, max: 2.55, color: '#D4AF37' },
  { id: 'long', label: '2.6–3.9 mm', min: 2.55, max: 3.95, color: '#F97316' },
  { id: 'pentalobe', label: '≥ 4.0 mm', min: 3.95, max: 20, color: '#F43F5E' },
];

export function getLengthColor(lengthMm: number): string {
  const bucket = LENGTH_BUCKETS.find((b) => lengthMm >= b.min && lengthMm < b.max);
  return bucket?.color || '#D4AF37';
}

export function getLengthBucketLabel(lengthMm: number): string {
  const bucket = LENGTH_BUCKETS.find((b) => lengthMm >= b.min && lengthMm < b.max);
  return bucket?.label || `${lengthMm} mm`;
}

// ── Helpers para os 2 parafusos externos inferiores (P2) ──────────────────────
const p2Pair = (lengthMm: number, portName: 'Lightning' | 'USB-C'): ScrewSpec[] => [
  {
    id: 'P1', x: 37, y: 97.2, view: 'frente', zoneId: 'inferior', type: 'pentalobe',
    driverLabel: 'P2 (0.8)', lengthMm,
    label: `Pentalobe esquerdo (${portName})`, risk: 'normal',
    note: 'Primeiro parafuso a remover na abertura e último a voltar ao fechar.',
  },
  {
    id: 'P2', x: 63, y: 97.2, view: 'frente', zoneId: 'inferior', type: 'pentalobe',
    driverLabel: 'P2 (0.8)', lengthMm,
    label: `Pentalobe direito (${portName})`, risk: 'normal',
    note: 'Mesmo tamanho do esquerdo. Confira o alinhamento da tela antes de apertar.',
  },
];

// ── Zonas completas (chassi direito: iPhone 8, SE, X, XR, XS, 11, 11 Pro) ─────
const fullRightOpenZones: ChassisZoneRect[] = [
  { zoneId: 'antenas', label: 'Antena Sup. / Wi-Fi', x: 12, y: 6.5, w: 42, h: 7.5, rx: 1.8, view: 'frente', dashed: true },
  { zoneId: 'frontal', label: 'Sensor / Face ID', x: 56, y: 9, w: 32, h: 12.5, rx: 2, view: 'frente' },
  { zoneId: 'camera', label: 'Câmera Traseira', x: 12, y: 15, w: 36, h: 13.5, rx: 2.5, view: 'frente', dashed: true },
  { zoneId: 'botoes', label: 'Flex Lateral', x: 10, y: 31, w: 12, h: 35, rx: 1.8, view: 'frente', dashed: true },
  { zoneId: 'placa', label: 'Placa Lógica', x: 54, y: 23, w: 36, h: 48.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'display', label: 'Blind. Display', x: 58, y: 29, w: 27, h: 14, rx: 1.8, view: 'frente' },
  { zoneId: 'bateria', label: 'Blind. Bateria', x: 58, y: 47, w: 27, h: 12, rx: 1.8, view: 'frente' },
  { zoneId: 'taptic', label: 'Taptic Engine', x: 12, y: 72.5, w: 36, h: 11.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'alto_falante', label: 'Alto-falante', x: 51, y: 72.5, w: 39, h: 11.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'dock_carga', label: 'Dock de Carga / Mic.', x: 12, y: 85.2, w: 78, h: 9.2, rx: 2, view: 'frente', dashed: true },
];

// ── Zonas completas (chassi esquerdo: iPhone 12 até 16 Pro Max) ───────────────
const fullLeftOpenZones: ChassisZoneRect[] = [
  { zoneId: 'antenas', label: 'Antena Sup. / Wi-Fi', x: 46, y: 6.5, w: 42, h: 7.5, rx: 1.8, view: 'frente', dashed: true },
  { zoneId: 'frontal', label: 'Sensor / Face ID', x: 12, y: 9, w: 32, h: 12.5, rx: 2, view: 'frente' },
  { zoneId: 'camera', label: 'Câmera Traseira', x: 52, y: 15, w: 36, h: 13.5, rx: 2.5, view: 'frente', dashed: true },
  { zoneId: 'placa', label: 'Placa Lógica', x: 10, y: 23, w: 36, h: 48.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'display', label: 'Blind. Display', x: 15, y: 29, w: 27, h: 14, rx: 1.8, view: 'frente' },
  { zoneId: 'bateria', label: 'Blind. Bateria', x: 15, y: 47, w: 27, h: 12, rx: 1.8, view: 'frente' },
  { zoneId: 'botoes', label: 'Flex Lateral', x: 78, y: 31, w: 12, h: 35, rx: 1.8, view: 'frente', dashed: true },
  { zoneId: 'alto_falante', label: 'Alto-falante', x: 10, y: 72.5, w: 39, h: 11.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'taptic', label: 'Taptic Engine', x: 52, y: 72.5, w: 36, h: 11.5, rx: 2, view: 'frente', dashed: true },
  { zoneId: 'dock_carga', label: 'Dock de Carga / Mic.', x: 12, y: 85.2, w: 78, h: 9.2, rx: 2, view: 'frente', dashed: true },
];

// ── Zonas traseiras (dupla abertura: 14, 15, 15 Pro, 16) ──────────────────────
const dualEntryBackZones: ChassisZoneRect[] = [
  { zoneId: 'camera', label: 'Módulo Câmera', x: 14, y: 11, w: 34, h: 19, rx: 3.5, view: 'traseira', dashed: true },
  { zoneId: 'antenas', label: 'Antena / Flash', x: 54, y: 13, w: 30, h: 11, rx: 2, view: 'traseira', dashed: true },
  { zoneId: 'traseira', label: 'Blindagem Tampa Traseira', x: 16, y: 55, w: 28, h: 17, rx: 2, view: 'traseira' },
  { zoneId: 'bateria', label: 'Travas Bateria / Bobina', x: 48, y: 38, w: 38, h: 38, rx: 3, view: 'traseira', dashed: true },
  { zoneId: 'dock_carga', label: 'Base Inferior / Terra', x: 16, y: 79, w: 68, h: 12, rx: 2, view: 'traseira', dashed: true },
];

// ── Subconjuntos de desmontagem completa (carcaça direita: 8–11 Pro) ──────────
function chassisInternalRight(opts: {
  dockPort: 'Lightning';
  hasLidar?: boolean;
  nonMagCam?: boolean;
}): ScrewSpec[] {
  return [
    // Câmera traseira (4 parafusos)
    { id: 'C1', x: 16, y: 19.5, view: 'frente', zoneId: 'camera', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. esq. blindagem câmera', risk: 'normal', nonMagnetic: opts.nonMagCam },
    { id: 'C2', x: 42, y: 19.5, view: 'frente', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Sup. dir. câmera', risk: 'atencao', nonMagnetic: opts.nonMagCam, note: 'Segura a aba de aterramento junto ao módulo da câmera.' },
    { id: 'C3', x: 16, y: 26, view: 'frente', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Inf. esq. câmera', risk: 'normal' },
    { id: 'C4', x: 41, y: 26, view: 'frente', zoneId: 'camera', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. dir. trava câmera', risk: 'normal' },

    // Placa lógica (fixação ao chassi — 6 parafusos fora as blindagens)
    { id: 'L1', x: 58, y: 25.5, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.3, label: 'Standoff sup. esq. placa', risk: 'critico', note: 'Use chave standoff adequada para não danificar a rosca.' },
    { id: 'L2', x: 84, y: 25.5, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.7, label: 'Fixação sup. dir. placa', risk: 'normal' },
    { id: 'L3', x: 57, y: 42, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.5, label: 'Standoff central placa', risk: 'critico' },
    { id: 'L4', x: 86, y: 44, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Aterramento lateral dir. placa', risk: 'normal' },
    { id: 'L5', x: 59, y: 63.5, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.6, label: 'Standoff inf. esq. placa', risk: 'critico', note: 'Fixa também a guia da gaveta do chip / blindagem RF.' },
    { id: 'L6', x: 82, y: 65, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Fixação inf. dir. placa', risk: 'normal' },
    { id: 'L7', x: 70, y: 69, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Clip terra coaxial placa', risk: 'atencao', nonMagnetic: true },

    // Antenas superiores / Wi-Fi / Flash / Diverter (4 parafusos)
    { id: 'A1', x: 16, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Esq. antena Wi-Fi / GPS', risk: 'normal', nonMagnetic: true },
    { id: 'A2', x: 29, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Centro antena superior', risk: 'normal' },
    { id: 'A3', x: 42, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Dir. clipe flash / microfone', risk: 'normal' },
    { id: 'A4', x: 50, y: 11.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.1, label: 'Trava coaxial sup.', risk: 'normal' },

    // Botões laterais / Flex volume, mudo e trava de carcaça (4 parafusos)
    { id: 'BT1', x: 15, y: 36, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Trava chave silêncio (mudo)', risk: 'normal', nonMagnetic: true },
    { id: 'BT2', x: 15, y: 45, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Suporte volume (+)', risk: 'normal' },
    { id: 'BT3', x: 15, y: 54, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Suporte volume (−)', risk: 'normal' },
    { id: 'BT4', x: 87.5, y: 54, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Suporte botão Power (dir.)', risk: 'normal' },

    // Taptic Engine (3 parafusos)
    { id: 'T1', x: 16.5, y: 76.5, view: 'frente', zoneId: 'taptic', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Sup. esq. Taptic Engine', risk: 'normal' },
    { id: 'T2', x: 42, y: 76.5, view: 'frente', zoneId: 'taptic', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.2, label: 'Standoff dir. Taptic', risk: 'atencao', note: 'Recebe também a ponta do conector/blindagem lateral.' },
    { id: 'T3', x: 29, y: 81.5, view: 'frente', zoneId: 'taptic', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Inf. central Taptic Engine', risk: 'normal' },

    // Alto-falante inferior (4 parafusos)
    { id: 'S1', x: 56, y: 76, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Sup. esq. alto-falante', risk: 'normal' },
    { id: 'S2', x: 73, y: 76, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Sup. centro alto-falante', risk: 'normal' },
    { id: 'S3', x: 85, y: 78, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.4, label: 'Dir. longo alto-falante', risk: 'atencao', note: 'Mais longo que os demais do alto-falante.' },
    { id: 'S4', x: 63, y: 81.8, view: 'frente', zoneId: 'alto_falante', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.9, label: 'Inf. alto-falante / vedação', risk: 'normal' },

    // Dock de Carga / Microfones / Antena inferior (6 parafusos)
    { id: 'DK1', x: 17, y: 88.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.7, label: 'Esq. microfone / barométrico', risk: 'normal' },
    { id: 'DK2', x: 29, y: 90.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.1, label: 'Aterramento esq. dock', risk: 'normal' },
    { id: 'DK3', x: 43, y: 89, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.7, label: `Fixação esq. porta ${opts.dockPort}`, risk: 'atencao', note: 'Parafuso estrutural longo que prende o conector ao chassi.' },
    { id: 'DK4', x: 57, y: 89, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.7, label: `Fixação dir. porta ${opts.dockPort}`, risk: 'atencao' },
    { id: 'DK5', x: 71, y: 90.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Aterramento dir. dock', risk: 'normal' },
    { id: 'DK6', x: 84, y: 88.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Dir. antena celular inferior', risk: 'normal' },
  ];
}

// ── Subconjuntos de desmontagem completa (carcaça esquerda: 12–16 Pro) ────────
function chassisInternalLeft(opts: {
  dockPort: 'Lightning' | 'USB-C';
  hasLidar?: boolean;
  cameraControlBtn?: boolean;
}): ScrewSpec[] {
  return [
    // Câmera traseira (4 parafusos)
    { id: 'C1', x: 57, y: 19.5, view: 'frente', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: opts.hasLidar ? 'Sup. esq. câmera / LiDAR' : 'Sup. esq. câmera', risk: 'atencao', nonMagnetic: true },
    { id: 'C2', x: 83, y: 19.5, view: 'frente', zoneId: 'camera', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. blindagem câmera', risk: 'normal', nonMagnetic: true },
    { id: 'C3', x: 57, y: 26, view: 'frente', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Inf. esq. câmera', risk: 'normal' },
    { id: 'C4', x: 83, y: 26, view: 'frente', zoneId: 'camera', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. dir. trava câmera', risk: 'normal' },

    // Placa lógica (fixação ao chassi — 7 parafusos fora as blindagens)
    { id: 'L1', x: 15, y: 25.5, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.7, label: 'Fixação sup. esq. placa', risk: 'normal' },
    { id: 'L2', x: 41, y: 25.5, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.3, label: 'Standoff sup. dir. placa', risk: 'critico', note: 'Use chave standoff adequada para não espanar.' },
    { id: 'L3', x: 43, y: 41, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.5, label: 'Standoff central placa', risk: 'critico' },
    { id: 'L4', x: 13.5, y: 44, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Aterramento lateral esq. placa', risk: 'normal' },
    { id: 'L5', x: 41, y: 63.5, view: 'frente', zoneId: 'placa', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.6, label: 'Standoff inf. dir. placa', risk: 'critico' },
    { id: 'L6', x: 16, y: 65, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Fixação inf. esq. placa', risk: 'normal' },
    { id: 'L7', x: 29, y: 69, view: 'frente', zoneId: 'placa', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Clip terra antena placa', risk: 'atencao', nonMagnetic: true },

    // Antenas superiores / Wi-Fi / Flash / 5G (4 parafusos)
    { id: 'A1', x: 50, y: 11.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.1, label: 'Trava coaxial sup.', risk: 'normal' },
    { id: 'A2', x: 61, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Clipe flash / microfone tras.', risk: 'normal' },
    { id: 'A3', x: 73, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Centro antena superior', risk: 'normal' },
    { id: 'A4', x: 84, y: 10.5, view: 'frente', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Dir. antena Wi-Fi / GPS', risk: 'normal', nonMagnetic: true },

    // Botões laterais / Flex volume, Ação/Mudo, Power (4–5 parafusos)
    { id: 'BT1', x: 12.5, y: 54, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Suporte botão Ação / Mudo (esq.)', risk: 'normal', nonMagnetic: true },
    { id: 'BT2', x: 84, y: 36, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Suporte volume (+)', risk: 'normal' },
    { id: 'BT3', x: 84, y: 46, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Suporte volume (−)', risk: 'normal' },
    { id: 'BT4', x: 84, y: 57, view: 'frente', zoneId: 'botoes', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: opts.cameraControlBtn ? 'Flex Controle da Câmera / Power' : 'Suporte botão Power (dir.)', risk: opts.cameraControlBtn ? 'atencao' : 'normal' },

    // Alto-falante inferior (esquerda nos 12–16!)
    { id: 'S1', x: 14, y: 78, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.4, label: 'Esq. longo alto-falante', risk: 'atencao', note: 'Mais longo que os demais do alto-falante.' },
    { id: 'S2', x: 26, y: 76, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Sup. centro alto-falante', risk: 'normal' },
    { id: 'S3', x: 43, y: 76, view: 'frente', zoneId: 'alto_falante', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Sup. dir. alto-falante', risk: 'normal' },
    { id: 'S4', x: 35, y: 81.8, view: 'frente', zoneId: 'alto_falante', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.9, label: 'Inf. alto-falante / vedação', risk: 'normal' },

    // Taptic Engine (direita nos 12–16!)
    { id: 'T1', x: 57, y: 76.5, view: 'frente', zoneId: 'taptic', type: 'standoff', driverLabel: 'Standoff', lengthMm: 2.2, label: 'Standoff esq. Taptic', risk: 'atencao' },
    { id: 'T2', x: 83, y: 76.5, view: 'frente', zoneId: 'taptic', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Sup. dir. Taptic Engine', risk: 'normal' },
    { id: 'T3', x: 70, y: 81.5, view: 'frente', zoneId: 'taptic', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Inf. central Taptic Engine', risk: 'normal' },

    // Dock de Carga / Microfones / Antena inferior (6 parafusos)
    { id: 'DK1', x: 17, y: 88.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Esq. antena celular inferior', risk: 'normal' },
    { id: 'DK2', x: 29, y: 90.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.9, label: 'Aterramento esq. dock', risk: 'normal' },
    { id: 'DK3', x: 43, y: 89, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.7, label: `Fixação esq. porta ${opts.dockPort}`, risk: 'atencao', note: 'Parafuso estrutural longo da porta de carga.' },
    { id: 'DK4', x: 57, y: 89, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.7, label: `Fixação dir. porta ${opts.dockPort}`, risk: 'atencao' },
    { id: 'DK5', x: 71, y: 90.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.1, label: 'Aterramento dir. dock', risk: 'normal' },
    { id: 'DK6', x: 84, y: 88.5, view: 'frente', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.7, label: 'Dir. microfone / barométrico', risk: 'normal' },
  ];
}

// ── Subconjunto traseiro completo para modelos de dupla abertura (14/15/16) ──
function backEntryScrews(pro: boolean): ScrewSpec[] {
  return [
    { id: 'TR1', x: 20, y: 58.5, view: 'traseira', zoneId: 'traseira', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. blindagem MagSafe/bateria', risk: 'atencao', note: 'Cobre o conector do vidro traseiro — remova antes de puxar a tampa.' },
    { id: 'TR2', x: 39, y: 58.5, view: 'traseira', zoneId: 'traseira', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: pro ? 1.6 : 1.3, label: 'Sup. dir. blindagem MagSafe', risk: pro ? 'critico' : 'normal', note: pro ? 'Mais longo (1.6 mm) — não trocar com 1.1 mm.' : undefined },
    { id: 'TR3', x: 20, y: 69, view: 'traseira', zoneId: 'traseira', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. blindagem traseira', risk: 'normal' },
    { id: 'TR4', x: 39, y: 69, view: 'traseira', zoneId: 'traseira', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: pro ? 1.3 : 1.6, label: 'Inf. dir. blindagem traseira', risk: pro ? 'normal' : 'critico' },
    { id: 'CB1', x: 22, y: 17.5, view: 'traseira', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: pro ? 1.8 : 1.7, label: 'Sup. módulo câmera traseira', risk: 'atencao', nonMagnetic: true },
    { id: 'CB2', x: 40, y: 17.5, view: 'traseira', zoneId: 'camera', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Trava lateral câmera', risk: 'normal' },
    { id: 'CB3', x: 30, y: 26.5, view: 'traseira', zoneId: 'camera', type: 'phillips', driverLabel: 'PH000', lengthMm: pro ? 2.0 : 1.9, label: 'Inf. módulo câmera / LiDAR', risk: 'atencao' },
    { id: 'AB1', x: 60, y: 18.5, view: 'traseira', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Esq. suporte flash / mic traseiro', risk: 'normal' },
    { id: 'AB2', x: 77, y: 18.5, view: 'traseira', zoneId: 'antenas', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Dir. antena traseira', risk: 'normal' },
    { id: 'BB1', x: 54, y: 44, view: 'traseira', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Trava sup. bobina / bateria', risk: 'normal' },
    { id: 'BB2', x: 78, y: 69, view: 'traseira', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.5, label: 'Trava inf. bateria / guia', risk: 'normal' },
    { id: 'DB1', x: 26, y: 84.5, view: 'traseira', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Aterramento inf. esq. tampa', risk: 'normal' },
    { id: 'DB2', x: 74, y: 84.5, view: 'traseira', zoneId: 'dock_carga', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.8, label: 'Aterramento inf. dir. tampa', risk: 'normal' },
  ];
}

export const IPHONE_SCREW_MAPS: IphoneScrewMapModel[] = [
  // ── iPhone 8 / SE (2ª e 3ª) ────────────────────────────────────────────────
  {
    id: 'iphone-8-se',
    name: 'iPhone 8 / SE (2ª e 3ª ger.)',
    shortName: '8 / SE 2-3',
    family: '8/SE',
    year: '2017–2022',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'home',
    cameraLayout: 'single',
    openingNote: 'A tela abre para a direita. Inclui todos os parafusos internos: blindagens, placa lógica, câmera, botões, Taptic, alto-falante, antenas e dock Lightning.',
    criticalWarning: 'A blindagem inferior da bateria mistura 1.3 mm e 2.8 mm — inverter causa dano imediato na placa (LSD).',
    quickTips: [
      'Retire os 2 P2 inferiores (6.7 mm) antes de abrir a tela.',
      'Solte primeiro a blindagem da bateria (4x PH000) e desconecte a bateria.',
      'O botão Home é pareado ao Touch ID: transfira com máxima atenção.',
    ],
    matchKeywords: ['iphone 8', 'iphone se', 'se 2', 'se 3', 'se2', 'se3', 'se 2020', 'se 2022'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.7, 'Lightning'),
      { id: 'B1', x: 63, y: 50, view: 'frente', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Sup. esq. blindagem bateria', risk: 'atencao', note: 'Curto 1.3 mm — não trocar por 2.8 mm.' },
      { id: 'B2', x: 80, y: 50, view: 'frente', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Sup. dir. blindagem bateria', risk: 'atencao' },
      { id: 'B3', x: 63, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.8, label: 'Inf. esq. bateria (LONGO 2.8 mm)', risk: 'critico', note: 'Mais longo! Risco de perfurar a placa se posto nos furos superiores.' },
      { id: 'B4', x: 80, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Inf. dir. blindagem bateria', risk: 'normal' },
      { id: 'D1', x: 63, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. esq. blindagem display', risk: 'normal' },
      { id: 'D2', x: 80, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. blindagem display', risk: 'normal' },
      { id: 'D3', x: 71.5, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. auricular / sensor', risk: 'normal' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 2.1, label: 'Centro longo auricular', risk: 'atencao' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. auricular / câmera frontal', risk: 'normal' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Trava inf. auricular', risk: 'normal' },
      ...chassisInternalRight({ dockPort: 'Lightning' }),
    ],
  },

  // ── iPhone X ───────────────────────────────────────────────────────────────
  {
    id: 'iphone-x',
    name: 'iPhone X',
    shortName: 'iPhone X',
    family: 'X/XS/XR',
    year: '2017',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'dual_vert',
    openingNote: 'A tela abre para a direita. Todos os parafusos da desmontagem completa mapeados: blindagens, placa, câmera dupla, Face ID, Taptic, falante, antenas, botões e dock.',
    criticalWarning: 'Blindagem vertical mistura parafusos de 1.1 mm, 3.1 mm e 3.7 mm. Cuidado extremo ao mexer no Face ID.',
    quickTips: [
      'A blindagem principal une display e bateria com 5 parafusos Y000 misturados.',
      'Desconecte a bateria antes de levantar os conectores OLED.',
      'Evite álcool direto no Flood Illuminator do Face ID.',
    ],
    matchKeywords: ['iphone x ', 'iphone x', 'apple x'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.9, 'Lightning'),
      { id: 'D1', x: 63, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. blindagem principal', risk: 'atencao' },
      { id: 'D2', x: 80, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 3.1, label: 'Sup. dir. longo (3.1 mm)', risk: 'critico', note: 'Longo 3.1 mm! Inverter com 1.1 mm fura a placa.' },
      { id: 'D3', x: 63, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Meio esq. blindagem principal', risk: 'atencao' },
      { id: 'B1', x: 80, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 3.7, label: 'Mais longo (3.7 mm)', risk: 'critico', note: 'O mais longo da blindagem interna do iPhone X.' },
      { id: 'B2', x: 63, y: 56, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. blindagem bateria', risk: 'atencao' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Esq. módulo auricular/Face ID', risk: 'critico' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Centro auricular/Face ID', risk: 'critico' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Dir. auricular/Face ID', risk: 'atencao' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Trava inf. sensor luz', risk: 'critico' },
      ...chassisInternalRight({ dockPort: 'Lightning', nonMagCam: true }),
    ],
  },

  // ── iPhone XR ──────────────────────────────────────────────────────────────
  {
    id: 'iphone-xr',
    name: 'iPhone XR',
    shortName: 'iPhone XR',
    family: 'X/XS/XR',
    year: '2018',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'single',
    openingNote: 'A tela LCD abre para a direita. Todos os parafusos internos da troca de carcaça, placa, bateria, dock, falante, Taptic e antenas estão mapeados.',
    criticalWarning: 'Na blindagem superior do display existe um parafuso longo (2.6 mm) ao lado de um micro (1.1 mm).',
    quickTips: [
      'P2 externos: 6.9 mm.',
      'Blindagem da bateria sai com 2x Y000 de 1.2 mm.',
      'Use o filtro de área abaixo para isolar Dock, Placa ou Alto-falante.',
    ],
    matchKeywords: ['iphone xr', 'xr'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.9, 'Lightning'),
      { id: 'B1', x: 64, y: 50.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Sup. blindagem bateria', risk: 'normal' },
      { id: 'B2', x: 80, y: 56, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. blindagem bateria', risk: 'normal' },
      { id: 'D1', x: 63, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 80, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 2.6, label: 'Sup. dir. longo (2.6 mm)', risk: 'critico', note: 'Inverter causa dano imediato na placa (LSD).' },
      { id: 'D3', x: 71.5, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. auricular/Face ID', risk: 'critico' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro auricular/Face ID', risk: 'critico' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.2, label: 'Dir. auricular/Face ID', risk: 'atencao' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Trava inf. sensor luz', risk: 'normal' },
      ...chassisInternalRight({ dockPort: 'Lightning' }),
    ],
  },

  // ── iPhone XS / XS Max ─────────────────────────────────────────────────────
  {
    id: 'iphone-xs',
    name: 'iPhone XS / XS Max',
    shortName: 'XS / XS Max',
    family: 'X/XS/XR',
    year: '2018',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'dual_vert',
    openingNote: 'A tela OLED abre para a direita. Todos os parafusos internos da carcaça mapeados por conjunto.',
    criticalWarning: 'Blindagem superior do display mistura 1.1 mm e 2.7 mm lado a lado.',
    quickTips: [
      'Aqueça bem a borda (~70°C) antes de levantar a tela OLED.',
      'Solte a bateria antes dos flexes da tela.',
      'Separe os parafusos não magnéticos da câmera e antenas.',
    ],
    matchKeywords: ['iphone xs', 'xs max', 'xs'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.9, 'Lightning'),
      { id: 'B1', x: 64, y: 50.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. blindagem bateria', risk: 'atencao' },
      { id: 'B2', x: 80, y: 56, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Inf. blindagem bateria', risk: 'normal' },
      { id: 'D1', x: 63, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 80, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 2.7, label: 'Sup. dir. longo (2.7 mm)', risk: 'critico', note: '2.7 mm — nunca coloque em furo raso de 1.1 mm.' },
      { id: 'D3', x: 63, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. display', risk: 'atencao' },
      { id: 'D4', x: 80, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Inf. dir. display', risk: 'normal' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. auricular/Face ID', risk: 'critico' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro auricular/Face ID', risk: 'critico' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. auricular/Face ID', risk: 'atencao' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Trava inf. sensor luz', risk: 'normal' },
      ...chassisInternalRight({ dockPort: 'Lightning', nonMagCam: true }),
    ],
  },

  // ── iPhone 11 ──────────────────────────────────────────────────────────────
  {
    id: 'iphone-11',
    name: 'iPhone 11',
    shortName: 'iPhone 11',
    family: '11',
    year: '2019',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'dual_vert',
    openingNote: 'A tela abre para a direita. Mapa completo com todos os parafusos internos: blindagens, placa, câmera, botões, antenas, Taptic, alto-falante e dock Lightning.',
    criticalWarning: 'O parafuso D2 (2.2 mm) da blindagem do display é maior que os demais (1.1 mm). Não misturar!',
    quickTips: [
      'A blindagem da bateria tem 3x Y000 (1.3 mm) e 1x PH000 (1.6 mm).',
      'A blindagem do display tem 5x Y000 sendo 1 longo de 2.2 mm.',
      'Use o zoom ou filtre por área (Dock, Placa, Botões...) durante troca de carcaça.',
    ],
    matchKeywords: ['iphone 11 ', 'iphone 11', 'apple 11'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.9, 'Lightning'),
      { id: 'B1', x: 63, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 80, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. bateria', risk: 'normal' },
      { id: 'B3', x: 63, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. esq. bateria', risk: 'normal' },
      { id: 'B4', x: 80, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.6, label: 'Inf. dir. bateria (PH)', risk: 'atencao', note: 'Único Phillips na blindagem da bateria do iPhone 11.' },
      { id: 'D1', x: 63, y: 32, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 80, y: 32, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 2.2, label: 'Sup. dir. display (LONGO 2.2 mm)', risk: 'critico', note: 'Furo mais profundo — risco de perfurar a placa se trocado.' },
      { id: 'D3', x: 63, y: 36.8, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Meio esq. display', risk: 'normal' },
      { id: 'D4', x: 80, y: 36.8, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Meio dir. display', risk: 'normal' },
      { id: 'D5', x: 71.5, y: 41, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. central display', risk: 'normal' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. auricular/Face ID', risk: 'critico' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Centro auricular/Face ID', risk: 'critico' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. auricular/Face ID', risk: 'atencao' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Trava inf. sensor luz', risk: 'normal' },
      ...chassisInternalRight({ dockPort: 'Lightning', nonMagCam: true }),
    ],
  },

  // ── iPhone 11 Pro / 11 Pro Max ─────────────────────────────────────────────
  {
    id: 'iphone-11-pro',
    name: 'iPhone 11 Pro / 11 Pro Max',
    shortName: '11 Pro / Max',
    family: '11',
    year: '2019',
    screenOpens: 'direita',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'triple',
    openingNote: 'A tela abre para a direita. Todos os parafusos da desmontagem completa mapeados (incluindo câmera tripla, placa, dock, Taptic, falante, antenas e botões).',
    criticalWarning: 'Blindagem do display possui dois parafusos longos (2.5 mm e 3.1 mm) próximos aos flexes OLED.',
    quickTips: [
      'No 11 Pro Max há dois conectores de bateria — desconecte ambos antes da tela.',
      'Parafusos externos P2: 6.9 mm.',
      'Atenção máxima ao standoff da placa (L1/L3/L5) em troca de carcaça.',
    ],
    matchKeywords: ['iphone 11 pro', '11 pro', '11 pro max', '11pm'],
    zones: fullRightOpenZones,
    screws: [
      ...p2Pair(6.9, 'Lightning'),
      { id: 'B1', x: 63, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. bateria', risk: 'atencao' },
      { id: 'B2', x: 80, y: 50.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. bateria', risk: 'normal' },
      { id: 'B3', x: 71.5, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. bateria', risk: 'normal' },
      { id: 'D1', x: 63, y: 32, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 80, y: 32, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 2.5, label: 'Sup. dir. display (2.5 mm)', risk: 'critico' },
      { id: 'D3', x: 63, y: 36.8, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Meio esq. display', risk: 'normal' },
      { id: 'D4', x: 80, y: 36.8, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 3.1, label: 'Meio dir. longo (3.1 mm)', risk: 'critico', note: 'Mais longo da blindagem interna! Alto risco de LSD.' },
      { id: 'D5', x: 71.5, y: 41, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. display', risk: 'normal' },
      { id: 'F1', x: 60, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. auricular/Face ID', risk: 'critico' },
      { id: 'F2', x: 72, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro auricular/Face ID', risk: 'critico' },
      { id: 'F3', x: 84, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. auricular/Face ID', risk: 'atencao' },
      { id: 'F4', x: 72, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Trava inf. sensor luz', risk: 'normal' },
      ...chassisInternalRight({ dockPort: 'Lightning', nonMagCam: true }),
    ],
  },

  // ── iPhone 12 / 12 mini ────────────────────────────────────────────────────
  {
    id: 'iphone-12',
    name: 'iPhone 12 / 12 mini',
    shortName: '12 / 12 mini',
    family: '12',
    year: '2020',
    screenOpens: 'esquerda',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'dual_vert',
    openingNote: 'A tela abre para a ESQUERDA! Mapa completo com blindagens, placa lógica, câmera, antenas, botões laterais, alto-falante, Taptic Engine e dock Lightning.',
    criticalWarning: 'A blindagem da bateria mistura 1.1 mm, 1.3 mm e 1.7 mm. Use palheta fina na abertura do aro reto.',
    quickTips: [
      'Parafusos externos P2: 6.7 mm.',
      'A placa e o alto-falante ficam no lado esquerdo a partir desta geração.',
      'Cuidado com o flex superior do auricular/proximidade ao levantar a tela.',
    ],
    matchKeywords: ['iphone 12 ', 'iphone 12', '12 mini'],
    zones: fullLeftOpenZones,
    screws: [
      ...p2Pair(6.7, 'Lightning'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. dir. display', risk: 'atencao' },
      { id: 'D3', x: 28, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Inf. central display', risk: 'normal' },
      { id: 'B1', x: 19, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. bateria', risk: 'normal' },
      { id: 'B3', x: 19, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. bateria', risk: 'normal' },
      { id: 'B4', x: 37, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.7, label: 'Inf. dir. bateria (1.7 mm)', risk: 'critico' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. sensor/Face ID', risk: 'critico' },
      { id: 'F2', x: 28, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Centro sensor/Face ID (PH)', risk: 'critico' },
      { id: 'F3', x: 40, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Dir. sensor/Face ID', risk: 'atencao' },
      { id: 'F4', x: 28, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. sensor/Face ID', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning' }),
    ],
  },

  // ── iPhone 12 Pro / 12 Pro Max ─────────────────────────────────────────────
  {
    id: 'iphone-12-pro',
    name: 'iPhone 12 Pro / 12 Pro Max',
    shortName: '12 Pro / Max',
    family: '12',
    year: '2020',
    screenOpens: 'esquerda',
    portType: 'Lightning',
    topCutout: 'notch_wide',
    cameraLayout: 'triple',
    openingNote: 'A tela abre para a ESQUERDA. Desmontagem completa mapeada com módulo câmera/LiDAR, placa lógica, antenas, botões, falante, Taptic e dock.',
    criticalWarning: 'Blindagem da bateria tem 1 parafuso mais longo (1.7 mm). Atenção ao parafuso não magnético junto ao LiDAR.',
    quickTips: [
      'P2 externos: 6.7 mm.',
      'Aqueça bem antes de descolar a tela do chassi de aço inox.',
      'Separe os parafusos não magnéticos da câmera e antenas.',
    ],
    matchKeywords: ['iphone 12 pro', '12 pro', '12 pro max', '12pm'],
    zones: fullLeftOpenZones,
    screws: [
      ...p2Pair(6.7, 'Lightning'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 19, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. display', risk: 'normal' },
      { id: 'D4', x: 37, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. dir. display', risk: 'normal' },
      { id: 'B1', x: 19, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.7, label: 'Sup. dir. bateria (1.7 mm)', risk: 'critico' },
      { id: 'B3', x: 19, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. bateria', risk: 'normal' },
      { id: 'B4', x: 37, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. dir. bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. sensor/Face ID', risk: 'critico' },
      { id: 'F2', x: 28, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Centro sensor/Face ID (PH)', risk: 'critico' },
      { id: 'F3', x: 40, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Dir. sensor/Face ID', risk: 'atencao' },
      { id: 'F4', x: 28, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. sensor/Face ID', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning', hasLidar: true }),
    ],
  },

  // ── iPhone 13 / 13 mini ────────────────────────────────────────────────────
  {
    id: 'iphone-13',
    name: 'iPhone 13 / 13 mini',
    shortName: '13 / 13 mini',
    family: '13',
    year: '2021',
    screenOpens: 'esquerda',
    portType: 'Lightning',
    topCutout: 'notch_narrow',
    cameraLayout: 'dual_diag',
    openingNote: 'A tela abre para a ESQUERDA. Todos os parafusos da desmontagem completa mapeados por setor.',
    criticalWarning: 'O parafuso F1 do sensor superior é não magnético e os da bateria variam entre 1.1 mm e 1.7 mm.',
    quickTips: [
      'A partir do 13, o auricular fica no chassi (não sai junto com a tela).',
      'P2 externos: 6.7 mm.',
      'Confira os 6 parafusos do dock de carga em reparos de conector.',
    ],
    matchKeywords: ['iphone 13 ', 'iphone 13', '13 mini'],
    zones: fullLeftOpenZones,
    screws: [
      ...p2Pair(6.7, 'Lightning'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 19, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. display', risk: 'normal' },
      { id: 'B1', x: 19, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.7, label: 'Sup. dir. bateria (1.7 mm)', risk: 'critico' },
      { id: 'B3', x: 28, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor/Face ID', risk: 'critico', nonMagnetic: true, note: 'Parafuso não magnético — use pinça plástica.' },
      { id: 'F2', x: 28, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Centro sensor/Face ID', risk: 'critico' },
      { id: 'F3', x: 40, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.4, label: 'Dir. sensor/Face ID (PH)', risk: 'atencao' },
      { id: 'F4', x: 28, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. sensor/Face ID', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning' }),
    ],
  },

  // ── iPhone 13 Pro / 13 Pro Max ─────────────────────────────────────────────
  {
    id: 'iphone-13-pro',
    name: 'iPhone 13 Pro / 13 Pro Max',
    shortName: '13 Pro / Max',
    family: '13',
    year: '2021',
    screenOpens: 'esquerda',
    portType: 'Lightning',
    topCutout: 'notch_narrow',
    cameraLayout: 'triple',
    openingNote: 'A tela ProMotion abre para a ESQUERDA. Todos os parafusos da desmontagem completa mapeados (blindagens, placa, câmera/LiDAR, antenas, botões, falante, Taptic e dock).',
    criticalWarning: 'Blindagem inferior mistura 1.1 mm com 1.8 mm (display) e 2.2 mm (bateria) — alto risco de LSD.',
    quickTips: [
      'Parafusos externos P2: 6.8 mm.',
      'Aqueça bem a borda a ~70°C antes de inserir a espátula.',
      'Em troca de carcaça, transfira os 6 parafusos estruturais do dock com calma.',
    ],
    matchKeywords: ['iphone 13 pro', '13 pro', '13 pro max', '13pm'],
    zones: fullLeftOpenZones,
    screws: [
      ...p2Pair(6.8, 'Lightning'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 19, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. display', risk: 'normal' },
      { id: 'D4', x: 37, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.8, label: 'Inf. dir. display (1.8 mm)', risk: 'critico' },
      { id: 'B1', x: 19, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 2.2, label: 'Sup. dir. bateria (2.2 mm)', risk: 'critico', note: 'Mais longo! Nunca inverter com os de 1.1 mm.' },
      { id: 'B3', x: 19, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. esq. bateria', risk: 'normal' },
      { id: 'B4', x: 37, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Inf. dir. bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor/Face ID', risk: 'critico', nonMagnetic: true },
      { id: 'F2', x: 28, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro sensor/Face ID', risk: 'critico' },
      { id: 'F3', x: 40, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. sensor/Face ID (PH)', risk: 'atencao' },
      { id: 'F4', x: 28, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. sensor/Face ID', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning', hasLidar: true }),
    ],
  },

  // ── iPhone 14 / 14 Plus ────────────────────────────────────────────────────
  {
    id: 'iphone-14',
    name: 'iPhone 14 / 14 Plus',
    shortName: '14 / 14 Plus',
    family: '14',
    year: '2022',
    screenOpens: 'esquerda',
    dualEntry: true,
    portType: 'Lightning',
    topCutout: 'notch_narrow',
    cameraLayout: 'dual_diag',
    openingNote: 'Chassi de DUPLA ABERTURA! Alterne entre "Frente" (todos os parafusos internos do chassi) e "Traseira" (tampa traseira, MagSafe e câmera).',
    criticalWarning: 'Na tampa traseira, a blindagem do flex MagSafe mistura 1.1 mm e 1.6 mm perto do vidro.',
    quickTips: [
      'Use a aba "Frente" para placa, dock, Taptic, falante, antenas e botões.',
      'Use a aba "Traseira" para vidro traseiro, bobina MagSafe e acesso rápido à bateria.',
      'Os P2 inferiores (6.7 mm) liberam ambos os lados.',
    ],
    matchKeywords: ['iphone 14 ', 'iphone 14', '14 plus'],
    zones: [...fullLeftOpenZones, ...dualEntryBackZones],
    screws: [
      ...p2Pair(6.7, 'Lightning'),
      { id: 'D1', x: 19, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Sup. esq. display', risk: 'normal' },
      { id: 'D2', x: 37, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 28, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'B1', x: 19, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. blindagem bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Dir. blindagem bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor luz / Face ID', risk: 'atencao', nonMagnetic: true },
      { id: 'F2', x: 30, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Centro sensor luz / Face ID', risk: 'normal' },
      { id: 'F3', x: 40, y: 18, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. trava frontal', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning' }),
      ...backEntryScrews(false),
    ],
  },

  // ── iPhone 14 Pro / 14 Pro Max ─────────────────────────────────────────────
  {
    id: 'iphone-14-pro',
    name: 'iPhone 14 Pro / 14 Pro Max',
    shortName: '14 Pro / Max',
    family: '14',
    year: '2022',
    screenOpens: 'esquerda',
    portType: 'Lightning',
    topCutout: 'dynamic_island',
    cameraLayout: 'triple',
    openingNote: 'Abertura apenas pela FRENTE (esquerda). Mapa completo com blindagens, placa, câmera/LiDAR, Dynamic Island, botões, antenas, falante, Taptic e dock.',
    criticalWarning: 'Blindagem inferior mistura 1.1 mm, 1.3 mm, 1.6 mm e 1.9 mm.',
    quickTips: [
      'A tela 14 Pro/Max tem moldura de aço inox com cola firme.',
      'Parafusos externos P2: 6.8 mm.',
      'Cuidado extra com o módulo Dynamic Island ao remover a tela.',
    ],
    matchKeywords: ['iphone 14 pro', '14 pro', '14 pro max', '14pm'],
    zones: fullLeftOpenZones,
    screws: [
      ...p2Pair(6.8, 'Lightning'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 19, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Inf. esq. display', risk: 'normal' },
      { id: 'D4', x: 37, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Inf. dir. display (1.6 mm)', risk: 'atencao' },
      { id: 'B1', x: 19, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 50, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.9, label: 'Sup. dir. bateria (1.9 mm)', risk: 'critico' },
      { id: 'B3', x: 19, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. esq. bateria', risk: 'normal' },
      { id: 'B4', x: 37, y: 56.5, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Inf. dir. bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor Dynamic Island', risk: 'critico', nonMagnetic: true },
      { id: 'F2', x: 28, y: 13.5, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro sensor Dynamic Island', risk: 'critico' },
      { id: 'F3', x: 40, y: 14, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. sensor (PH)', risk: 'atencao' },
      { id: 'F4', x: 28, y: 19, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. trava Dynamic Island', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'Lightning', hasLidar: true }),
    ],
  },

  // ── iPhone 15 / 15 Plus ────────────────────────────────────────────────────
  {
    id: 'iphone-15',
    name: 'iPhone 15 / 15 Plus',
    shortName: '15 / 15 Plus',
    family: '15',
    year: '2023',
    screenOpens: 'esquerda',
    dualEntry: true,
    portType: 'USB-C',
    topCutout: 'dynamic_island',
    cameraLayout: 'dual_diag',
    openingNote: 'USB-C com DUPLA ABERTURA! Alterne entre "Frente" (todos os parafusos internos do chassi) e "Traseira" (tampa traseira e bobina MagSafe).',
    criticalWarning: 'Os P2 inferiores ladeiam a porta USB-C. Na traseira, solte a blindagem MagSafe antes de afastar o vidro.',
    quickTips: [
      'Todos os parafusos de placa, dock USB-C, Taptic, falante, antenas e botões estão na aba Frente.',
      'Parafusos externos P2: 6.7 mm.',
      'Aba Traseira cobre vidro traseiro, câmera e travas da bateria.',
    ],
    matchKeywords: ['iphone 15 ', 'iphone 15', '15 plus'],
    zones: [...fullLeftOpenZones, ...dualEntryBackZones],
    screws: [
      ...p2Pair(6.7, 'USB-C'),
      { id: 'D1', x: 19, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Sup. esq. display', risk: 'normal' },
      { id: 'D2', x: 37, y: 33, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 28, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'B1', x: 19, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Esq. blindagem bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Dir. blindagem bateria', risk: 'normal' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor Dynamic Island', risk: 'atencao', nonMagnetic: true },
      { id: 'F2', x: 30, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Centro sensor Dynamic Island', risk: 'normal' },
      { id: 'F3', x: 40, y: 18, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. trava frontal', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'USB-C' }),
      ...backEntryScrews(false),
    ],
  },

  // ── iPhone 15 Pro / 15 Pro Max ─────────────────────────────────────────────
  {
    id: 'iphone-15-pro',
    name: 'iPhone 15 Pro / 15 Pro Max',
    shortName: '15 Pro / Max',
    family: '15',
    year: '2023',
    screenOpens: 'esquerda',
    dualEntry: true,
    portType: 'USB-C',
    topCutout: 'dynamic_island',
    cameraLayout: 'triple',
    openingNote: 'Chassi de Titânio com DUPLA ABERTURA e USB-C. Mapa completo na Frente (placa, câmera/LiDAR, dock USB-C, Taptic, falante, antenas, botões) e na Traseira.',
    criticalWarning: 'Blindagem do vidro traseiro mistura 1.1 mm e 1.6 mm. Nunca force o vidro sem soltar o flex MagSafe.',
    quickTips: [
      'Aqueça somente o lado que vai abrir (frente ou traseira).',
      'Parafusos externos P2: 6.7 mm.',
      'Os 6 parafusos do dock USB-C incluem 2 estruturais mais longos (2.7 mm).',
    ],
    matchKeywords: ['iphone 15 pro', '15 pro', '15 pro max', '15pm'],
    zones: [...fullLeftOpenZones, ...dualEntryBackZones],
    screws: [
      ...p2Pair(6.7, 'USB-C'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 28, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'B1', x: 19, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. blindagem bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Dir. blindagem bateria', risk: 'atencao' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor Dynamic Island', risk: 'critico', nonMagnetic: true },
      { id: 'F2', x: 30, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.5, label: 'Centro sensor Dynamic Island', risk: 'critico' },
      { id: 'F3', x: 40, y: 18, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. trava frontal', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'USB-C', hasLidar: true }),
      ...backEntryScrews(true),
    ],
  },

  // ── iPhone 16 / 16 Pro / 16 Pro Max ────────────────────────────────────────
  {
    id: 'iphone-16',
    name: 'iPhone 16 / 16 Pro / 16 Pro Max',
    shortName: '16 / 16 Pro',
    family: '16',
    year: '2024',
    screenOpens: 'esquerda',
    dualEntry: true,
    portType: 'USB-C',
    topCutout: 'dynamic_island',
    cameraLayout: 'triple',
    openingNote: 'USB-C com dupla abertura. Mapa completo com blindagens, placa, câmera, botão Controle da Câmera, dock USB-C, Taptic, alto-falante, antenas e tampa traseira.',
    criticalWarning: 'Cuidado com o flex capacitivo do botão Controle da Câmera na lateral direita e com o adesivo/estojo da bateria.',
    quickTips: [
      'Aba Frente cobre todos os parafusos internos do chassi.',
      'Aba Traseira mostra a blindagem MagSafe, câmera e travas traseiras.',
      'Parafusos externos P2: 6.7 mm.',
    ],
    matchKeywords: ['iphone 16', '16 pro', '16 plus', '16 pro max', '16pm'],
    zones: [...fullLeftOpenZones, ...dualEntryBackZones],
    screws: [
      ...p2Pair(6.7, 'USB-C'),
      { id: 'D1', x: 19, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Sup. esq. display', risk: 'atencao' },
      { id: 'D2', x: 37, y: 32.5, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.3, label: 'Sup. dir. display', risk: 'normal' },
      { id: 'D3', x: 28, y: 40, view: 'frente', zoneId: 'display', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.2, label: 'Inf. blindagem display', risk: 'normal' },
      { id: 'B1', x: 19, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. blindagem bateria', risk: 'normal' },
      { id: 'B2', x: 37, y: 51, view: 'frente', zoneId: 'bateria', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.6, label: 'Dir. blindagem bateria', risk: 'atencao' },
      { id: 'F1', x: 16, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.1, label: 'Esq. sensor Dynamic Island', risk: 'critico', nonMagnetic: true },
      { id: 'F2', x: 30, y: 14, view: 'frente', zoneId: 'frontal', type: 'tripoint', driverLabel: 'Y000 (0.6)', lengthMm: 1.4, label: 'Centro sensor Dynamic Island', risk: 'critico' },
      { id: 'F3', x: 40, y: 18, view: 'frente', zoneId: 'frontal', type: 'phillips', driverLabel: 'PH000', lengthMm: 1.3, label: 'Dir. trava frontal', risk: 'normal' },
      ...chassisInternalLeft({ dockPort: 'USB-C', hasLidar: true, cameraControlBtn: true }),
      ...backEntryScrews(true),
    ],
  },
];

export const DEFAULT_SCREW_MAP_ID = 'iphone-11';

/** Tenta encontrar o mapa de parafusos mais próximo pelo nome do modelo da OS */
export function matchIphoneScrewMapId(deviceModel?: string | null): string {
  if (!deviceModel) return DEFAULT_SCREW_MAP_ID;
  const normalized = deviceModel.toLowerCase().trim();

  const ordered = [
    'iphone-16',
    'iphone-15-pro',
    'iphone-15',
    'iphone-14-pro',
    'iphone-14',
    'iphone-13-pro',
    'iphone-13',
    'iphone-12-pro',
    'iphone-12',
    'iphone-11-pro',
    'iphone-11',
    'iphone-xs',
    'iphone-xr',
    'iphone-x',
    'iphone-8-se',
  ];

  for (const id of ordered) {
    const model = IPHONE_SCREW_MAPS.find((m) => m.id === id);
    if (!model) continue;
    if (model.matchKeywords.some((kw) => normalized.includes(kw.trim()))) {
      return id;
    }
  }

  return DEFAULT_SCREW_MAP_ID;
}
