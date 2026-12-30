import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Loader2, Lock, Package, Sparkles, Wrench, X } from 'lucide-react';
import {
  SCHEMA_LIMITS,
  type DeviceItem,
  type RepairOrder,
  type RepairStatus,
  type StoreSettings,
} from '../types';
import { useAuth } from '../contexts/AuthContext';
import {
  createRepairOrder,
  formatRepairActionError,
  updateRepairOrder,
  type CreatedRepairResult,
  type RepairFormInput,
} from '../services/repairService';
import {
  formatStorage,
  formatTitleName,
  isAppleModel,
  REPAIR_STATUS_LABELS,
  REPAIR_STATUS_ORDER,
} from '../utils/formatters';
import {
  getImeiHint,
  normalizeLenientImei,
  normalizeLenientPhone,
  normalizeSmartModelInput,
  parseLenientBRL,
} from '../utils/postel';
import {
  clearDraft,
  readDraft,
  useBeforeUnloadGuard,
  useLaborSteps,
  writeDraft,
} from '../hooks/useUx';
import { DraftRestoreBanner, DraftSavedLabel, InlineFeedback } from './UxPrimitives';
import {
  getAllAppleCatalogModels,
  getAppleModelColorSuggestions,
} from '../utils/appleImages';
import { addRepairPhoto } from '../services/repairPhotoService';
import {
  RepairPhotosSection,
  type PendingRepairPhoto,
} from './RepairPhotosSection';
import {
  RepairChecklistSection,
  type RepairChecklistDraft,
} from './RepairChecklistSection';

const REPAIR_SAVE_STEPS = [
  'Validando dados da OS...',
  'Registrando ordem de serviço...',
  'Gerando link seguro...',
  'Anexando fotos...',
] as const;

interface RepairDraftPayload {
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  deviceStorageGb: string;
  deviceColor: string;
  imei: string;
  problemDescription: string;
  publicNotes: string;
  internalNotes: string;
  status: RepairStatus;
  estimatedPrice: string;
  finalPrice: string;
  warrantyDays: string;
  estimatedReadyLabel: string;
}

interface RepairFormSheetProps {
  open: boolean;
  editingRepair: RepairOrder | null;
  devices?: DeviceItem[];
  settings: StoreSettings;
  onClose: () => void;
  onCreated: (created: CreatedRepairResult) => void;
  onUpdated: (msg: string) => void;
  onDelivered?: (repair: RepairOrder) => void;
  onError: (msg: string) => void;
}

const STORAGE_CHOICES = ['', '64', '128', '256', '512', '1024'] as const;

const QUICK_REPAIR_MODELS = [
  'iPhone 13',
  'iPhone 14',
  'iPhone 15',
  'iPhone 15 Pro',
  'iPhone 16 Pro Max',
  'Samsung Galaxy S24',
] as const;

const ANDROID_CATALOG_MODELS: readonly string[] = [
  'Samsung Galaxy S25 Ultra',
  'Samsung Galaxy S25+',
  'Samsung Galaxy S25',
  'Samsung Galaxy S24 Ultra',
  'Samsung Galaxy S24+',
  'Samsung Galaxy S24',
  'Samsung Galaxy S24 FE',
  'Samsung Galaxy S23 Ultra',
  'Samsung Galaxy S23+',
  'Samsung Galaxy S23',
  'Samsung Galaxy S23 FE',
  'Samsung Galaxy S22 Ultra',
  'Samsung Galaxy S22',
  'Samsung Galaxy S21 FE',
  'Samsung Galaxy Z Fold 6',
  'Samsung Galaxy Z Flip 6',
  'Samsung Galaxy A56',
  'Samsung Galaxy A55',
  'Samsung Galaxy A54',
  'Samsung Galaxy A35',
  'Samsung Galaxy A34',
  'Samsung Galaxy A25',
  'Samsung Galaxy A15',
  'Samsung Galaxy M55',
  'Xiaomi Redmi Note 14 Pro',
  'Xiaomi Redmi Note 14',
  'Xiaomi Redmi Note 13 Pro',
  'Xiaomi Redmi Note 13',
  'Xiaomi Redmi Note 12',
  'Xiaomi Redmi 14C',
  'Xiaomi Redmi 13C',
  'Xiaomi Poco X7 Pro',
  'Xiaomi Poco X6 Pro',
  'Xiaomi Poco X6',
  'Xiaomi Poco M6 Pro',
  'Xiaomi Poco F6',
  'Xiaomi 14',
  'Motorola Edge 50 Pro',
  'Motorola Edge 50',
  'Motorola Edge 40 Neo',
  'Motorola Moto G85',
  'Motorola Moto G84',
  'Motorola Moto G54',
  'Motorola Moto G34',
  'Motorola Moto G24',
];

const DEFAULT_ANDROID_COLORS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Preto', hex: '#262629' },
  { label: 'Branco', hex: '#F5F5F4' },
  { label: 'Azul', hex: '#4A78A8' },
  { label: 'Verde', hex: '#4D6B53' },
  { label: 'Cinza', hex: '#71717A' },
  { label: 'Grafite', hex: '#4C4C4A' },
  { label: 'Violeta', hex: '#7C6D96' },
  { label: 'Dourado', hex: '#E5CEAA' },
];

const DEFAULT_IPHONE_COLORS: ReadonlyArray<{ label: string; hex: string }> = [
  { label: 'Preto', hex: '#262629' },
  { label: 'Branco', hex: '#F5F5F4' },
  { label: 'Azul', hex: '#4A78A8' },
  { label: 'Verde', hex: '#4D6B53' },
  { label: 'Rosa', hex: '#F2C1CE' },
  { label: 'Titânio Preto', hex: '#4F4F4F' },
  { label: 'Titânio Natural', hex: '#C2BDB4' },
  { label: 'Titânio Deserto', hex: '#E2CBB5' },
];

function normalizeSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(\d)(pro|plus|mini|max|pm)\b/g, '$1 $2')
    .replace(/\bpromax\b/g, 'pro max')
    .replace(/\bpm\b/g, 'pro max')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function RepairFormSheet({
  open,
  editingRepair,
  devices = [],
  settings,
  onClose,
  onCreated,
  onUpdated,
  onDelivered,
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
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [pendingDraft, setPendingDraft] = useState<{ data: RepairDraftPayload; savedAt: number } | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const initialSnapshotRef = useRef<string>('');
  const modelBoxRef = useRef<HTMLDivElement | null>(null);
  const { currentStep: savingStep } = useLaborSteps(saving, REPAIR_SAVE_STEPS, 450);

  const draftKey = editingRepair
    ? `luccacell_draft_repair_edit_${editingRepair.id}`
    : 'luccacell_draft_repair_new';

  const markTouched = (field: string) => {
    setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }));
  };

  const catalogModels = useMemo(
    () => [...getAllAppleCatalogModels(), ...ANDROID_CATALOG_MODELS],
    []
  );

  const stockMatches = useMemo(() => {
    if (!modelDropdownOpen) return [];
    const q = normalizeSearch(deviceModel);
    const tokens = q ? q.split(' ').filter(Boolean) : [];
    const activeDevices = devices.filter((d) => d.status !== 'vendido');
    const sourceList = activeDevices.length > 0 ? activeDevices : devices;
    if (tokens.length === 0) return sourceList.slice(0, 4);
    return sourceList
      .filter((d) => {
        const hay = normalizeSearch(`${d.model} ${d.color} ${d.storageGb}gb ${d.imei || ''}`);
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 4);
  }, [devices, deviceModel, modelDropdownOpen]);

  const catalogMatches = useMemo(() => {
    if (!modelDropdownOpen) return [];
    const q = normalizeSearch(deviceModel);
    if (!q) return catalogModels.slice(0, 6);
    const tokens = q.split(' ').filter(Boolean);
    return catalogModels
      .filter((name) => {
        const norm = normalizeSearch(name);
        return tokens.every((t) => norm.includes(t));
      })
      .filter((name) => normalizeSearch(name) !== q)
      .slice(0, 6);
  }, [catalogModels, deviceModel, modelDropdownOpen]);

  const colorSuggestions = useMemo(() => {
    const trimmed = deviceModel.trim();
    if (trimmed) {
      const appleColors = getAppleModelColorSuggestions(trimmed);
      if (appleColors.length > 0) return appleColors;
      if (!isAppleModel(trimmed)) return DEFAULT_ANDROID_COLORS;
    }
    return DEFAULT_IPHONE_COLORS;
  }, [deviceModel]);

  const imeiStockMatch = useMemo(() => {
    const digits = imei.replace(/\D/g, '');
    if (digits.length < 8) return null;
    return (
      devices.find((d) => {
        const devDigits = (d.imei || '').replace(/\D/g, '');
        return devDigits.length >= 8 && devDigits === digits;
      }) || null
    );
  }, [devices, imei]);

  const applyStockDevice = (device: DeviceItem) => {
    setDeviceModel(device.model);
    if (device.storageGb) setDeviceStorageGb(String(device.storageGb));
    if (device.color) setDeviceColor(device.color);
    if (device.imei) setImei(device.imei);
    setModelDropdownOpen(false);
  };

  const applyCatalogModel = (modelName: string) => {
    setDeviceModel(modelName);
    setModelDropdownOpen(false);
    // Clear incompatible color? Keep user's color so we never erase manual input.
  };

  useEffect(() => {
    if (!modelDropdownOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (modelBoxRef.current && !modelBoxRef.current.contains(e.target as Node)) {
        setModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [modelDropdownOpen]);

  useEffect(() => {
    if (!open) return;
    const defaultWarranty = String(settings.warrantyDaysSeminovo ?? 90);
    if (editingRepair) {
      const nextWarranty =
        editingRepair.warrantyDays !== undefined
          ? String(editingRepair.warrantyDays)
          : defaultWarranty;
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
      setWarrantyDays(nextWarranty);
      setEstimatedReadyLabel(editingRepair.estimatedReadyLabel || '');
      initialSnapshotRef.current = JSON.stringify([
        editingRepair.customerName,
        editingRepair.customerPhone,
        editingRepair.deviceModel,
        editingRepair.deviceStorageGb ? String(editingRepair.deviceStorageGb) : '',
        editingRepair.deviceColor || '',
        editingRepair.imei || '',
        editingRepair.problemDescription,
        editingRepair.publicNotes || '',
        editingRepair.internalNotes || '',
        editingRepair.status,
        editingRepair.estimatedPrice !== undefined ? String(editingRepair.estimatedPrice) : '',
        editingRepair.finalPrice !== undefined ? String(editingRepair.finalPrice) : '',
        nextWarranty,
        editingRepair.estimatedReadyLabel || '',
      ]);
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
      setWarrantyDays(defaultWarranty);
      setEstimatedReadyLabel('');
      initialSnapshotRef.current = JSON.stringify([
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'recebido',
        '',
        '',
        defaultWarranty,
        '',
      ]);
    }
    setPendingPhotos([]);
    setChecklistDraft({
      entryChecklist: {},
      entryChecklistNote: '',
      shareChecklist: false,
    });
    setConfirmDiscard(false);
    setModelDropdownOpen(false);
    setTouched({});
    setDraftSavedAt(null);
    const saved = readDraft<RepairDraftPayload>(draftKey);
    if (saved) {
      setPendingDraft(saved);
    } else {
      setPendingDraft(null);
    }
  }, [open, editingRepair, draftKey]);

  const isDirty = () => {
    const currentSnapshot = JSON.stringify([
      customerName,
      customerPhone,
      deviceModel,
      deviceStorageGb,
      deviceColor,
      imei,
      problemDescription,
      publicNotes,
      internalNotes,
      status,
      estimatedPrice,
      finalPrice,
      warrantyDays,
      estimatedReadyLabel,
    ]);
    return (
      currentSnapshot !== initialSnapshotRef.current ||
      pendingPhotos.length > 0 ||
      Object.keys(checklistDraft.entryChecklist).length > 0 ||
      checklistDraft.entryChecklistNote.trim().length > 0
    );
  };

  const dirtyNow = open && isDirty();
  useBeforeUnloadGuard(dirtyNow && !saving);

  // Sair sem perder os dados: salva rascunho automaticamente no localStorage
  useEffect(() => {
    if (!open || !dirtyNow || saving) return;
    const timer = window.setTimeout(() => {
      const savedAt = writeDraft<RepairDraftPayload>(draftKey, {
        customerName,
        customerPhone,
        deviceModel,
        deviceStorageGb,
        deviceColor,
        imei,
        problemDescription,
        publicNotes,
        internalNotes,
        status,
        estimatedPrice,
        finalPrice,
        warrantyDays,
        estimatedReadyLabel,
      });
      if (savedAt) setDraftSavedAt(savedAt);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    open,
    dirtyNow,
    saving,
    draftKey,
    customerName,
    customerPhone,
    deviceModel,
    deviceStorageGb,
    deviceColor,
    imei,
    problemDescription,
    publicNotes,
    internalNotes,
    status,
    estimatedPrice,
    finalPrice,
    warrantyDays,
    estimatedReadyLabel,
  ]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    const d = pendingDraft.data;
    setCustomerName(d.customerName);
    setCustomerPhone(d.customerPhone);
    setDeviceModel(d.deviceModel);
    setDeviceStorageGb(d.deviceStorageGb);
    setDeviceColor(d.deviceColor);
    setImei(d.imei);
    setProblemDescription(d.problemDescription);
    setPublicNotes(d.publicNotes);
    setInternalNotes(d.internalNotes);
    setStatus(d.status);
    setEstimatedPrice(d.estimatedPrice);
    setFinalPrice(d.finalPrice);
    setWarrantyDays(d.warrantyDays);
    setEstimatedReadyLabel(d.estimatedReadyLabel);
    setDraftSavedAt(pendingDraft.savedAt);
    setPendingDraft(null);
  };

  const handleDiscardSavedDraft = () => {
    clearDraft(draftKey);
    setPendingDraft(null);
    setDraftSavedAt(null);
  };

  const requestClose = () => {
    if (saving) return;
    if (isDirty()) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        if (confirmDiscard) {
          setConfirmDiscard(false);
        } else if (isDirty()) {
          setConfirmDiscard(true);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!open || !profile) return null;

  const parsePrice = (raw: string): number | undefined => {
    if (!raw.trim()) return undefined;
    const n = parseLenientBRL(raw);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  };

  // Validação na hora (inline)
  const nameError =
    (touched.customerName || customerName.length > 0) && customerName.trim().length < 2
      ? 'Informe pelo menos 2 letras para o nome do cliente.'
      : null;
  const phoneDigitsLive = customerPhone.replace(/\D/g, '');
  const phoneError =
    (touched.customerPhone || customerPhone.length > 0) && phoneDigitsLive.length < 8
      ? `Telefone incompleto (${phoneDigitsLive.length} dígitos). Informe DDD + número.`
      : null;
  const modelError =
    (touched.deviceModel || deviceModel.length > 0) && deviceModel.trim().length < 2
      ? 'Informe o modelo do aparelho (ex: iPhone 14).'
      : null;
  const problemError =
    (touched.problemDescription || problemDescription.length > 0) &&
    problemDescription.trim().length < 3
      ? 'Descreva o defeito ou serviço com pelo menos 3 caracteres.'
      : null;
  const estimatedPriceError =
    (touched.estimatedPrice || estimatedPrice.trim().length > 0) &&
    estimatedPrice.trim().length > 0 &&
    parsePrice(estimatedPrice) === undefined
      ? 'Valor inválido.'
      : null;
  const finalPriceError =
    (touched.finalPrice || finalPrice.trim().length > 0) &&
    finalPrice.trim().length > 0 &&
    parsePrice(finalPrice) === undefined
      ? 'Valor inválido.'
      : null;
  const imeiHint = getImeiHint(imei);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({
      customerName: true,
      customerPhone: true,
      deviceModel: true,
      problemDescription: true,
      estimatedPrice: true,
      finalPrice: true,
    });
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
      customerName: formatTitleName(customerName),
      customerPhone: normalizeLenientPhone(customerPhone),
      deviceModel: normalizeSmartModelInput(deviceModel),
      deviceStorageGb: deviceStorageGb ? Number(deviceStorageGb) : undefined,
      deviceColor: deviceColor.trim() ? formatTitleName(deviceColor) : undefined,
      imei: imei.trim() ? normalizeLenientImei(imei) : undefined,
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
        if (editingRepair.status !== 'entregue' && payload.status === 'entregue') {
          onDelivered?.({
            ...editingRepair,
            customerName: payload.customerName,
            customerPhone: payload.customerPhone,
            deviceModel: payload.deviceModel,
            deviceStorageGb: payload.deviceStorageGb,
            deviceColor: payload.deviceColor,
            imei: payload.imei,
            problemDescription: payload.problemDescription,
            publicNotes: payload.publicNotes,
            internalNotes: payload.internalNotes,
            status: 'entregue',
            estimatedPrice: payload.estimatedPrice,
            finalPrice: payload.finalPrice,
            warrantyDays: payload.warrantyDays,
            estimatedReadyLabel: payload.estimatedReadyLabel,
          });
        }
        onUpdated(
          result.warning || `OS ${editingRepair.orderCode} atualizada com sucesso.`
        );
      } else {
        const created = await createRepairOrder(payload, settings, actor);
        let failedPhotos = 0;
        if (pendingPhotos.length > 0) {
          for (const photo of pendingPhotos) {
            try {
              await addRepairPhoto(
                { id: created.id, trackingTokenHash: created.trackingTokenHash },
                {
                  stage: photo.stage,
                  caption: photo.caption,
                  dataUrl: photo.dataUrl,
                  visibleToCustomer: photo.visibleToCustomer,
                },
                actor
              );
            } catch {
              failedPhotos += 1;
            }
          }
        }
        onCreated(created);
        if (failedPhotos > 0) {
          onError(
            `OS criada, mas ${failedPhotos} foto(s) não puderam ser enviadas. Adicione-as dentro da OS.`
          );
        }
      }
      clearDraft(draftKey);
      setDraftSavedAt(null);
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
      onClick={requestClose}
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
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <p className="text-xs text-zinc-400 truncate">
                  {editingRepair
                    ? 'Alterações públicas atualizam o link do cliente ao vivo'
                    : 'Um link exclusivo será gerado para o cliente acompanhar'}
                </p>
                {draftSavedAt && <DraftSavedLabel savedAt={draftSavedAt} />}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={saving}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white hover:bg-[#1A1A20] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {confirmDiscard && (
          <div className="px-5 py-3 bg-amber-500/12 border-b border-amber-500/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-medium text-amber-200">
              Sair desta OS sem concluir?
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[34px] px-3 rounded-lg bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium"
              >
                Continuar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#D4AF37]/20 hover:bg-[#D4AF37]/30 text-[#F0D372] text-xs font-semibold"
              >
                Guardar rascunho e sair
              </button>
              <button
                type="button"
                onClick={() => {
                  clearDraft(draftKey);
                  setDraftSavedAt(null);
                  setConfirmDiscard(false);
                  onClose();
                }}
                className="min-h-[34px] px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                Descartar
              </button>
            </div>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {pendingDraft && (
            <DraftRestoreBanner
              savedAt={pendingDraft.savedAt}
              onRestore={handleRestoreDraft}
              onDiscard={handleDiscardSavedDraft}
            />
          )}
          {editingRepair &&
            (editingRepair.status === 'entregue' ||
              editingRepair.status === 'cancelado' ||
              editingRepair.trackingRevoked === true) && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-100/90 leading-relaxed">
                {editingRepair.trackingRevoked === true
                  ? 'O link desta OS está revogado. Salvar alterações não reativa o link — gere um novo nos detalhes da OS se precisar reenviar ao cliente.'
                  : 'Esta OS está marcada como entregue/cancelada. Links de OS encerradas podem expirar automaticamente; se precisar liberar novo acompanhamento, gere um novo link nos detalhes da OS.'}
              </div>
            )}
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
                aria-invalid={Boolean(nameError)}
                onChange={(e) => setCustomerName(e.target.value)}
                onBlur={() => {
                  markTouched('customerName');
                  setCustomerName((prev) => formatTitleName(prev));
                }}
                placeholder="Ex: Maria Silva"
                className={`w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm focus:outline-none transition-colors ${
                  nameError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-[#26262E] focus:border-[#D4AF37]'
                }`}
              />
              <InlineFeedback error={nameError} />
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
                aria-invalid={Boolean(phoneError)}
                onChange={(e) => setCustomerPhone(e.target.value)}
                onBlur={() => {
                  markTouched('customerPhone');
                  setCustomerPhone((prev) => normalizeLenientPhone(prev));
                }}
                placeholder="(92) 99999-9999"
                className={`w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none transition-colors ${
                  phoneError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-[#26262E] focus:border-[#D4AF37]'
                }`}
              />
              <InlineFeedback
                error={phoneError}
                valid={
                  !phoneError && phoneDigitsLive.length >= 10
                    ? 'WhatsApp pronto para envio.'
                    : null
                }
              />
            </div>
          </div>

          {/* Device section */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div ref={modelBoxRef} className="sm:col-span-2 space-y-1.5 relative">
              <label className="text-xs font-medium text-zinc-300 flex items-center justify-between gap-2">
                <span>
                  Modelo do aparelho <span className="text-[#D4AF37]">*</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-[#D4AF37]/90">
                  <Sparkles className="w-3 h-3" /> Autocompletar
                </span>
              </label>
              <input
                type="text"
                required
                autoComplete="off"
                maxLength={SCHEMA_LIMITS.MODEL_MAX}
                value={deviceModel}
                aria-invalid={Boolean(modelError)}
                onFocus={() => setModelDropdownOpen(true)}
                onBlur={() => {
                  markTouched('deviceModel');
                  setDeviceModel((prev) => normalizeSmartModelInput(prev));
                }}
                onChange={(e) => {
                  setDeviceModel(e.target.value);
                  setModelDropdownOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && modelDropdownOpen) {
                    e.stopPropagation();
                    setModelDropdownOpen(false);
                  }
                }}
                placeholder="Ex: iPhone 13 Pro, ip15pm, s24u..."
                className={`w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm focus:outline-none transition-colors ${
                  modelError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-[#26262E] focus:border-[#D4AF37]'
                }`}
              />
              <InlineFeedback error={modelError} />

              {modelDropdownOpen && (stockMatches.length > 0 || catalogMatches.length > 0) && (
                <div className="absolute left-0 right-0 top-[74px] z-30 max-h-64 overflow-y-auto rounded-xl bg-[#15151B] border border-[#D4AF37]/35 shadow-2xl divide-y divide-[#22222B]">
                  {stockMatches.length > 0 && (
                    <div className="p-1.5">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                        <Package className="w-3 h-3" /> Do seu estoque (preenche tudo)
                      </p>
                      {stockMatches.map((dev) => (
                        <button
                          key={dev.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyStockDevice(dev)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#22222C] transition-colors flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {dev.model}
                            </p>
                            <p className="text-[11px] text-zinc-400 truncate">
                              {formatStorage(dev.storageGb)} · {dev.color}
                              {dev.imei ? ` · IMEI ${dev.imei.slice(-4)}` : ''}
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            {dev.status === 'disponivel'
                              ? 'Estoque'
                              : dev.status === 'reservado'
                                ? 'Reservado'
                                : 'Vendido'}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {catalogMatches.length > 0 && (
                    <div className="p-1.5">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Catálogo de modelos
                      </p>
                      {catalogMatches.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => applyCatalogModel(name)}
                          className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[#22222C] text-xs text-zinc-100 transition-colors"
                        >
                          {name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!editingRepair && !deviceModel.trim() && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {QUICK_REPAIR_MODELS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyCatalogModel(preset)}
                      className="px-2 py-1 rounded-lg bg-[#1A1A20] hover:bg-[#24242D] border border-[#26262E] hover:border-[#D4AF37]/40 text-[11px] text-zinc-300 hover:text-white transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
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
              {colorSuggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {colorSuggestions.map((opt) => {
                    const selected =
                      deviceColor.trim().toLowerCase() === opt.label.toLowerCase();
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setDeviceColor(opt.label)}
                        className={`px-2 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1.5 transition-colors ${
                          selected
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E5C158] font-medium'
                            : 'bg-[#16161C] border-[#26262E] text-zinc-300 hover:border-zinc-500'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: opt.hex }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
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
                onBlur={() => setImei((v) => normalizeLenientImei(v))}
                placeholder="Opcional"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0D0D11] border border-[#26262E] text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
              />
              <InlineFeedback
                hint={imeiHint.status === 'warn' ? imeiHint.message : null}
                valid={imeiHint.status === 'ok' ? imeiHint.message : null}
              />
              {imeiStockMatch && (
                <button
                  type="button"
                  onClick={() => applyStockDevice(imeiStockMatch)}
                  className="w-full text-left px-2.5 py-2 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-[11px] text-emerald-300 hover:bg-emerald-500/20 transition-colors"
                >
                  Encontrado no estoque: <strong>{imeiStockMatch.model}</strong> (
                  {formatStorage(imeiStockMatch.storageGb)} · {imeiStockMatch.color}). Toque para
                  preencher.
                </button>
              )}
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
              aria-invalid={Boolean(problemError)}
              onChange={(e) => setProblemDescription(e.target.value)}
              onBlur={() => markTouched('problemDescription')}
              placeholder="Ex: Tela trincada, troca de display OLED e película"
              className={`w-full px-3.5 py-3 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm focus:outline-none resize-none transition-colors ${
                problemError
                  ? 'border-red-500/70 focus:border-red-400'
                  : 'border-[#26262E] focus:border-[#D4AF37]'
              }`}
            />
            <InlineFeedback error={problemError} />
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
            <p className="text-[11px] text-amber-300/80">
              Privacidade: nunca digite CPF, telefone, e-mail ou senha do aparelho nos campos
              visíveis ao cliente.
            </p>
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
                aria-invalid={Boolean(estimatedPriceError)}
                onChange={(e) => setEstimatedPrice(e.target.value)}
                onBlur={() => markTouched('estimatedPrice')}
                placeholder="0,00"
                className={`w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none transition-colors ${
                  estimatedPriceError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-[#26262E] focus:border-[#D4AF37]'
                }`}
              />
              <InlineFeedback error={estimatedPriceError} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Final (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={finalPrice}
                aria-invalid={Boolean(finalPriceError)}
                onChange={(e) => setFinalPrice(e.target.value)}
                onBlur={() => markTouched('finalPrice')}
                placeholder="0,00"
                className={`w-full min-h-[46px] px-3 rounded-xl bg-[#0D0D11] border text-white placeholder:text-zinc-500 text-sm font-mono-tabular focus:outline-none transition-colors ${
                  finalPriceError
                    ? 'border-red-500/70 focus:border-red-400'
                    : 'border-[#26262E] focus:border-[#D4AF37]'
                }`}
              />
              <InlineFeedback error={finalPriceError} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-300">Garantia (dias)</label>
              <input
                type="number"
                min={0}
                max={SCHEMA_LIMITS.WARRANTY_DAYS_MAX}
                value={warrantyDays}
                onWheel={(e) => e.currentTarget.blur()}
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
              onClick={requestClose}
              disabled={saving}
              className="min-h-[46px] px-5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[46px] px-6 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-80 text-black text-sm font-semibold transition-all inline-flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{savingStep}</span>
                </>
              ) : editingRepair ? (
                'Salvar alterações'
              ) : (
                'Abrir OS e gerar link'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
