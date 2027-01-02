import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Ruler } from 'lucide-react';
import { matchGabaritoChartId } from '../data/gabaritoCharts';
import { matchIphoneScrewMapId } from '../data/iphoneScrewMaps';
import { GabaritoChartViewer } from './GabaritoChartViewer';
import { IphoneScrewMap } from './IphoneScrewMap';

type ScrewMapHubMode = 'gabarito' | 'tecnico';

interface ScrewMapHubProps {
  deviceModel?: string | null;
  storageScope?: string;
  contextLabel?: string;
  compactHeader?: boolean;
  onNotify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ScrewMapHub({
  deviceModel,
  storageScope = 'global',
  contextLabel,
  compactHeader = false,
  onNotify,
}: ScrewMapHubProps) {
  const [mode, setMode] = useState<ScrewMapHubMode>('gabarito');
  const [gabaritoId, setGabaritoId] = useState<string>(() =>
    matchGabaritoChartId(deviceModel)
  );
  const [svgModelId, setSvgModelId] = useState<string>(() =>
    matchIphoneScrewMapId(deviceModel)
  );

  useEffect(() => {
    if (deviceModel) {
      setGabaritoId(matchGabaritoChartId(deviceModel));
      setSvgModelId(matchIphoneScrewMapId(deviceModel));
    }
  }, [deviceModel]);

  const handleOpenTechnicalMap = (linkedSvgId: string) => {
    setSvgModelId(linkedSvgId);
    setMode('tecnico');
  };

  const handleGabaritoChange = (chartId: string, linkedSvgId: string) => {
    setGabaritoId(chartId);
    setSvgModelId(linkedSvgId);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 print:hidden">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#111114] border border-white/[0.08] w-fit max-w-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setMode('gabarito')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'gabarito'
                ? 'bg-[#D4AF37] text-black'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Gabarito Real (35)</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('tecnico')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              mode === 'tecnico'
                ? 'bg-[#D4AF37] text-black'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Ruler className="w-3.5 h-3.5 shrink-0" />
            <span>Mapa Técnico (mm)</span>
          </button>
        </div>

        <p className="text-[11px] text-zinc-500">
          {mode === 'gabarito'
            ? 'Pranchas reais de desmontagem do iPhone 6 ao 16 Pro Max'
            : 'Medidas em mm, tipo de chave e alertas de parafuso longo'}
        </p>
      </div>

      {mode === 'gabarito' ? (
        <GabaritoChartViewer
          initialChartId={gabaritoId}
          storageScope={storageScope}
          contextLabel={contextLabel}
          onSelectChartChange={handleGabaritoChange}
          onOpenTechnicalMap={handleOpenTechnicalMap}
          onNotify={onNotify}
        />
      ) : (
        <IphoneScrewMap
          initialModelId={svgModelId}
          storageScope={storageScope}
          contextLabel={contextLabel}
          compactHeader={compactHeader}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
