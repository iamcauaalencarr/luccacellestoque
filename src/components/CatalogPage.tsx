import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { CatalogDeviceImage } from './CatalogDeviceImage';
import { CatalogDeviceModal } from './CatalogDeviceModal';
import {
  DEFAULT_PUBLIC_STORE_INFO,
  type DeviceCondition,
  type PublicCatalogItem,
  type PublicStoreInfo,
} from '../types';
import {
  subscribePublicCatalog,
  subscribePublicStoreInfo,
} from '../services/catalogService';
import { fetchPublicDeviceCoverPhoto } from '../services/devicePhotoService';
import { buildCatalogDeviceUrl } from '../utils/appRouting';
import {
  buildWhatsAppUrl,
  calculateInstallment,
  formatBRL,
  formatPhoneBR,
  formatStorage,
} from '../utils/formatters';
import {
  buildInstagramUrl,
  buildMapsSearchUrl,
  CATALOG_HERO_IMAGE,
  extractDeviceLine,
  getColorSwatchHex,
} from '../utils/catalogVisuals';

type SortOption = 'menor_preco' | 'maior_preco' | 'recentes' | 'modelo';
type PriceRangeId = 'todos' | 'ate_2500' | '2500_4000' | '4000_6000' | 'acima_6000';

const PRICE_RANGE_OPTIONS: Array<{ id: PriceRangeId; label: string }> = [
  { id: 'todos', label: 'Todos os preços' },
  { id: 'ate_2500', label: 'Até R$ 2.500' },
  { id: '2500_4000', label: 'R$ 2.500 a R$ 4.000' },
  { id: '4000_6000', label: 'R$ 4.000 a R$ 6.000' },
  { id: 'acima_6000', label: 'Acima de R$ 6.000' },
];

function getItemUpdatedMs(item: PublicCatalogItem): number {
  const ts = item.updatedAt;
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  return 0;
}

function matchesPriceRange(price: number, range: PriceRangeId): boolean {
  if (range === 'ate_2500') return price <= 2500;
  if (range === '2500_4000') return price > 2500 && price <= 4000;
  if (range === '4000_6000') return price > 4000 && price <= 6000;
  if (range === 'acima_6000') return price > 6000;
  return true;
}

function syncDeviceQueryParam(deviceId: string | null) {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (deviceId) {
    url.searchParams.set('aparelho', deviceId);
  } else {
    url.searchParams.delete('aparelho');
  }
  window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
}

function ProductCard({
  item,
  storeInfo,
  onSelect,
}: {
  item: PublicCatalogItem;
  storeInfo: PublicStoreInfo;
  onSelect: (item: PublicCatalogItem, activeColor: string) => void;
}) {
  const colors = useMemo(() => {
    if (item.condition === 'lacrado' && item.colorVariants && item.colorVariants.length > 0) {
      return item.colorVariants.filter((v) => v.quantity > 0);
    }
    return [{ color: item.color, quantity: 1 }];
  }, [item]);

  const [activeColor, setActiveColor] = useState(colors[0]?.color || item.color);
  const [userPickedColor, setUserPickedColor] = useState(false);
  const [coverPhotoUrl, setCoverPhotoUrl] = useState<string | null>(null);
  const [copiedCard, setCopiedCard] = useState(false);

  useEffect(() => {
    setActiveColor(colors[0]?.color || item.color);
    setUserPickedColor(false);
  }, [item.deviceId, item.color, colors]);

  useEffect(() => {
    if (!item.hasRealPhotos) {
      setCoverPhotoUrl(null);
      return;
    }
    let cancelled = false;
    fetchPublicDeviceCoverPhoto(item.deviceId).then((url) => {
      if (!cancelled) setCoverPhotoUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [item.deviceId, item.hasRealPhotos]);

  const installment12 = useMemo(
    () =>
      calculateInstallment(
        item.price,
        12,
        storeInfo.installmentRates,
        storeInfo.passCardFeeToCustomer,
        storeInfo.cardFeeCalculationMode
      ),
    [item.price, storeInfo.installmentRates, storeInfo.passCardFeeToCustomer, storeInfo.cardFeeCalculationMode]
  );

  const conditionLabel = item.condition === 'lacrado' ? 'Lacrado' : 'Seminovo';
  const secondaryMeta =
    item.condition === 'lacrado'
      ? item.totalStock === 1
        ? '1 unidade'
        : `${item.totalStock} unidades`
      : `Bateria ${item.batteryHealth}%`;

  const displayOverrideUrl =
    userPickedColor && item.condition === 'lacrado' ? null : coverPhotoUrl;

  const deviceUrl = buildCatalogDeviceUrl(item.deviceId);
  const directMessage = [
    `Olá! Vi no catálogo da ${storeInfo.storeName} e tenho interesse:`,
    `*${item.model} — ${formatStorage(item.storageGb)}* (${conditionLabel})`,
    `Cor: ${activeColor}`,
    `Pix: *${formatBRL(item.price)}* · 12x de ${formatBRL(installment12.installmentValue)} (Visa/MC)`,
    ...(deviceUrl.startsWith('http') ? [deviceUrl] : []),
    'Ainda está disponível?',
  ].join('\n');
  const whatsAppUrl = buildWhatsAppUrl(storeInfo.storePhone, directMessage);

  const handleCopyFallback = async () => {
    try {
      await navigator.clipboard.writeText(directMessage);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 1800);
    } catch {
      setCopiedCard(false);
    }
  };

  return (
    <article className="group w-full h-full flex flex-col rounded-2xl bg-[#111114] border border-white/[0.08] hover:border-[#D4AF37]/45 overflow-hidden transition-all duration-150 hover:-translate-y-0.5">
      <button
        type="button"
        onClick={() => onSelect(item, activeColor)}
        className="text-left w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4AF37]"
      >
        <div className="aspect-[4/3] w-full bg-[#0B0B0E] border-b border-white/[0.06] overflow-hidden relative flex items-center justify-center">
          <CatalogDeviceImage
            model={item.model}
            color={activeColor}
            overrideUrl={displayOverrideUrl}
            variant="card"
          />
        </div>
      </button>

      <div className="flex-1 flex flex-col p-4 sm:p-5 gap-3">
        <button
          type="button"
          onClick={() => onSelect(item, activeColor)}
          className="text-left space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-lg"
        >
          <p className="text-xs text-zinc-400">
            {conditionLabel} · {formatStorage(item.storageGb)} · {secondaryMeta}
          </p>
          <h3 className="font-display text-lg font-semibold text-white tracking-tight leading-snug line-clamp-2 group-hover:text-[#F3D576] transition-colors">
            {item.model}
          </h3>
        </button>

        {/* Interactive color selector directly on card */}
        <div className="flex items-center gap-2 min-w-0">
          {colors.length > 1 ? (
            <div className="flex items-center gap-1.5 shrink-0" role="group" aria-label="Escolher cor">
              {colors.slice(0, 5).map((v) => {
                const isSelected = v.color === activeColor;
                return (
                  <button
                    key={v.color}
                    type="button"
                    title={v.color}
                    aria-label={`Ver cor ${v.color}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      setActiveColor(v.color);
                      setUserPickedColor(true);
                    }}
                    className={`w-5 h-5 rounded-full transition-all flex items-center justify-center ${
                      isSelected
                        ? 'ring-2 ring-[#D4AF37] ring-offset-2 ring-offset-[#111114]'
                        : 'ring-1 ring-white/25 hover:ring-white/60'
                    }`}
                    style={{ backgroundColor: getColorSwatchHex(v.color, item.model) }}
                  />
                );
              })}
            </div>
          ) : (
            <span
              className="w-3.5 h-3.5 rounded-full border border-[#111114] ring-1 ring-white/25 shrink-0"
              style={{ backgroundColor: getColorSwatchHex(activeColor, item.model) }}
              aria-hidden="true"
            />
          )}
          <span className="text-xs text-zinc-400 truncate">{activeColor}</span>
        </div>

        {/* Price baseline & direct actions aligned across row */}
        <div className="mt-auto pt-3.5 border-t border-white/[0.06] flex items-end justify-between gap-2.5">
          <button
            type="button"
            onClick={() => onSelect(item, activeColor)}
            className="text-left min-w-0 focus-visible:outline-none"
          >
            <p className="text-[11px] text-zinc-500">À vista / Pix</p>
            <p className="font-mono-tabular text-xl font-bold text-white leading-tight">
              {formatBRL(item.price)}
            </p>
            <p className="text-[11px] text-zinc-400 font-mono-tabular pt-0.5 truncate">
              12x de {formatBRL(installment12.installmentValue)}{' '}
              <span className="text-zinc-500">(Visa/MC)</span>
            </p>
          </button>

          <div className="flex items-center gap-1.5 shrink-0 pb-0.5">
            {whatsAppUrl ? (
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Chamar no WhatsApp sobre ${item.model}`}
                title="Chamar no WhatsApp"
                className="w-10 h-10 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black flex items-center justify-center transition-colors shrink-0"
              >
                <MessageCircle className="w-4 h-4" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleCopyFallback}
                aria-label={`Copiar interesse em ${item.model}`}
                title="Copiar mensagem"
                className="w-10 h-10 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black flex items-center justify-center transition-colors shrink-0"
              >
                {copiedCard ? <Check className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelect(item, activeColor)}
              aria-label={`Ver detalhes de ${item.model}`}
              className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-zinc-100 inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Detalhes</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function CatalogPage() {
  const [items, setItems] = useState<PublicCatalogItem[]>([]);
  const [storeInfo, setStoreInfo] = useState<PublicStoreInfo>(DEFAULT_PUBLIC_STORE_INFO);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [conditionFilter, setConditionFilter] = useState<'todos' | DeviceCondition>('todos');
  const [storageFilter, setStorageFilter] = useState<number | 'todos'>('todos');
  const [lineFilter, setLineFilter] = useState<string>('todos');
  const [colorFilter, setColorFilter] = useState<string>('todas');
  const [priceRange, setPriceRange] = useState<PriceRangeId>('todos');
  const [sortBy, setSortBy] = useState<SortOption>('menor_preco');

  const [selectedItem, setSelectedItem] = useState<PublicCatalogItem | null>(null);
  const [selectedInitialColor, setSelectedInitialColor] = useState<string | undefined>(undefined);
  const [deepLinkChecked, setDeepLinkChecked] = useState(false);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);

    const unsubStore = subscribePublicStoreInfo((info) => {
      setStoreInfo(info);
    });

    const unsubCatalog = subscribePublicCatalog(
      (data) => {
        setItems(data);
        setLoading(false);
        setLoadError(null);
      },
      () => {
        setLoadError('Não foi possível carregar o estoque agora. Verifique sua conexão e tente novamente.');
        setLoading(false);
      }
    );

    return () => {
      unsubStore();
      unsubCatalog();
    };
  }, [retryTick]);

  // Open device modal automatically when visited via ?aparelho=<id>
  useEffect(() => {
    if (loading || deepLinkChecked) return;
    setDeepLinkChecked(true);
    if (typeof window === 'undefined') return;
    const requestedId = new URLSearchParams(window.location.search).get('aparelho');
    if (!requestedId) return;
    const match = items.find((i) => i.deviceId === requestedId);
    if (match) {
      setSelectedItem(match);
      setSelectedInitialColor(undefined);
    }
  }, [loading, deepLinkChecked, items]);

  useEffect(() => {
    document.title = `${storeInfo.storeName} — Estoque disponível`;
  }, [storeInfo.storeName]);

  const storageOptions = useMemo(() => {
    const found = new Set<number>();
    items.forEach((item) => found.add(item.storageGb));
    const defaults = [64, 128, 256, 512, 1024];
    const combined = Array.from(new Set([...found, ...(found.size === 0 ? defaults : [])]));
    return combined.sort((a, b) => a - b);
  }, [items]);

  const lineOptions = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      const line = extractDeviceLine(item.model);
      counts.set(line, (counts.get(line) || 0) + 1);
    });
    return Array.from(counts.keys()).sort((a, b) => b.localeCompare(a, 'pt-BR', { numeric: true }));
  }, [items]);

  const colorOptions = useMemo(() => {
    const found = new Set<string>();
    items.forEach((item) => {
      if (item.condition === 'lacrado' && item.colorVariants && item.colorVariants.length > 0) {
        item.colorVariants.forEach((v) => {
          if (v.quantity > 0) found.add(v.color);
        });
      } else {
        found.add(item.color);
      }
    });
    return Array.from(found).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [items]);

  const filteredItems = useMemo(() => {
    const needle = searchQuery.trim().toLocaleLowerCase('pt-BR');
    const matches = items.filter((item) => {
      if (conditionFilter !== 'todos' && item.condition !== conditionFilter) return false;
      if (storageFilter !== 'todos' && item.storageGb !== storageFilter) return false;
      if (lineFilter !== 'todos' && extractDeviceLine(item.model) !== lineFilter) return false;
      if (!matchesPriceRange(item.price, priceRange)) return false;
      if (colorFilter !== 'todas') {
        const target = colorFilter.toLocaleLowerCase('pt-BR');
        const availableColors =
          item.condition === 'lacrado' && item.colorVariants && item.colorVariants.length > 0
            ? item.colorVariants.filter((v) => v.quantity > 0).map((v) => v.color.toLocaleLowerCase('pt-BR'))
            : [item.color.toLocaleLowerCase('pt-BR')];
        if (!availableColors.includes(target)) return false;
      }
      if (needle) {
        const variantColors = (item.colorVariants || []).map((v) => v.color).join(' ');
        const haystack = `${item.model} ${item.color} ${variantColors} ${formatStorage(item.storageGb)}`.toLocaleLowerCase('pt-BR');
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });

    return [...matches].sort((a, b) => {
      if (sortBy === 'menor_preco') return a.price - b.price;
      if (sortBy === 'maior_preco') return b.price - a.price;
      if (sortBy === 'modelo') return a.model.localeCompare(b.model, 'pt-BR');
      return getItemUpdatedMs(b) - getItemUpdatedMs(a);
    });
  }, [items, searchQuery, conditionFilter, storageFilter, lineFilter, colorFilter, priceRange, sortBy]);

  const stats = useMemo(() => {
    const totalUnits = items.reduce((sum, i) => sum + Math.max(1, i.totalStock), 0);
    const lacrados = items
      .filter((i) => i.condition === 'lacrado')
      .reduce((sum, i) => sum + Math.max(1, i.totalStock), 0);
    const seminovos = items.filter((i) => i.condition === 'seminovo').length;
    return { totalUnits, lacrados, seminovos };
  }, [items]);

  const generalWhatsAppUrl = buildWhatsAppUrl(
    storeInfo.storePhone,
    `Olá! Vim pelo catálogo da ${storeInfo.storeName} e gostaria de tirar uma dúvida sobre os aparelhos disponíveis.`
  );
  const instagramLink = buildInstagramUrl(storeInfo.storeInstagram);
  const mapsUrl = buildMapsSearchUrl(storeInfo.storeAddress);

  const handleOpenDevice = (item: PublicCatalogItem, activeColor?: string) => {
    setSelectedItem(item);
    setSelectedInitialColor(activeColor);
    syncDeviceQueryParam(item.deviceId);
  };

  const handleCloseDevice = () => {
    setSelectedItem(null);
    setSelectedInitialColor(undefined);
    syncDeviceQueryParam(null);
  };

  const clearFilters = () => {
    setSearchQuery('');
    setConditionFilter('todos');
    setStorageFilter('todos');
    setLineFilter('todos');
    setColorFilter('todas');
    setPriceRange('todos');
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    conditionFilter !== 'todos' ||
    storageFilter !== 'todos' ||
    lineFilter !== 'todos' ||
    colorFilter !== 'todas' ||
    priceRange !== 'todos';

  return (
    <div className="min-h-dvh bg-[#09090B] text-white flex flex-col">
      {/* Top Bar Contract: strictly 3 zones */}
      <header className="sticky top-0 z-40 h-16 bg-[#09090B]/92 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
          <a
            href="#topo"
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <BrandLogo size={22} className="shrink-0" />
            <span>
              {storeInfo.storeName.split(' ').slice(0, -1).join(' ')}{' '}
              <span className="text-[#D4AF37]">
                {storeInfo.storeName.split(' ').slice(-1)[0]}
              </span>
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
            <a href="#estoque" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Estoque
            </a>
            <a href="#garantia" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Garantia
            </a>
            <a href="#contato" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Contato
            </a>
          </nav>

          {generalWhatsAppUrl ? (
            <a
              href={generalWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
          ) : (
            <a
              href="#estoque"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Ver estoque</span>
            </a>
          )}
        </div>
      </header>

      <main id="topo" className="flex-1">
        {/* Compact mobile-first Hero Showcase */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-6 sm:pt-9 sm:pb-10">
          <div className="grid lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-3.5 sm:space-y-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#E5C158]">
                  <span>Catálogo em tempo real</span>
                  <span className="text-zinc-600" aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-zinc-300">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>Aceitamos seu usado na troca</span>
                  </span>
                </div>
                <h1
                  className="font-display font-bold tracking-tight text-white leading-[1.08]"
                  style={{ fontSize: 'clamp(1.7rem, 3.8vw, 3.1rem)' }}
                >
                  Lacrados e seminovos prontos para você
                </h1>
                <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-xl">
                  {storeInfo.storeTagline || 'Valores à vista no Pix ou em até 12x no cartão, com garantia e atendimento direto.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <a
                  href="#estoque"
                  className="min-h-[44px] sm:min-h-[48px] px-5 sm:px-6 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <span>Ver estoque</span>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </a>
                {generalWhatsAppUrl && (
                  <a
                    href={generalWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] sm:min-h-[48px] px-4 sm:px-5 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Falar no WhatsApp</span>
                  </a>
                )}
              </div>

              {!loading && !loadError && items.length > 0 && (
                <p className="text-xs text-zinc-400 font-mono-tabular">
                  {stats.totalUnits} {stats.totalUnits === 1 ? 'unidade' : 'unidades'} ·{' '}
                  {stats.lacrados} {stats.lacrados === 1 ? 'lacrado' : 'lacrados'} ·{' '}
                  {stats.seminovos} {stats.seminovos === 1 ? 'seminovo' : 'seminovos'} ·{' '}
                  Garantia até {storeInfo.warrantyDaysLacrado} dias
                </p>
              )}
            </div>

            <div className="hidden sm:block lg:col-span-5">
              <div className="aspect-[16/10] max-h-[280px] w-full rounded-3xl overflow-hidden bg-[#111114] border border-white/[0.08] relative">
                {!heroImgFailed ? (
                  <img
                    src={CATALOG_HERO_IMAGE}
                    alt={`Vitrine ${storeInfo.storeName}`}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#18181D] to-[#09090B]">
                    <BrandLogo size={64} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Live Stock Section */}
        <section
          id="estoque"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 border-t border-white/[0.06]"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Estoque disponível
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">
                Troque a cor no card ou chame direto no WhatsApp. Valores em 12x usam tabela Visa/MC.
              </p>
            </div>
            {!loading && !loadError && (
              <p className="text-xs text-zinc-400 font-mono-tabular whitespace-nowrap shrink-0">
                {filteredItems.length} {filteredItems.length === 1 ? 'resultado' : 'resultados'}
              </p>
            )}
          </div>

          {/* Filter Toolbar */}
          <div className="space-y-3 mb-7">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* Search */}
              <div className="md:col-span-6 lg:col-span-3 relative">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar modelo ou cor..."
                  aria-label="Buscar aparelhos no estoque"
                  className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#111114] border border-white/[0.09] focus:border-[#D4AF37] text-sm text-white placeholder:text-zinc-500 focus:outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-zinc-400 hover:text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Condition segmented buttons */}
              <div className="md:col-span-6 lg:col-span-3 flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08]">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'lacrado', label: 'Lacrado' },
                    { id: 'seminovo', label: 'Seminovo' },
                  ] as const
                ).map((opt) => {
                  const active = conditionFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setConditionFilter(opt.id)}
                      className={`flex-1 h-9 px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#D4AF37] text-black'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Price range selector */}
              <div className="md:col-span-4 lg:col-span-2">
                <select
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value as PriceRangeId)}
                  aria-label="Filtrar por faixa de preço"
                  className="w-full h-11 px-3 rounded-xl bg-[#111114] border border-white/[0.09] focus:border-[#D4AF37] text-xs sm:text-sm text-white focus:outline-none appearance-none cursor-pointer"
                >
                  {PRICE_RANGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Color selector */}
              <div className="md:col-span-4 lg:col-span-2">
                <select
                  value={colorFilter}
                  onChange={(e) => setColorFilter(e.target.value)}
                  aria-label="Filtrar por cor"
                  className="w-full h-11 px-3 rounded-xl bg-[#111114] border border-white/[0.09] focus:border-[#D4AF37] text-xs sm:text-sm text-white focus:outline-none appearance-none cursor-pointer"
                >
                  <option value="todas">Todas cores</option>
                  {colorOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {/* Sort selector */}
              <div className="md:col-span-4 lg:col-span-2 relative">
                <ArrowUpDown className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Ordenar aparelhos"
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-[#111114] border border-white/[0.09] focus:border-[#D4AF37] text-xs sm:text-sm text-white focus:outline-none appearance-none cursor-pointer"
                >
                  <option value="menor_preco">Menor preço</option>
                  <option value="maior_preco">Maior preço</option>
                  <option value="recentes">Mais recentes</option>
                  <option value="modelo">Modelo (A–Z)</option>
                </select>
              </div>
            </div>

            {/* Line / Series quick filter row (when 2+ lines exist) */}
            {lineOptions.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                <span className="text-xs text-zinc-500 whitespace-nowrap shrink-0 pr-1">
                  Linha:
                </span>
                <button
                  type="button"
                  onClick={() => setLineFilter('todos')}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    lineFilter === 'todos'
                      ? 'bg-[#D4AF37]/15 text-[#F3D576] border-[#D4AF37]/60'
                      : 'bg-[#111114] text-zinc-400 border-white/[0.08] hover:text-white'
                  }`}
                >
                  Todas
                </button>
                {lineOptions.map((line) => {
                  const active = lineFilter === line;
                  return (
                    <button
                      key={line}
                      type="button"
                      onClick={() => setLineFilter(line)}
                      className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#D4AF37]/15 text-[#F3D576] border-[#D4AF37]/60'
                          : 'bg-[#111114] text-zinc-400 border-white/[0.08] hover:text-white'
                      }`}
                    >
                      {line}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Storage capacity filter row */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <span className="text-xs text-zinc-500 whitespace-nowrap shrink-0 pr-1">
                Memória:
              </span>
              <button
                type="button"
                onClick={() => setStorageFilter('todos')}
                className={`h-8 px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  storageFilter === 'todos'
                    ? 'bg-white text-black border-white'
                    : 'bg-[#111114] text-zinc-400 border-white/[0.08] hover:text-white hover:border-white/[0.18]'
                }`}
              >
                Todas
              </button>
              {storageOptions.map((gb) => {
                const active = storageFilter === gb;
                return (
                  <button
                    key={gb}
                    type="button"
                    onClick={() => setStorageFilter(gb)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium font-mono-tabular border transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-black border-white'
                        : 'bg-[#111114] text-zinc-400 border-white/[0.08] hover:text-white hover:border-white/[0.18]'
                    }`}
                  >
                    {formatStorage(gb)}
                  </button>
                );
              })}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="h-8 px-3 rounded-lg text-xs font-medium text-[#E5C158] hover:text-[#F3D576] whitespace-nowrap shrink-0 ml-auto"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>

          {/* Content States */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-[#111114] border border-white/[0.06] overflow-hidden"
                >
                  <div className="aspect-[4/3] w-full skeleton-shimmer" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-32 rounded skeleton-shimmer" />
                    <div className="h-5 w-48 rounded skeleton-shimmer" />
                    <div className="h-7 w-28 rounded skeleton-shimmer mt-4" />
                  </div>
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 sm:p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 mx-auto flex items-center justify-center">
                <WifiOff className="w-6 h-6" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="text-lg font-semibold text-white">Sem conexão no momento</h3>
                <p className="text-sm text-zinc-400 leading-relaxed">{loadError}</p>
              </div>
              <button
                type="button"
                onClick={() => setRetryTick((prev) => prev + 1)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-sm font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl bg-[#111114] border border-white/[0.08] p-8 sm:p-12 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.05] text-zinc-400 mx-auto flex items-center justify-center">
                <Smartphone className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-lg font-semibold text-white">
                  {hasActiveFilters
                    ? 'Nenhum aparelho encontrado com esses filtros'
                    : 'Catálogo sendo atualizado'}
                </h3>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {hasActiveFilters
                    ? 'Tente ajustar a linha, cor, memória ou faixa de preço para ver outras opções.'
                    : 'No momento não há aparelhos publicados na vitrine. Fale com nossa equipe no WhatsApp para consultar disponibilidade.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium transition-colors"
                  >
                    Limpar filtros
                  </button>
                )}
                {generalWhatsAppUrl && (
                  <a
                    href={generalWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Consultar no WhatsApp</span>
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {filteredItems.map((item) => (
                <ProductCard
                  key={item.deviceId}
                  item={item}
                  storeInfo={storeInfo}
                  onSelect={handleOpenDevice}
                />
              ))}
            </div>
          )}
        </section>

        {/* Warranty & Store Trust Section */}
        <section
          id="garantia"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 border-t border-white/[0.06]"
        >
          <div className="grid md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#E5C158] text-sm font-semibold">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Aparelhos Lacrados</span>
              </div>
              <p className="font-mono-tabular text-2xl font-bold text-white">
                {storeInfo.warrantyDaysLacrado} dias de garantia
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Unidades novas, lacradas de fábrica, com nota de garantia emitida na retirada.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#E5C158] text-sm font-semibold">
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>Seminovos Revisados</span>
              </div>
              <p className="font-mono-tabular text-2xl font-bold text-white">
                {storeInfo.warrantyDaysSeminovo} dias de garantia
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Saúde da bateria informada de forma transparente e fotos reais quando disponíveis.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-[#E5C158] text-sm font-semibold">
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span>Troca & Atendimento</span>
              </div>
              <p className="text-2xl font-bold text-white">Avaliação na hora</p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {storeInfo.warrantyTerms ||
                  'Garantia cobre defeitos de hardware. Não cobre queda, tela trincada, oxidação ou mau uso.'}
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with clickable address, hours, Instagram & WhatsApp */}
      <footer
        id="contato"
        className="border-t border-white/[0.08] bg-[#0B0B0E]"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 font-display text-base font-bold text-white">
              <BrandLogo size={20} />
              <span>{storeInfo.storeName}</span>
            </div>
            {storeInfo.whatsappListFooter && (
              <p className="text-xs text-zinc-400 max-w-md">{storeInfo.whatsappListFooter}</p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
              {storeInfo.storeAddress && mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#E5C158] transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{storeInfo.storeAddress}</span>
                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                </a>
              )}
              {storeInfo.storeHours && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{storeInfo.storeHours}</span>
                </span>
              )}
              {instagramLink && (
                <a
                  href={instagramLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#E5C158] transition-colors"
                >
                  <Instagram className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                  <span>{instagramLink.handle}</span>
                </a>
              )}
              {storeInfo.storePhone && (
                <span className="font-mono-tabular text-zinc-500">
                  {formatPhoneBR(storeInfo.storePhone)}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            {generalWhatsAppUrl && (
              <a
                href={generalWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] text-black text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Falar no WhatsApp</span>
              </a>
            )}
            <p className="text-xs text-zinc-500 whitespace-nowrap">
              © {new Date().getFullYear()} {storeInfo.storeName}
            </p>
          </div>
        </div>
      </footer>

      <CatalogDeviceModal
        item={selectedItem}
        storeInfo={storeInfo}
        initialColor={selectedInitialColor}
        onClose={handleCloseDevice}
      />
    </div>
  );
}
