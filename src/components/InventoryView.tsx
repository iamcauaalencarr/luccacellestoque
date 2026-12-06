import React, { useMemo, useState } from 'react';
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
  ListChecks,
  Minus,
  MoreHorizontal,
  Pencil,
  Plus,
  Printer,
  Search,
  Share2,
  ShoppingBag,
  Smartphone,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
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
import { deleteDevice } from '../services/storeService';
import { useAuth } from '../contexts/AuthContext';
import { DeviceThumbnail } from './DeviceThumbnail';
import { getAppleColorHex } from '../utils/appleImages';
import { WhatsAppListSheet } from './WhatsAppListSheet';
import { buildLabelEntryKey } from './BatchLabelSheet';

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
  onPrintLabel: (device: DeviceItem) => void;
  onOpenBatchLabels: (initialQuantities: Record<string, number>) => void;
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
  onPrintLabel,
  onOpenBatchLabels,
  onNotify,
}: InventoryViewProps) {
  const { profile } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<InventorySort>(
    preferences?.defaultInventorySort || 'recentes'
  );
  const [conditionFilter, setConditionFilter] = useState<'todos' | DeviceCondition>(
    preferences?.defaultConditionFilter || 'todos'
  );
  const [brandFilter, setBrandFilter] = useState<'todos' | 'iphone' | 'android'>('todos');
  const [statusFilter, setStatusFilter] = useState<DeviceStatus>('disponivel');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedActionsId, setExpandedActionsId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedRestock, setCopiedRestock] = useState(false);
  const [showRestockList, setShowRestockList] = useState(false);
  const [previewColors, setPreviewColors] = useState<Record<string, string>>({});
  const [showWhatsAppList, setShowWhatsAppList] = useState(false);
  const [labelSelectMode, setLabelSelectMode] = useState(false);
  const [selectedLabelMap, setSelectedLabelMap] = useState<Record<string, number>>({});

  const totalSelectedLabels = useMemo(
    () => Object.values(selectedLabelMap).reduce((sum, n) => sum + (n > 0 ? n : 0), 0),
    [selectedLabelMap]
  );

  const setSelectedLabelQty = (key: string, nextQty: number) => {
    const clamped = Math.max(0, Math.min(200, Math.round(nextQty)));
    setSelectedLabelMap((prev) => {
      if (clamped === 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: clamped };
    });
  };

  const handleSelectVisibleOneEach = () => {
    const next: Record<string, number> = { ...selectedLabelMap };
    for (const d of filteredDevices) {
      if (d.status === 'vendido') continue;
      const activeColors = getAvailableColorVariants(d);
      const color =
        (d.status === 'reservado' && d.reservation?.reservedColor) ||
        previewColors[d.id] ||
        activeColors[0]?.color ||
        formatTitleName(d.color);
      const key = buildLabelEntryKey(d.id, color);
      if (!next[key]) next[key] = 1;
    }
    setSelectedLabelMap(next);
  };

  const handleSelectVisibleMatchStock = () => {
    const next: Record<string, number> = { ...selectedLabelMap };
    for (const d of filteredDevices) {
      if (d.status === 'vendido') continue;
      if (d.condition === 'lacrado') {
        const variants = getAvailableColorVariants(d);
        if (variants.length > 0) {
          for (const v of variants) {
            next[buildLabelEntryKey(d.id, v.color)] = Math.max(1, v.quantity);
          }
          continue;
        }
      }
      const color =
        (d.status === 'reservado' && d.reservation?.reservedColor) ||
        formatTitleName(d.color);
      next[buildLabelEntryKey(d.id, color)] = 1;
    }
    setSelectedLabelMap(next);
  };

  const summary = useMemo(() => {
    const available = devices.filter((d) => d.status === 'disponivel');
    const reserved = devices.filter((d) => d.status === 'reservado');
    const sold = devices.filter((d) => d.status === 'vendido');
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
      reservedCount: reserved.length,
      lacradosCount: lacradosUnits,
      lacradosValue: lacrados.reduce((acc, d) => acc + d.price * getDeviceTotalStock(d), 0),
      seminovosCount: seminovosUnits,
      seminovosValue: seminovos.reduce((acc, d) => acc + d.price, 0),
      soldCount: sold.length,
      iphoneCount: iphoneUnits,
      androidCount: androidUnits,
    };
  }, [devices]);

  const lowStockAlerts = useMemo<LowStockEntry[]>(() => {
    const threshold = settings.lowStockThreshold ?? 1;
    const alerts: LowStockEntry[] = [];
    for (const d of devices) {
      if (d.status !== 'disponivel' || d.condition !== 'lacrado') continue;
      if (d.colorVariants && d.colorVariants.length > 0) {
        const variants = getDeviceColorVariants(d);
        for (const v of variants) {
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
  }, [devices, settings.lowStockThreshold]);

  const filteredDevices = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = devices.filter((d) => {
      if (d.status !== statusFilter) return false;
      if (conditionFilter !== 'todos' && d.condition !== conditionFilter) return false;
      if (brandFilter === 'iphone' && !isAppleModel(d.model)) return false;
      if (brandFilter === 'android' && isAppleModel(d.model)) return false;
      if (!q) return true;
      return (
        d.model.toLowerCase().includes(q) ||
        d.color.toLowerCase().includes(q) ||
        Boolean(d.colorVariants?.some((v) => v.color.toLowerCase().includes(q))) ||
        String(d.storageGb).includes(q) ||
        (d.imei && d.imei.toLowerCase().includes(q)) ||
        (d.reservation?.customerName && d.reservation.customerName.toLowerCase().includes(q)) ||
        (d.notes && d.notes.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'menor_preco') {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortBy === 'maior_preco') {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sortBy === 'modelo') {
      return [...list].sort((a, b) => a.model.localeCompare(b.model, 'pt-BR'));
    }
    return list;
  }, [devices, search, conditionFilter, brandFilter, statusFilter, sortBy]);

  const handleConfirmDelete = async (device: DeviceItem) => {
    if (!profile) return;
    setDeletingId(device.id);
    try {
      await deleteDevice(device, {
        uid: profile.uid,
        displayName: profile.displayName,
        role: profile.role,
      });
      onNotify('success', `${formatDeviceModelName(device.model)} removido do estoque.`);
      setConfirmDeleteId(null);
    } catch {
      onNotify('error', 'Não foi possível excluir o aparelho.');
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
      settings.cardFeeCalculationMode || 'simple_markup'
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

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
            Estoque de Aparelhos
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            {summary.totalAvailable} disponíveis
            {summary.reservedCount > 0 ? ` · ${summary.reservedCount} reservados` : ''} ·{' '}
            {summary.soldCount} {summary.soldCount === 1 ? 'baixa' : 'baixas'}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
          {(summary.totalAvailable > 0 || summary.reservedCount > 0) && (
            <button
              type="button"
              onClick={() => {
                setExpandedActionsId(null);
                setConfirmDeleteId(null);
                setLabelSelectMode((v) => !v);
              }}
              aria-pressed={labelSelectMode}
              className={`min-h-[44px] px-3.5 py-2.5 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 border ${
                labelSelectMode
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37]'
                  : 'bg-[#1A1A20] hover:bg-[#24242C] border-[#26262E] text-white'
              } ${summary.totalAvailable === 0 && !isAdmin ? 'col-span-2 sm:w-auto' : ''}`}
            >
              <Tag className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>{labelSelectMode ? 'Sair Etiquetas' : 'Etiquetas L42'}</span>
            </button>
          )}

          {summary.totalAvailable > 0 && (
            <button
              type="button"
              onClick={() => setShowWhatsAppList(true)}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <ListChecks className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span>Lista WhatsApp</span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={onAddDevice}
              className="col-span-2 sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 active:scale-[0.98]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Novo Aparelho</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Comparison Strip: Lacrados vs Seminovos (clicável para filtrar) */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={() =>
            setConditionFilter((prev) => (prev === 'lacrado' ? 'todos' : 'lacrado'))
          }
          aria-pressed={conditionFilter === 'lacrado'}
          className={`text-left bg-[#121216] border rounded-2xl p-3.5 sm:p-4 space-y-1 min-w-0 transition-colors active:scale-[0.99] ${
            conditionFilter === 'lacrado'
              ? 'border-[#D4AF37] bg-[#17150F]'
              : 'border-[#26262E] hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-[#D4AF37]">Lacrados</span>
            <span className="font-mono-tabular text-[11px] sm:text-xs text-zinc-400 whitespace-nowrap">
              {summary.lacradosCount} un.
            </span>
          </div>
          <p className="font-mono-tabular text-base sm:text-xl font-bold text-white whitespace-nowrap">
            {formatBRL(summary.lacradosValue)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setConditionFilter((prev) => (prev === 'seminovo' ? 'todos' : 'seminovo'));
            if (brandFilter === 'android') setBrandFilter('todos');
          }}
          aria-pressed={conditionFilter === 'seminovo'}
          className={`text-left bg-[#121216] border rounded-2xl p-3.5 sm:p-4 space-y-1 min-w-0 transition-colors active:scale-[0.99] ${
            conditionFilter === 'seminovo'
              ? 'border-[#D4AF37] bg-[#17150F]'
              : 'border-[#26262E] hover:border-zinc-700'
          }`}
        >
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-xs font-semibold text-white">Seminovos</span>
            <span className="font-mono-tabular text-[11px] sm:text-xs text-zinc-400 whitespace-nowrap">
              {summary.seminovosCount} un.
            </span>
          </div>
          <p className="font-mono-tabular text-base sm:text-xl font-bold text-white whitespace-nowrap">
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
                      <button
                        type="button"
                        onClick={() => onEditDevice(item.device)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-[11px]"
                      >
                        Repor
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search, Sort & Segmented Filters */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por modelo, cor, GB ou IMEI..."
              className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#121216] border border-[#26262E] text-white placeholder:text-zinc-500 text-base sm:text-sm focus:outline-none focus:border-[#D4AF37]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Limpar busca"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Ordenar aparelhos"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as InventorySort)}
            className="w-full sm:w-44 min-h-[46px] px-3 rounded-xl bg-[#121216] border border-[#26262E] text-base sm:text-sm text-white focus:outline-none focus:border-[#D4AF37] shrink-0"
          >
            <option value="recentes">Mais recentes</option>
            <option value="menor_preco">Menor preço</option>
            <option value="maior_preco">Maior preço</option>
            <option value="modelo">Modelo (A-Z)</option>
          </select>
        </div>

        <div className="flex flex-col lg:flex-row gap-2 lg:items-center lg:justify-between">
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#121216] border border-[#26262E] rounded-xl lg:w-auto shrink-0">
            <button
              type="button"
              onClick={() => setStatusFilter('disponivel')}
              className={`min-h-[40px] px-2 sm:px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                statusFilter === 'disponivel'
                  ? 'bg-[#D4AF37] text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Disponíveis ({summary.totalAvailable})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('reservado')}
              className={`min-h-[40px] px-2 sm:px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                statusFilter === 'reservado'
                  ? 'bg-[#D4AF37] text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Reservados ({summary.reservedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('vendido')}
              className={`min-h-[40px] px-2 sm:px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                statusFilter === 'vendido'
                  ? 'bg-[#D4AF37] text-black'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Baixas ({summary.soldCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['todos', 'iphone', 'android'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setBrandFilter(cat);
                  if (cat === 'android' && conditionFilter === 'seminovo') {
                    setConditionFilter('todos');
                  }
                }}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                  brandFilter === cat
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                }`}
              >
                {cat === 'todos'
                  ? 'Todas marcas'
                  : cat === 'iphone'
                    ? `iPhones (${summary.iphoneCount})`
                    : `Androids (${summary.androidCount})`}
              </button>
            ))}

            <span className="hidden sm:inline-block w-px h-5 bg-[#26262E] mx-0.5" aria-hidden="true" />

            {(['lacrado', 'seminovo'] as const).map((cond) => {
              const active = conditionFilter === cond;
              if (brandFilter === 'android' && cond === 'seminovo') return null;
              return (
                <button
                  key={cond}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setConditionFilter((prev) => (prev === cond ? 'todos' : cond))}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                      : 'bg-[#121216] text-zinc-300 border-[#26262E] hover:border-zinc-500'
                  }`}
                >
                  {cond === 'lacrado' ? 'Lacrados' : 'Seminovos'}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Label Batch Selection Toolbar */}
      {labelSelectMode && (
        <div className="bg-[#17150F] border border-[#D4AF37]/45 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-[#D4AF37]">
              Modo Seleção de Etiquetas · Elgin L42 Pro Full (3 colunas)
            </p>
            <p className="text-[11px] text-zinc-300">
              Selecione os aparelhos e ajuste a quantidade de etiquetas para imprimir em lote.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleSelectVisibleOneEach}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-xs font-medium text-white transition-colors"
            >
              1 por visível
            </button>
            <button
              type="button"
              onClick={handleSelectVisibleMatchStock}
              className="min-h-[36px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] border border-[#26262E] text-xs font-medium text-[#D4AF37] transition-colors"
            >
              Igual ao estoque
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedLabelMap({});
                setLabelSelectMode(false);
              }}
              className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-zinc-400 hover:text-white transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 bg-[#121216] border border-[#26262E] rounded-2xl p-4 animate-pulse"
            />
          ))}
        </div>
      ) : filteredDevices.length === 0 ? (
        <div className="bg-[#121216] border border-[#26262E] rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-[#1A1A20] text-[#D4AF37] flex items-center justify-center mx-auto">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="font-display font-semibold text-white text-base">
              Nenhum aparelho encontrado
            </p>
            <p className="text-xs sm:text-sm text-zinc-400 max-w-sm mx-auto">
              {devices.length === 0
                ? 'O estoque ainda está vazio. Cadastre o primeiro aparelho lacrado ou seminovo.'
                : 'Ajuste os filtros ou a busca para visualizar outros aparelhos.'}
            </p>
          </div>
          {isAdmin && devices.length === 0 && (
            <button
              type="button"
              onClick={onAddDevice}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm inline-flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Cadastrar Primeiro Aparelho
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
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
              settings.cardFeeCalculationMode || 'simple_markup'
            );
            const canFinalizeReserved =
              isReserved &&
              (isAdmin || device.reservation?.reservedBy === profile?.uid);
            const activeLabelKey = buildLabelEntryKey(device.id, selectedPreviewColor);
            const selectedQtyForPreview = selectedLabelMap[activeLabelKey] || 0;
            const totalSelectedOnDevice = Object.entries(selectedLabelMap).reduce(
              (acc, [k, qty]) => (k.startsWith(`${device.id}::`) && qty > 0 ? acc + qty : acc),
              0
            );

            return (
              <article
                key={device.id}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-4 border transition-colors ${
                  labelSelectMode && totalSelectedOnDevice > 0
                    ? 'bg-[#16140F] border-[#D4AF37]'
                    : 'bg-[#121216] border-[#26262E]'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <DeviceThumbnail
                    model={device.model}
                    color={selectedPreviewColor}
                    size="md"
                    className="mt-0.5"
                  />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="font-display font-semibold text-base text-white leading-snug break-words">
                            {formatDeviceModelName(device.model)}
                          </h2>
                          {!isAppleModel(device.model) && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-[10px] font-semibold uppercase tracking-wide">
                              Android
                            </span>
                          )}
                        </div>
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
                      <span className="text-zinc-600 mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className={
                          device.condition === 'seminovo' &&
                          device.batteryHealth < settings.lowBatteryWarningThreshold
                            ? 'text-amber-400 font-semibold'
                            : ''
                        }
                      >
                        Bat. {device.batteryHealth}%
                      </span>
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
                          const queuedQty = labelSelectMode
                            ? selectedLabelMap[buildLabelEntryKey(device.id, v.color)] || 0
                            : 0;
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
                                  : queuedQty > 0
                                    ? 'bg-[#17150F] border-[#D4AF37]/60 text-[#D4AF37]'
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
                              {queuedQty > 0 && (
                                <span className="px-1 py-0.2 rounded bg-[#D4AF37] text-black font-mono-tabular text-[10px] font-bold leading-tight">
                                  {queuedQty}×
                                </span>
                              )}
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
                <div className="pt-3 border-t border-[#202028] flex items-center justify-between gap-2">
                  {labelSelectMode && (isAvailable || isReserved) ? (
                    <div className="w-full flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedLabelQty(
                            activeLabelKey,
                            selectedQtyForPreview > 0 ? 0 : 1
                          )
                        }
                        className={`flex-1 min-h-[44px] px-3 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition-colors ${
                          selectedQtyForPreview > 0
                            ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#D4AF37]'
                            : 'bg-[#1A1A20] hover:bg-[#24242C] border-[#26262E] text-white'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            selectedQtyForPreview > 0
                              ? 'bg-[#D4AF37] border-[#D4AF37] text-black'
                              : 'border-zinc-500'
                          }`}
                        >
                          {selectedQtyForPreview > 0 && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                        <span className="truncate">
                          {selectedQtyForPreview > 0
                            ? `${selectedPreviewColor}: ${selectedQtyForPreview}×`
                            : `Selecionar ${selectedPreviewColor}`}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Diminuir etiquetas de ${device.model}`}
                          onClick={() =>
                            setSelectedLabelQty(activeLabelKey, selectedQtyForPreview - 1)
                          }
                          className="w-10 h-11 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 flex items-center justify-center transition-colors"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-7 text-center font-mono-tabular text-xs font-bold text-white">
                          {selectedQtyForPreview}
                        </span>
                        <button
                          type="button"
                          aria-label={`Aumentar etiquetas de ${device.model}`}
                          onClick={() =>
                            setSelectedLabelQty(activeLabelKey, selectedQtyForPreview + 1)
                          }
                          className="w-10 h-11 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 flex items-center justify-center transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : isAvailable ? (
                    isAdmin && isConfirmingDelete ? (
                      <div className="w-full flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs text-red-300 font-medium whitespace-nowrap">
                          Excluir item?
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] text-xs font-medium text-zinc-300 whitespace-nowrap"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === device.id}
                            onClick={() => handleConfirmDelete(device)}
                            className="min-h-[44px] px-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white whitespace-nowrap"
                          >
                            {deletingId === device.id ? 'Excluindo...' : 'Excluir'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full space-y-2">
                        <div className="w-full flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSellDevice(device)}
                            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.98] shadow-sm"
                          >
                            <ShoppingBag className="w-4 h-4 shrink-0" />
                            <span>Dar Baixa</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onSimulateDevice(device)}
                            aria-label={`Simular parcelas de ${device.model}`}
                            title="Simular parcelas (até 12x)"
                            className="min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 hover:text-[#D4AF37] font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap active:scale-95"
                          >
                            <Calculator className="w-4 h-4 text-[#D4AF37] shrink-0" />
                            <span>Simular</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopyQuote(device)}
                            aria-label={`Copiar ficha de ${device.model}`}
                            title="Copiar ficha para WhatsApp"
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-300 hover:text-white transition-colors active:scale-95 shrink-0"
                          >
                            {isCopied ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Share2 className="w-4 h-4" />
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
                            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl transition-colors active:scale-95 shrink-0 ${
                              expandedActionsId === device.id
                                ? 'bg-[#2A2A34] text-[#D4AF37]'
                                : 'bg-[#1A1A20] hover:bg-[#24242C] text-zinc-300 hover:text-white'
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
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 border-t border-[#202028]">
                            <button
                              type="button"
                              onClick={() => {
                                setExpandedActionsId(null);
                                onPrintLabel(device);
                              }}
                              className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Printer className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                              <span>Etiqueta</span>
                            </button>

                            {(isAdmin || settings.allowSellerReserve !== false) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setExpandedActionsId(null);
                                  onReserveDevice(device);
                                }}
                                className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Bookmark className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                                <span>Reservar</span>
                              </button>
                            )}

                            {isAdmin && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedActionsId(null);
                                    onDuplicateDevice(device);
                                  }}
                                  className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <CopyPlus className="w-3.5 h-3.5 shrink-0" />
                                  <span>Duplicar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedActionsId(null);
                                    onEditDevice(device);
                                  }}
                                  className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5 shrink-0" />
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedActionsId(null);
                                    setConfirmDeleteId(device.id);
                                  }}
                                  className="min-h-[40px] px-2.5 rounded-xl bg-[#1A1A20] hover:bg-red-950/50 text-red-300 hover:text-red-200 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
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
                        className="flex-1 sm:flex-initial min-h-[44px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-[#D4AF37] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <BookmarkCheck className="w-4 h-4 shrink-0" />
                        <span>Ver Reserva</span>
                      </button>

                      {canFinalizeReserved && (
                        <button
                          type="button"
                          onClick={() => onSellDevice(device)}
                          className="flex-1 sm:flex-initial min-h-[44px] px-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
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

      {labelSelectMode && (
        <div className="sticky bottom-[calc(3.85rem+env(safe-area-inset-bottom))] lg:bottom-4 z-30 bg-[#121216]/95 backdrop-blur-md border border-[#D4AF37]/50 rounded-2xl p-3 sm:px-4 shadow-2xl flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-white truncate">
              {totalSelectedLabels} {totalSelectedLabels === 1 ? 'etiqueta selecionada' : 'etiquetas selecionadas'}
            </p>
            <p className="text-[11px] text-zinc-400 font-mono-tabular truncate">
              {totalSelectedLabels > 0
                ? `${Math.ceil(totalSelectedLabels / 3)} ${Math.ceil(totalSelectedLabels / 3) === 1 ? 'carreira' : 'carreiras'} no rolo 3 colunas`
                : 'Toque nos aparelhos acima ou abra a Central'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {totalSelectedLabels > 0 && (
              <button
                type="button"
                onClick={() => setSelectedLabelMap({})}
                className="min-h-[42px] px-3 rounded-xl bg-[#1A1A20] hover:bg-[#24242C] text-xs font-medium text-zinc-300 transition-colors"
              >
                Limpar
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenBatchLabels(selectedLabelMap)}
              className="min-h-[42px] px-4 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>{totalSelectedLabels > 0 ? `Imprimir (${totalSelectedLabels})` : 'Abrir Central'}</span>
            </button>
          </div>
        </div>
      )}

      <WhatsAppListSheet
        open={showWhatsAppList}
        devices={devices}
        settings={settings}
        onClose={() => setShowWhatsAppList(false)}
        onNotify={onNotify}
      />
    </div>
  );
}
