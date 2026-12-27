import React from 'react';
import type { DeviceItem, LabelStyleId } from '../types';
import { formatBRL, formatDeviceModelName, formatStorage, formatTitleName } from '../utils/formatters';
import { encodeCode128B } from '../utils/barcode';
import type { LabelPreset } from '../utils/niimbotLabelCanvas';

export interface BarcodeBar {
  x: number;
  w: number;
}

export function buildBarcodeData(shortCode: string): {
  bars: BarcodeBar[];
  totalUnits: number;
} {
  const encoded = encodeCode128B(shortCode || 'LUCCACELL');
  let svgX = 0;
  const bars: BarcodeBar[] = [];
  for (const mod of encoded.modules) {
    if (mod.isBar) {
      bars.push({ x: svgX, w: mod.width });
    }
    svgX += mod.width;
  }
  return { bars, totalUnits: encoded.totalUnits };
}

export interface ThermalLabelMarkupProps {
  device: DeviceItem;
  preset: LabelPreset;
  styleId: LabelStyleId;
  storeHeading: string;
  showStore: boolean;
  showPrice: boolean;
  showBarcode: boolean;
  shortCode: string;
  barcodeBars: BarcodeBar[];
  totalUnits: number;
  isPrintMode?: boolean;
  /** Formatted 12x Elo installment value (e.g. "R$ 280,18") for boutique_elo template. */
  elo12xFormatted?: string;
  /** Formatted total payable in 12x Elo (e.g. "R$ 3.362,16") for boutique_elo template. */
  elo12xTotalFormatted?: string;
}

export function ThermalLabelMarkup({
  device,
  preset,
  styleId,
  storeHeading,
  showStore,
  showPrice,
  showBarcode,
  shortCode,
  barcodeBars,
  totalUnits,
  isPrintMode = false,
  elo12xFormatted,
  elo12xTotalFormatted,
}: ThermalLabelMarkupProps) {
  const formattedModel = formatDeviceModelName(device.model);
  const formattedColor = formatTitleName(device.color);
  const conditionText = device.condition === 'lacrado' ? 'LACRADO' : 'SEMINOVO';
  const specsText =
    device.condition === 'lacrado'
      ? `${formatStorage(device.storageGb)} · ${formattedColor}`
      : `${formatStorage(device.storageGb)} · ${formattedColor} · Bat. ${device.batteryHealth}%`;
  const priceText = formatBRL(device.price);
  const isMini = !preset.compact && preset.widthMm <= 35;
  const eloText = elo12xFormatted || formatBRL(device.price / 12);
  const eloTotalText = elo12xTotalFormatted || formatBRL(device.price);

  const BarcodeSvg = ({ heightClass }: { heightClass: string }) => (
    <svg
      viewBox={`0 0 ${totalUnits} 24`}
      preserveAspectRatio="none"
      className={`w-full ${heightClass}`}
    >
      {barcodeBars.map((b, idx) => (
        <rect key={idx} x={b.x} y={0} width={b.w} height={24} fill="#000000" />
      ))}
    </svg>
  );

  // 1. Compact strip (D11 / D110)
  if (preset.compact) {
    const hasBorder =
      styleId === 'boutique' || styleId === 'boutique_elo' || styleId === 'ficha';
    const isEloCompact = styleId === 'boutique_elo';
    return (
      <div
        className={`w-full h-full flex flex-col justify-between text-black bg-white ${
          hasBorder ? 'border-[1.5px] border-black rounded-md px-2 py-1' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span
            className={`font-display font-extrabold leading-none truncate ${
              isPrintMode ? 'text-[8pt]' : 'text-xs'
            }`}
          >
            {formattedModel}
          </span>
          <span
            className={`font-mono-tabular font-extrabold leading-none whitespace-nowrap ${
              styleId === 'vitrine' ? 'bg-black text-white px-1.5 py-0.5 rounded' : ''
            } ${isPrintMode ? 'text-[7.2pt]' : 'text-[10.5px]'}`}
          >
            {showPrice
              ? isEloCompact
                ? `12x de ${eloText} ELO`
                : priceText
              : conditionText}
          </span>
        </div>

        <p
          className={`font-medium text-zinc-900 leading-none truncate ${
            isPrintMode ? 'text-[6pt]' : 'text-[10px]'
          }`}
        >
          {showPrice && isEloCompact
            ? `${priceText} à vista · Total no cartão: ${eloTotalText}`
            : `${specsText}${showPrice ? ` · ${conditionText}` : ` · ${shortCode}`}`}
        </p>

        {showBarcode && <BarcodeSvg heightClass={isPrintMode ? 'h-[3mm]' : 'h-3.5'} />}
      </div>
    );
  }

  // 2. Boutique Tarja & Boutique Elo 12x (Full-width black header banner + outer rounded border)
  if (styleId === 'boutique' || styleId === 'boutique_elo') {
    const isEloMode = styleId === 'boutique_elo';
    return (
      <div className="w-full h-full border-[1.5px] border-black rounded-lg overflow-hidden flex flex-col justify-between bg-white text-black">
        <div
          className={`bg-black text-white flex items-center justify-between gap-1.5 ${
            isMini ? 'px-1.5 py-[2px]' : 'px-2.5 py-1'
          }`}
        >
          <div className="flex items-center gap-1 min-w-0">
            {isEloMode && showStore && (
              <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className={`shrink-0 ${
                  isPrintMode ? (isMini ? 'w-[2.6mm] h-[2.6mm]' : 'w-[3.4mm] h-[3.4mm]') : isMini ? 'w-3 h-3' : 'w-4 h-4'
                }`}
              >
                <path
                  fill="#FFFFFF"
                  d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09z"
                />
                <path
                  fill="#FFFFFF"
                  d="M12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
                />
                <g transform="translate(11.3 14.3) rotate(-38)">
                  <line
                    x1="-4.1"
                    y1="0"
                    x2="3.2"
                    y2="0"
                    stroke="#000000"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="3.8" cy="0" r="1.9" fill="#000000" />
                  <circle cx="4.8" cy="0" r="0.95" fill="#FFFFFF" />
                  <circle cx="-4.1" cy="0" r="0.75" fill="#FFFFFF" />
                </g>
              </svg>
            )}
            <span
              className={`font-display font-extrabold tracking-tight leading-none truncate min-w-0 ${
                isPrintMode ? (isMini ? 'text-[4.8pt]' : 'text-[6.2pt]') : isMini ? 'text-[9px]' : 'text-[10.5px]'
              }`}
            >
              {showStore ? storeHeading : shortCode}
            </span>
          </div>
          <span
            className={`font-bold leading-none shrink-0 whitespace-nowrap ${
              isPrintMode ? (isMini ? 'text-[4.4pt]' : 'text-[5.5pt]') : isMini ? 'text-[8px]' : 'text-[9.5px]'
            }`}
          >
            {conditionText}
          </span>
        </div>

        <div
          className={`flex-1 min-h-0 flex flex-col justify-between ${
            isMini ? 'px-1.5 py-0.5' : 'px-2.5 py-1'
          }`}
        >
          <div className="min-w-0">
            <p
              className={`font-display font-extrabold leading-tight truncate ${
                isPrintMode ? (isMini ? 'text-[7pt]' : 'text-[9.2pt]') : isMini ? 'text-[11px]' : 'text-sm'
              }`}
            >
              {formattedModel}
            </p>
            <p
              className={`font-medium leading-tight truncate ${
                isPrintMode ? (isMini ? 'text-[4.6pt]' : 'text-[6.2pt]') : isMini ? 'text-[8.5px]' : 'text-[10px]'
              }`}
            >
              {specsText}
            </p>
          </div>

          {showPrice && isEloMode ? (
            <div className="space-y-[2px]">
              <div className="flex items-center justify-between gap-1.5 min-w-0">
                <div className="min-w-0 leading-none">
                  <span
                    className={`block font-bold uppercase tracking-wide ${
                      isPrintMode ? (isMini ? 'text-[3.4pt]' : 'text-[4.4pt]') : isMini ? 'text-[6px]' : 'text-[7.5px]'
                    }`}
                  >
                    À vista
                  </span>
                  <span
                    className={`block font-display font-extrabold whitespace-nowrap mt-[1px] ${
                      isPrintMode
                        ? isMini
                          ? 'text-[6.2pt]'
                          : 'text-[8.6pt]'
                        : isMini
                          ? 'text-[10.5px]'
                          : 'text-[13.5px]'
                    }`}
                  >
                    {priceText}
                  </span>
                </div>

                <div
                  className={`bg-black text-white rounded-md flex flex-col items-center justify-center shrink-0 leading-none ${
                    isMini ? 'px-1.5 py-1' : 'px-2.5 py-1.5'
                  }`}
                >
                  <span
                    className={`font-bold uppercase tracking-tight whitespace-nowrap ${
                      isPrintMode ? (isMini ? 'text-[3.1pt]' : 'text-[4pt]') : isMini ? 'text-[5.5px]' : 'text-[6.8px]'
                    }`}
                  >
                    Cartão Elo · 12x
                  </span>
                  <span
                    className={`font-display font-extrabold whitespace-nowrap mt-[1px] ${
                      isPrintMode
                        ? isMini
                          ? 'text-[5.2pt]'
                          : 'text-[7.4pt]'
                        : isMini
                          ? 'text-[9px]'
                          : 'text-[11.5px]'
                    }`}
                  >
                    {eloText}
                  </span>
                </div>
              </div>

              <p
                className={`font-semibold leading-none truncate ${
                  isPrintMode ? (isMini ? 'text-[4.6pt]' : 'text-[6.2pt]') : isMini ? 'text-[8px]' : 'text-[10px]'
                }`}
              >
                Total no cartão: {eloTotalText}
              </p>
            </div>
          ) : showPrice ? (
            <div className="flex items-baseline justify-between gap-1 min-w-0">
              <span
                className={`font-mono-tabular font-extrabold leading-none whitespace-nowrap ${
                  isPrintMode ? (isMini ? 'text-[7.6pt]' : 'text-[10.5pt]') : isMini ? 'text-xs' : 'text-base'
                }`}
              >
                {priceText}
              </span>
              {device.notes && (
                <span
                  className={`truncate max-w-[45%] ${
                    isPrintMode ? 'text-[4.5pt]' : 'text-[8.5px]'
                  }`}
                >
                  {device.notes}
                </span>
              )}
            </div>
          ) : null}

          {showBarcode && (
            <div className="flex flex-col items-center">
              <BarcodeSvg
                heightClass={
                  isPrintMode
                    ? isMini
                      ? isEloMode
                        ? 'h-[2.2mm]'
                        : 'h-[2.8mm]'
                      : isEloMode
                        ? 'h-[3.6mm]'
                        : 'h-[4.6mm]'
                    : isMini
                      ? 'h-3'
                      : isEloMode
                        ? 'h-4.5'
                        : 'h-6'
                }
              />
              <span
                className={`font-mono-tabular font-semibold leading-none mt-[1px] ${
                  isPrintMode ? 'text-[4pt]' : 'text-[8px]'
                }`}
              >
                {shortCode}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Vitrine Preço (Inverted high-impact black price pill)
  if (styleId === 'vitrine') {
    return (
      <div
        className={`w-full h-full border-[1.5px] border-black rounded-lg flex flex-col justify-between bg-white text-black overflow-hidden ${
          isMini ? 'p-1.5' : 'p-2.5'
        }`}
      >
        <div className="flex items-center justify-between gap-1 min-w-0">
          <span
            className={`font-display font-extrabold tracking-tight leading-none truncate ${
              isPrintMode ? (isMini ? 'text-[5pt]' : 'text-[6.8pt]') : isMini ? 'text-[9px]' : 'text-[11px]'
            }`}
          >
            {showStore ? storeHeading : shortCode}
          </span>
          <span
            className={`font-bold leading-none shrink-0 ${
              isPrintMode ? (isMini ? 'text-[4.8pt]' : 'text-[6.2pt]') : isMini ? 'text-[8.5px]' : 'text-[10px]'
            }`}
          >
            {conditionText}
          </span>
        </div>

        <div className="min-w-0">
          <p
            className={`font-display font-extrabold leading-tight truncate ${
              isPrintMode ? (isMini ? 'text-[7.2pt]' : 'text-[9.5pt]') : isMini ? 'text-[11px]' : 'text-sm'
            }`}
          >
            {formattedModel}
          </p>
          <p
            className={`font-medium leading-tight truncate ${
              isPrintMode ? (isMini ? 'text-[5pt]' : 'text-[6.6pt]') : isMini ? 'text-[9px]' : 'text-[11px]'
            }`}
          >
            {specsText}
          </p>
        </div>

        <div className="flex items-stretch justify-between gap-1.5">
          {showBarcode && (
            <div
              className={`flex flex-col items-center justify-center ${
                showPrice ? 'w-[44%]' : 'w-full'
              }`}
            >
              <BarcodeSvg
                heightClass={isPrintMode ? (isMini ? 'h-[3mm]' : 'h-[4.8mm]') : isMini ? 'h-4' : 'h-6'}
              />
              <span
                className={`font-mono-tabular font-semibold leading-none mt-[1px] ${
                  isPrintMode ? 'text-[4.2pt]' : 'text-[7.5px]'
                }`}
              >
                {shortCode}
              </span>
            </div>
          )}

          {showPrice && (
            <div
              className={`bg-black text-white rounded flex items-center justify-center px-1.5 ${
                showBarcode ? 'flex-1' : 'w-full py-1'
              }`}
            >
              <span
                className={`font-mono-tabular font-extrabold leading-none whitespace-nowrap ${
                  isPrintMode ? (isMini ? 'text-[7.4pt]' : 'text-[10pt]') : isMini ? 'text-[11px]' : 'text-sm'
                }`}
              >
                {priceText}
              </span>
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4. Ficha Técnica (Structured 3-column spec table)
  if (styleId === 'ficha') {
    return (
      <div
        className={`w-full h-full border-[1.5px] border-black rounded-lg flex flex-col justify-between bg-white text-black overflow-hidden ${
          isMini ? 'p-1.5' : 'p-2.5'
        }`}
      >
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`font-display font-extrabold leading-none truncate ${
                isPrintMode ? (isMini ? 'text-[4.8pt]' : 'text-[6.6pt]') : isMini ? 'text-[9px]' : 'text-[11px]'
              }`}
            >
              {showStore ? storeHeading : shortCode}
            </span>
            <span
              className={`font-mono-tabular font-semibold leading-none shrink-0 ${
                isPrintMode ? 'text-[4.5pt]' : 'text-[8.5px]'
              }`}
            >
              {shortCode}
            </span>
          </div>

          <p
            className={`font-display font-extrabold leading-tight truncate mt-0.5 ${
              isPrintMode ? (isMini ? 'text-[6.8pt]' : 'text-[9.2pt]') : isMini ? 'text-[11px]' : 'text-sm'
            }`}
          >
            {formattedModel}
          </p>
        </div>

        <div className="grid grid-cols-3 border border-black rounded divide-x divide-black text-center">
          <div className={isMini ? 'py-[1px] px-0.5' : 'py-1 px-1'}>
            <p
              className={`font-bold leading-none ${
                isPrintMode ? 'text-[3.9pt]' : isMini ? 'text-[6.5px]' : 'text-[8px]'
              }`}
            >
              MEMÓRIA
            </p>
            <p
              className={`font-mono-tabular font-extrabold leading-tight mt-[1px] ${
                isPrintMode ? (isMini ? 'text-[5.2pt]' : 'text-[7pt]') : isMini ? 'text-[9.5px]' : 'text-xs'
              }`}
            >
              {formatStorage(device.storageGb)}
            </p>
          </div>
          <div className={isMini ? 'py-[1px] px-0.5' : 'py-1 px-1'}>
            <p
              className={`font-bold leading-none ${
                isPrintMode ? 'text-[3.9pt]' : isMini ? 'text-[6.5px]' : 'text-[8px]'
              }`}
            >
              BATERIA
            </p>
            <p
              className={`font-mono-tabular font-extrabold leading-tight mt-[1px] ${
                isPrintMode ? (isMini ? 'text-[5.2pt]' : 'text-[7pt]') : isMini ? 'text-[9.5px]' : 'text-xs'
              }`}
            >
              {device.batteryHealth}%
            </p>
          </div>
          <div className={isMini ? 'py-[1px] px-0.5' : 'py-1 px-1'}>
            <p
              className={`font-bold leading-none ${
                isPrintMode ? 'text-[3.9pt]' : isMini ? 'text-[6.5px]' : 'text-[8px]'
              }`}
            >
              ESTADO
            </p>
            <p
              className={`font-mono-tabular font-extrabold leading-tight mt-[1px] truncate ${
                isPrintMode ? (isMini ? 'text-[4.8pt]' : 'text-[6.5pt]') : isMini ? 'text-[8.5px]' : 'text-[11px]'
              }`}
            >
              {conditionText}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <div className="min-w-0">
            <p
              className={`font-semibold leading-none truncate ${
                isPrintMode ? (isMini ? 'text-[4.6pt]' : 'text-[6.2pt]') : isMini ? 'text-[8.5px]' : 'text-[10px]'
              }`}
            >
              Cor: {formattedColor}
            </p>
            {showPrice && (
              <p
                className={`font-mono-tabular font-extrabold leading-none mt-0.5 whitespace-nowrap ${
                  isPrintMode ? (isMini ? 'text-[7pt]' : 'text-[9.5pt]') : isMini ? 'text-[11px]' : 'text-sm'
                }`}
              >
                {priceText}
              </p>
            )}
          </div>

          {showBarcode && (
            <div className="w-[44%] shrink-0">
              <BarcodeSvg
                heightClass={isPrintMode ? (isMini ? 'h-[3.2mm]' : 'h-[5mm]') : isMini ? 'h-4' : 'h-6'}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // 5. Minimalista (Classic clean thermal)
  return (
    <div className="w-full h-full flex flex-col justify-between text-black bg-white overflow-hidden">
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-1 pb-0.5 border-b border-black">
          <span
            className={`font-display font-extrabold tracking-tight truncate ${
              isPrintMode ? (isMini ? 'text-[5.2pt]' : 'text-[7pt]') : isMini ? 'text-[9.5px]' : 'text-[11px]'
            }`}
          >
            {showStore ? storeHeading : shortCode}
          </span>
          <span
            className={`font-bold px-1 py-[1px] rounded shrink-0 ${
              isPrintMode ? (isMini ? 'text-[4.8pt]' : 'text-[6.2pt] px-1.5') : isMini ? 'text-[8.5px]' : 'text-[10px] px-1.5'
            } ${
              device.condition === 'lacrado'
                ? 'bg-black text-white'
                : 'border border-black text-black'
            }`}
          >
            {conditionText}
          </span>
        </div>

        <p
          className={`font-display font-extrabold leading-tight mt-0.5 truncate ${
            isPrintMode ? (isMini ? 'text-[7.2pt]' : 'text-[9.5pt] mt-1') : isMini ? 'text-[11px]' : 'text-sm mt-1'
          }`}
        >
          {formattedModel}
        </p>
        <p
          className={`font-medium leading-tight truncate ${
            isPrintMode ? (isMini ? 'text-[5pt]' : 'text-[6.8pt] mt-0.5') : isMini ? 'text-[9.5px]' : 'text-[11px] mt-0.5'
          }`}
        >
          {specsText}
        </p>
      </div>

      {showPrice && (
        <div className="flex items-baseline justify-between gap-1 min-w-0">
          <span
            className={`font-mono-tabular font-extrabold leading-none whitespace-nowrap ${
              isPrintMode ? (isMini ? 'text-[7.6pt]' : 'text-[10.5pt]') : isMini ? 'text-xs' : 'text-base'
            }`}
          >
            {priceText}
          </span>
          {device.notes && (
            <span className={`truncate max-w-[45%] ${isPrintMode ? 'text-[4.6pt]' : 'text-[9px]'}`}>
              {device.notes}
            </span>
          )}
        </div>
      )}

      {showBarcode && (
        <div className="flex flex-col items-center">
          <BarcodeSvg
            heightClass={isPrintMode ? (isMini ? 'h-[3mm]' : 'h-[5mm]') : isMini ? 'h-3.5' : 'h-6'}
          />
          <span
            className={`font-mono-tabular font-semibold leading-none mt-[1px] ${
              isPrintMode ? (isMini ? 'text-[4.4pt]' : 'text-[5.5pt]') : 'text-[8.5px]'
            }`}
          >
            {shortCode}
          </span>
        </div>
      )}
    </div>
  );
}
