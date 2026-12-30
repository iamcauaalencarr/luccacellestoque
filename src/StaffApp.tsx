import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Calculator,
  CheckCircle2,
  History,
  Info,
  LogOut,
  MoreHorizontal,
  Settings,
  Smartphone,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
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
  }, [isStaffReady, profile, isAdmin, devicesLimit, salesLimit, repairsLimit]);

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#09090B] text-white flex flex-col items-center justify-center gap-4 px-4">
        <div className="w-16 h-16 rounded-2xl bg-[#121216] border border-[#26262E] flex items-center justify-center">
          <BrandLogo size={40} />
        </div>
        <span className="font-display text-2xl font-bold tracking-tight">
          Lucca <span className="text-[#D4AF37]">Cell</span>
        </span>
        <div className="flex items-center gap-1.5 text-xs text-zinc-500">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:0ms]" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:150ms]" />
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#D4AF37] animate-bounce [animation-delay:300ms]" />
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

  const desktopNavItems: NavEntry[] = isAdmin
    ? [
        { kind: 'tab', id: 'estoque', label: 'Estoque', icon: Smartphone },
        {
          kind: 'tab',
          id: 'reparos',
          label: 'Reparos',
          icon: Wrench,
          badge: openRepairsCount > 0 ? openRepairsCount : undefined,
        },
        { kind: 'tab', id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
        { kind: 'action', id: 'simular', label: 'Simular', icon: Calculator },
        { kind: 'tab', id: 'equipe', label: 'Equipe', icon: Users },
        { kind: 'tab', id: 'auditoria', label: 'Auditoria', icon: History },
        { kind: 'tab', id: 'config', label: 'Configurações', icon: Settings },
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
        { kind: 'tab', id: 'relatorios', label: 'Relatórios', icon: BarChart3 },
        { kind: 'action', id: 'simular', label: 'Simular', icon: Calculator },
        { kind: 'tab', id: 'config', label: 'Configurações', icon: Settings },
      ];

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

  return (
    <>
      <div className="print:hidden min-h-dvh bg-[#09090B] text-white flex flex-col lg:flex-row">
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#0D0D11] border-r border-[#26262E] p-5 justify-between z-30 overflow-y-auto">
          <div className="space-y-7">
            <div className="px-2 space-y-1 overflow-hidden">
              <StoreBrand name={settings.storeName} className="text-xl flex" logoSize={26} />
              {settings.storeTagline && (
                <p className="text-xs text-zinc-500 truncate pl-8">{settings.storeTagline}</p>
              )}
            </div>

            <nav className="space-y-1" aria-label="Navegação principal">
              {desktopNavItems.map((item) => {
                const Icon = item.icon;
                if (item.kind === 'action') {
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => openSimulator(null)}
                      className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                        simulatorOpen
                          ? 'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 font-semibold'
                          : 'text-[#D4AF37] hover:bg-[#16161C]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                }
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#D4AF37] text-black font-semibold'
                        : 'text-zinc-400 hover:text-white hover:bg-[#16161C]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.badge !== undefined && (
                      <span
                        className={`text-[10px] font-mono-tabular font-bold px-1.5 py-0.5 rounded-full ${
                          active ? 'bg-black/20 text-black' : 'bg-[#D4AF37]/20 text-[#D4AF37]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="pt-4 border-t border-[#26262E] space-y-3">
            <div className="px-2">
              <p className="text-sm font-medium text-white truncate">{profile.displayName}</p>
              <p className="text-xs text-zinc-400 font-mono-tabular truncate">
                @{profile.username} · {isAdmin ? 'Admin' : 'Vendedor'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#16161C] hover:bg-[#22222A] text-zinc-300 hover:text-white text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </aside>

        <header className="lg:hidden sticky top-0 z-30 pt-safe bg-[#09090B]/92 backdrop-blur-md border-b border-[#26262E]">
          <div className="h-12 px-3.5 flex items-center justify-between gap-3">
            <StoreBrand
              name={settings.storeName}
              className="text-base sm:text-lg shrink-0 max-w-[54vw]"
              logoSize={22}
            />

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => signOut()}
                aria-label="Sair da conta"
                className="min-h-[44px] px-2.5 rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-[#16161C] flex items-center gap-1.5 transition-colors whitespace-nowrap active:scale-[0.97]"
              >
                <LogOut className="w-4 h-4 text-zinc-400 shrink-0" />
                <span className="font-medium">Sair</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 lg:pl-64 pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-10">
          <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7">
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
                onOpenWarranty={(sale) => setWarrantyTarget({ sale, justCompleted: false })}
              />
            )}

            {activeTab === 'equipe' && isAdmin && (
              <TeamView staff={staff} loading={loadingData} onNotify={notify} />
            )}

            {activeTab === 'auditoria' && isAdmin && (
              <AuditView logs={auditLogs} loading={loadingData} />
            )}

            {activeTab === 'config' && (
              <SettingsView
                settings={settings}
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
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#09090B]/95 backdrop-blur-md border-t border-[#26262E] pb-safe"
        >
          <div
            className={`grid h-14 items-center ${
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
                    className={`relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                      moreActive ? 'text-[#D4AF37]' : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {moreActive && (
                      <span
                        aria-hidden="true"
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-[#D4AF37]"
                      />
                    )}
                    <Icon className="w-[18px] h-[18px]" />
                    <span className="text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap">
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
                    className="relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-95"
                  >
                    <span
                      className={`w-9 h-6 rounded-xl flex items-center justify-center transition-colors ${
                        simulatorOpen
                          ? 'bg-[#E5C158] text-black ring-2 ring-[#D4AF37]/40'
                          : 'bg-[#D4AF37] text-black'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-semibold tracking-tight text-[#D4AF37] whitespace-nowrap">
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
                  className={`relative min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                    active ? 'text-[#D4AF37]' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-[#D4AF37]"
                    />
                  )}
                  <Icon className="w-[18px] h-[18px]" />
                  {item.badge !== undefined && (
                    <span className="absolute top-1 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-black text-[9px] font-mono-tabular font-bold flex items-center justify-center leading-none">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  )}
                  <span className="text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap">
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
          <div className="print:hidden fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] lg:bottom-6 right-3.5 left-3.5 sm:left-auto sm:w-[22rem] z-50 space-y-2 pointer-events-none">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                role="status"
                className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium border shadow-xl flex items-start gap-3 ${
                  toast.type === 'success'
                    ? 'bg-[#121216] border-[#D4AF37]/60 text-white'
                    : toast.type === 'error'
                      ? 'bg-red-950/95 border-red-700/80 text-red-100'
                      : 'bg-[#1A1A20] border-[#26262E] text-zinc-100'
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
            className="w-full rounded-t-3xl bg-[#121216] border-t border-[#26262E] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#26262E]">
              <h2 className="font-display text-base font-bold text-white">Mais opções</h2>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                aria-label="Fechar menu"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {(
                [
                  { id: 'equipe', label: 'Equipe', icon: Users },
                  { id: 'auditoria', label: 'Auditoria', icon: History },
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
                    className={`w-full min-h-[48px] px-4 rounded-xl border text-sm font-medium flex items-center gap-3 transition-colors ${
                      active
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-black font-semibold'
                        : 'bg-[#0D0D11] border-[#26262E] text-zinc-200 hover:border-zinc-500'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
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
