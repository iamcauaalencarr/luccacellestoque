import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  MapPin,
  MessageCircle,
  Minus,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Wrench,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import type { RepairPhotoStage, RepairStatus, RepairTrackingPublic } from '../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatStorage,
  REPAIR_STATUS_DESCRIPTIONS,
  REPAIR_STATUS_LABELS,
} from '../utils/formatters';
import {
  fetchPublicRepairPhotos,
  REPAIR_PHOTO_STAGE_LABELS,
} from '../services/repairPhotoService';
import {
  CHECKLIST_STATE_FULL_LABELS,
  countChecklistStats,
  REPAIR_CHECKLIST_ITEMS,
} from '../utils/repairChecklist';
import {
  getEffectiveWarrantyTerms,
  getRepairWarrantyDetails,
} from '../utils/repairWarrantyPdf';
import {
  hashTrackingToken,
  isTrackingAccessAllowed,
  isValidTrackingTokenSyntax,
} from '../utils/trackingSecurity';
import { BrandLogo } from './BrandLogo';
import { NeutralLinkPage } from './NeutralLinkPage';
import { RepairStatusBadge } from './RepairStatusBadge';

const TRACKING_STEPS: { status: RepairStatus; label: string }[] = [
  { status: 'recebido', label: 'Recebido' },
  { status: 'em_analise', label: 'Em análise' },
  { status: 'em_reparo', label: 'Em reparo' },
  { status: 'pronto', label: 'Pronto' },
  { status: 'entregue', label: 'Entregue' },
];

function getStepIndex(status: RepairStatus): number {
  switch (status) {
    case 'recebido':
      return 0;
    case 'em_analise':
      return 1;
    case 'aguardando_peca':
      return 2;
    case 'em_reparo':
      return 2;
    case 'pronto':
      return 3;
    case 'entregue':
      return 4;
    case 'cancelado':
      return -1;
  }
}

function formatIsoDateTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function BrandWordmark({ name }: { name: string }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return (
      <span className="font-display text-lg font-bold tracking-tight text-[#D4AF37]">
        {parts[0] || 'Lucca Cell'}
      </span>
    );
  }
  const last = parts.pop();
  return (
    <span className="font-display text-lg font-bold tracking-tight text-white">
      {parts.join(' ')} <span className="text-[#D4AF37]">{last}</span>
    </span>
  );
}

interface RepairTrackingPageProps {
  trackingToken: string;
}

/**
 * Isolated public customer tracking page (/reparo/<token>).
 * Intentionally does NOT mount AuthProvider or expose any link or access to the internal system.
 */
export function RepairTrackingPage({ trackingToken }: RepairTrackingPageProps) {
  const [data, setData] = useState<RepairTrackingPublic | null>(null);
  const [photos, setPhotos] = useState<
    Array<{ id: string; stage: RepairPhotoStage; caption?: string; dataUrl: string }>
  >([]);
  const [lightboxPhoto, setLightboxPhoto] = useState<{
    stage: RepairPhotoStage;
    caption?: string;
    dataUrl: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const activeDocIdRef = useRef<string | null>(null);
  const lastUpdatedKeyRef = useRef<string>('');

  const isTokenSyntaxValid = isValidTrackingTokenSyntax(trackingToken);

  const getUpdatedKey = (d: RepairTrackingPublic): string => {
    const raw = d.updatedAt as unknown as { seconds?: number; nanoseconds?: number } | string | undefined;
    if (!raw) return `${d.status}-${d.timeline?.length || 0}`;
    if (typeof raw === 'string') return `${raw}-${d.status}-${d.timeline?.length || 0}`;
    if (typeof raw.seconds === 'number') {
      return `${raw.seconds}.${raw.nanoseconds || 0}-${d.status}-${d.timeline?.length || 0}`;
    }
    return `${d.status}-${d.timeline?.length || 0}`;
  };

  const applyResolvedTracking = useCallback(
    (docId: string, resolvedData: RepairTrackingPublic, forceReloadPhotos = false) => {
      if (!isTrackingAccessAllowed(resolvedData)) {
        activeDocIdRef.current = null;
        lastUpdatedKeyRef.current = '';
        setData(null);
        setPhotos([]);
        setUnavailable(true);
        setLoading(false);
        return;
      }

      activeDocIdRef.current = docId;
      setData(resolvedData);
      setUnavailable(false);
      setLoading(false);
      document.title = `${resolvedData.orderCode} · ${REPAIR_STATUS_LABELS[resolvedData.status]} — ${resolvedData.storeName}`;

      const nextKey = getUpdatedKey(resolvedData);
      if (forceReloadPhotos || nextKey !== lastUpdatedKeyRef.current) {
        lastUpdatedKeyRef.current = nextKey;
        void fetchPublicRepairPhotos(docId).then((loadedPhotos) => {
          if (activeDocIdRef.current === docId) {
            setPhotos(loadedPhotos);
          }
        });
      }
    },
    []
  );

  const markUnavailable = useCallback(() => {
    activeDocIdRef.current = null;
    lastUpdatedKeyRef.current = '';
    setData(null);
    setPhotos([]);
    setUnavailable(true);
    setLoading(false);
  }, []);

  const loadTracking = useCallback(
    async (isManualRefresh = false) => {
      if (!isTokenSyntaxValid) {
        markUnavailable();
        return;
      }

      if (isManualRefresh) {
        setRefreshing(true);
      }

      try {
        const docIdToRead = activeDocIdRef.current;
        if (docIdToRead) {
          const snap = await getDoc(doc(db, 'repairTracking', docIdToRead));
          if (snap.exists()) {
            applyResolvedTracking(docIdToRead, snap.data() as RepairTrackingPublic, true);
          } else {
            markUnavailable();
          }
          return;
        }

        const tokenHash = await hashTrackingToken(trackingToken);
        const hashedSnap = await getDoc(doc(db, 'repairTracking', tokenHash));
        if (hashedSnap.exists()) {
          applyResolvedTracking(tokenHash, hashedSnap.data() as RepairTrackingPublic, true);
          return;
        }
        const legacySnap = await getDoc(doc(db, 'repairTracking', trackingToken));
        if (legacySnap.exists()) {
          applyResolvedTracking(trackingToken, legacySnap.data() as RepairTrackingPublic, true);
          return;
        }
        markUnavailable();
      } catch {
        markUnavailable();
      } finally {
        setRefreshing(false);
      }
    },
    [trackingToken, isTokenSyntaxValid, applyResolvedTracking, markUnavailable]
  );

  useEffect(() => {
    document.title = 'Acompanhamento de Reparo — Lucca Cell';
    if (!isTokenSyntaxValid) {
      markUnavailable();
      return;
    }

    let cancelled = false;
    let unsubPrimary: (() => void) | null = null;
    let unsubLegacy: (() => void) | null = null;
    setLoading(true);
    setUnavailable(false);
    lastUpdatedKeyRef.current = '';

    const startSubscription = async () => {
      try {
        const tokenHash = await hashTrackingToken(trackingToken);
        if (cancelled) return;

        const attachLegacy = () => {
          if (cancelled || unsubLegacy) return;
          unsubLegacy = onSnapshot(
            doc(db, 'repairTracking', trackingToken),
            (legacySnap) => {
              if (cancelled) return;
              if (!legacySnap.exists()) {
                markUnavailable();
                return;
              }
              applyResolvedTracking(trackingToken, legacySnap.data() as RepairTrackingPublic);
            },
            () => {
              if (!cancelled) markUnavailable();
            }
          );
        };

        unsubPrimary = onSnapshot(
          doc(db, 'repairTracking', tokenHash),
          (hashedSnap) => {
            if (cancelled) return;
            if (hashedSnap.exists()) {
              if (unsubLegacy) {
                unsubLegacy();
                unsubLegacy = null;
              }
              applyResolvedTracking(tokenHash, hashedSnap.data() as RepairTrackingPublic);
            } else {
              attachLegacy();
            }
          },
          (err) => {
            if (cancelled) return;
            const code = (err as { code?: string })?.code;
            if (code === 'permission-denied') {
              // Revoked or expired v2 document — stop immediately without fallback
              markUnavailable();
              return;
            }
            attachLegacy();
          }
        );
      } catch {
        if (!cancelled) markUnavailable();
      }
    };

    void startSubscription();

    return () => {
      cancelled = true;
      if (unsubPrimary) unsubPrimary();
      if (unsubLegacy) unsubLegacy();
    };
  }, [trackingToken, isTokenSyntaxValid, applyResolvedTracking, markUnavailable]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#09090B] text-white flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#121216] border border-[#26262E] flex items-center justify-center">
          <BrandLogo size={38} />
        </div>
        <p className="text-sm text-zinc-400">Carregando status do seu aparelho...</p>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:0ms]" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:150ms]" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    );
  }

  if (unavailable || !data) {
    return <NeutralLinkPage />;
  }

  const currentStep = getStepIndex(data.status);
  const isReady = data.status === 'pronto';
  const isDelivered = data.status === 'entregue';
  const isCancelled = data.status === 'cancelado';
  const isWaitingPart = data.status === 'aguardando_peca';
  const displayedPrice = data.finalPrice ?? data.estimatedPrice;
  const priceLabel = data.finalPrice !== undefined ? 'Valor final' : 'Valor previsto';
  const warrantyDetails = isDelivered
    ? getRepairWarrantyDetails({
        deliveredAt: data.deliveredAt,
        updatedAt: data.updatedAt,
        createdAt: data.createdAt,
        warrantyDays: data.warrantyDays,
      })
    : null;
  const warrantyTerms = getEffectiveWarrantyTerms(undefined, data.warrantyTerms);

  const whatsappUrl = buildWhatsAppUrl(
    data.storePhone,
    `Olá! Gostaria de falar sobre o reparo do meu ${data.deviceModel} (${data.orderCode}).`
  );

  const timelineItems = [...(data.timeline || [])].reverse();

  return (
    <div className="min-h-dvh bg-[#09090B] text-white flex flex-col">
      {/* Minimal Customer Header (no nav, no login, no internal access) */}
      <header className="border-b border-[#26262E] bg-[#0D0D11]/90 backdrop-blur-md">
        <div className="max-w-xl mx-auto px-4 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#16161C] border border-[#26262E] flex items-center justify-center shrink-0">
              <BrandLogo size={24} />
            </div>
            <div className="min-w-0">
              <BrandWordmark name={data.storeName || 'Lucca Cell'} />
              <p className="text-[11px] text-zinc-400">Acompanhamento de Reparo</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadTracking(true)}
              disabled={refreshing}
              aria-label="Atualizar status"
              title="Atualizar status"
              className="w-9 h-9 rounded-lg bg-[#1A1A20] hover:bg-[#24242E] border border-[#26262E] text-zinc-300 hover:text-white flex items-center justify-center transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-[#D4AF37]' : ''}`} />
            </button>
            <span className="px-2.5 py-1 rounded-lg bg-[#1A1A20] border border-[#26262E] text-xs font-mono-tabular font-semibold text-[#D4AF37]">
              {data.orderCode}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-4 py-6 space-y-5">
        {/* Highlight Banner */}
        <section
          className={`rounded-2xl border p-5 space-y-3 ${
            isReady
              ? 'bg-emerald-500/10 border-emerald-500/40'
              : isCancelled
                ? 'bg-red-500/10 border-red-500/35'
                : isWaitingPart
                  ? 'bg-amber-500/10 border-amber-500/35'
                  : 'bg-[#121216] border-[#26262E]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs text-zinc-400">
                Olá, <span className="text-white font-medium">{data.customerFirstName}</span>
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
                {isReady
                  ? 'Seu aparelho está pronto!'
                  : isDelivered
                    ? 'Reparo entregue'
                    : isCancelled
                      ? 'Ordem cancelada'
                      : isWaitingPart
                        ? 'Aguardando peça'
                        : REPAIR_STATUS_LABELS[data.status]}
              </h1>
            </div>
            {isReady ? (
              <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
            ) : isDelivered ? (
              <div className="w-11 h-11 rounded-2xl bg-zinc-700/30 border border-zinc-600/40 flex items-center justify-center text-zinc-200 shrink-0">
                <PackageCheck className="w-6 h-6" />
              </div>
            ) : isWaitingPart ? (
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 shrink-0">
                <Clock className="w-6 h-6" />
              </div>
            ) : isCancelled ? (
              <div className="w-11 h-11 rounded-2xl bg-red-500/15 border border-red-500/35 flex items-center justify-center text-red-300 shrink-0">
                <XCircle className="w-6 h-6" />
              </div>
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 flex items-center justify-center text-[#D4AF37] shrink-0">
                <Wrench className="w-5 h-5" />
              </div>
            )}
          </div>

          <p className="text-sm text-zinc-300 leading-relaxed">
            {REPAIR_STATUS_DESCRIPTIONS[data.status]}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <RepairStatusBadge status={data.status} />
            {data.estimatedReadyLabel && !isReady && !isDelivered && !isCancelled && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1A1A20] border border-[#26262E] text-[11px] text-zinc-300">
                <Clock className="w-3 h-3 text-[#D4AF37]" />
                Previsão: {data.estimatedReadyLabel}
              </span>
            )}
          </div>
        </section>

        {/* Visual Progress Stepper */}
        {!isCancelled && (
          <section className="rounded-2xl bg-[#121216] border border-[#26262E] p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Andamento
            </h2>
            <div className="relative flex items-start justify-between gap-1">
              {/* Connecting bar spanning exact first-to-last circle centers */}
              <div
                className="absolute top-3.5 h-0.5 bg-[#26262E]"
                style={{
                  left: `${100 / (TRACKING_STEPS.length * 2)}%`,
                  right: `${100 / (TRACKING_STEPS.length * 2)}%`,
                }}
                aria-hidden="true"
              >
                <div
                  className={`h-full transition-all duration-500 ${
                    isReady ? 'bg-emerald-400' : 'bg-[#D4AF37]'
                  }`}
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, (currentStep / (TRACKING_STEPS.length - 1)) * 100)
                    )}%`,
                  }}
                />
              </div>

              {TRACKING_STEPS.map((step, idx) => {
                const done = idx < currentStep;
                const active = idx === currentStep;
                const activeColor = isReady && active
                  ? 'bg-emerald-400 text-black border-emerald-300'
                  : isWaitingPart && active
                    ? 'bg-amber-400 text-black border-amber-300'
                    : active || done
                      ? 'bg-[#D4AF37] text-black border-[#E5C158]'
                      : 'bg-[#1A1A20] text-zinc-500 border-[#2E2E38]';

                return (
                  <div key={step.status} className="relative z-10 flex flex-col items-center gap-2 flex-1 min-w-0">
                    <div
                      className={`w-7 h-7 rounded-full border flex items-center justify-center text-[11px] font-bold transition-colors ${activeColor} ${
                        active ? 'ring-4 ring-[#D4AF37]/15' : ''
                      }`}
                    >
                      {done ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                    </div>
                    <span
                      className={`text-[10px] sm:text-[11px] text-center leading-tight ${
                        active ? 'text-white font-semibold' : done ? 'text-zinc-300' : 'text-zinc-500'
                      }`}
                    >
                      {isWaitingPart && active ? 'Aguard. peça' : step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Device & Service Details */}
        <section className="rounded-2xl bg-[#121216] border border-[#26262E] p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#26262E]">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                Aparelho
              </p>
              <h2 className="font-display text-lg font-bold text-white">
                {data.deviceModel}
              </h2>
              {(data.deviceStorageGb || data.deviceColor) && (
                <p className="text-xs text-zinc-400 mt-0.5">
                  {[
                    data.deviceStorageGb ? formatStorage(data.deviceStorageGb) : '',
                    data.deviceColor || '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </div>
            {displayedPrice !== undefined && displayedPrice > 0 && (
              <div className="text-right shrink-0">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
                  {priceLabel}
                </p>
                <p className="font-mono-tabular text-lg font-bold text-[#D4AF37]">
                  {formatBRL(displayedPrice)}
                </p>
              </div>
            )}
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium mb-1">
                Serviço solicitado
              </p>
              <p className="text-zinc-200 leading-relaxed">{data.problemSummary}</p>
            </div>

            {data.publicNotes && (
              <div className="rounded-xl bg-[#1A1A20] border border-[#26262E] p-3.5">
                <p className="text-[11px] uppercase tracking-wider text-[#D4AF37] font-semibold mb-1">
                  Atualização da bancada
                </p>
                <p className="text-zinc-200 text-sm leading-relaxed">{data.publicNotes}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-3 pt-1">
              {!isDelivered && data.warrantyDays !== undefined && data.warrantyDays > 0 && (
                <div className="inline-flex items-center gap-1.5 text-xs text-zinc-300 bg-[#1A1A20] border border-[#26262E] px-3 py-1.5 rounded-lg">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Garantia após entrega: {data.warrantyDays} dias</span>
                </div>
              )}
              {data.storeAddress && (
                <div className="inline-flex items-center gap-1.5 text-xs text-zinc-300 bg-[#1A1A20] border border-[#26262E] px-3 py-1.5 rounded-lg">
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{data.storeAddress}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Post-delivery Live Warranty Card */}
        {isDelivered && warrantyDetails && (
          <section
            className={`rounded-2xl border p-5 space-y-4 ${
              warrantyDetails.days > 0 && warrantyDetails.isActive
                ? 'bg-[#121216] border-[#D4AF37]/40'
                : 'bg-[#121216] border-[#26262E]'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    warrantyDetails.days > 0 && warrantyDetails.isActive
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                      : 'bg-[#1A1A20] border-[#26262E] text-zinc-400'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
                    Garantia do Reparo
                  </h2>
                  <p className="text-sm font-semibold text-white">
                    {warrantyDetails.days > 0
                      ? warrantyDetails.isActive
                        ? 'Cobertura ativa'
                        : 'Prazo encerrado'
                      : 'Sem garantia adicional registrada'}
                  </p>
                </div>
              </div>
              {warrantyDetails.days > 0 && (
                <span
                  className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold shrink-0 ${
                    warrantyDetails.isActive
                      ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-300'
                      : 'bg-zinc-700/30 border-zinc-600/40 text-zinc-400'
                  }`}
                >
                  {warrantyDetails.isActive
                    ? `Ativa · ${warrantyDetails.daysRemaining} ${
                        warrantyDetails.daysRemaining === 1 ? 'dia restante' : 'dias restantes'
                      }`
                    : 'Expirada'}
                </span>
              )}
            </div>

            {warrantyDetails.days > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Data da entrega
                  </p>
                  <p className="font-mono-tabular text-sm font-semibold text-white mt-0.5">
                    {warrantyDetails.deliveredDateLabel}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Prazo
                  </p>
                  <p className="font-mono-tabular text-sm font-semibold text-white mt-0.5">
                    {warrantyDetails.days} dias
                  </p>
                </div>
                <div className="rounded-xl bg-[#0D0D11] border border-[#202028] px-3.5 py-2.5">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Válida até
                  </p>
                  <p
                    className={`font-mono-tabular text-sm font-semibold mt-0.5 ${
                      warrantyDetails.isActive ? 'text-emerald-300' : 'text-zinc-400'
                    }`}
                  >
                    {warrantyDetails.formattedEnd}
                  </p>
                </div>
              </div>
            )}

            <p className="text-xs text-zinc-400 leading-relaxed pt-1 border-t border-[#202028]">
              {warrantyTerms}
            </p>
          </section>
        )}

        {/* Public Condition Photos (only photos explicitly shared by staff) */}
        {photos.length > 0 && (
          <section className="rounded-2xl bg-[#121216] border border-[#26262E] p-5 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Fotos do aparelho</span>
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="rounded-xl bg-[#0D0D11] border border-[#26262E] overflow-hidden text-left group"
                >
                  <div className="relative aspect-[4/3] w-full bg-black overflow-hidden">
                    <img
                      src={photo.dataUrl}
                      alt={photo.caption || `Foto ${REPAIR_PHOTO_STAGE_LABELS[photo.stage]}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-[10px] font-semibold text-white">
                      {REPAIR_PHOTO_STAGE_LABELS[photo.stage]}
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-md bg-black/65 text-white flex items-center justify-center opacity-80 group-hover:opacity-100">
                      <ZoomIn className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  {photo.caption && (
                    <p className="px-2 py-1.5 text-[11px] text-zinc-300 line-clamp-2 leading-tight">
                      {photo.caption}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Public Checklist (only when staff explicitly marked shareChecklist) */}
        {(countChecklistStats(data.entryChecklist).checked > 0 ||
          countChecklistStats(data.exitChecklist).checked > 0) && (
          <section className="rounded-2xl bg-[#121216] border border-[#26262E] p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <ClipboardCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Checklist do aparelho</span>
            </h2>

            {(
              [
                {
                  key: 'entrada',
                  title: 'Entrada',
                  map: data.entryChecklist,
                  note: data.entryChecklistNote,
                },
                {
                  key: 'entrega',
                  title: 'Entrega',
                  map: data.exitChecklist,
                  note: data.exitChecklistNote,
                },
              ] as const
            )
              .filter((block) => countChecklistStats(block.map).checked > 0)
              .map((block) => (
                <div key={block.key} className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                    {block.title}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {REPAIR_CHECKLIST_ITEMS.map((item) => {
                      const state = block.map?.[item.key];
                      if (!state) return null;
                      return (
                        <div
                          key={`${block.key}-${item.key}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0D0D11] border border-[#202028]"
                        >
                          <span className="text-xs text-zinc-200 truncate">{item.shortLabel}</span>
                          <span
                            title={CHECKLIST_STATE_FULL_LABELS[state]}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold shrink-0 ${
                              state === 'ok'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                : state === 'defeito'
                                  ? 'bg-red-500/15 text-red-300 border border-red-500/30'
                                  : 'bg-zinc-700/40 text-zinc-300 border border-zinc-600/40'
                            }`}
                          >
                            {state === 'ok' ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>OK</span>
                              </>
                            ) : state === 'defeito' ? (
                              <>
                                <X className="w-3 h-3" />
                                <span>Defeito</span>
                              </>
                            ) : (
                              <>
                                <Minus className="w-3 h-3" />
                                <span>N/T</span>
                              </>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  {block.note && (
                    <p className="text-xs text-zinc-400 bg-[#0D0D11] border border-[#202028] rounded-xl px-3 py-2 leading-relaxed">
                      {block.note}
                    </p>
                  )}
                </div>
              ))}
          </section>
        )}

        {/* Timeline */}
        {timelineItems.length > 0 && (
          <section className="rounded-2xl bg-[#121216] border border-[#26262E] p-5 space-y-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Histórico de atualizações
            </h2>
            <ol className="space-y-4">
              {timelineItems.map((item, idx) => (
                <li key={`${item.at}-${idx}`} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span
                      className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${
                        idx === 0 ? 'bg-[#D4AF37]' : 'bg-zinc-600'
                      }`}
                    />
                    {idx < timelineItems.length - 1 && (
                      <span className="w-px flex-1 bg-[#26262E] mt-1" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 pb-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={`text-sm font-medium ${idx === 0 ? 'text-white' : 'text-zinc-300'}`}>
                        {item.label}
                      </p>
                      <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0">
                        {formatIsoDateTime(item.at)}
                      </span>
                    </div>
                    {item.note && (
                      <p className="text-xs text-zinc-400 mt-0.5 leading-relaxed">{item.note}</p>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Optional WhatsApp Support CTA */}
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[50px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Falar com {data.storeName || 'a loja'} no WhatsApp</span>
          </a>
        )}
      </main>

      <footer className="py-6 px-4 text-center">
        <p className="text-[11px] text-zinc-500">
          Página exclusiva de acompanhamento • Somente leitura • Atualização automática ao vivo
        </p>
      </footer>

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-3"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxPhoto(null)}
            aria-label="Fechar visualização"
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-[#1A1A20] border border-[#26262E] text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxPhoto.dataUrl}
            alt={lightboxPhoto.caption || 'Foto do aparelho'}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[78dvh] rounded-2xl object-contain border border-[#26262E]"
          />
          <div className="text-center space-y-0.5 max-w-md" onClick={(e) => e.stopPropagation()}>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
              {REPAIR_PHOTO_STAGE_LABELS[lightboxPhoto.stage]}
            </p>
            {lightboxPhoto.caption && (
              <p className="text-sm text-zinc-200">{lightboxPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
