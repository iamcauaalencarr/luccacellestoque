import { useState } from 'react';
import { AlertTriangle, Check, Copy, ExternalLink, Globe, RefreshCw } from 'lucide-react';
import type { DeviceItem, StoreSettings } from '../types';
import { buildCatalogUrl } from '../utils/appRouting';
import { syncFullPublicCatalog } from '../services/catalogService';

interface CatalogShareCardProps {
  devices: DeviceItem[];
  settings: StoreSettings;
  isAdmin: boolean;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function CatalogShareCard({
  devices,
  settings,
  isAdmin,
  onNotify,
}: CatalogShareCardProps) {
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const catalogUrl = buildCatalogUrl();
  const availableCount = devices.filter((d) => d.status === 'disponivel').length;
  const missingPhone = !(settings.storePhone || '').replace(/\D/g, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(catalogUrl);
      setCopied(true);
      onNotify('success', 'Link da vitrine de clientes copiado.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('error', 'Não foi possível copiar o link.');
    }
  };

  const handleSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const result = await syncFullPublicCatalog(devices, settings);
      onNotify(
        'success',
        `Vitrine sincronizada: ${result.publishedCount} disponível(is) publicados${
          result.removedCount > 0 ? ` · ${result.removedCount} removido(s)` : ''
        }.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao sincronizar o catálogo público.';
      onNotify('error', msg);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <section className="bg-[#121216] border border-[#26262E] rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Globe className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <h2 className="font-display font-semibold text-base text-white">
              Vitrine Pública de Clientes (clientesluccacell)
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Espelho automático sem IMEI, notas internas ou dados de reservas. Apenas aparelhos disponíveis ({availableCount}) e taxas públicas são exibidos.
            </p>
          </div>
        </div>
      </div>

      {missingPhone && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2.5 text-xs text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Configure o <strong>Telefone / WhatsApp da Loja</strong> abaixo para ativar o botão direto de WhatsApp na vitrine.
          </span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#09090B] border border-[#26262E] flex items-center text-xs font-mono-tabular text-zinc-300 truncate">
          {catalogUrl}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copiado' : 'Copiar link'}</span>
          </button>
          <a
            href="/catalogo"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-white text-xs font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir vitrine</span>
          </a>
          {isAdmin && (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSync}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#D4AF37] hover:bg-[#E5C158] disabled:opacity-60 text-black text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Sincronizando...' : 'Sincronizar catálogo'}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
