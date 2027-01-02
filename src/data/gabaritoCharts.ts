export type GabaritoFamily =
  | '16'
  | '15'
  | '14'
  | '13'
  | '12'
  | '11'
  | 'X/XS/XR'
  | '8'
  | '7'
  | '6/6s';

export interface GabaritoChartItem {
  id: string;
  name: string;
  shortName: string;
  family: GabaritoFamily;
  imageUrl: string;
  pdfPage: number;
  screwMapId: string;
  hasExactSvgMap: boolean;
  matchKeywords: string[];
}

export const GABARITO_PDF_URL = '/assets/aistudio/Gabarito_Iphones_dd85443f.pdf';

export const GABARITO_FAMILIES: { id: 'todos' | GabaritoFamily; label: string }[] = [
  { id: 'todos', label: 'Todos (35)' },
  { id: '16', label: '16' },
  { id: '15', label: '15' },
  { id: '14', label: '14' },
  { id: '13', label: '13' },
  { id: '12', label: '12' },
  { id: '11', label: '11' },
  { id: 'X/XS/XR', label: 'X / XS / XR' },
  { id: '8', label: '8 / SE' },
  { id: '7', label: '7' },
  { id: '6/6s', label: '6 / 6s' },
];

export const GABARITO_REMOVAL_ORDER = [
  { color: '#EF4444', label: '1º Pentalobe (inferior)' },
  { color: '#EAB308', label: '2º Amarelo' },
  { color: '#22C55E', label: '3º Verde' },
  { color: '#38BDF8', label: '4º Azul claro' },
  { color: '#A855F7', label: '5º Roxo' },
  { color: '#2563EB', label: '6º Azul' },
] as const;

export const GABARITO_CHARTS: GabaritoChartItem[] = [
  // Família 16
  {
    id: 'ip-16-pro-max',
    name: 'iPhone 16 Pro Max',
    shortName: '16 Pro Max',
    family: '16',
    imageUrl: '/assets/gabaritos/ip-16-pro-max.jpg',
    pdfPage: 1,
    screwMapId: 'iphone-16',
    hasExactSvgMap: true,
    matchKeywords: ['16 pro max', '16pm', '16 promax'],
  },
  {
    id: 'ip-16-pro',
    name: 'iPhone 16 Pro',
    shortName: '16 Pro',
    family: '16',
    imageUrl: '/assets/gabaritos/ip-16-pro.jpg',
    pdfPage: 2,
    screwMapId: 'iphone-16',
    hasExactSvgMap: true,
    matchKeywords: ['16 pro', '16p'],
  },
  {
    id: 'ip-16-plus',
    name: 'iPhone 16 Plus',
    shortName: '16 Plus',
    family: '16',
    imageUrl: '/assets/gabaritos/ip-16-plus.jpg',
    pdfPage: 3,
    screwMapId: 'iphone-16',
    hasExactSvgMap: true,
    matchKeywords: ['16 plus'],
  },
  {
    id: 'ip-16',
    name: 'iPhone 16',
    shortName: '16',
    family: '16',
    imageUrl: '/assets/gabaritos/ip-16.jpg',
    pdfPage: 4,
    screwMapId: 'iphone-16',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 16', 'ip 16', '16'],
  },

  // Família 15
  {
    id: 'ip-15-pro-max',
    name: 'iPhone 15 Pro Max',
    shortName: '15 Pro Max',
    family: '15',
    imageUrl: '/assets/gabaritos/ip-15-pro-max.jpg',
    pdfPage: 5,
    screwMapId: 'iphone-15-pro',
    hasExactSvgMap: true,
    matchKeywords: ['15 pro max', '15pm', '15 promax'],
  },
  {
    id: 'ip-15-pro',
    name: 'iPhone 15 Pro',
    shortName: '15 Pro',
    family: '15',
    imageUrl: '/assets/gabaritos/ip-15-pro.jpg',
    pdfPage: 6,
    screwMapId: 'iphone-15-pro',
    hasExactSvgMap: true,
    matchKeywords: ['15 pro', '15p'],
  },
  {
    id: 'ip-15-plus',
    name: 'iPhone 15 Plus',
    shortName: '15 Plus',
    family: '15',
    imageUrl: '/assets/gabaritos/ip-15-plus.jpg',
    pdfPage: 7,
    screwMapId: 'iphone-15',
    hasExactSvgMap: true,
    matchKeywords: ['15 plus'],
  },
  {
    id: 'ip-15',
    name: 'iPhone 15',
    shortName: '15',
    family: '15',
    imageUrl: '/assets/gabaritos/ip-15.jpg',
    pdfPage: 8,
    screwMapId: 'iphone-15',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 15', 'ip 15', '15'],
  },

  // Família 14
  {
    id: 'ip-14-pro-max',
    name: 'iPhone 14 Pro Max',
    shortName: '14 Pro Max',
    family: '14',
    imageUrl: '/assets/gabaritos/ip-14-pro-max.jpg',
    pdfPage: 9,
    screwMapId: 'iphone-14-pro',
    hasExactSvgMap: true,
    matchKeywords: ['14 pro max', '14pm', '14 promax'],
  },
  {
    id: 'ip-14-pro',
    name: 'iPhone 14 Pro',
    shortName: '14 Pro',
    family: '14',
    imageUrl: '/assets/gabaritos/ip-14-pro.jpg',
    pdfPage: 10,
    screwMapId: 'iphone-14-pro',
    hasExactSvgMap: true,
    matchKeywords: ['14 pro', '14p'],
  },
  {
    id: 'ip-14-plus',
    name: 'iPhone 14 Plus',
    shortName: '14 Plus',
    family: '14',
    imageUrl: '/assets/gabaritos/ip-14-plus.jpg',
    pdfPage: 11,
    screwMapId: 'iphone-14',
    hasExactSvgMap: true,
    matchKeywords: ['14 plus'],
  },
  {
    id: 'ip-14',
    name: 'iPhone 14',
    shortName: '14',
    family: '14',
    imageUrl: '/assets/gabaritos/ip-14.jpg',
    pdfPage: 12,
    screwMapId: 'iphone-14',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 14', 'ip 14', '14'],
  },

  // Família 13
  {
    id: 'ip-13-pro-max',
    name: 'iPhone 13 Pro Max',
    shortName: '13 Pro Max',
    family: '13',
    imageUrl: '/assets/gabaritos/ip-13-pro-max.jpg',
    pdfPage: 15,
    screwMapId: 'iphone-13-pro',
    hasExactSvgMap: true,
    matchKeywords: ['13 pro max', '13pm', '13 promax'],
  },
  {
    id: 'ip-13-pro',
    name: 'iPhone 13 Pro',
    shortName: '13 Pro',
    family: '13',
    imageUrl: '/assets/gabaritos/ip-13-pro.jpg',
    pdfPage: 13,
    screwMapId: 'iphone-13-pro',
    hasExactSvgMap: true,
    matchKeywords: ['13 pro', '13p'],
  },
  {
    id: 'ip-13-mini',
    name: 'iPhone 13 mini',
    shortName: '13 mini',
    family: '13',
    imageUrl: '/assets/gabaritos/ip-13-mini.jpg',
    pdfPage: 14,
    screwMapId: 'iphone-13',
    hasExactSvgMap: true,
    matchKeywords: ['13 mini'],
  },
  {
    id: 'ip-13',
    name: 'iPhone 13',
    shortName: '13',
    family: '13',
    imageUrl: '/assets/gabaritos/ip-13.jpg',
    pdfPage: 36,
    screwMapId: 'iphone-13',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 13', 'ip 13', '13'],
  },

  // Família 12
  {
    id: 'ip-12-pro-max',
    name: 'iPhone 12 Pro Max',
    shortName: '12 Pro Max',
    family: '12',
    imageUrl: '/assets/gabaritos/ip-12-pro-max.jpg',
    pdfPage: 37,
    screwMapId: 'iphone-12-pro',
    hasExactSvgMap: true,
    matchKeywords: ['12 pro max', '12pm', '12 promax'],
  },
  {
    id: 'ip-12-pro',
    name: 'iPhone 12 Pro',
    shortName: '12 Pro',
    family: '12',
    imageUrl: '/assets/gabaritos/ip-12-pro.jpg',
    pdfPage: 34,
    screwMapId: 'iphone-12-pro',
    hasExactSvgMap: true,
    matchKeywords: ['12 pro', '12p'],
  },
  {
    id: 'ip-12-mini',
    name: 'iPhone 12 mini',
    shortName: '12 mini',
    family: '12',
    imageUrl: '/assets/gabaritos/ip-12-mini.jpg',
    pdfPage: 33,
    screwMapId: 'iphone-12',
    hasExactSvgMap: true,
    matchKeywords: ['12 mini'],
  },
  {
    id: 'ip-12',
    name: 'iPhone 12',
    shortName: '12',
    family: '12',
    imageUrl: '/assets/gabaritos/ip-12.jpg',
    pdfPage: 32,
    screwMapId: 'iphone-12',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 12', 'ip 12', '12'],
  },

  // Família 11
  {
    id: 'ip-11-pro-max',
    name: 'iPhone 11 Pro Max',
    shortName: '11 Pro Max',
    family: '11',
    imageUrl: '/assets/gabaritos/ip-11-pro-max.jpg',
    pdfPage: 30,
    screwMapId: 'iphone-11-pro',
    hasExactSvgMap: true,
    matchKeywords: ['11 pro max', '11pm', '11 promax'],
  },
  {
    id: 'ip-11-pro',
    name: 'iPhone 11 Pro',
    shortName: '11 Pro',
    family: '11',
    imageUrl: '/assets/gabaritos/ip-11-pro.jpg',
    pdfPage: 31,
    screwMapId: 'iphone-11-pro',
    hasExactSvgMap: true,
    matchKeywords: ['11 pro', '11p'],
  },
  {
    id: 'ip-11',
    name: 'iPhone 11',
    shortName: '11',
    family: '11',
    imageUrl: '/assets/gabaritos/ip-11.jpg',
    pdfPage: 29,
    screwMapId: 'iphone-11',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 11', 'ip 11', '11'],
  },

  // Família X / XS / XR
  {
    id: 'ip-xs-max',
    name: 'iPhone XS Max',
    shortName: 'XS Max',
    family: 'X/XS/XR',
    imageUrl: '/assets/gabaritos/ip-xs-max.jpg',
    pdfPage: 27,
    screwMapId: 'iphone-xs',
    hasExactSvgMap: true,
    matchKeywords: ['xs max', 'xsmax', 'xsm'],
  },
  {
    id: 'ip-xs',
    name: 'iPhone XS',
    shortName: 'XS',
    family: 'X/XS/XR',
    imageUrl: '/assets/gabaritos/ip-xs.jpg',
    pdfPage: 26,
    screwMapId: 'iphone-xs',
    hasExactSvgMap: true,
    matchKeywords: ['iphone xs', 'ip xs', 'xs'],
  },
  {
    id: 'ip-xr',
    name: 'iPhone XR',
    shortName: 'XR',
    family: 'X/XS/XR',
    imageUrl: '/assets/gabaritos/ip-xr.jpg',
    pdfPage: 28,
    screwMapId: 'iphone-xr',
    hasExactSvgMap: true,
    matchKeywords: ['iphone xr', 'ip xr', 'xr'],
  },
  {
    id: 'ip-x',
    name: 'iPhone X',
    shortName: 'X',
    family: 'X/XS/XR',
    imageUrl: '/assets/gabaritos/ip-x.jpg',
    pdfPage: 25,
    screwMapId: 'iphone-x',
    hasExactSvgMap: true,
    matchKeywords: ['iphone x', 'ip x'],
  },

  // Família 8 (SE 2ª/3ª usam mesma base de chassi do 8)
  {
    id: 'ip-8-plus',
    name: 'iPhone 8 Plus',
    shortName: '8 Plus',
    family: '8',
    imageUrl: '/assets/gabaritos/ip-8-plus.jpg',
    pdfPage: 24,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: true,
    matchKeywords: ['8 plus', '8p'],
  },
  {
    id: 'ip-8',
    name: 'iPhone 8 / SE (2ª/3ª)',
    shortName: '8 / SE',
    family: '8',
    imageUrl: '/assets/gabaritos/ip-8.jpg',
    pdfPage: 21,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: true,
    matchKeywords: ['iphone 8', 'ip 8', 'se 2', 'se 3', 'se 2020', 'se 2022', 'se2', 'se3', 'iphone se'],
  },

  // Família 7
  {
    id: 'ip-7-plus',
    name: 'iPhone 7 Plus',
    shortName: '7 Plus',
    family: '7',
    imageUrl: '/assets/gabaritos/ip-7-plus.jpg',
    pdfPage: 22,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['7 plus', '7p'],
  },
  {
    id: 'ip-7',
    name: 'iPhone 7',
    shortName: '7',
    family: '7',
    imageUrl: '/assets/gabaritos/ip-7.jpg',
    pdfPage: 20,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['iphone 7', 'ip 7'],
  },

  // Família 6 / 6s
  {
    id: 'ip-6s-plus',
    name: 'iPhone 6s Plus',
    shortName: '6s Plus',
    family: '6/6s',
    imageUrl: '/assets/gabaritos/ip-6s-plus.jpg',
    pdfPage: 17,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['6s plus', '6sp'],
  },
  {
    id: 'ip-6s',
    name: 'iPhone 6s',
    shortName: '6s',
    family: '6/6s',
    imageUrl: '/assets/gabaritos/ip-6s.jpg',
    pdfPage: 18,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['6s'],
  },
  {
    id: 'ip-6-plus',
    name: 'iPhone 6 Plus',
    shortName: '6 Plus',
    family: '6/6s',
    imageUrl: '/assets/gabaritos/ip-6-plus.jpg',
    pdfPage: 16,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['6 plus', '6p'],
  },
  {
    id: 'ip-6',
    name: 'iPhone 6',
    shortName: '6',
    family: '6/6s',
    imageUrl: '/assets/gabaritos/ip-6.jpg',
    pdfPage: 19,
    screwMapId: 'iphone-8-se',
    hasExactSvgMap: false,
    matchKeywords: ['iphone 6', 'ip 6'],
  },
];

export function matchGabaritoChartId(deviceModel?: string | null): string {
  if (!deviceModel) return 'ip-13-pro';
  const normalized = deviceModel
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Exact/most specific checks first (Pro Max > Pro > Plus/mini > Base)
  const checks: [RegExp, string][] = [
    [/\b16\s*pro\s*max\b|\b16pm\b/, 'ip-16-pro-max'],
    [/\b16\s*pro\b/, 'ip-16-pro'],
    [/\b16\s*plus\b/, 'ip-16-plus'],
    [/\b16\b/, 'ip-16'],

    [/\b15\s*pro\s*max\b|\b15pm\b/, 'ip-15-pro-max'],
    [/\b15\s*pro\b/, 'ip-15-pro'],
    [/\b15\s*plus\b/, 'ip-15-plus'],
    [/\b15\b/, 'ip-15'],

    [/\b14\s*pro\s*max\b|\b14pm\b/, 'ip-14-pro-max'],
    [/\b14\s*pro\b/, 'ip-14-pro'],
    [/\b14\s*plus\b/, 'ip-14-plus'],
    [/\b14\b/, 'ip-14'],

    [/\b13\s*pro\s*max\b|\b13pm\b/, 'ip-13-pro-max'],
    [/\b13\s*pro\b/, 'ip-13-pro'],
    [/\b13\s*mini\b/, 'ip-13-mini'],
    [/\b13\b/, 'ip-13'],

    [/\b12\s*pro\s*max\b|\b12pm\b/, 'ip-12-pro-max'],
    [/\b12\s*pro\b/, 'ip-12-pro'],
    [/\b12\s*mini\b/, 'ip-12-mini'],
    [/\b12\b/, 'ip-12'],

    [/\b11\s*pro\s*max\b|\b11pm\b/, 'ip-11-pro-max'],
    [/\b11\s*pro\b/, 'ip-11-pro'],
    [/\b11\b/, 'ip-11'],

    [/\bxs\s*max\b|\bxsm\b/, 'ip-xs-max'],
    [/\bxs\b/, 'ip-xs'],
    [/\bxr\b/, 'ip-xr'],
    [/\bx\b/, 'ip-x'],

    [/\b8\s*plus\b/, 'ip-8-plus'],
    [/\b8\b|\bse\b/, 'ip-8'],

    [/\b7\s*plus\b/, 'ip-7-plus'],
    [/\b7\b/, 'ip-7'],

    [/\b6s\s*plus\b/, 'ip-6s-plus'],
    [/\b6s\b/, 'ip-6s'],
    [/\b6\s*plus\b/, 'ip-6-plus'],
    [/\b6\b/, 'ip-6'],
  ];

  for (const [pattern, chartId] of checks) {
    if (pattern.test(normalized)) {
      return chartId;
    }
  }

  return 'ip-13-pro';
}
