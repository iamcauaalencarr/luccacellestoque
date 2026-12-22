import type {
  RepairChecklist,
  RepairChecklistKey,
  RepairChecklistState,
} from '../types';

export interface RepairChecklistItemDef {
  key: RepairChecklistKey;
  label: string;
  shortLabel: string;
}

export const REPAIR_CHECKLIST_ITEMS: readonly RepairChecklistItemDef[] = [
  { key: 'tela', label: 'Tela / Touch', shortLabel: 'Tela' },
  { key: 'faceId', label: 'Face ID / Biometria', shortLabel: 'Biometria' },
  { key: 'cameraTraseira', label: 'Câmera traseira', shortLabel: 'Câm. tras.' },
  { key: 'cameraFrontal', label: 'Câmera frontal', shortLabel: 'Câm. front.' },
  { key: 'microfone', label: 'Microfone', shortLabel: 'Microfone' },
  { key: 'altoFalante', label: 'Alto-falante / Auricular', shortLabel: 'Áudio' },
  { key: 'carregamento', label: 'Carregamento / Conector', shortLabel: 'Carreg.' },
  { key: 'bateria', label: 'Bateria / Saúde', shortLabel: 'Bateria' },
  { key: 'botoes', label: 'Botões (Power / Volume)', shortLabel: 'Botões' },
  { key: 'wifiBt', label: 'Wi-Fi / Bluetooth', shortLabel: 'Wi-Fi / BT' },
  { key: 'sinalChip', label: 'Sinal / Chip', shortLabel: 'Chip / Rede' },
  { key: 'carcaca', label: 'Carcaça / Tampa / Vidro', shortLabel: 'Carcaça' },
] as const;

export const VALID_CHECKLIST_KEYS: ReadonlySet<RepairChecklistKey> = new Set(
  REPAIR_CHECKLIST_ITEMS.map((item) => item.key)
);

export const VALID_CHECKLIST_STATES: ReadonlySet<RepairChecklistState> = new Set([
  'ok',
  'defeito',
  'na',
]);

export const CHECKLIST_STATE_LABELS: Record<RepairChecklistState, string> = {
  ok: 'OK',
  defeito: 'Defeito',
  na: 'N/T',
};

export const CHECKLIST_STATE_FULL_LABELS: Record<RepairChecklistState, string> = {
  ok: 'Funcionando',
  defeito: 'Com defeito',
  na: 'Não testado',
};

export function sanitizeRepairChecklist(raw?: RepairChecklist | null): RepairChecklist {
  if (!raw || typeof raw !== 'object') return {};
  const clean: RepairChecklist = {};
  for (const item of REPAIR_CHECKLIST_ITEMS) {
    const value = raw[item.key];
    if (value && VALID_CHECKLIST_STATES.has(value)) {
      clean[item.key] = value;
    }
  }
  return clean;
}

export function buildAllOkChecklist(): RepairChecklist {
  const map: RepairChecklist = {};
  for (const item of REPAIR_CHECKLIST_ITEMS) {
    map[item.key] = 'ok';
  }
  return map;
}

export function countChecklistStats(checklist?: RepairChecklist | null): {
  total: number;
  checked: number;
  ok: number;
  defeito: number;
  na: number;
} {
  let ok = 0;
  let defeito = 0;
  let na = 0;
  if (checklist) {
    for (const item of REPAIR_CHECKLIST_ITEMS) {
      const value = checklist[item.key];
      if (value === 'ok') ok += 1;
      else if (value === 'defeito') defeito += 1;
      else if (value === 'na') na += 1;
    }
  }
  return {
    total: REPAIR_CHECKLIST_ITEMS.length,
    checked: ok + defeito + na,
    ok,
    defeito,
    na,
  };
}

export function checklistsAreEqual(
  a?: RepairChecklist | null,
  b?: RepairChecklist | null
): boolean {
  for (const item of REPAIR_CHECKLIST_ITEMS) {
    const av = a?.[item.key] ?? '';
    const bv = b?.[item.key] ?? '';
    if (av !== bv) return false;
  }
  return true;
}

export type ChecklistDiffBadge = 'corrigido' | 'mudou' | null;

export function getChecklistDiffBadge(
  entry?: RepairChecklist | null,
  exit?: RepairChecklist | null,
  key?: RepairChecklistKey
): ChecklistDiffBadge {
  if (!entry || !exit || !key) return null;
  const eVal = entry[key];
  const xVal = exit[key];
  if (!eVal || !xVal || eVal === xVal) return null;
  if (eVal === 'defeito' && xVal === 'ok') return 'corrigido';
  if (eVal === 'ok' && xVal === 'defeito') return 'mudou';
  return null;
}
