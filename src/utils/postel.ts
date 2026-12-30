import { formatDeviceModelName, formatImei, formatPhoneBR, parseBRLInput } from './formatters';

const MODEL_SHORTCUTS: ReadonlyArray<[RegExp, string]> = [
  [/\bip\s*(\d{1,2})\s*pm\b/gi, 'iPhone $1 Pro Max'],
  [/\bip\s*(\d{1,2})\s*pro\s*max\b/gi, 'iPhone $1 Pro Max'],
  [/\bip\s*(\d{1,2})\s*pro\b/gi, 'iPhone $1 Pro'],
  [/\bip\s*(\d{1,2})\s*plus\b/gi, 'iPhone $1 Plus'],
  [/\bip\s*(\d{1,2})\s*mini\b/gi, 'iPhone $1 Mini'],
  [/\bip\s*(\d{1,2})\b/gi, 'iPhone $1'],
  [/\b(\d{2})\s*pm\b/gi, 'iPhone $1 Pro Max'],
  [/\b(\d{2})\s*promax\b/gi, 'iPhone $1 Pro Max'],
  [/\bs(\d{2})\s*u\b/gi, 'Samsung Galaxy S$1 Ultra'],
  [/\bs(\d{2})\s*ultra\b/gi, 'Samsung Galaxy S$1 Ultra'],
  [/\bs(\d{2})\s*fe\b/gi, 'Samsung Galaxy S$1 FE'],
  [/\bs(\d{2})\s*\+\b/gi, 'Samsung Galaxy S$1+'],
  [/\ba(\d{2})\b/gi, 'Samsung Galaxy A$1'],
  [/\brn\s*(\d{2})\s*pro\b/gi, 'Xiaomi Redmi Note $1 Pro'],
  [/\brn\s*(\d{2})\b/gi, 'Xiaomi Redmi Note $1'],
];

/**
 * Lei de Postel: aceita abreviações comuns digitadas no balcão (ex: "ip15pm", "s24u", "14 pro")
 * e converte silenciosamente para o nome padronizado ao sair do campo ou salvar.
 */
export function normalizeSmartModelInput(raw: string): string {
  const collapsed = raw.trim().replace(/\s+/g, ' ');
  if (!collapsed) return '';

  // Só aplica atalhos se ainda não contiver "iphone" / "galaxy" / "redmi" explícito
  let expanded = collapsed;
  const lower = collapsed.toLowerCase();
  if (!lower.includes('iphone') && !lower.includes('galaxy') && !lower.includes('redmi')) {
    for (const [pattern, replacement] of MODEL_SHORTCUTS) {
      if (pattern.test(expanded)) {
        expanded = expanded.replace(pattern, replacement);
        break;
      }
    }
  } else {
    expanded = expanded
      .replace(/\b(\d)\s*pm\b/gi, '$1 Pro Max')
      .replace(/\bpromax\b/gi, 'Pro Max');
  }

  return formatDeviceModelName(expanded);
}

/**
 * Lei de Postel para moeda brasileira: aceita "R$ 3.500,50", "3500.5", "3500", "3.500".
 */
export function parseLenientBRL(raw: string): number {
  if (!raw) return Number.NaN;
  const cleaned = raw.replace(/reais?/gi, '').replace(/brl/gi, '').trim();
  return parseBRLInput(cleaned);
}

/**
 * Formata um número válido para input editável no padrão BR (ex: 3500.5 -> "3.500,50").
 */
export function formatBRLInputDisplay(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '';
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

/**
 * Lei de Postel para bateria: aceita "92%", " 92 ", "92,0", etc.
 */
export function parseLenientPercent(raw: string): number {
  const cleaned = String(raw || '')
    .replace(/%/g, '')
    .replace(/,/g, '.')
    .trim();
  if (!cleaned) return Number.NaN;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : Number.NaN;
}

/**
 * Lei de Postel para telefone BR: aceita +55, espaços, pontos, traços e parênteses.
 */
export function normalizeLenientPhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return formatPhoneBR(digits.slice(2));
  }
  return formatPhoneBR(raw);
}

/**
 * Lei de Postel para IMEI: aceita espaços, barras e hifens; normaliza em caixa alta.
 */
export function normalizeLenientImei(raw: string): string {
  return formatImei(raw.replace(/\s+/g, ''));
}

/**
 * Validação leve de IMEI (quando preenchido, avisa se não tem 15 dígitos numéricos).
 */
export function getImeiHint(raw: string): { status: 'empty' | 'ok' | 'warn'; message?: string } {
  const cleaned = raw.replace(/[^a-zA-Z0-9]/g, '');
  if (!cleaned) return { status: 'empty' };
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length === 15 && digitsOnly.length === cleaned.length) {
    return { status: 'ok', message: 'IMEI com 15 dígitos válido.' };
  }
  if (digitsOnly.length === cleaned.length && digitsOnly.length > 0 && digitsOnly.length < 15) {
    return {
      status: 'warn',
      message: `IMEI tem ${digitsOnly.length} de 15 dígitos. Confira se não faltou nenhum número.`,
    };
  }
  return { status: 'ok', message: `Serial registrado (${cleaned.length} caracteres).` };
}

export function formatDraftSavedTime(timestamp: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp));
}
