import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CopyPlus,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  ShoppingBag,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { SCHEMA_LIMITS } from '../types';
import { useBoundedWait, useDebouncedValue } from '../hooks/useUx';
import { parseLenientBRL } from '../utils/postel';
import { BoundedWaitBanner, EmptyStateCard, InventorySkeleton } from './UxPrimitives';
import {
  DEFAULT_INSTALLMENT_RATES,
  type DeviceCondition,
  type DeviceItem,
  type DeviceStatus,
  type StoreSettings,
  type UserPreferences,
} from '../types';
import {
  calculateInstallment,
  formatBRL,
  formatDeviceModelName,
  formatShortDate,
  formatStorage,
  formatTitleName,
  getAvailableColorVariants,
  getDeviceColorVariants,
  getDeviceTotalStock,
  isAppleModel,
} from '../utils/formatters';
import { deleteDevice, updateDevice } from '../services/storeService';
import { useAuth } from '../contexts/AuthContext';
import { DeviceThumbnail } from './DeviceThumbnail';
import { getAppleColorHex } from '../utils/appleImages';
import { WhatsAppListSheet } from './WhatsAppListSheet';
import { buildCatalogItemsFromDevices } from './QuoteImageSheet';
import { Iphone3DShowcase } from './Iphone3DShowcase';
import type { QuoteInitialPayload } from '../utils/quoteImageCanvas';

type InventorySort = 'recentes' | 'menor_preco' | 'maior_preco' | 'modelo';

interface InventoryViewProps {
  devices: DeviceItem[];
  settings: StoreSettings;
  preferences?: UserPreferences;
  loading: boolean;
  onAddDevice: () => void;
  onEditDevice: (device: DeviceItem) => void;
  onDuplicateDevice: (device: DeviceItem) => void;
  onReserveDevice: (device: DeviceItem) => void;
  onSellDevice: (device: DeviceItem) => void;
  onSimulateDevice: (device: DeviceItem) => void;
  onExportQuoteImage?: (payload: QuoteInitialPayload) => void;
  onPrintLabel: (device: DeviceItem) => void;
  onOpenBatchLabels?: () => void;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onRetryLoad?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  toggleFilterSignal?: number;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface LowStockEntry {
  device: DeviceItem;
  model: string;
  storageGb: number;
  color: string;
  quantity: number;
}

export function InventoryView({
  devices,
  settings,
  preferences,
  loading,
  onAddDevice,
  onEditDevice,
  onDuplicateDevice,
  onReserveDevice,
  onSellDevice,
  onSimulateDevice,
  onExportQuoteImage,
  onPrintLabel,
  onOpenBatchLabels,
  hasMore = false,
  onLoadMore,
  onRetryLoad,
  searchInputRef,
  toggleFilterSignal = 0,
  onNotify,
}: InventoryViewProps) {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const defaultSort: InventorySort = preferences?.defaultInventorySort || 'recentes';
  const defaultCondition: 'todos' | DeviceCondition =
    preferences?.defaultConditionFilter || 'todos';

  const [search, setSearch] = useState('');
  const { debouncedValue: debouncedSearch, isPending: isSearchPending } = useDebouncedValue(
    search,
    250
  );
  const [sortBy, setSortBy] = useState<InventorySort>(defaultSort);
  const [conditionFilter, setConditionFilter] = useState<'todos' | DeviceCondition>(defaultCondition);
  const [brandFilter, setBrandFilter] = useState<'todos' | 'iphone' | 'android'>('todos');
  const [statusFilter, setStatusFilter] = useState<DeviceStatus>('disponivel');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [storageFilter, setStorageFilter] = useState<number | 'todos'>('todos');
  const [minPriceFilter, setMinPriceFilter] = useState('');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [minBatteryFilter, setMinBatteryFilter] = useState<number>(0);
  const [onlyWithImei, setOnlyWithImei] = useState(false);
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [optimisticDeletedIds, setOptimisticDeletedIds] = useState<string[]>([]);
  const [optimisticHiddenVariants, setOptimisticHiddenVariants] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedActionsId, setExpandedActionsId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [removingVariantKey, setRemovingVariantKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedRestock, setCopiedRestock] = useState(false);
  const [showRestockList, setShowRestockList] = useState(false);
  const [previewColors, setPreviewColors] = useState<Record<string, string>>({});
  const [showWhatsAppList, setShowWhatsAppList] = useState(false);

  const boundedWait = useBoundedWait(loading, 4500, 10000);

  useEffect(() => {
    if (toggleFilterSignal > 0) {
      setShowAdvancedFilters((prev) => !prev);
    }
  }, [toggleFilterSignal]);

  const parsedMinPrice = minPriceFilter.trim() ? parseLenientBRL(minPriceFilter) : Number.NaN;
  const parsedMaxPrice = maxPriceFilter.trim() ? parseLenientBRL(maxPriceFilter) : Number.NaN;
  const hasInvalidPriceRange =
    Number.isFinite(parsedMinPrice) &&
    Number.isFinite(parsedMaxPrice) &&
    parsedMinPrice > parsedMaxPrice;

  const advancedFilterCount =
    (storageFilter !== 'todos' ? 1 : 0) +
    (Number.isFinite(parsedMinPrice) && parsedMinPrice > 0 ? 1 : 0) +
    (Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0 ? 1 : 0) +
    (minBatteryFilter > 0 ? 1 : 0) +
    (onlyWithImei ? 1 : 0) +
    (onlyLowStock ? 1 : 0);

  const hasAnyActiveFilter =
    Boolean(search.trim()) ||
    brandFilter !== 'todos' ||
    conditionFilter !== 'todos' ||
    statusFilter !== 'disponivel' ||
    advancedFilterCount > 0;

  const clearAllFilters = () => {
    setSearch('');
    setBrandFilter('todos');
    setConditionFilter('todos');
    setStatusFilter('disponivel');
    setStorageFilter('todos');
    setMinPriceFilter('');
    setMaxPriceFilter('');
    setMinBatteryFilter(0);
    setOnlyWithImei(false);
    setOnlyLowStock(false);
  };

  const restoreDefaultFilters = () => {
    clearAllFilters();
    setSortBy(defaultSort);
    setConditionFilter(defaultCondition);
    onNotify('info', 'Filtros e ordenação restaurados para o padrão.');
  };

  const visibleDevices = useMemo(
    () =>
      optimisticDeletedIds.length === 0
        ? devices
        : devices.filter((d) => !optimisticDeletedIds.includes(d.id)),
    [devices, optimisticDeletedIds]
  );

  const summary = useMemo(() => {
    const available = visibleDevices.filter((d) => d.status === 'disponivel');
    const reserved = visibleDevices.filter((d) => d.status === 'reservado');
    const sold = visibleDevices.filter((d) => d.status === 'vendido');
    const lacrados = available.filter((d) => d.condition === 'lacrado');
    const seminovos = available.filter((d) => d.condition === 'seminovo');
    const lacradosUnits = lacrados.reduce((acc, d) => acc + getDeviceTotalStock(d), 0);
    const seminovosUnits = seminovos.length;
    const iphoneUnits = available
      .filter((d) => isAppleModel(d.model))
      .reduce((acc, d) => acc + (d.condition === 'lacrado' ? getDeviceTotalStock(d) : 1), 0);
    const androidUnits = available
      .filter((d) => !isAppleModel(d.model))
      .reduce((acc, d) => acc + (d.condition === 'lacrado' ? getDeviceTotalStock(d) : 1), 0);
    return {
      totalAvailable: lacradosUnits + seminovosUnits,
      reservedCount: reserved.reduce(
        (acc, d) => acc + (d.condition === 'lacrado' ? getDeviceTotalStock(d) : 1),
        0
      ),
      lacradosCount: lacradosUnits,
      lacradosValue: lacrados.reduce((acc, d) => acc + d.price * getDeviceTotalStock(d), 0),
      seminovosCount: seminovosUnits,
      seminovosValue: seminovos.reduce((acc, d) => acc + d.price, 0),
      soldCount: sold.length,
      iphoneCount: iphoneUnits,
      androidCount: androidUnits,
    };
  }, [visibleDevices]);

  const lowStockAlerts = useMemo<LowStockEntry[]>(() => {
    const threshold = settings.lowStockThreshold ?? 1;
    const alerts: LowStockEntry[] = [];
    for (const d of visibleDevices) {
      if (d.status !== 'disponivel' || d.condition !== 'lacrado') continue;
      if (d.colorVariants && d.colorVariants.length > 0) {
        const variants = getDeviceColorVariants(d);
        for (const v of variants) {
          const variantKey = `${d.id}-${v.color}`;
          if (optimisticHiddenVariants.includes(variantKey)) continue;
          if (v.quantity <= threshold) {
            alerts.push({
              device: d,
              model: formatDeviceModelName(d.model),
              storageGb: d.storageGb,
              color: v.color,
              quantity: v.quantity,
            });
          }
        }
      } else if (1 <= threshold) {
        alerts.push({
          device: d,
          model: formatDeviceModelName(d.model),
          storageGb: d.storageGb,
          color: formatTitleName(d.color),
          quantity: 1,
        });
      }
    }
    return alerts.sort((a, b) => a.quantity - b.quantity);
  }, [visibleDevices, settings.lowStockThreshold, optimisticHiddenVariants]);

  const filteredDevices = useMemo(() => {
    const normalizeText = (value: string) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const q = normalizeText(debouncedSearch.trim());
    const threshold = settings.lowStockThreshold ?? 1;
    const list = visibleDevices.filter((d) => {
      if (d.status !== statusFilter) return false;
      if (conditionFilter !== 'todos' && d.condition !== conditionFilter) return false;
      if (brandFilter === 'iphone' && !isAppleModel(d.model)) return false;
      if (brandFilter === 'android' && isAppleModel(d.model)) return false;
      if (storageFilter !== 'todos' && d.storageGb !== storageFilter) return false;
      if (Number.isFinite(parsedMinPrice) && parsedMinPrice > 0 && d.price < parsedMinPrice) {
        return false;
      }
      if (Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0 && d.price > parsedMaxPrice) {
        return false;
      }
      if (minBatteryFilter > 0 && d.batteryHealth < minBatteryFilter) return false;
      if (onlyWithImei && !(d.imei && d.imei.trim().length > 0)) return false;
      if (onlyLowStock) {
        if (d.condition !== 'lacrado') return false;
        const variants = getDeviceColorVariants(d);
        const hasLow = variants.some((v) => v.quantity <= threshold);
        if (!hasLow) return false;
      }
      if (!q) return true;
      return (
        normalizeText(d.model).includes(q) ||
        normalizeText(d.color).includes(q) ||
        Boolean(d.colorVariants?.some((v) => normalizeText(v.color).includes(q))) ||
        String(d.storageGb).includes(q) ||
        (d.imei && normalizeText(d.imei).includes(q)) ||
        (d.reservation?.customerName && normalizeText(d.reservation.customerName).includes(q)) ||
        (d.notes && normalizeText(d.notes).includes(q))
      );
    });

    if (sortBy === 'menor_preco') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'maior_preco') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'modelo') {
      return [...list].sort((a, b) =>
        a.model.localeCompare(b.model, 'pt-BR', { numeric: true, sensitivity: 'base' })
      );
    }
    return list;
  }, [
    visibleDevices,
    debouncedSearch,
    conditionFilter,
    brandFilter,
    statusFilter,
    storageFilter,
    parsedMinPrice,
    parsedMaxPrice,
    minBatteryFilter,
    onlyWithImei,
    onlyLowStock,
    settings.lowStockThreshold,
    sortBy,
  ]);

  // Interface otimista: remove da tela na hora e só restaura se o servidor recusar
  const handleConfirmDelete = async (device: DeviceItem) => {
    if (!profile) return;
    const modelLabel = formatDeviceModelName(device.model);
    setDeletingId(device.id);
    setConfirmDeleteId(null);
    setOptimisticDeletedIds((prev) => (prev.includes(device.id) ? prev : [...prev, device.id]));
    try {
      await deleteDevice(device, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onNotify('success', `${modelLabel} removido do estoque.`);
    } catch {
      setOptimisticDeletedIds((prev) => prev.filter((id) => id !== device.id));
      onNotify('error', `Não foi possível excluir ${modelLabel}. Ele voltou para a lista.`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyQuote = async (device: DeviceItem) => {
    const condLabel = device.condition === 'lacrado' ? 'Lacrado' : 'Seminovo';
    const modelLabel = formatDeviceModelName(device.model);
    const activeColors = getAvailableColorVariants(device);
    const colorLine =
      activeColors.length > 1
        ? `Cores disponíveis: ${activeColors.map((v) => v.color).join(', ')}`
        : `Cor: ${activeColors[0]?.color || formatTitleName(device.color)}`;
    const parcel12 = calculateInstallment(
      device.price,
      12,
      settings.installmentRates || DEFAULT_INSTALLMENT_RATES,
      settings.passCardFeeToCustomer,
      settings.cardFeeCalculationMode || 'infinitepay_repasse'
    );
    const lines = [
      `*${formatTitleName(settings.storeName)}*`,
      `${modelLabel} · ${formatStorage(device.storageGb)}`,
      colorLine,
      `Condição: ${condLabel}${device.condition === 'seminovo' ? ` (Bateria ${device.batteryHealth}%)` : ''}`,
      `Valor à vista: *${formatBRL(device.price)}*`,
      `Cartão: até *12x de ${formatBRL(parcel12.installmentValue)}*`,
      device.notes ? `Obs: ${device.notes}` : null,
      settings.storePhone ? `Contato: ${settings.storePhone}` : null,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedId(device.id);
      onNotify('success', `Ficha de ${modelLabel} copiada para enviar ao cliente.`);
      setTimeout(() => {
        setCopiedId((prev) => (prev === device.id ? null : prev));
      }, 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar a ficha do aparelho.');
    }
  };

  const handleCopyRestockOrder = async () => {
    if (lowStockAlerts.length === 0) return;
    const today = new Intl.DateTimeFormat('pt-BR').format(new Date());
    const lines = [
      `*PEDIDO DE REPOSIÇÃO · ${settings.storeName.toUpperCase()}*`,
      `Data: ${today}`,
      ``,
      ...lowStockAlerts.map(
        (item) =>
          `• ${item.model} ${formatStorage(item.storageGb)} · ${item.color} (${
            item.quantity === 0 ? 'Esgotado' : `Resta ${item.quantity} un.`
          })`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedRestock(true);
      onNotify('success', 'Lista de reposição copiada para enviar ao fornecedor.');
      setTimeout(() => setCopiedRestock(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar a lista de reposição.');
    }
  };

  const handleRemoveZeroVariant = async (entry: LowStockEntry) => {
    if (!profile || !isAdmin) return;
    const variants = entry.device.colorVariants || [];
    const remaining = variants.filter((v) => v.color !== entry.color);
    if (!remaining.some((v) => v.quantity > 0)) return;
    const key = `${entry.device.id}-${entry.color}`;
    setRemovingVariantKey(key);
    setOptimisticHiddenVariants((prev) => (prev.includes(key) ? prev : [...prev, key]));
    try {
      const nextColor =
        remaining.find((v) => v.quantity > 0)?.color || remaining[0]?.color || entry.device.color;
      await updateDevice(
        entry.device,
        {
          model: entry.device.model,
          storageGb: entry.device.storageGb,
          batteryHealth: entry.device.batteryHealth,
          color: nextColor,
          colorVariants: remaining,
          condition: entry.device.condition,
          price: entry.device.price,
          imei: entry.device.imei,
          notes: entry.device.notes,
        },
        {
          uid: profile.uid,
          displayName: profile.displayName,
          role: profile.role,
        }
      );
      onNotify('success', `Variação ${entry.color} removida de ${entry.model}.`);
    } catch {
      setOptimisticHiddenVariants((prev) => prev.filter((item) => item !== key));
      onNotify('error', 'Não foi possível remover a variação esgotada.');
    } finally {
      setRemovingVariantKey(null);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header Row — Title, Primary Action & Bare Floating 3D iPhone */}
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-white leading-tight">
              Estoque de Aparelhos
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              {summary.totalAvailable} disponíveis
              {summary.reservedCount > 0 ? ` · ${summary.reservedCount} reservados` : ''} ·{' '}
              {summary.soldCount} {summary.soldCount === 1 ? 'baixa' : 'baixas'}
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onAddDevice}
              className="h-10 sm:h-11 px-4 sm:px-5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.98] shadow-sm shadow-[#D4AF37]/15"
            >
              <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span>Novo Aparelho</span>
            </button>
          )}
        </div>

        {/* Bare floating 3D iPhone 17 Pro */}
        <Iphone3DShowcase
          minimal
          label=""
          className="shrink-0 w-28 h-32 sm:w-36 sm:h-40 md:w-44 md:h-48"
        />
      </div>

      {/* Quick Tools Action Strip (single scrollable line on mobile) */}
      {summary.totalAvailable > 0 && (onOpenBatchLabels || onExportQuoteImage) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
          <button
            type="button"
            onClick={() => setShowWhatsAppList(true)}
            className="h-9 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191E] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white font-medium text-xs flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
          >
            <ListChecks className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span>Lista WhatsApp</span>
          </button>

          {onExportQuoteImage && (
            <button
              type="button"
              onClick={() => {
                const sealedItems = buildCatalogItemsFromDevices(devices, 'lacrado');
                onExportQuoteImage({
                  mode: 'catalog',
                  catalogCondition: 'lacrado',
                  catalogItems: sealedItems.length > 0 ? sealedItems : undefined,
                });
              }}
              className="h-9 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191E] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white font-medium text-xs flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Tabela Lacrados</span>
            </button>
          )}

          {onExportQuoteImage && (
            <button
              type="button"
              onClick={() => {
                const seminovoItems = buildCatalogItemsFromDevices(devices, 'seminovo');
                onExportQuoteImage({
                  mode: 'catalog',
                  catalogCondition: 'seminovo',
                  catalogItems: seminovoItems.length > 0 ? seminovoItems : undefined,
                });
              }}
              className="h-9 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191E] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white font-medium text-xs flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Tabela Seminovos</span>
            </button>
          )}

          {onExportQuoteImage && (
            <button
              type="button"
              onClick={() => {
                const topAvailable = devices
                  .filter((d) => d.status === 'disponivel')
                  .slice(0, 3);
                onExportQuoteImage({
                  mode: 'multi',
                  multiOptions: topAvailable.map((d, i) => {
                    const col =
                      getAvailableColorVariants(d)[0]?.color || formatTitleName(d.color || '');
                    const subtitle =
                      d.condition === 'lacrado'
                        ? col
                          ? `${col}, lacrado`
                          : 'Lacrado'
                        : `Seminovo · Bat. ${d.batteryHealth}%`;
                    return {
                      id: `${d.id}-${i}`,
                      deviceId: d.id,
                      model: formatDeviceModelName(d.model),
                      storageGb: d.storageGb,
                      subtitle,
                      price: d.price,
                      color: col,
                    };
                  }),
                });
              }}
              className="h-9 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191E] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white font-medium text-xs flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Card Imagem</span>
            </button>
          )}

          {onOpenBatchLabels && (
            <button
              type="button"
              onClick={onOpenBatchLabels}
              className="h-9 px-3.5 rounded-xl bg-[#111114] hover:bg-[#19191E] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white font-medium text-xs flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
            >
              <Printer className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Etiquetas Lote</span>
            </button>
          )}
        </div>
      )}

      {/* Live Comparison Strip: Lacrados vs Seminovos (clicável para filtrar) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() =>
            setConditionFilter((prev) => (prev === 'lacrado' ? 'todos' : 'lacrado'))
          }
          aria-pressed={conditionFilter === 'lacrado'}
          className={`text-left rounded-2xl p-4 sm:p-5 space-y-1.5 min-w-0 transition-all duration-150 border active:scale-[0.99] ${
            conditionFilter === 'lacrado'
              ? 'bg-[#D4AF37]/[0.07] border-[#D4AF37]/50'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#EED06B]">Lacrados</span>
            <span className="font-mono-tabular text-xs text-zinc-400 whitespace-nowrap">
              {summary.lacradosCount} un.
            </span>
          </div>
          <p className="font-mono-tabular text-lg sm:text-2xl font-bold text-white whitespace-nowrap tracking-tight">
            {formatBRL(summary.lacradosValue)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setConditionFilter((prev) => (prev === 'seminovo' ? 'todos' : 'seminovo'));
          }}
          aria-pressed={conditionFilter === 'seminovo'}
          className={`text-left rounded-2xl p-4 sm:p-5 space-y-1.5 min-w-0 transition-all duration-150 border active:scale-[0.99] ${
            conditionFilter === 'seminovo'
              ? 'bg-[#D4AF37]/[0.07] border-[#D4AF37]/50'
              : 'bg-[#111114] border-white/[0.07] hover:border-white/[0.15]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-200">Seminovos</span>
            <span className="font-mono-tabular text-xs text-zinc-400 whitespace-nowrap">
              {summary.seminovosCount} un.
            </span>
          </div>
          <p className="font-mono-tabular text-lg sm:text-2xl font-bold text-white whitespace-nowrap tracking-tight">
            {formatBRL(summary.seminovosValue)}
          </p>
        </button>
      </div>

      {/* Low-Stock Restock Alert Strip */}
      {lowStockAlerts.length > 0 && statusFilter !== 'vendido' && (
        <div className="bg-[#17140E] border border-amber-500/35 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowRestockList((v) => !v)}
              className="flex items-center gap-2 text-left min-w-0 flex-1"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold text-amber-200 truncate">
                Alerta de Reposição ({lowStockAlerts.length}{' '}
                {lowStockAlerts.length === 1 ? 'variação' : 'variações'})
              </span>
              {showRestockList ? (
                <ChevronUp className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-amber-400 shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyRestockOrder}
              className="min-h-[36px] px-2.5 rounded-lg bg-[#252015] hover:bg-[#322B1C] text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {copiedRestock ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedRestock ? 'Copiado' : 'Copiar Pedido'}</span>
            </button>
          </div>

          {showRestockList && (
            <div className="pt-2 border-t border-amber-500/20 divide-y divide-amber-500/15">
              {lowStockAlerts.map((item, idx) => (
                <div
                  key={`${item.device.id}-${item.color}-${idx}`}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="text-white font-medium truncate">
                      {item.model} · {formatStorage(item.storageGb)} ·{' '}
                      <span className="text-zinc-300">{item.color}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono-tabular font-semibold ${
                        item.quantity === 0 ? 'text-red-400' : 'text-amber-300'
                      }`}
                    >
                      {item.quantity === 0 ? 'Esgotado' : `${item.quantity} un.`}
                    </span>
                    {isAdmin && (
                      <div className="flex items-center gap-1.5">
                        {item.quantity === 0 &&
                          Boolean(
                            item.device.colorVariants?.some(
                              (v) => v.color !== item.color && v.quantity > 0
                            )
                          ) && (
                            <button
                              type="button"
                              disabled={removingVariantKey === `${item.device.id}-${item.color}`}
                              onClick={() => void handleRemoveZeroVariant(item)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#24242C] hover:bg-red-950/60 text-zinc-300 hover:text-red-200 font-medium text-[11px] disabled:opacity-60"
                            >
                              {removingVariantKey === `${item.device.id}-${item.color}`
                                ? '...'
                                : 'Remover'}
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => onEditDevice(item.device)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-[11px]"
                        >
                          Repor
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search, Sort & Segmented Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            {isSearchPending ? (
              <Loader2 className="w-4 h-4 text-[#D4AF37] animate-spin absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && search) {
                  e.stopPropagation();
                  setSearch('');
                }
              }}
              placeholder="Buscar por modelo, cor, GB ou IMEI... (/)"
              className="w-full h-11 pl-10 pr-20 rounded-xl bg-[#111114] border border-white/[0.08] text-white placeholder:text-zinc-500 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]/70 focus:ring-2 focus:ring-[#D4AF37]/15 transition-all"
            />
            {isSearchPending && (
              <span className="hidden sm:inline text-[11px] text-[#EED06B] absolute right-11 top-1/2 -translate-y-1/2 pointer-events-none">
                Buscando...
              </span>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center text-zinc-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((prev) => !prev)}
              aria-expanded={showAdvancedFilters}
              className={`flex-1 sm:flex-initial h-11 px-3.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                showAdvancedFilters || advancedFilterCount > 0
                  ? 'bg-[#D4AF37]/[0.12] border-[#D4AF37]/45 text-[#F0D372]'
                  : 'bg-[#111114] border-white/[0.08] text-zinc-200 hover:border-white/[0.18]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" />
              <span>Filtros</span>
              {advancedFilterCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-md bg-[#D4AF37] text-black text-[11px] font-mono-tabular font-bold inline-flex items-center justify-center">
                  {advancedFilterCount}
                </span>
              )}
            </button>

            <select
              aria-label="Ordenar aparelhos"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as InventorySort)}
              className="flex-1 sm:flex-initial sm:w-44 h-11 px-3.5 rounded-xl bg-[#111114] border border-white/[0.08] text-base sm:text-sm text-zinc-100 focus:outline-none focus:border-[#D4AF37]/70 focus:ring-2 focus:ring-[#D4AF37]/15 shrink-0 transition-all"
            >
              <option value="recentes">Mais recentes</option>
              <option value="menor_preco">Menor preço</option>
              <option value="maior_preco">Maior preço</option>
              <option value="modelo">Modelo (A-Z)</option>
            </select>
          </div>
        </div>

        {showAdvancedFilters && (
          <div className="rounded-2xl bg-[#111114] border border-white/[0.09] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.06]">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">Filtros avançados</h2>
                <p className="text-[11px] text-zinc-400">
                  Combine preço, memória, bateria e estoque para achar rápido (tecla F).
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={restoreDefaultFilters}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Padrão</span>
                </button>
                {hasAnyActiveFilter && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="h-8 px-2.5 rounded-lg bg-red-500/[0.1] hover:bg-red-500/[0.18] text-red-200 text-xs font-medium transition-all"
                  >
                    Limpar tudo
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Faixa de preço */}
              <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                <span className="block text-xs font-medium text-zinc-300">Faixa de preço (R$)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={minPriceFilter}
                    onChange={(e) => setMinPriceFilter(e.target.value)}
                    placeholder="Mínimo"
                    aria-label="Preço mínimo"
                    className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-white placeholder:text-zinc-500 text-xs font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                  />
                  <span className="text-zinc-500 text-xs">–</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={maxPriceFilter}
                    onChange={(e) => setMaxPriceFilter(e.target.value)}
                    placeholder="Máximo"
                    aria-label="Preço máximo"
                    className="w-full h-10 px-3 rounded-xl bg-[#09090B] border border-white/[0.09] text-white placeholder:text-zinc-500 text-xs font-mono-tabular focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                {hasInvalidPriceRange && (
                  <p className="text-[11px] text-red-300">
                    O valor mínimo é maior que o máximo.
                  </p>
                )}
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {[
                    { label: 'Até 2,5k', min: '', max: '2500' },
                    { label: '2,5k–5k', min: '2500', max: '5000' },
                    { label: '5k+', min: '5000', max: '' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setMinPriceFilter(preset.min);
                        setMaxPriceFilter(preset.max);
                      }}
                      className="h-7 px-2 rounded-md bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-mono-tabular text-zinc-300 hover:text-white transition-colors"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Capacidade */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">Memória interna</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStorageFilter('todos')}
                    className={`h-8 px-2.5 rounded-lg text-xs font-medium ring-1 ring-inset transition-all ${
                      storageFilter === 'todos'
                        ? 'bg-[#D4AF37]/[0.16] text-[#F0D372] ring-[#D4AF37]/40'
                        : 'bg-[#09090B] text-zinc-400 ring-white/[0.08] hover:text-white'
                    }`}
                  >
                    Todas
                  </button>
                  {SCHEMA_LIMITS.STORAGE_OPTIONS.map((gb) => (
                    <button
                      key={gb}
                      type="button"
                      onClick={() => setStorageFilter((prev) => (prev === gb ? 'todos' : gb))}
                      className={`h-8 px-2.5 rounded-lg text-xs font-mono-tabular font-medium ring-1 ring-inset transition-all ${
                        storageFilter === gb
                          ? 'bg-[#D4AF37]/[0.16] text-[#F0D372] ring-[#D4AF37]/40'
                          : 'bg-[#09090B] text-zinc-400 ring-white/[0.08] hover:text-white'
                      }`}
                    >
                      {formatStorage(gb)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Bateria mínima */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">Bateria mínima</span>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 80, 85, 90, 95].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setMinBatteryFilter(pct)}
                      className={`h-8 px-2.5 rounded-lg text-xs font-mono-tabular font-medium ring-1 ring-inset transition-all ${
                        minBatteryFilter === pct
                          ? 'bg-[#D4AF37]/[0.16] text-[#F0D372] ring-[#D4AF37]/40'
                          : 'bg-[#09090B] text-zinc-400 ring-white/[0.08] hover:text-white'
                      }`}
                    >
                      {pct === 0 ? 'Qualquer' : `${pct}%+`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Extras */}
              <div className="space-y-2">
                <span className="block text-xs font-medium text-zinc-300">Critérios rápidos</span>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-pressed={onlyWithImei}
                    onClick={() => setOnlyWithImei((v) => !v)}
                    className={`h-9 px-3 rounded-xl text-xs font-medium ring-1 ring-inset flex items-center justify-between transition-all ${
                      onlyWithImei
                        ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] ring-[#D4AF37]/40'
                        : 'bg-[#09090B] text-zinc-300 ring-white/[0.08] hover:text-white'
                    }`}
                  >
                    <span>Somente com IMEI</span>
                    {onlyWithImei && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-pressed={onlyLowStock}
                    onClick={() => setOnlyLowStock((v) => !v)}
                    className={`h-9 px-3 rounded-xl text-xs font-medium ring-1 ring-inset flex items-center justify-between transition-all ${
                      onlyLowStock
                        ? 'bg-amber-500/[0.14] text-amber-200 ring-amber-500/40'
                        : 'bg-[#09090B] text-zinc-300 ring-white/[0.08] hover:text-white'
                    }`}
                  >
                    <span>Somente estoque baixo</span>
                    {onlyLowStock && <Check className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center lg:justify-between">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#111114] border border-white/[0.07] rounded-xl lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('disponivel')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap truncate ${
                statusFilter === 'disponivel'
                  ? 'bg-white/[0.11] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Disponíveis ({summary.totalAvailable})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('reservado')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap truncate ${
                statusFilter === 'reservado'
                  ? 'bg-white/[0.11] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Reservados ({summary.reservedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('vendido')}
              className={`h-9 px-2.5 sm:px-3.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap truncate ${
                statusFilter === 'vendido'
                  ? 'bg-white/[0.11] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Baixas ({summary.soldCount})
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
            {(['todos', 'iphone', 'android'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setBrandFilter(cat);
                }}
                className={`h-9 px-3 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ring-1 ring-inset ${
                  brandFilter === cat
                    ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] ring-[#D4AF37]/35 font-semibold'
                    : 'bg-[#111114] text-zinc-400 ring-white/[0.07] hover:text-white hover:ring-white/[0.16]'
                }`}
              >
                {cat === 'todos'
                  ? 'Todas marcas'
                  : cat === 'iphone'
                    ? `iPhones (${summary.iphoneCount})`
                    : `Androids (${summary.androidCount})`}
              </button>
            ))}

            <span className="inline-block w-px h-4 bg-white/[0.08] mx-0.5 shrink-0" aria-hidden="true" />

            {(['lacrado', 'seminovo'] as const).map((cond) => {
              const active = conditionFilter === cond;
              return (
                <button
                  key={cond}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setConditionFilter((prev) => (prev === cond ? 'todos' : cond))}
                  className={`h-9 px-3 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap shrink-0 ring-1 ring-inset ${
                    active
                      ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] ring-[#D4AF37]/35 font-semibold'
                      : 'bg-[#111114] text-zinc-400 ring-white/[0.07] hover:text-white hover:ring-white/[0.16]'
                  }`}
                >
                  {cond === 'lacrado' ? 'Lacrados' : 'Seminovos'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Filter Summary */}
      {!loading && hasAnyActiveFilter && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
          <span>
            Mostrando <strong className="text-white font-mono-tabular">{filteredDevices.length}</strong>{' '}
            {filteredDevices.length === 1 ? 'resultado' : 'resultados'} com os filtros atuais
          </span>
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[#EED06B] hover:text-[#F5DC87] font-medium underline underline-offset-4 transition-colors"
          >
            Limpar filtros
          </button>
        </div>
      )}

      {/* Loading Skeleton + Espera com prazo */}
      {loading ? (
        <div className="space-y-4">
          <BoundedWaitBanner
            isSlow={boundedWait.isSlow}
            isTimedOut={boundedWait.isTimedOut}
            elapsedSec={boundedWait.elapsedSec}
            onRetry={
              onRetryLoad
                ? () => {
                    boundedWait.resetWait();
                    onRetryLoad();
                  }
                : undefined
            }
          />
          <InventorySkeleton count={6} />
        </div>
      ) : filteredDevices.length === 0 ? (
        <EmptyStateCard
          icon={Smartphone}
          title={
            visibleDevices.length === 0
              ? 'Seu estoque ainda está vazio'
              : 'Nenhum aparelho combina com a busca'
          }
          description={
            visibleDevices.length === 0
              ? isAdmin
                ? 'Cadastre o primeiro aparelho lacrado ou seminovo para liberar vendas, reservas, etiquetas e simulações.'
                : 'Assim que um administrador cadastrar aparelhos no estoque, eles aparecerão aqui.'
              : 'Tente remover algum filtro avançado, trocar a aba de status ou buscar por outro termo.'
          }
          secondaryAction={
            visibleDevices.length > 0 && hasAnyActiveFilter
              ? { label: 'Limpar filtros', onClick: clearAllFilters }
              : undefined
          }
          primaryAction={
            isAdmin && visibleDevices.length === 0
              ? { label: 'Cadastrar Primeiro Aparelho', onClick: onAddDevice }
              : hasAnyActiveFilter
                ? { label: 'Restaurar padrão', onClick: restoreDefaultFilters }
                : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredDevices.map((device) => {
            const isAvailable = device.status === 'disponivel';
            const isReserved = device.status === 'reservado';
            const isConfirmingDelete = confirmDeleteId === device.id;
            const isCopied = copiedId === device.id;
            const totalStock = getDeviceTotalStock(device);
            const activeColors = getAvailableColorVariants(device);
            const hasMultipleColorOptions =
              (isAvailable || isReserved) &&
              device.condition === 'lacrado' &&
              (activeColors.length > 1 || totalStock > 1);
            const fallbackColor =
              (isReserved && device.reservation?.reservedColor) ||
              activeColors[0]?.color ||
              formatTitleName(device.color);
            const selectedPreviewColor =
              hasMultipleColorOptions &&
              previewColors[device.id] &&
              activeColors.some((v) => v.color === previewColors[device.id])
                ? previewColors[device.id]
                : fallbackColor;
            const singleColorHex = getAppleColorHex(selectedPreviewColor, device.model);
            const parcel12 = calculateInstallment(
              device.price,
              12,
              settings.installmentRates || DEFAULT_INSTALLMENT_RATES,
              settings.passCardFeeToCustomer,
              settings.cardFeeCalculationMode || 'infinitepay_repasse'
            );
            const canFinalizeReserved =
              isReserved &&
              (isAdmin || device.reservation?.reservedBy === profile?.uid);
            return (
              <article
                key={device.id}
                className="min-w-0 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 border transition-colors bg-[#111114] border-white/[0.07] hover:border-white/[0.12]"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <DeviceThumbnail
                    model={device.model}
                    color={selectedPreviewColor}
                    size="md"
                    className="mt-0.5"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <h2 className="font-display font-semibold text-base text-white leading-snug break-words">
                          {formatDeviceModelName(device.model)}
                        </h2>
                        {!isAppleModel(device.model) && (
                          <span className="text-[11px] font-medium text-emerald-400">
                            Android
                          </span>
                        )}
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono-tabular font-bold text-base text-[#D4AF37] whitespace-nowrap block leading-snug">
                          {formatBRL(device.price)}
                        </span>
                        {(isAvailable || isReserved) &&
                          preferences?.showInstallmentPreview !== false && (
                            <span className="text-[11px] text-zinc-400 font-mono-tabular block whitespace-nowrap">
                              12x {formatBRL(parcel12.installmentValue)}
                            </span>
                          )}
                        {isAvailable && (
                          <span className="text-[11px] font-medium text-emerald-400 font-mono-tabular block">
                            {totalStock > 1 ? `${totalStock} un. disponíveis` : 'Disponível'}
                          </span>
                        )}
                        {isReserved && (
                          <span className="text-[11px] font-semibold text-amber-300 block">
                            Reservado
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Unboxed Metadata with typographic separators */}
                    <p className="text-xs text-zinc-300 font-mono-tabular leading-relaxed">
                      {formatStorage(device.storageGb)}
                      {!hasMultipleColorOptions && (
                        <>
                          <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span className="font-sans inline-flex items-center gap-1.5 align-baseline">
                            {singleColorHex && (
                              <span
                                className="w-2.5 h-2.5 rounded-full border border-white/25 inline-block shrink-0 translate-y-[1px]"
                                style={{ backgroundColor: singleColorHex }}
                                aria-hidden="true"
                              />
                            )}
                            <span>{selectedPreviewColor}</span>
                          </span>
                        </>
                      )}
                      {device.condition === 'seminovo' && (
                        <>
                          <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={
                              device.batteryHealth < settings.lowBatteryWarningThreshold
                                ? 'text-amber-400 font-semibold'
                                : ''
                            }
                          >
                            Bat. {device.batteryHealth}%
                          </span>
                        </>
                      )}
                      <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          device.condition === 'lacrado'
                            ? 'text-[#D4AF37] font-sans font-medium'
                            : 'text-white font-sans font-medium'
                        }
                      >
                        {device.condition === 'lacrado' ? 'Lacrado' : 'Seminovo'}
                      </span>
                    </p>

                    {device.imei && preferences?.showImeiOnCards !== false && (
                      <p className="text-[11px] text-zinc-400 font-mono-tabular truncate">
                        IMEI {device.imei}
                      </p>
                    )}

                    {hasMultipleColorOptions && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {activeColors.map((v) => {
                          const isPreviewed = selectedPreviewColor === v.color;
                          const swatchHex = getAppleColorHex(v.color, device.model);
                          const isLow = v.quantity <= (settings.lowStockThreshold ?? 1);
                          return (
                            <button
                              key={v.color}
                              type="button"
                              aria-pressed={isPreviewed}
                              onClick={() =>
                                setPreviewColors((prev) => ({ ...prev, [device.id]: v.color }))
                              }
                              className={`min-h-[32px] px-2 py-1 rounded-lg text-xs border transition-colors inline-flex items-center gap-1.5 ${
                                isPreviewed
                                  ? 'bg-[#1A1A20] border-[#D4AF37] text-white font-medium'
                                  : isLow
                                    ? 'bg-[#09090B] border-amber-500/40 text-amber-200 hover:border-amber-400'
                                    : 'bg-[#09090B] border-[#26262E] text-zinc-300 hover:border-zinc-500'
                              }`}
                            >
                              {swatchHex && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                                  style={{ backgroundColor: swatchHex }}
                                  aria-hidden="true"
                                />
                              )}
                              <span>{v.color}</span>
                              <span
                                className={`font-mono-tabular ${
                                  isLow ? 'text-amber-300' : 'text-zinc-400'
                                }`}
                              >
                                ({v.quantity})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {isReserved && device.reservation && (
                      <p className="text-xs text-amber-200/90 leading-snug">
                        Cliente: <strong className="text-white">{device.reservation.customerName}</strong>
                        {device.reservation.depositAmount
                          ? ` · Sinal ${formatBRL(device.reservation.depositAmount)}`
                          : ''}
                        {' · '}
                        <span className="text-zinc-400">por {device.reservation.reservedByName}</span>
                      </p>
                    )}

                    {device.notes && (
                      <p className="text-xs text-zinc-400 line-clamp-2">{device.notes}</p>
                    )}
                  </div>
                </div>

                {/* Footer / Actions */}
                <div className="pt-3.5 border-t border-white/[0.06] flex items-center justify-between gap-2">
                  {isAvailable ? (
                    isAdmin && isConfirmingDelete ? (
                      <div className="w-full flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-red-300 font-medium whitespace-nowrap">
                          Excluir item?
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-10 px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] ring-1 ring-inset ring-white/[0.08] text-xs font-medium text-zinc-200 whitespace-nowrap transition-colors"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === device.id}
                            onClick={() => handleConfirmDelete(device)}
                            className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white whitespace-nowrap transition-colors"
                          >
                            {deletingId === device.id ? 'Excluindo...' : 'Excluir'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full space-y-2.5">
                        <div className="w-full flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSellDevice(device)}
                            className="flex-1 min-w-0 h-10 px-2.5 sm:px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-all duration-150 whitespace-nowrap active:scale-[0.98]"
                          >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">Dar Baixa</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => onEditDevice(device)}
                              aria-label={`Editar ${device.model}`}
                              title="Editar aparelho"
                              className="w-9 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.07] text-zinc-200 hover:text-white transition-all duration-150 active:scale-95 shrink-0"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSimulateDevice(device)}
                            aria-label={`Simular parcelas de ${device.model}`}
                            title="Simular parcelas (até 12x)"
                            className="w-9 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.07] text-zinc-200 hover:text-white transition-all duration-150 active:scale-95 shrink-0"
                          >
                            <Calculator className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                          </button>

                          {(isAdmin || settings.allowSellerReserve !== false) && (
                            <button
                              type="button"
                              onClick={() => onReserveDevice(device)}
                              aria-label={`Reservar ${device.model}`}
                              title="Reservar aparelho"
                              className="w-9 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.07] text-zinc-200 hover:text-white transition-all duration-150 active:scale-95 shrink-0"
                            >
                              <Bookmark className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyQuote(device)}
                            aria-label={`Copiar ficha de ${device.model}`}
                            title="Copiar ficha para WhatsApp"
                            className="w-9 h-10 flex items-center justify-center rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.07] text-zinc-300 hover:text-white transition-all duration-150 active:scale-95 shrink-0"
                          >
                            {isCopied ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Share2 className="w-3.5 h-3.5" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedActionsId((prev) =>
                                prev === device.id ? null : device.id
                              )
                            }
                            aria-expanded={expandedActionsId === device.id}
                            aria-label={`Mais ações para ${device.model}`}
                            title="Mais ações"
                            className={`w-9 h-10 flex items-center justify-center rounded-xl ring-1 ring-inset transition-all duration-150 active:scale-95 shrink-0 ${
                              expandedActionsId === device.id
                                ? 'bg-[#D4AF37]/[0.14] ring-[#D4AF37]/30 text-[#EED06B]'
                                : 'bg-white/[0.04] hover:bg-white/[0.08] ring-white/[0.07] text-zinc-300 hover:text-white'
                            }`}
                          >
                            {expandedActionsId === device.id ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <MoreHorizontal className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {expandedActionsId === device.id && (
                          <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-white/[0.06]">
                            {onExportQuoteImage && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedActionsId(null);
                                  onExportQuoteImage({
                                    mode: 'single',
                                    single: {
                                      model: formatDeviceModelName(device.model),
                                      storageGb: device.storageGb,
                                      condition: device.condition,
                                      batteryHealth:
                                        device.condition === 'seminovo'
                                          ? device.batteryHealth
                                          : undefined,
                                      color: selectedPreviewColor,
                                      price: device.price,
                                      withTradeIn: false,
                                      tradeInModel: '',
                                      tradeInStorageGb: 128,
                                      tradeInValue: 0,
                                      downPayment: 0,
                                      cardBrand: 'visa',
                                      applyCardFee: settings.passCardFeeToCustomer,
                                      installmentCounts: [12, 10, 6],
                                    },
                                  });
                                }}
                                className="h-9 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] ring-1 ring-inset ring-white/[0.06] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                              >
                                <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                <span>Imagem</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setExpandedActionsId(null);
                                onPrintLabel(device);
                              }}
                              className="h-9 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] ring-1 ring-inset ring-white/[0.06] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                              <span>Etiqueta</span>
                            </button>

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedActionsId(null);
                                    onDuplicateDevice(device);
                                  }}
                                  className="h-9 px-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.07] ring-1 ring-inset ring-white/[0.06] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                                >
                                  <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                                  <span>Duplicar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedActionsId(null);
                                    setConfirmDeleteId(device.id);
                                  }}
                                  className="h-9 px-2.5 rounded-lg bg-red-500/[0.06] hover:bg-red-500/[0.14] ring-1 ring-inset ring-red-500/20 text-red-300 hover:text-red-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Excluir</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  ) : isReserved ? (
                    <div className="w-full flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onReserveDevice(device)}
                        className="flex-1 sm:flex-initial h-10 px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.08] text-[#EED06B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        <BookmarkCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Ver Reserva</span>
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onEditDevice(device)}
                          aria-label={`Editar ${device.model}`}
                          title="Editar dados do aparelho"
                          className="h-10 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.08] text-zinc-200 hover:text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" />
                          <span className="hidden sm:inline">Editar</span>
                        </button>
                      )}

                      {canFinalizeReserved && (
                        <button
                          type="button"
                          onClick={() => onSellDevice(device)}
                          className="flex-1 sm:flex-initial h-10 px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.98]"
                        >
                          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          <span>Dar Baixa</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="w-full flex items-center justify-between gap-2 text-xs text-zinc-400">
                      <span className="truncate">
                        Baixa por{' '}
                        <strong className="text-zinc-200 font-medium">
                          {device.soldByName ? formatTitleName(device.soldByName) : 'Equipe'}
                        </strong>
                      </span>
                      <span className="font-mono-tabular whitespace-nowrap shrink-0">
                        {formatShortDate(device.soldAt)}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl bg-[#121216] border border-[#26262E] px-4 py-3">
          <p className="text-xs text-zinc-400">
            Exibindo os <strong className="text-white">{devices.length}</strong> aparelhos mais recentes. Carregue mais para ver registros antigos.
          </p>
          <button
            type="button"
            onClick={onLoadMore}
            className="min-h-[40px] px-4 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-[#D4AF37] text-xs font-semibold whitespace-nowrap transition-colors"
          >
            Carregar mais aparelhos
          </button>
        </div>
      )}

      <WhatsAppListSheet
        open={showWhatsAppList}
        devices={devices}
        settings={settings}
        onClose={() => setShowWhatsAppList(false)}
        onExportImage={onExportQuoteImage}
        onNotify={onNotify}
      />
    </div>
  );
}
