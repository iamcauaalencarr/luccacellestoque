import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ClipboardCheck,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type RepairChecklist,
  type RepairChecklistKey,
  type RepairChecklistState,
  type RepairOrder,
  type UserRole,
} from '../types';
import {
  buildAllOkChecklist,
  checklistsAreEqual,
  countChecklistStats,
  getChecklistDiffBadge,
  REPAIR_CHECKLIST_ITEMS,
  sanitizeRepairChecklist,
} from '../utils/repairChecklist';
import { formatRepairActionError, saveRepairChecklist } from '../services/repairService';

export interface RepairChecklistDraft {
  entryChecklist: RepairChecklist;
  entryChecklistNote: string;
  shareChecklist: boolean;
}

interface DraftModeProps {
  mode: 'draft';
  value: RepairChecklistDraft;
  onChange: (next: RepairChecklistDraft) => void;
  disabled?: boolean;
}

interface LiveModeProps {
  mode: 'live';
  repair: RepairOrder;
  actor: { uid: string; displayName: string; role: UserRole };
  defaultTab?: 'entrada' | 'entrega';
  disabled?: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export type RepairChecklistSectionProps = DraftModeProps | LiveModeProps;

export function RepairChecklistSection(props: RepairChecklistSectionProps) {
  const isLive = props.mode === 'live';

  const [expanded, setExpanded] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'entrada' | 'entrega'>(
    isLive ? props.defaultTab || 'entrada' : 'entrada'
  );
  const [saving, setSaving] = useState(false);

  // Local editable buffer for live mode (so tapping items never writes on every click)
  const [liveEntry, setLiveEntry] = useState<RepairChecklist>({});
  const [liveExit, setLiveExit] = useState<RepairChecklist>({});
  const [liveEntryNote, setLiveEntryNote] = useState('');
  const [liveExitNote, setLiveExitNote] = useState('');
  const [liveShare, setLiveShare] = useState(false);

  const lastRepairIdRef = useRef<string>('');
  const syncedKeyRef = useRef<string>('');
  const isDirtyRef = useRef<boolean>(false);

  const liveRepairId = props.mode === 'live' ? props.repair.id : '';
  const liveRepairEntry = props.mode === 'live' ? props.repair.entryChecklist : undefined;
  const liveRepairExit = props.mode === 'live' ? props.repair.exitChecklist : undefined;
  const liveRepairEntryNote = props.mode === 'live' ? props.repair.entryChecklistNote || '' : '';
  const liveRepairExitNote = props.mode === 'live' ? props.repair.exitChecklistNote || '' : '';
  const liveRepairShare = props.mode === 'live' ? Boolean(props.repair.shareChecklist) : false;

  const remoteKey = isLive
    ? JSON.stringify({
        entry: sanitizeRepairChecklist(liveRepairEntry),
        exit: sanitizeRepairChecklist(liveRepairExit),
        entryNote: liveRepairEntryNote,
        exitNote: liveRepairExitNote,
        share: liveRepairShare,
      })
    : '';

  useEffect(() => {
    if (!isLive) return;
    if (lastRepairIdRef.current !== liveRepairId) {
      lastRepairIdRef.current = liveRepairId;
      syncedKeyRef.current = remoteKey;
      setLiveEntry(sanitizeRepairChecklist(liveRepairEntry));
      setLiveExit(sanitizeRepairChecklist(liveRepairExit));
      setLiveEntryNote(liveRepairEntryNote);
      setLiveExitNote(liveRepairExitNote);
      setLiveShare(liveRepairShare);
      return;
    }
    if (remoteKey !== syncedKeyRef.current && !isDirtyRef.current) {
      syncedKeyRef.current = remoteKey;
      setLiveEntry(sanitizeRepairChecklist(liveRepairEntry));
      setLiveExit(sanitizeRepairChecklist(liveRepairExit));
      setLiveEntryNote(liveRepairEntryNote);
      setLiveExitNote(liveRepairExitNote);
      setLiveShare(liveRepairShare);
    }
  }, [
    isLive,
    liveRepairId,
    remoteKey,
    liveRepairEntry,
    liveRepairExit,
    liveRepairEntryNote,
    liveRepairExitNote,
    liveRepairShare,
  ]);

  useEffect(() => {
    if (isLive && props.defaultTab) {
      setActiveTab(props.defaultTab);
    }
  }, [isLive, liveRepairId, props.mode === 'live' ? props.defaultTab : undefined]);

  const entryMap = props.mode === 'draft' ? props.value.entryChecklist : liveEntry;
  const exitMap = props.mode === 'draft' ? {} : liveExit;
  const entryNote = props.mode === 'draft' ? props.value.entryChecklistNote : liveEntryNote;
  const exitNote = props.mode === 'draft' ? '' : liveExitNote;
  const shareChecklist = props.mode === 'draft' ? props.value.shareChecklist : liveShare;

  const currentTab: 'entrada' | 'entrega' = props.mode === 'draft' ? 'entrada' : activeTab;
  const currentMap = currentTab === 'entrada' ? entryMap : exitMap;
  const currentNote = currentTab === 'entrada' ? entryNote : exitNote;

  const entryStats = countChecklistStats(entryMap);
  const exitStats = countChecklistStats(exitMap);
  const currentStats = currentTab === 'entrada' ? entryStats : exitStats;

  const isDirty =
    props.mode === 'live' &&
    (!checklistsAreEqual(liveEntry, props.repair.entryChecklist) ||
      !checklistsAreEqual(liveExit, props.repair.exitChecklist) ||
      liveEntryNote.trim() !== (props.repair.entryChecklistNote || '').trim() ||
      liveExitNote.trim() !== (props.repair.exitChecklistNote || '').trim() ||
      liveShare !== Boolean(props.repair.shareChecklist));
  isDirtyRef.current = isDirty;

  const isDisabled = Boolean(props.disabled || saving);

  const setItemState = (key: RepairChecklistKey, state: RepairChecklistState) => {
    if (isDisabled) return;
    const next: RepairChecklist = { ...currentMap };
    if (next[key] === state) {
      delete next[key];
    } else {
      next[key] = state;
    }

    if (props.mode === 'draft') {
      props.onChange({ ...props.value, entryChecklist: next });
    } else if (currentTab === 'entrada') {
      setLiveEntry(next);
    } else {
      setLiveExit(next);
    }
  };

  const applyMap = (next: RepairChecklist) => {
    if (isDisabled) return;
    if (props.mode === 'draft') {
      props.onChange({ ...props.value, entryChecklist: next });
    } else if (currentTab === 'entrada') {
      setLiveEntry(next);
    } else {
      setLiveExit(next);
    }
  };

  const setCurrentNote = (text: string) => {
    const clamped = text.slice(0, SCHEMA_LIMITS.REPAIR_CHECKLIST_NOTE_MAX);
    if (props.mode === 'draft') {
      props.onChange({ ...props.value, entryChecklistNote: clamped });
    } else if (currentTab === 'entrada') {
      setLiveEntryNote(clamped);
    } else {
      setLiveExitNote(clamped);
    }
  };

  const toggleShare = () => {
    if (isDisabled) return;
    if (props.mode === 'draft') {
      props.onChange({ ...props.value, shareChecklist: !props.value.shareChecklist });
    } else {
      setLiveShare((v) => !v);
    }
  };

  const handleSaveLive = async () => {
    if (props.mode !== 'live' || !isDirty) return;
    setSaving(true);
    try {
      const result = await saveRepairChecklist(
        props.repair,
        {
          entryChecklist: liveEntry,
          exitChecklist: liveExit,
          entryChecklistNote: liveEntryNote,
          exitChecklistNote: liveExitNote,
          shareChecklist: liveShare,
        },
        props.actor
      );
      syncedKeyRef.current = JSON.stringify({
        entry: sanitizeRepairChecklist(liveEntry),
        exit: sanitizeRepairChecklist(liveExit),
        entryNote: liveEntryNote,
        exitNote: liveExitNote,
        share: liveShare,
      });
      if (result.warning) {
        props.onNotify('info', result.warning);
      } else {
        props.onNotify(
          'success',
          liveShare
            ? 'Checklist salvo e atualizado no link do cliente!'
            : 'Checklist salvo com sucesso.'
        );
      }
    } catch (error) {
      props.onNotify('error', formatRepairActionError(error, 'Não foi possível salvar o checklist.'));
    } finally {
      setSaving(false);
    }
  };

  const hasAnySavedData = entryStats.checked > 0 || exitStats.checked > 0 || Boolean(entryNote) || Boolean(exitNote);

  return (
    <section className="rounded-2xl bg-[#0D0D11] border border-[#26262E] overflow-hidden">
      {/* Header / Toggle Bar */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-[#131319] transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#D4AF37]/12 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-white flex items-center gap-2">
              <span>Checklist {props.mode === 'draft' ? 'de entrada' : 'entrada / entrega'}</span>
              {isDirty && (
                <span className="text-[10px] font-semibold normal-case px-1.5 py-0.5 rounded bg-[#D4AF37]/20 text-[#E5C158]">
                  Não salvo
                </span>
              )}
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              {hasAnySavedData ? (
                <>
                  Entrada: {entryStats.ok} OK
                  {entryStats.defeito > 0 ? ` · ${entryStats.defeito} def.` : ''}
                  {props.mode === 'live' && exitStats.checked > 0
                    ? `  |  Entrega: ${exitStats.ok} OK${
                        exitStats.defeito > 0 ? ` · ${exitStats.defeito} def.` : ''
                      }`
                    : ''}
                </>
              ) : (
                'Opcional · toque para testar tela, câmeras, áudio, carga...'
              )}
            </p>
          </div>
        </div>

        <span className="text-[11px] font-medium text-[#D4AF37] shrink-0">
          {expanded ? 'Recolher' : hasAnySavedData ? 'Abrir' : 'Preencher'}
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-[#202028] space-y-3">
          {/* Tabs (live mode only) + Privacy toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {props.mode === 'live' ? (
              <div className="inline-flex rounded-xl bg-[#16161C] border border-[#26262E] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('entrada')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'entrada'
                      ? 'bg-[#D4AF37] text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Entrada ({entryStats.checked}/{entryStats.total})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('entrega')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'entrega'
                      ? 'bg-[#D4AF37] text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Entrega ({exitStats.checked}/{exitStats.total})
                </button>
              </div>
            ) : (
              <span className="text-[11px] text-zinc-400">
                {entryStats.checked}/{entryStats.total} itens marcados
              </span>
            )}

            <button
              type="button"
              disabled={isDisabled}
              onClick={toggleShare}
              className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                shareChecklist
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-[#16161C] border-[#26262E] text-zinc-400 hover:text-white'
              }`}
              title="Mostrar checklist no link público de acompanhamento do cliente"
            >
              {shareChecklist ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Cliente vê</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Só equipe</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Helpers */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isDisabled}
              onClick={() => applyMap(buildAllOkChecklist())}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[11px] font-medium text-emerald-300 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Marcar tudo OK</span>
            </button>

            {props.mode === 'live' && activeTab === 'entrega' && entryStats.checked > 0 && (
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => setLiveExit({ ...liveEntry })}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Copiar da entrada</span>
              </button>
            )}

            {currentStats.checked > 0 && (
              <button
                type="button"
                disabled={isDisabled}
                onClick={() => applyMap({})}
                className="min-h-[32px] px-2.5 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[11px] font-medium text-zinc-400 hover:text-white inline-flex items-center gap-1 transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Limpar</span>
              </button>
            )}
          </div>

          {/* 12 Checklist Rows */}
          <div className="space-y-1.5">
            {REPAIR_CHECKLIST_ITEMS.map((item) => {
              const state = currentMap[item.key];
              const diff =
                props.mode === 'live' && activeTab === 'entrega'
                  ? getChecklistDiffBadge(liveEntry, liveExit, item.key)
                  : null;

              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#121216] border border-[#202028]"
                >
                  <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-medium text-zinc-200 truncate">{item.label}</span>
                    {diff === 'corrigido' && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        Corrigido
                      </span>
                    )}
                    {diff === 'mudou' && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-0.5">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        Mudou
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0" role="group" aria-label={item.label}>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setItemState(item.key, 'ok')}
                      aria-label={`${item.label}: OK`}
                      title="OK"
                      className={`w-9 h-8 rounded-lg border text-xs font-bold flex items-center justify-center transition-colors disabled:opacity-50 ${
                        state === 'ok'
                          ? 'bg-emerald-500 border-emerald-400 text-black'
                          : 'bg-[#09090B] border-[#26262E] text-zinc-500 hover:text-emerald-300 hover:border-emerald-500/40'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                    </button>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setItemState(item.key, 'defeito')}
                      aria-label={`${item.label}: Defeito`}
                      title="Com defeito"
                      className={`w-9 h-8 rounded-lg border text-xs font-bold flex items-center justify-center transition-colors disabled:opacity-50 ${
                        state === 'defeito'
                          ? 'bg-red-500 border-red-400 text-white'
                          : 'bg-[#09090B] border-[#26262E] text-zinc-500 hover:text-red-300 hover:border-red-500/40'
                      }`}
                    >
                      <X className="w-3.5 h-3.5 stroke-[2.75]" />
                    </button>
                    <button
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setItemState(item.key, 'na')}
                      aria-label={`${item.label}: Não testado`}
                      title="Não testado / N/A"
                      className={`w-9 h-8 rounded-lg border text-[10px] font-bold flex items-center justify-center transition-colors disabled:opacity-50 ${
                        state === 'na'
                          ? 'bg-zinc-600 border-zinc-400 text-white'
                          : 'bg-[#09090B] border-[#26262E] text-zinc-500 hover:text-zinc-200 hover:border-zinc-500'
                      }`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[10px] text-zinc-500">
            Legenda: <strong className="text-emerald-400">✓ OK</strong> ·{' '}
            <strong className="text-red-400">✕ Defeito</strong> ·{' '}
            <strong className="text-zinc-300">— Não testado</strong>
          </p>

          {/* Optional note */}
          <input
            type="text"
            disabled={isDisabled}
            maxLength={SCHEMA_LIMITS.REPAIR_CHECKLIST_NOTE_MAX}
            value={currentNote}
            onChange={(e) => setCurrentNote(e.target.value)}
            placeholder={
              currentTab === 'entrada'
                ? 'Observação da entrada (ex: risco no canto, sem senha p/ testar)'
                : 'Observação da entrega (ex: tudo testado com o cliente no balcão)'
            }
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#121216] border border-[#26262E] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#D4AF37]"
          />

          {/* Explicit save button in live mode */}
          {props.mode === 'live' && (
            <button
              type="button"
              disabled={!isDirty || isDisabled}
              onClick={handleSaveLive}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-40 text-black text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Salvando checklist...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isDirty ? 'Salvar checklist' : 'Checklist atualizado'}</span>
                </>
              )}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
