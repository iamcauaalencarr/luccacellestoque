import { jsPDF } from 'jspdf';
import type { Timestamp } from 'firebase/firestore';
import type { RepairOrder, StoreSettings } from '../types';
import {
  buildRepairTrackingUrl,
  formatBRL,
  formatStorage,
  formatTitleName,
  getWarrantyInfo,
} from './formatters';
import { isTrackingExpired } from './trackingSecurity';

export const DEFAULT_REPAIR_WARRANTY_TERMS =
  'Cobre defeitos de hardware e serviço executado em condições normais de uso. Não cobre queda, tela trincada, oxidação, líquidos ou violação por terceiros.';

export function timestampToDate(
  value: Timestamp | Date | null | undefined
): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value.toDate === 'function') {
    const d = value.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function getRepairDeliveryDate(
  repair: Pick<RepairOrder, 'deliveredAt' | 'updatedAt' | 'createdAt'>,
  fallbackDate?: Date | null
): Date {
  return (
    timestampToDate(repair.deliveredAt) ||
    fallbackDate ||
    timestampToDate(repair.createdAt) ||
    new Date()
  );
}

export function formatShortDateBR(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatDateTimeBR(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getRepairWarrantyDetails(
  repair: Pick<RepairOrder, 'deliveredAt' | 'updatedAt' | 'createdAt' | 'warrantyDays'>,
  fallbackDeliveryDate?: Date | null
) {
  const deliveredDate = getRepairDeliveryDate(repair, fallbackDeliveryDate);
  const warranty = getWarrantyInfo(deliveredDate, repair.warrantyDays ?? 90);
  return {
    deliveredDate,
    deliveredDateLabel: formatShortDateBR(deliveredDate),
    deliveredDateTimeLabel: formatDateTimeBR(deliveredDate),
    ...warranty,
  };
}

export function getEffectiveWarrantyTerms(
  termsFromSettings?: string | null,
  termsFromSnapshot?: string | null
): string {
  const fromSnap = termsFromSnapshot?.trim();
  if (fromSnap) return fromSnap;
  const fromSettings = termsFromSettings?.trim();
  if (fromSettings) return fromSettings;
  return DEFAULT_REPAIR_WARRANTY_TERMS;
}

export function buildRepairWarrantyText(
  repair: RepairOrder,
  settings: StoreSettings,
  fallbackDeliveryDate?: Date | null
): string {
  const store = formatTitleName(settings.storeName || 'Lucca Cell');
  const details = getRepairWarrantyDetails(repair, fallbackDeliveryDate);
  const terms = getEffectiveWarrantyTerms(settings.warrantyTerms);
  const canShareLegacyUrl =
    Boolean(repair.trackingToken) &&
    !repair.trackingTokenHash &&
    repair.trackingRevoked !== true &&
    !isTrackingExpired({ expiresAt: repair.trackingExpiresAt });
  const trackingUrl =
    canShareLegacyUrl && repair.trackingToken ? buildRepairTrackingUrl(repair.trackingToken) : '';
  const price = repair.finalPrice ?? repair.estimatedPrice;
  const specs = [
    repair.deviceStorageGb ? formatStorage(repair.deviceStorageGb) : '',
    repair.deviceColor ? formatTitleName(repair.deviceColor) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const lines = [
    `*CERTIFICADO DE GARANTIA · ${repair.orderCode}*`,
    `*${store}*${settings.storePhone ? ` · ${settings.storePhone}` : ''}`,
    settings.storeDocument ? `CPF/CNPJ: ${settings.storeDocument}` : null,
    settings.storeAddress ? `Endereço: ${settings.storeAddress}` : null,
    ``,
    `*Cliente:* ${formatTitleName(repair.customerName)}`,
    `*Aparelho:* ${repair.deviceModel}${specs ? ` · ${specs}` : ''}`,
    repair.imei ? `*IMEI / Serial:* ${repair.imei}` : null,
    `*Serviço:* ${repair.problemDescription}`,
    price && price > 0 ? `*Valor:* ${formatBRL(price)}` : null,
    ``,
    `*Data da entrega:* ${details.deliveredDateTimeLabel}`,
    details.days > 0
      ? `*Garantia:* ${details.days} dias (válida até *${details.formattedEnd}*)`
      : `*Garantia:* Sem garantia adicional registrada`,
    terms,
    ...(trackingUrl ? [``, `Acompanhe o resumo e a validade ao vivo:`, trackingUrl] : []),
  ].filter((line): line is string => line !== null);

  return lines.join('\n');
}

export function buildRepairWarrantyPdfBlob(
  repair: RepairOrder,
  settings: StoreSettings,
  fallbackDeliveryDate?: Date | null
): { blob: Blob; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = 210;
  const margin = 18;
  const contentW = pageW - margin * 2;
  const details = getRepairWarrantyDetails(repair, fallbackDeliveryDate);
  const terms = getEffectiveWarrantyTerms(settings.warrantyTerms);
  const canShareLegacyUrl =
    Boolean(repair.trackingToken) &&
    !repair.trackingTokenHash &&
    repair.trackingRevoked !== true &&
    !isTrackingExpired({ expiresAt: repair.trackingExpiresAt });
  const trackingUrl =
    canShareLegacyUrl && repair.trackingToken ? buildRepairTrackingUrl(repair.trackingToken) : '';
  const storeName = (settings.storeName || 'Lucca Cell').trim().toUpperCase();
  const price = repair.finalPrice ?? repair.estimatedPrice;
  const specs = [
    repair.deviceStorageGb ? formatStorage(repair.deviceStorageGb) : '',
    repair.deviceColor ? formatTitleName(repair.deviceColor) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  // Clean white sheet with crisp dark/gold header band
  doc.setFillColor(18, 18, 22);
  doc.rect(0, 0, pageW, 40, 'F');
  doc.setFillColor(212, 175, 55);
  doc.rect(0, 40, pageW, 1.4, 'F');

  doc.setTextColor(212, 175, 55);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(storeName, margin, 17);

  doc.setTextColor(235, 235, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('CERTIFICADO DE GARANTIA · ORDEM DE SERVIÇO', margin, 24);

  const contactLine = [
    settings.storeDocument ? `CPF/CNPJ: ${settings.storeDocument}` : '',
    settings.storePhone || '',
    settings.storeAddress || '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  if (contactLine) {
    doc.setTextColor(180, 180, 190);
    doc.setFontSize(8.5);
    const wrappedContact = doc.splitTextToSize(contactLine, contentW - 42);
    doc.text(wrappedContact[0] || '', margin, 31);
  }

  // OS Code badge on right of header
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(repair.orderCode, pageW - margin, 20, { align: 'right' });
  doc.setTextColor(212, 175, 55);
  doc.setFontSize(8);
  doc.text('ENTREGUE', pageW - margin, 26, { align: 'right' });

  let y = 54;

  // Highlighted Delivery & Warranty Box
  doc.setFillColor(250, 248, 242);
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.6);
  doc.roundedRect(margin, y, contentW, 30, 3, 3, 'FD');

  const colW = contentW / 3;

  // Col 1: Data da Entrega
  doc.setTextColor(110, 110, 118);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('DATA DA ENTREGA', margin + 6, y + 8);
  doc.setTextColor(20, 20, 24);
  doc.setFontSize(12.5);
  doc.text(details.deliveredDateLabel, margin + 6, y + 16);
  doc.setTextColor(95, 95, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(
      details.deliveredDate
    ),
    margin + 6,
    y + 22.5
  );

  // Col 2: Prazo
  doc.setDrawColor(224, 214, 180);
  doc.setLineWidth(0.3);
  doc.line(margin + colW, y + 5, margin + colW, y + 25);
  doc.setTextColor(110, 110, 118);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('PRAZO DE GARANTIA', margin + colW + 6, y + 8);
  doc.setTextColor(20, 20, 24);
  doc.setFontSize(12.5);
  doc.text(details.days > 0 ? `${details.days} dias` : 'Sem garantia', margin + colW + 6, y + 16);
  doc.setTextColor(95, 95, 102);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    details.days > 0 ? 'A partir da entrega' : 'Não registrada',
    margin + colW + 6,
    y + 22.5
  );

  // Col 3: Válida até
  doc.line(margin + colW * 2, y + 5, margin + colW * 2, y + 25);
  doc.setTextColor(110, 110, 118);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('VÁLIDA ATÉ', margin + colW * 2 + 6, y + 8);
  doc.setTextColor(details.days > 0 && details.isActive ? 16 : 95, details.days > 0 && details.isActive ? 120 : 95, details.days > 0 && details.isActive ? 74 : 102);
  doc.setFontSize(12.5);
  doc.text(
    details.days > 0 ? details.formattedEnd : '—',
    margin + colW * 2 + 6,
    y + 16
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    details.days > 0
      ? details.isActive
        ? `Ativa · ${details.daysRemaining} ${details.daysRemaining === 1 ? 'dia restante' : 'dias restantes'}`
        : 'Expirada'
      : '',
    margin + colW * 2 + 6,
    y + 22.5
  );

  y += 42;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > 272) {
      doc.addPage();
      y = 20;
    }
  };

  // Section helper
  const drawRow = (label: string, value: string, maxLines = 2) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const wrapped = doc.splitTextToSize(value, contentW);
    const linesToDraw = wrapped.slice(0, maxLines);
    const rowHeight = 9 + (linesToDraw.length - 1) * 5;
    ensureSpace(rowHeight + 6);

    doc.setTextColor(120, 120, 128);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(label.toUpperCase(), margin, y);

    doc.setTextColor(22, 22, 26);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(linesToDraw, margin, y + 5.5);

    doc.setDrawColor(232, 232, 236);
    doc.setLineWidth(0.25);
    doc.line(margin, y + rowHeight, pageW - margin, y + rowHeight);
    y += rowHeight + 6;
  };

  doc.setTextColor(20, 20, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Dados do Atendimento', margin, y);
  doc.setDrawColor(212, 175, 55);
  doc.setLineWidth(0.5);
  doc.line(margin, y + 2, margin + 42, y + 2);
  y += 10;

  drawRow('Cliente', formatTitleName(repair.customerName));
  if (repair.customerPhone) {
    drawRow('Telefone / WhatsApp', repair.customerPhone);
  }
  drawRow(
    'Aparelho',
    `${repair.deviceModel}${specs ? `  ·  ${specs}` : ''}`
  );
  if (repair.imei) {
    drawRow('IMEI / Serial', repair.imei);
  }
  drawRow('Serviço / Defeito Relatado', repair.problemDescription, 4);
  if (repair.publicNotes) {
    drawRow('Observações da Entrega', repair.publicNotes, 3);
  }
  if (price !== undefined && price > 0) {
    drawRow(
      repair.finalPrice !== undefined ? 'Valor Final do Serviço' : 'Valor Informado',
      formatBRL(price)
    );
  }

  y += 4;

  // Warranty Terms Box
  const termLines = doc.splitTextToSize(terms, contentW - 12);
  const termsBoxH = Math.max(24, 14 + termLines.length * 4.8);
  ensureSpace(termsBoxH + 10);
  doc.setFillColor(246, 246, 248);
  doc.setDrawColor(218, 218, 224);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, termsBoxH, 2.5, 2.5, 'FD');

  doc.setTextColor(20, 20, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('TERMOS E CONDIÇÕES DE GARANTIA', margin + 6, y + 7.5);

  doc.setTextColor(65, 65, 72);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.text(termLines, margin + 6, y + 13.5);

  y += termsBoxH + 10;

  // Public verification link or OS reference
  const referenceText = trackingUrl
    ? trackingUrl
    : `OS ${repair.orderCode} · Utilize o link seguro enviado no seu atendimento para consulta online.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const urlLines = doc.splitTextToSize(referenceText, contentW);
  ensureSpace(12 + urlLines.length * 4.5);

  doc.setTextColor(110, 110, 118);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(
    trackingUrl ? 'ACOMPANHAMENTO E VALIDADE AO VIVO' : 'REFERÊNCIA DA ORDEM DE SERVIÇO',
    margin,
    y
  );
  doc.setTextColor(35, 35, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(urlLines, margin, y + 5);

  // Signature lines near bottom if space permits
  const sigY = 266;
  if (y + 18 < sigY) {
    doc.setDrawColor(160, 160, 168);
    doc.setLineWidth(0.3);
    doc.line(margin, sigY, margin + 74, sigY);
    doc.line(pageW - margin - 74, sigY, pageW - margin, sigY);
    doc.setTextColor(110, 110, 118);
    doc.setFontSize(7.5);
    doc.text(storeName, margin + 37, sigY + 4.5, { align: 'center' });
    doc.text('Assinatura do Cliente', pageW - margin - 37, sigY + 4.5, { align: 'center' });
  }

  // Footer
  doc.setTextColor(145, 145, 152);
  doc.setFontSize(7.2);
  doc.text(
    `Emitido em ${formatDateTimeBR(new Date())} · ${repair.orderCode}`,
    pageW / 2,
    286,
    { align: 'center' }
  );

  const safeCode = repair.orderCode.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const filename = `garantia-${safeCode}.pdf`;
  const blob = doc.output('blob');
  return { blob, filename };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
