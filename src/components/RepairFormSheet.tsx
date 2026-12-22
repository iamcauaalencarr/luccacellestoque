import React, { useEffect, useState } from 'react';
import { Eye, Lock, Wrench, X } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type RepairOrder,
  type RepairStatus,
  type StoreSettings,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  createRepairOrder,
  formatRepairActionError,
  updateRepairOrder,
  type RepairFormInput,
} from '../services/repairService';
import {
  formatPhoneBR,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUS_ORDER,
} from '../utils/formatters';
import { addRepairPhoto } from '../services/repairPhotoService';
import {
  RepairPhotosSection,
  type PendingRepairPhoto,
} from './RepairPhotosSection';
import {
  RepairChecklistSection,
  type RepairChecklistDraft,
} from './RepairChecklistSection';

interface RepairFormSheetProps {
  open: boolean;
  editingRepair: RepairOrder | null;
  settings: StoreSettings;
  onClose: () => void;
  onCreated: (created: { id: string; orderCode: string; trackingToken: string }) => void;
  onUpdated: (msg: string) => void;
  onError: (msg: string) => void;
}

const STORAGE_CHOICES = ['', '64', '128', '256', '512', '1024'] as const;

export function RepairFormSheet({
  open,
  editingRepair,
  settings,
  onClose,
  onCreated,
  onUpdated,
  onError,
}: RepairFormSheetProps) {
  const { profile } = useAuth();
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deviceModel, setDeviceModel] = useState('');
  const [deviceStorageGb, setDeviceStorageGb] = useState('');
  const [deviceColor, setDeviceColor] = useState('');
  const [imei, setImei] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [publicNotes, setPublicNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [status, setStatus] = useState<RepairStatus>('recebido');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [finalPrice, setFinalPrice] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('90');
  const [estimatedReadyLabel, setEstimatedReadyLabel] = useState('');
  const [pendingPhotos, setPendingPhotos] = useState<PendingRepairPhoto[]>([]);
  const [checklistDraft, setChecklistDraft] = useState<RepairChecklistDraft>({
    entryChecklist: {},
    entryChecklistNote: '',
    shareChecklist: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingRepair) {
      setCustomerName(editingRepair.customerName);
      setCustomerPhone(editingRepair.customerPhone);
      setDeviceModel(editingRepair.deviceModel);
      setDeviceStorageGb(
        editingRepair.deviceStorageGb ? String(editingRepair.deviceStorageGb) : ''
      );
      setDeviceColor(editingRepair.deviceColor || '');
      setImei(editingRepair.imei || '');
      setProblemDescription(editingRepair.problemDescription);
      setPublicNotes(editingRepair.publicNotes || '');
      setInternalNotes(editingRepair.internalNotes || '');
      setStatus(editingRepair.status);
      setEstimatedPrice(
        editingRepair.estimatedPrice !== undefined ? String(editingRepair.estimatedPrice) : ''
      );
      setFinalPrice(
        editingRepair.finalPrice !== undefined ? String(editingRepair.finalPrice) : ''
      );
      setWarrantyDays(
        editingRepair.warrantyDays !== undefined ? String(editingRepair.warrantyDays) : '90'
      );
      setEstimatedReadyLabel(editingRepair.estimatedReadyLabel || '');
    } else {
      setCustomerName('');
      setCustomerPhone('');
      setDeviceModel('');
      setDeviceStorageGb('');
      setDeviceColor('');
      setImei('');
      setProblemDescription('');
      setPublicNotes('');
      setInternalNotes('');
      setStatus('recebido');
      setEstimatedPrice('');
      setFinalPrice('');
      setWarrantyDays('90');
      setEstimatedReadyLabel('');
    }
    setPendingPhotos([]);
    setChecklistDraft({
      entryChecklist: {},
      entryChecklistNote: '',
      shareChecklist: false,
    });
  }, [open, editingRepair]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, saving, onClose]);

  if (!open || !profile) return null;

  const parsePrice = (raw: string): number | undefined => {
    const clean = raw.trim().replace(/\s/g, '').replace(',', '.');
    if (!clean) return undefined;
    const n = Number(clean);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customerName.trim().length < 2) {
      onError('Informe o nome do cliente.');
      return;
    }
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      onError('Informe um telefone/WhatsApp válido do cliente.');
      return;
    }
    if (deviceModel.trim().length < 2) {
      onError('Informe o modelo do aparelho.');
      return;
    }
    if (problemDescription.trim().length < 3) {
      onError('Descreva o problema ou serviço solicitado.');
      return;
    }

    const parsedEstimated = parsePrice(estimatedPrice);
    const parsedFinal = parsePrice(finalPrice);
    if (estimatedPrice.trim() && parsedEstimated === undefined) {
      onError('Orçamento previsto inválido.');
      return;
    }
    if (finalPrice.trim() && parsedFinal === undefined) {
      onError('Valor final inválido.');
      return;
    }

    const payload: RepairFormInput = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deviceModel: deviceModel.trim(),
      deviceStorageGb: deviceStorageGb ? Number(deviceStorageGb) : undefined,
      deviceColor: deviceColor.trim() || undefined,
      imei: imei.trim() || undefined,
      problemDescription: problemDescription.trim(),
      publicNotes: publicNotes.trim() || undefined,
      internalNotes: internalNotes.trim() || undefined,
      status,
      estimatedPrice: parsedEstimated,
      finalPrice: parsedFinal,
      warrantyDays: warrantyDays.trim() ? Number(warrantyDays) : undefined,
      estimatedReadyLabel: estimatedReadyLabel.trim() || undefined,
      ...(!editingRepair
        ? {
            entryChecklist: checklistDraft.entryChecklist,
            entryChecklistNote: checklistDraft.entryChecklistNote,
            shareChecklist: checklistDraft.shareChecklist,
          }
        : {}),
    };

    const actor = {
      uid: profile.uid,
      displayName: profile.displayName,
      role: profile.role,
    };

    setSaving(true);
    try {
      if (editingRepair) {
        const result = await updateRepairOrder(editingRepair, payload, settings, actor);
        onUpdated(
          result.warning || `OS ${editingRepair.orderCode} atualizada com sucesso.`
        );
      } else {
        const created = await createRepairOrder(payload, settings, actor);
        if (pendingPhotos.length > 0) {
          for (const photo of pendingPhotos) {
            try {
              await addRepairPhoto(
                { id: created.id, trackingToken: created.trackingToken },
                {
                  stage: photo.stage,
                  caption: photo.caption,
                  dataUrl: photo.dataUrl,
                  visibleToCustomer: photo.visibleToCustomer,
                },
                actor
              );
            } catch {
              onError('A OS foi criada, mas uma das fotos não pôde ser enviada.');
            }
          }
        }
        onCreated(created);
      }
      onClose();
    } catch (error) {
      onError(
        formatRepairActionError(
          error,
          editingRepair
            ? 'Não foi possível atualizar a ordem de serviço.'
            : 'Não foi possível criar a ordem de serviço. Verifique se as regras do Firestore foram publicadas.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="repair-form-title"
      onClick={() => !saving && onClose()}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92dvh] flex flex-col bg-[#121216] border-t sm:border border-[#26262E] rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#26262E] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 id="repair-form-title" className="font-display text-base sm:text-lg font-bold text-white truncate">
                {editingRepair ? `Editar ${editingRepair.orderCode}` : 'Nova Ordem de Serviço'}
              </h2>
              <p className="text-xs text-zinc-400 truncate">
                {editingRepair
                  ? 'Alterações públicas atualizam o link do cliente ao vivo'
                  : 'Um link exclusivo será gerado para o cliente acompanhar'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A20] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Customer section */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Nome do cliente <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.CUSTOMER_MAX}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ex: Maria Silva"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                WhatsApp / Telefone <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                type="tel"
                required
                maxLength={SCHEMA_LIMITS.PHONE_MAX}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(formatPhoneBR(e.target.value))}
                placeholder="(92) 99999-9999"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          {/* Device section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">
                Modelo do aparelho <span className="text-[#D4AF37]">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_LIMITS.MODEL_MAX}
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="Ex: iPhone 13 Pro"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Armazenamento</label>
              <select
                value={deviceStorageGb}
                onChange={(e) => setDeviceStorageGb(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white text-sm focus:outline-none focus:border-[#D4AF37]"
              >
                {STORAGE_CHOICES.map((opt) => (
                  <option key={opt || 'none'} value={opt}>
                    {opt ? (opt === '1024' ? '1 TB' : `${opt} GB`) : 'Não informado'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Cor (opcional)</label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.COLOR_MAX}
                value={deviceColor}
                onChange={(e) => setDeviceColor(e.target.value)}
                placeholder="Ex: Titânio Natural"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                <span>IMEI / Serial</span>
                <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                  <Lock className="w-3 h-3" /> Privado
                </span>
              </label>
              <input
                type="text"
                maxLength={SCHEMA_LIMITS.IMEI_MAX}
                value={imei}
                onChange={(e) => setImei(e.target.value)}
                placeholder="Opcional"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
          </div>

          {/* Problem & notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300 flex items-center justify-between gap-2">
              <span>
                Problema / serviço solicitado <span className="text-[#D4AF37]">*</span>
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                <Eye className="w-3 h-3" /> Visível ao cliente
              </span>
            </label>
            <textarea
              required
              rows={2}
              maxLength={SCHEMA_LIMITS.REPAIR_PROBLEM_MAX}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              placeholder="Ex: Tela trincada, troca de display OLED e película"
              className="w-full px-3.5 py-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300 flex items-center justify-between gap-2">
              <span>Diagnóstico / recado ao cliente</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
                <Eye className="w-3 h-3" /> Visível ao cliente
              </span>
            </label>
            <textarea
              rows={2}
              maxLength={SCHEMA_LIMITS.REPAIR_NOTES_MAX}
              value={publicNotes}
              onChange={(e) => setPublicNotes(e.target.value)}
              placeholder="Ex: Peça original testada, aguardando secagem da cola..."
              className="w-full px-3.5 py-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300 flex items-center justify-between gap-2">
              <span>Observações internas (senha, detalhes de bancada)</span>
              <span className="inline-flex items-center gap-1 text-[10px] text-zinc-500">
                <Lock className="w-3 h-3" /> Só equipe
              </span>
            </label>
            <textarea
              rows={2}
              maxLength={SCHEMA_LIMITS.REPAIR_NOTES_MAX}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="Nunca aparece no link do cliente"
              className="w-full px-3.5 py-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37] resize-none"
            />
          </div>

          {/* Pricing & schedule */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Previsto (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={estimatedPrice}
                onChange={(e) => setEstimatedPrice(e.target.value)}
                placeholder="0,00"
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Final (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={finalPrice}
                onChange={(e) => setFinalPrice(e.target.value)}
                placeholder="0,00"
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Garantia (dias)</label>
              <input
                type="number"
                min={0}
                max={SCHEMA_LIMITS.WARRANTY_DAYS_MAX}
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as RepairStatus)}
                className="w-full min-h-[46px] px-2.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white text-sm focus:outline-none focus:border-[#D4AF37]"
              >
                {REPAIR_STATUS_ORDER.map((st) => (
                  <option key={st} value={st}>
                    {REPAIR_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">Previsão de entrega (opcional)</label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.REPAIR_READY_LABEL_MAX}
              value={estimatedReadyLabel}
              onChange={(e) => setEstimatedReadyLabel(e.target.value)}
              placeholder="Ex: Amanhã até 18h ou 20/12"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          {!editingRepair && (
            <div className="pt-1 border-t border-[#26262E] space-y-4">
              <RepairChecklistSection
                mode="draft"
                value={checklistDraft}
                onChange={setChecklistDraft}
                disabled={saving}
              />
              <RepairPhotosSection
                mode="draft"
                pendingPhotos={pendingPhotos}
                onChangePending={setPendingPhotos}
                disabled={saving}
                defaultStage="entrada"
                onNotify={(type, text) => {
                  if (type === 'error') onError(text);
                }}
              />
            </div>
          )}

          <div className="pt-2 flex flex-col-reverse sm:flex-row gap-2.5 sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[46px] px-5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black text-sm font-semibold transition-colors"
            >
              {saving
                ? 'Salvando...'
                : editingRepair
                  ? 'Salvar alterações'
                  : 'Abrir OS e gerar link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
