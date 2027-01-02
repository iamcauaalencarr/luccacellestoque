import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Calculator,
  CheckCircle2,
  History,
  Info,
  Keyboard,
  LogOut,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  Smartphone,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useBoundedWait } from './hooks/useUx';
import {
  BoundedWaitBanner,
  CommandPalette,
  type CommandPaletteAction,
  ShortcutsModal,
} from './components/UxPrimitives';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { db, logFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_STORE_SETTINGS,
  DEFAULT_USER_PREFERENCES,
  type AppTab,
  type AuditLogRecord,
  type DeviceItem,
  type RepairOrder,
  type SaleRecord,
  type StaffDirectoryMember,
  type StoreSettings,
  type ToastMessage,
  type UserPreferences,
} from './types';
import { loadUserPreferences, saveUserPreferences } from './utils/userPreferences';
import { removeLocalRepairToken, saveLocalRepairToken } from './utils/localRepairLinks';
import { LoginView } from './components/LoginView';
import { InventoryView } from './components/InventoryView';
import { ReportsView } from './components/ReportsView';
import { TeamView } from './components/TeamView';
import { AuditView } from './components/AuditView';
import { SettingsView } from './components/SettingsView';
import { DeviceFormSheet } from './components/DeviceFormSheet';
import { SaleSheet } from './components/SaleSheet';
import { NiimbotLabelSheet } from './components/NiimbotLabelSheet';
import { NiimbotBatchSheet } from './components/NiimbotBatchSheet';
import { ReservationSheet } from './components/ReservationSheet';
import { WarrantyReceiptSheet } from './components/WarrantyReceiptSheet';
import { GoogleUsernameModal } from './components/GoogleUsernameModal';
import { SaleSimulatorSheet } from './components/SaleSimulatorSheet';
import { QuoteImageSheet } from './components/QuoteImageSheet';
import type { QuoteInitialPayload } from './utils/quoteImageCanvas';
import { RepairsView } from './components/RepairsView';
import { RepairFormSheet } from './components/RepairFormSheet';
import { RepairDetailSheet } from './components/RepairDetailSheet';
import { RepairWarrantySheet } from './components/RepairWarrantySheet';
import { OneTimeLinkModal, type OneTimeSharePayload } from './components/OneTimeLinkModal';
import { BrandLogo } from './components/BrandLogo';

function StoreBrand({ name, className = '', logoSize = 24 }: { name: string; className?: string; logoSize?: number }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const label =
    parts.length <= 1 ? (
      <span className="text-[#D4AF37]">{parts[0] || 'Lucca Cell'}</span>
    ) : (
      (() => {
        const last = parts.pop();
        return (
          <>
            {parts.join(' ')} <span className="text-[#D4AF37]">{last}</span>
          </>
        );
      })()
    );

  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold tracking-tight text-white whitespace-nowrap ${className}`}>
      <BrandLogo size={logoSize} className="shrink-0" />
      <span className="truncate">{label}</span>
    </span>
  );
}

function MainShell() {
  const { firebaseUser, profile, authReady, needsGoogleUsernameSetup, accessDeniedReason, signOut } =
    useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>('estoque');
  const [userPrefs, setUserPrefs] = useState<UserPreferences>(DEFAULT_USER_PREFERENCES);
  const [prefsLoadedForUid, setPrefsLoadedForUid] = useState<string | null>(null);
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [repairs, setRepairs] = useState<RepairOrder[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [staff, setStaff] = useState<StaffDirectoryMember[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [loadingData, setLoadingData] = useState(true);
  const [loadingRepairs, setLoadingRepairs] = useState(true);
  const [devicesLimit, setDevicesLimit] = useState(500);
  const [salesLimit, setSalesLimit] = useState(500);
  const [repairsLimit, setRepairsLimit] = useState(500);

  const [repairFormOpen, setRepairFormOpen] = useState(false);
  const [editingRepair, setEditingRepair] = useState<RepairOrder | null>(null);
  const [selectedRepairId, setSelectedRepairId] = useState<string | null>(null);
  const [oneTimeShare, setOneTimeShare] = useState<OneTimeSharePayload | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [retryDataTick, setRetryDataTick] = useState(0);
  const [inventoryFilterSignal, setInventoryFilterSignal] = useState(0);
  const [repairsFilterSignal, setRepairsFilterSignal] = useState(0);
  const inventorySearchRef = useRef<HTMLInputElement | null>(null);
  const repairsSearchRef = useRef<HTMLInputElement | null>(null);
  const auditSearchRef = useRef<HTMLInputElement | null>(null);
  const authWait = useBoundedWait(!authReady, 4500, 10000);

  const [deviceSheetOpen, setDeviceSheetOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceItem | null>(null);
  const [duplicateDevice, setDuplicateDevice] = useState<DeviceItem | null>(null);
  const [sellingDevice, setSellingDevice] = useState<DeviceItem | null>(null);
  const [reservingDevice, setReservingDevice] = useState<DeviceItem | null>(null);
  const [labelDevice, setLabelDevice] = useState<DeviceItem | null>(null);
  const [batchLabelsOpen, setBatchLabelsOpen] = useState(false);
  const [warrantyTarget, setWarrantyTarget] = useState<{
    sale: SaleRecord;
    justCompleted?: boolean;
  } | null>(null);
  const [repairWarrantyTarget, setRepairWarrantyTarget] = useState<{
    repair: RepairOrder;
    justDelivered?: boolean;
    deliveredAtFallback?: Date | null;
  } | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [simulatorDevice, setSimulatorDevice] = useState<DeviceItem | null>(null);
  const [quoteImageOpen, setQuoteImageOpen] = useState(false);
  const [quoteImagePayload, setQuoteImagePayload] = useState<QuoteInitialPayload | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const isStaffReady = Boolean(authReady && firebaseUser && profile?.active && !accessDeniedReason);
  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!profile?.uid) {
      setPrefsLoadedForUid(null);
      setUserPrefs(DEFAULT_USER_PREFERENCES);
      return;
    }
    if (prefsLoadedForUid !== profile.uid) {
      const loaded = loadUserPreferences(profile.uid);
      setUserPrefs(loaded);
      setActiveTab(loaded.defaultTab);
      setPrefsLoadedForUid(profile.uid);
    }
  }, [profile?.uid, prefsLoadedForUid]);

  const handleUpdatePreferences = useCallback(
    (next: UserPreferences) => {
      setUserPrefs(next);
      if (profile?.uid) {
        saveUserPreferences(profile.uid, next);
      }
    },
    [profile?.uid]
  );

  useEffect(() => {
    if (profile && profile.role !== 'admin' && (activeTab === 'equipe' || activeTab === 'auditoria')) {
      setActiveTab('estoque');
    }
  }, [profile, activeTab]);

  useEffect(() => {
    if (!isStaffReady || !profile) {
      setDevices([]);
      setRepairs([]);
      setSales([]);
      setStaff([]);
      setAuditLogs([]);
      setSettings(DEFAULT_STORE_SETTINGS);
      return;
    }

    setLoadingData(true);
    setLoadingRepairs(true);

    const repairsQuery = query(
      collection(db, 'repairs'),
      orderBy('createdAt', 'desc'),
      limit(repairsLimit)
    );
    const unsubRepairs = onSnapshot(
      repairsQuery,
      (snap) => {
        setRepairs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RepairOrder, 'id'>) }))
        );
        setLoadingRepairs(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'repairs');
        setLoadingRepairs(false);
      }
    );

    const devicesQuery = query(
      collection(db, 'devices'),
      orderBy('createdAt', 'desc'),
      limit(devicesLimit)
    );
    const unsubDevices = onSnapshot(
      devicesQuery,
      (snap) => {
        setDevices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DeviceItem, 'id'>) }))
        );
        setLoadingData(false);
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'devices');
        setLoadingData(false);
      }
    );

    const salesQuery = isAdmin
      ? query(collection(db, 'sales'), orderBy('createdAt', 'desc'), limit(salesLimit))
      : query(
          collection(db, 'sales'),
          where('sellerId', '==', profile.uid),
          orderBy('createdAt', 'desc'),
          limit(salesLimit)
        );

    const unsubSales = onSnapshot(
      salesQuery,
      (snap) => {
        setSales(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SaleRecord, 'id'>) }))
        );
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'sales');
      }
    );

    const staffQuery = query(
      collection(db, 'staffDirectory'),
      orderBy('displayName', 'asc'),
      limit(100)
    );
    const unsubStaff = onSnapshot(
      staffQuery,
      (snap) => {
        setStaff(snap.docs.map((d) => d.data() as StaffDirectoryMember));
      },
      (err) => {
        logFirestoreError(err, OperationType.LIST, 'staffDirectory');
      }
    );

    let unsubAudit: (() => void) | null = null;
    if (isAdmin) {
      const auditQuery = query(
        collection(db, 'auditLogs'),
        orderBy('createdAt', 'desc'),
        limit(120)
      );
      unsubAudit = onSnapshot(
        auditQuery,
        (snap) => {
          setAuditLogs(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLogRecord, 'id'>) }))
          );
        },
        (err) => {
          logFirestoreError(err, OperationType.LIST, 'auditLogs');
        }
      );
    }

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'store'),
      (snap) => {
        if (snap.exists()) {
          setSettings({
            ...DEFAULT_STORE_SETTINGS,
            ...(snap.data() as Partial<StoreSettings>),
          });
        } else {
          setSettings(DEFAULT_STORE_SETTINGS);
        }
      },
      (err) => {
        logFirestoreError(err, OperationType.GET, 'settings/store');
      }
    );

    return () => {
      unsubDevices();
      unsubRepairs();
      unsubSales();
      unsubStaff();
      unsubSettings();
      if (unsubAudit) unsubAudit();
    };
  }, [isStaffReady, profile, isAdmin, devicesLimit, salesLimit, repairsLimit, retryDataTick]);

  // Atalhos de teclado globais (Ctrl+K, ?, 1-6, /, F, N, S)
  const hasBlockingSheetOpen =
    deviceSheetOpen ||
    repairFormOpen ||
    Boolean(sellingDevice) ||
    Boolean(reservingDevice) ||
    Boolean(labelDevice) ||
    batchLabelsOpen ||
    Boolean(warrantyTarget) ||
    Boolean(repairWarrantyTarget) ||
    simulatorOpen ||
    quoteImageOpen ||
    Boolean(selectedRepairId) ||
    Boolean(oneTimeShare) ||
    needsGoogleUsernameSetup;

  useEffect(() => {
    if (!isStaffReady) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      // Ctrl+K / Cmd+K sempre abre a paleta
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShortcutsOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        if (paletteOpen) {
          setPaletteOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (moreMenuOpen) {
          setMoreMenuOpen(false);
          return;
        }
      }

      if (isEditable || e.ctrlKey || e.metaKey || e.altKey || hasBlockingSheetOpen || paletteOpen) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === '?') {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (key === '1') {
        e.preventDefault();
        setActiveTab('estoque');
      } else if (key === '2') {
        e.preventDefault();
        setActiveTab('reparos');
      } else if (key === '3') {
        e.preventDefault();
        setActiveTab('relatorios');
      } else if (key === '4' && isAdmin) {
        e.preventDefault();
        setActiveTab('equipe');
      } else if (key === '5' && isAdmin) {
        e.preventDefault();
        setActiveTab('auditoria');
      } else if (key === '6') {
        e.preventDefault();
        setActiveTab('config');
      } else if (key === '/') {
        e.preventDefault();
        if (activeTab === 'estoque') inventorySearchRef.current?.focus();
        else if (activeTab === 'reparos') repairsSearchRef.current?.focus();
        else if (activeTab === 'auditoria') auditSearchRef.current?.focus();
        else setPaletteOpen(true);
      } else if (key === 'f') {
        if (activeTab === 'estoque') {
          e.preventDefault();
          setInventoryFilterSignal((s) => s + 1);
        } else if (activeTab === 'reparos') {
          e.preventDefault();
          setRepairsFilterSignal((s) => s + 1);
        }
      } else if (key === 'n') {
        if (activeTab === 'estoque' && isAdmin) {
          e.preventDefault();
          setEditingDevice(null);
          setDuplicateDevice(null);
          setDeviceSheetOpen(true);
        } else if (activeTab === 'reparos') {
          e.preventDefault();
          setEditingRepair(null);
          setRepairFormOpen(true);
        }
      } else if (key === 's') {
        e.preventDefault();
        setSimulatorDevice(null);
        setSimulatorOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isStaffReady,
    isAdmin,
    activeTab,
    hasBlockingSheetOpen,
    paletteOpen,
    shortcutsOpen,
    moreMenuOpen,
  ]);

  const commandActions = useMemo<CommandPaletteAction[]>(() => {
    const list: CommandPaletteAction[] = [
      {
        id: 'go-estoque',
        label: 'Ir para Estoque',
        section: 'Navegação',
        shortcut: '1',
        keywords: 'aparelhos celulares inventario',
        icon: Smartphone,
        onSelect: () => setActiveTab('estoque'),
      },
      {
        id: 'go-reparos',
        label: 'Ir para Reparos & OS',
        section: 'Navegação',
        shortcut: '2',
        keywords: 'assistencia ordem servico conserto',
        icon: Wrench,
        onSelect: () => setActiveTab('reparos'),
      },
      {
        id: 'go-relatorios',
        label: 'Ir para Relatórios & Clientes',
        section: 'Navegação',
        shortcut: '3',
        keywords: 'vendas csv garantias faturamento',
        icon: BarChart3,
        onSelect: () => setActiveTab('relatorios'),
      },
      ...(isAdmin
        ? [
            {
              id: 'go-equipe',
              label: 'Ir para Equipe & Acessos',
              section: 'Navegação',
              shortcut: '4',
              keywords: 'usuarios vendedores admin',
              icon: Users,
              onSelect: () => setActiveTab('equipe'),
            },
            {
              id: 'go-auditoria',
              label: 'Ir para Log de Auditoria',
              section: 'Navegação',
              shortcut: '5',
              keywords: 'historico logs eventos',
              icon: History,
              onSelect: () => setActiveTab('auditoria'),
            },
          ]
        : []),
      {
        id: 'go-config',
        label: 'Ir para Configurações',
        section: 'Navegação',
        shortcut: '6',
        keywords: 'preferencias taxas loja',
        icon: Settings,
        onSelect: () => setActiveTab('config'),
      },
      ...(isAdmin
        ? [
            {
              id: 'new-device',
              label: 'Cadastrar novo aparelho',
              section: 'Ação rápida',
              shortcut: 'N',
              keywords: 'adicionar iphone android estoque',
              icon: Plus,
              onSelect: () => {
                setActiveTab('estoque');
                setEditingDevice(null);
                setDuplicateDevice(null);
                setDeviceSheetOpen(true);
              },
            },
          ]
        : []),
      {
        id: 'new-repair',
        label: 'Abrir nova Ordem de Serviço (OS)',
        section: 'Ação rápida',
        shortcut: 'N',
        keywords: 'novo reparo assistencia conserto',
        icon: Wrench,
        onSelect: () => {
          setActiveTab('reparos');
          setEditingRepair(null);
          setRepairFormOpen(true);
        },
      },
      {
        id: 'open-simulator',
        label: 'Abrir simulador de venda / parcelas',
        section: 'Ação rápida',
        shortcut: 'S',
        keywords: 'calcular cartao 12x taxa troca',
        icon: Calculator,
        onSelect: () => {
          setSimulatorDevice(null);
          setSimulatorOpen(true);
        },
      },
      {
        id: 'open-shortcuts',
        label: 'Ver lista de atalhos de teclado',
        section: 'Ajuda',
        shortcut: '?',
        keywords: 'teclado comandos',
        icon: Keyboard,
        onSelect: () => setShortcutsOpen(true),
      },
    ];
    return list;
  }, [isAdmin]);

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#09090B] text-white flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#121216] border border-[#26262E] flex items-center justify-center">
          <BrandLogo size={40} />
        </div>
        <span className="font-display text-2xl font-bold tracking-tight">
          Lucca <span className="text-[#D4AF37]">Cell</span>
        </span>
        <div className="w-44 h-1.5 rounded-full overflow-hidden bg-white/[0.06]">
          <div className="h-full w-full skeleton-shimmer" />
        </div>
        <div className="w-full max-w-md pt-2">
          <BoundedWaitBanner
            isSlow={authWait.isSlow}
            isTimedOut={authWait.isTimedOut}
            elapsedSec={authWait.elapsedSec}
            onRetry={() => {
              authWait.resetWait();
              window.location.reload();
            }}
          />
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile || !profile.active || accessDeniedReason) {
    return <LoginView />;
  }

  type NavEntry =
    | {
        kind: 'tab';
        id: AppTab;
        label: string;
        icon: React.ComponentType<{ className?: string }>;
        badge?: number;
      }
    | { kind: 'action'; id: 'simular' | 'mais'; label: string; icon: React.ComponentType<{ className?: string }> };

  const openRepairsCount = repairs.filter(
    (r) => r.status !== 'entregue' && r.status !== 'cancelado'
  ).length;
  const selectedRepair = selectedRepairId
    ? repairs.find((r) => r.id === selectedRepairId) || null
    : null;

  const openSimulator = (device: DeviceItem | null = null) => {
    setSimulatorDevice(device);
    setSimulatorOpen(true);
  };

  const openQuoteImage = (payload: QuoteInitialPayload) => {
    setQuoteImagePayload(payload);
    setQuoteImageOpen(true);
  };

  const primaryDesktopTabs: NavEntry[] = [
    { kind: 'tab', id: 'estoque', label: 'Estoque', icon: Smartphone },
    {
      kind: 'tab',
      id: 'reparos',
      label: 'Reparos',
      icon: Wrench,
      badge: openRepairsCount > 0 ? openRepairsCount : undefined,
    },
    { kind: 'tab', id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
  ];

  const systemDesktopTabs: NavEntry[] = isAdmin
    ? [
        { kind: 'tab', id: 'equipe', label: 'Equipe', icon: Users },
        { kind: 'tab', id: 'auditoria', label: 'Auditoria', icon: History },
        { kind: 'tab', id: 'config', label: 'Configurações', icon: Settings },
      ]
    : [{ kind: 'tab', id: 'config', label: 'Configurações', icon: Settings }];

  const mobileNavItems: NavEntry[] = isAdmin
    ? [
        { kind: 'tab', id: 'estoque', label: 'Estoque', icon: Smartphone },
        {
          kind: 'tab',
          id: 'reparos',
          label: 'Reparos',
          icon: Wrench,
          badge: openRepairsCount > 0 ? openRepairsCount : undefined,
        },
        { kind: 'action', id: 'simular', label: 'Simular', icon: Calculator },
        { kind: 'tab', id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
        { kind: 'action', id: 'mais', label: 'Mais', icon: MoreHorizontal },
      ]
    : [
        { kind: 'tab', id: 'estoque', label: 'Estoque', icon: Smartphone },
        {
          kind: 'tab',
          id: 'reparos',
          label: 'Reparos',
          icon: Wrench,
          badge: openRepairsCount > 0 ? openRepairsCount : undefined,
        },
        { kind: 'action', id: 'simular', label: 'Simular', icon: Calculator },
        { kind: 'tab', id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
        { kind: 'tab', id: 'config', label: 'Config.', icon: Settings },
      ];

  const userInitials = (profile.displayName || profile.username || 'LC')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <>
      <div className="print:hidden min-h-dvh bg-[#09090B] text-white flex flex-col lg:flex-row">
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#0C0C0F] border-r border-white/[0.07] px-4 py-6 justify-between z-30 overflow-y-auto">
          <div className="space-y-7">
            <div className="px-2 space-y-1 overflow-hidden">
              <StoreBrand name={settings.storeName} className="text-[19px] flex" logoSize={26} />
              {settings.storeTagline && (
                <p className="text-xs text-zinc-500 truncate pl-8">{settings.storeTagline}</p>
              )}
            </div>

            <nav className="space-y-5" aria-label="Navegação principal">
              <div className="space-y-1">
                {primaryDesktopTabs.map((item) => {
                  if (item.kind !== 'tab') return null;
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`group relative w-full h-11 px-3 rounded-xl text-sm flex items-center gap-3 transition-all duration-150 whitespace-nowrap active:scale-[0.99] ${
                        active
                          ? 'bg-[#D4AF37]/[0.12] text-[#F0D372] font-semibold ring-1 ring-inset ring-[#D4AF37]/25'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                          active ? 'text-[#D4AF37]' : 'text-zinc-500 group-hover:text-zinc-300'
                        }`}
                      />
                      <span className="flex-1 text-left truncate">{item.label}</span>
                      {item.badge !== undefined && (
                        <span
                          className={`text-[11px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded-md leading-none ${
                            active
                              ? 'bg-[#D4AF37]/20 text-[#F0D372]'
                              : 'bg-white/[0.06] text-zinc-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => openSimulator(null)}
                  className={`w-full h-11 px-3 rounded-xl text-sm font-semibold flex items-center gap-3 transition-all duration-150 whitespace-nowrap active:scale-[0.98] ${
                    simulatorOpen
                      ? 'bg-[#E5C158] text-black shadow-sm shadow-[#D4AF37]/20'
                      : 'bg-[#D4AF37]/[0.12] hover:bg-[#D4AF37]/[0.18] text-[#EED06B] ring-1 ring-inset ring-[#D4AF37]/30'
                  }`}
                >
                  <Calculator className="w-[18px] h-[18px] shrink-0" />
                  <span className="flex-1 text-left">Simular Venda</span>
                </button>
              </div>

              <div className="pt-4 border-t border-white/[0.06] space-y-1">
                {systemDesktopTabs.map((item) => {
                  if (item.kind !== 'tab') return null;
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      className={`group w-full h-11 px-3 rounded-xl text-sm flex items-center gap-3 transition-all duration-150 whitespace-nowrap active:scale-[0.99] ${
                        active
                          ? 'bg-[#D4AF37]/[0.12] text-[#F0D372] font-semibold ring-1 ring-inset ring-[#D4AF37]/25'
                          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                          active ? 'text-[#D4AF37]' : 'text-zinc-500 group-hover:text-zinc-300'
                        }`}
                      />
                      <span className="flex-1 text-left truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          </div>

          <div className="pt-4 border-t border-white/[0.07] space-y-3">
            <div className="flex items-center gap-3 px-1.5">
              <div
                aria-hidden="true"
                className="w-9 h-9 rounded-xl bg-white/[0.06] ring-1 ring-inset ring-white/[0.1] flex items-center justify-center text-xs font-display font-bold text-[#EED06B] shrink-0"
              >
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-100 truncate leading-tight">
                  {profile.displayName}
                </p>
                <p className="text-xs text-zinc-500 font-mono-tabular truncate mt-0.5">
                  @{profile.username} · {isAdmin ? 'Admin' : 'Vendedor'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] ring-1 ring-inset ring-white/[0.07] text-zinc-400 hover:text-zinc-200 text-xs flex items-center justify-between gap-2 transition-all"
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>Comandos</span>
                </span>
                <kbd className="text-[10px] font-mono-tabular px-1 py-0.5 rounded bg-white/[0.06] text-zinc-300 shrink-0">
                  Ctrl+K
                </kbd>
              </button>
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Ver atalhos de teclado"
                title="Atalhos de teclado (?)"
                className="w-9 h-9 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] ring-1 ring-inset ring-white/[0.07] text-zinc-400 hover:text-[#F0D372] flex items-center justify-center transition-all shrink-0"
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="w-full h-10 px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] ring-1 ring-inset ring-white/[0.08] text-zinc-300 hover:text-white text-xs font-medium flex items-center justify-center gap-2 transition-all duration-150 whitespace-nowrap active:scale-[0.98]"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair da conta</span>
            </button>
          </div>
        </aside>

        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-[#09090B]/88 backdrop-blur-xl border-b border-white/[0.07]">
          <div className="h-12 px-4 flex items-center justify-between gap-3">
            <StoreBrand
              name={settings.storeName}
              className="text-base shrink-0 max-w-[60vw]"
              logoSize={22}
            />

            <button
              type="button"
              onClick={() => signOut()}
              aria-label="Sair da conta"
              className="h-9 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] ring-1 ring-inset ring-white/[0.08] text-xs font-medium text-zinc-200 hover:text-white flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97]"
            >
              <LogOut className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </header>

        <main className="flex-1 lg:pl-64 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-8">
            {activeTab === 'estoque' && (
              <InventoryView
                devices={devices}
                settings={settings}
                preferences={userPrefs}
                loading={loadingData}
                onAddDevice={() => {
                  setEditingDevice(null);
                  setDuplicateDevice(null);
                  setDeviceSheetOpen(true);
                }}
                onEditDevice={(device) => {
                  setDuplicateDevice(null);
                  setEditingDevice(device);
                  setDeviceSheetOpen(true);
                }}
                onDuplicateDevice={(device) => {
                  setEditingDevice(null);
                  setDuplicateDevice(device);
                  setDeviceSheetOpen(true);
                }}
                onReserveDevice={(device) => setReservingDevice(device)}
                onSellDevice={(device) => setSellingDevice(device)}
                onSimulateDevice={(device) => openSimulator(device)}
                onExportQuoteImage={openQuoteImage}
                onPrintLabel={(device) => setLabelDevice(device)}
                onOpenBatchLabels={() => setBatchLabelsOpen(true)}
                hasMore={devices.length >= devicesLimit}
                onLoadMore={() => setDevicesLimit((prev) => prev + 500)}
                onRetryLoad={() => setRetryDataTick((t) => t + 1)}
                searchInputRef={inventorySearchRef}
                toggleFilterSignal={inventoryFilterSignal}
                onNotify={notify}
              />
            )}

            {activeTab === 'reparos' && (
              <RepairsView
                repairs={repairs}
                settings={settings}
                loading={loadingRepairs}
                hasMore={repairs.length >= repairsLimit}
                onLoadMore={() => setRepairsLimit((prev) => prev + 500)}
                onRetryLoad={() => setRetryDataTick((t) => t + 1)}
                searchInputRef={repairsSearchRef}
                toggleFilterSignal={repairsFilterSignal}
                onAddRepair={() => {
                  setEditingRepair(null);
                  setRepairFormOpen(true);
                }}
                onSelectRepair={(repair) => setSelectedRepairId(repair.id)}
                onDelivered={(repair) =>
                  setRepairWarrantyTarget({
                    repair,
                    justDelivered: true,
                    deliveredAtFallback: new Date(),
                  })
                }
                onNotify={notify}
              />
            )}

            {activeTab === 'relatorios' && (
              <ReportsView
                devices={devices}
                sales={sales}
                staff={staff}
                settings={settings}
                loading={loadingData}
                hasMoreSales={sales.length >= salesLimit}
                onLoadMoreSales={() => setSalesLimit((prev) => prev + 500)}
                onRetryLoad={() => setRetryDataTick((t) => t + 1)}
                onOpenWarranty={(sale) => setWarrantyTarget({ sale, justCompleted: false })}
              />
            )}

            {activeTab === 'equipe' && isAdmin && (
              <TeamView staff={staff} loading={loadingData} onNotify={notify} />
            )}

            {activeTab === 'auditoria' && isAdmin && (
              <AuditView
                logs={auditLogs}
                loading={loadingData}
                onRetryLoad={() => setRetryDataTick((t) => t + 1)}
                searchInputRef={auditSearchRef}
              />
            )}

            {activeTab === 'config' && (
              <SettingsView
                settings={settings}
                devices={devices}
                staff={staff}
                preferences={userPrefs}
                onUpdatePreferences={handleUpdatePreferences}
                onNotify={notify}
              />
            )}
          </div>
        </main>

        <nav
          aria-label="Navegação inferior"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0B0E]/92 backdrop-blur-xl border-t border-white/[0.08] pb-safe"
        >
          <div
            className={`grid h-[60px] items-stretch px-1 ${
              mobileNavItems.length === 5
                ? 'grid-cols-5'
                : mobileNavItems.length === 4
                  ? 'grid-cols-4'
                  : 'grid-cols-3'
            }`}
          >
            {mobileNavItems.map((item) => {
              const Icon = item.icon;
              if (item.kind === 'action' && item.id === 'mais') {
                const moreActive =
                  activeTab === 'equipe' || activeTab === 'auditoria' || activeTab === 'config';
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMoreMenuOpen(true)}
                    aria-label="Mais opções"
                    className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-all duration-150 active:scale-95 ${
                      moreActive ? 'text-[#EED06B]' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {moreActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-[#D4AF37]"
                      />
                    )}
                    <span className="h-6 flex items-center justify-center">
                      <Icon className="w-[19px] h-[19px]" />
                    </span>
                    <span className="text-[10px] font-medium tracking-tight whitespace-nowrap leading-none">
                      {item.label}
                    </span>
                  </button>
                );
              }
              if (item.kind === 'action') {
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openSimulator(null)}
                    aria-label="Simular venda para cliente"
                    className="relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-transform duration-150 active:scale-95"
                  >
                    <span
                      className={`w-10 h-6 rounded-lg flex items-center justify-center transition-colors shadow-sm ${
                        simulatorOpen
                          ? 'bg-[#E5C158] text-black ring-2 ring-[#D4AF37]/35'
                          : 'bg-[#D4AF37] text-black'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] font-semibold tracking-tight text-[#EED06B] whitespace-nowrap leading-none">
                      {item.label}
                    </span>
                  </button>
                );
              }
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-all duration-150 active:scale-95 ${
                    active ? 'text-[#EED06B]' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-[2px] rounded-full bg-[#D4AF37]"
                    />
                  )}
                  <span className="relative h-6 inline-flex items-center justify-center">
                    <Icon className="w-[19px] h-[19px]" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-md bg-[#D4AF37] text-black text-[9px] font-mono-tabular font-bold flex items-center justify-center leading-none ring-2 ring-[#0B0B0E]">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-[10px] tracking-tight whitespace-nowrap leading-none ${
                      active ? 'font-semibold' : 'font-medium'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <DeviceFormSheet
          open={deviceSheetOpen}
          editingDevice={editingDevice}
          duplicateFrom={duplicateDevice}
          settings={settings}
          onClose={() => {
            setDeviceSheetOpen(false);
            setEditingDevice(null);
            setDuplicateDevice(null);
          }}
          onSuccess={(msg) => notify('success', msg)}
          onError={(msg) => notify('error', msg)}
        />

        <SaleSheet
          device={sellingDevice}
          settings={settings}
          onClose={() => setSellingDevice(null)}
          onSuccess={(msg) => notify('success', msg)}
          onSaleCompleted={(sale) => {
            if (userPrefs.autoOpenWarrantyAfterSale) {
              setWarrantyTarget({ sale, justCompleted: true });
            }
          }}
          onError={(msg) => notify('error', msg)}
        />

        <ReservationSheet
          device={reservingDevice}
          onClose={() => setReservingDevice(null)}
          onSuccess={(msg) => notify('success', msg)}
          onError={(msg) => notify('error', msg)}
        />

        {toasts.length > 0 && (
          <div className="print:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] lg:bottom-6 right-4 left-4 sm:left-auto sm:w-[22rem] z-50 space-y-2 pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium border shadow-2xl backdrop-blur-xl flex items-start gap-3 ${
                  toast.type === 'success'
                    ? 'bg-[#121216]/95 border-[#D4AF37]/40 text-white'
                    : toast.type === 'error'
                      ? 'bg-red-950/95 border-red-500/40 text-red-100'
                      : 'bg-[#16161B]/95 border-white/[0.1] text-zinc-100'
                }`}
              >
                {toast.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#D4AF37]" />
                )}
                {toast.type === 'error' && (
                  <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                )}
                {toast.type === 'info' && (
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-zinc-400" />
                )}
                <span className="leading-snug">{toast.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <NiimbotLabelSheet
        device={labelDevice}
        settings={settings}
        onClose={() => setLabelDevice(null)}
        onNotify={notify}
      />

      <NiimbotBatchSheet
        open={batchLabelsOpen}
        devices={devices}
        settings={settings}
        onClose={() => setBatchLabelsOpen(false)}
        onNotify={notify}
      />

      <WarrantyReceiptSheet
        sale={warrantyTarget?.sale || null}
        justCompleted={warrantyTarget?.justCompleted}
        settings={settings}
        onClose={() => setWarrantyTarget(null)}
        onNotify={notify}
      />

      <RepairWarrantySheet
        repair={repairWarrantyTarget?.repair || null}
        settings={settings}
        justDelivered={repairWarrantyTarget?.justDelivered}
        deliveredAtFallback={repairWarrantyTarget?.deliveredAtFallback}
        onClose={() => setRepairWarrantyTarget(null)}
        onNotify={notify}
      />

      <GoogleUsernameModal
        open={needsGoogleUsernameSetup}
        profile={profile}
        staff={staff}
        onSuccess={(msg) => notify('success', msg)}
        onError={(msg) => notify('error', msg)}
      />

      <SaleSimulatorSheet
        open={simulatorOpen}
        initialDevice={simulatorDevice}
        devices={devices}
        settings={settings}
        canReserve={isAdmin || settings.allowSellerReserve !== false}
        onClose={() => {
          setSimulatorOpen(false);
          setSimulatorDevice(null);
        }}
        onProceedToSell={(d) => setSellingDevice(d)}
        onProceedToReserve={(d) => setReservingDevice(d)}
        onExportImage={(payload) => openQuoteImage(payload)}
        onNotify={notify}
      />

      <QuoteImageSheet
        open={quoteImageOpen}
        initialPayload={quoteImagePayload}
        devices={devices}
        settings={settings}
        onClose={() => {
          setQuoteImageOpen(false);
          setQuoteImagePayload(null);
        }}
        onNotify={notify}
      />

      <RepairFormSheet
        open={repairFormOpen}
        editingRepair={editingRepair}
        devices={devices}
        settings={settings}
        onClose={() => {
          setRepairFormOpen(false);
          setEditingRepair(null);
        }}
        onCreated={(created) => {
          saveLocalRepairToken(created.id, created.trackingToken);
          setSelectedRepairId(created.id);
          setOneTimeShare({
            orderCode: created.orderCode,
            customerName: created.customerName,
            customerPhone: created.customerPhone,
            deviceModel: created.deviceModel,
            status: created.status,
            estimatedPrice: created.estimatedPrice,
            finalPrice: created.finalPrice,
            warrantyDays: created.warrantyDays,
            trackingToken: created.trackingToken,
            expiresAt: created.trackingExpiresAt,
            reason: 'created',
          });
          notify('success', `OS ${created.orderCode} criada com link seguro.`);
        }}
        onUpdated={(msg) => notify('success', msg)}
        onDelivered={(repair) =>
          setRepairWarrantyTarget({
            repair,
            justDelivered: true,
            deliveredAtFallback: new Date(),
          })
        }
        onError={(msg) => notify('error', msg)}
      />

      <RepairDetailSheet
        repair={selectedRepair}
        settings={settings}
        onClose={() => setSelectedRepairId(null)}
        onEdit={(repair) => {
          setSelectedRepairId(null);
          setEditingRepair(repair);
          setRepairFormOpen(true);
        }}
        onLinkRotated={(repairId, payload) => {
          saveLocalRepairToken(repairId, payload.trackingToken);
          setOneTimeShare(payload);
        }}
        onDeleted={(repairId) => removeLocalRepairToken(repairId)}
        onNotify={notify}
      />

      <OneTimeLinkModal
        payload={oneTimeShare}
        settings={settings}
        onClose={() => setOneTimeShare(null)}
        onNotify={notify}
      />

      {moreMenuOpen && isAdmin && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-[#111114] border-t border-white/[0.1] px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-white/20 mx-auto" aria-hidden="true" />
            <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
              <h2 className="font-display text-base font-bold text-white">Mais opções</h2>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="Fechar menu"
                className="w-9 h-9 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'equipe', label: 'Equipe e Acessos', icon: Users },
                  { id: 'auditoria', label: 'Log de Auditoria', icon: History },
                  { id: 'config', label: 'Configurações', icon: Settings },
                ] as { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map((opt) => {
                const Icon = opt.icon;
                const active = activeTab === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(opt.id);
                      setMoreMenuOpen(false);
                    }}
                    className={`w-full min-h-[50px] px-3.5 rounded-xl text-sm flex items-center gap-3 transition-all duration-150 active:scale-[0.99] ${
                      active
                        ? 'bg-[#D4AF37]/[0.14] text-[#F0D372] font-semibold ring-1 ring-inset ring-[#D4AF37]/30'
                        : 'bg-white/[0.03] hover:bg-white/[0.06] ring-1 ring-inset ring-white/[0.06] text-zinc-200 font-medium'
                    }`}
                  >
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#D4AF37]/20 text-[#D4AF37]' : 'bg-white/[0.05] text-zinc-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <CommandPalette
        open={paletteOpen}
        actions={commandActions}
        onClose={() => setPaletteOpen(false)}
      />
    </>
  );
}

export default function StaffApp() {
  return (
    <AuthProvider>
      <MainShell />
    </AuthProvider>
  );
}
