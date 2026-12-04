import { jsPDF } from 'jspdf';
import { formatShortDate } from './api';
import type { DashboardKPIs, Homeowner, PaymentTransaction, TenantConfig } from '../types/hoa';

function formatPdfMoney(amount: number, currencySymbol = '₱'): string {
  const safePrefix = currencySymbol === '₱' ? 'PHP ' : `${currencySymbol} `;
  const formatted = Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${safePrefix}${formatted}`;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function drawHeaderBar(doc: jsPDF, tenant: TenantConfig, title: string, subtitle: string) {
  doc.setFillColor(11, 37, 58);
  doc.rect(0, 0, 210, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(tenant.hoaName || 'Homeowners Association', 14, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${tenant.officeAddress || ''} · ${tenant.contactPhone || ''} · ${tenant.contactEmail || ''}`, 14, 20);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(94, 234, 212);
  doc.text(title.toUpperCase(), 196, 13, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(226, 232, 240);
  doc.text(subtitle, 196, 20, { align: 'right' });
}

export function downloadSoaPdf(
  tenant: TenantConfig,
  homeowners: Homeowner[],
  payments: PaymentTransaction[],
  mode: 'single' | 'bulk'
): void {
  const list = mode === 'bulk' ? homeowners : homeowners.slice(0, 1);
  if (list.length === 0) return;

  const doc = new jsPDF({ unit: 'mm', format: 'a4' });

  list.forEach((resident, idx) => {
    if (idx > 0) doc.addPage();

    const totalDue =
      resident.monthlyDuesBalance + resident.otherCollectionsBalance + resident.bondsBalance;
    const residentPayments = payments.filter((p) => p.homeownerId === resident.id).slice(0, 5);

    drawHeaderBar(
      doc,
      tenant,
      'Statement of Account',
      `SOA-${resident.id.toUpperCase()} · Generated ${new Date().toLocaleDateString('en-PH')}`
    );

    // Billed To & Account Status boxes
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(14, 38, 114, 32, 2, 2, 'FD');
    doc.roundedRect(132, 38, 64, 32, 2, 2, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('BILLED TO', 18, 45);
    doc.text('ACCOUNT STATUS', 136, 45);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(resident.name, 18, 52);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`${resident.lot}, ${resident.block} · ${tenant.subdivisionName}`, 18, 58);
    doc.text(`${resident.email || ''} ${resident.phone ? `· ${resident.phone}` : ''}`, 18, 64);

    if (totalDue === 0) {
      doc.setTextColor(4, 120, 87);
    } else {
      doc.setTextColor(180, 83, 9);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(totalDue === 0 ? 'Up to Date' : 'Balance Due', 136, 53);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Last Paid: ${resident.lastPaidPeriod || '—'}`, 136, 61);

    // Assessment Table
    let y = 80;
    doc.setFillColor(241, 245, 249);
    doc.rect(14, y, 182, 9, 'F');
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text('Assessment Item', 18, y + 6);
    doc.text('Billing Notes', 82, y + 6);
    doc.text('Amount Due', 192, y + 6, { align: 'right' });

    const rows = [
      {
        item: 'Monthly Association Dues',
        note: `Standard rate ${formatPdfMoney(tenant.monthlyDuesAmount, tenant.currencySymbol)} / mo`,
        amount: resident.monthlyDuesBalance,
      },
      {
        item: 'Other Collections',
        note: 'RFID stickers, facility fees, special assessments',
        amount: resident.otherCollectionsBalance,
      },
      {
        item: 'Construction / Security Bonds',
        note: 'Refundable renovation or gate pass deposit',
        amount: resident.bondsBalance,
      },
    ];

    y += 9;
    doc.setFont('helvetica', 'normal');
    rows.forEach((row) => {
      doc.setDrawColor(226, 232, 240);
      doc.line(14, y + 11, 196, y + 11);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(row.item, 18, y + 7);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text(row.note, 82, y + 7);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(formatPdfMoney(row.amount, tenant.currencySymbol), 192, y + 7, { align: 'right' });
      y += 11;
    });

    // Total Row
    doc.setFillColor(240, 253, 250);
    doc.rect(14, y, 182, 11, 'F');
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Total Outstanding Balance', 18, y + 7.5);
    doc.setTextColor(15, 118, 110);
    doc.setFontSize(11);
    doc.text(formatPdfMoney(totalDue, tenant.currencySymbol), 192, y + 7.5, { align: 'right' });

    y += 22;

    if (residentPayments.length > 0) {
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Recent Posted Payments', 14, y);
      y += 5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      residentPayments.forEach((p) => {
        doc.setDrawColor(241, 245, 249);
        doc.line(14, y + 7, 196, y + 7);
        doc.setTextColor(71, 85, 105);
        doc.text(`${p.orNumber} · ${p.category} (${p.period}) · ${p.method}`, 16, y + 5);
        doc.setTextColor(15, 23, 42);
        doc.text(
          `${formatPdfMoney(p.amount, tenant.currencySymbol)} · ${formatShortDate(p.paidAt)}`,
          194,
          y + 5,
          { align: 'right' }
        );
        y += 8;
      });
    }

    // Footer
    doc.setDrawColor(226, 232, 240);
    doc.line(14, 272, 196, 272);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(
      `Pay online via GCash (${tenant.gcashMerchantNumber}), Maya (${tenant.mayaMerchantNumber}), or QR PH (${tenant.qrPhMerchantId})`,
      14,
      279
    );
    doc.setTextColor(15, 118, 110);
    doc.setFont('helvetica', 'bold');
    doc.text('Digital SOA Verified', 196, 279, { align: 'right' });
  });

  const safeUnit = `${list[0].lot}-${list[0].block}`.replace(/[^a-z0-9]+/gi, '-');
  const filename =
    mode === 'bulk'
      ? `${tenant.brandName || 'HOA'}-Bulk-SOA-${list.length}-Units.pdf`
      : `${tenant.brandName || 'HOA'}-SOA-${safeUnit}.pdf`;
  doc.save(filename);
}

export function downloadReceiptPdf(tenant: TenantConfig, payment: PaymentTransaction): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  doc.setFillColor(11, 37, 58);
  doc.rect(0, 0, 148, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(tenant.hoaName || 'Homeowners Association', 12, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(203, 213, 225);
  doc.text(tenant.officeAddress || '', 12, 18);

  doc.setTextColor(15, 118, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('OFFICIAL PAYMENT RECEIPT', 12, 38);

  const lines: Array<[string, string]> = [
    ['Official Receipt No.', payment.orNumber],
    ['Resident / Unit', `${payment.homeownerName} (${payment.unitLabel})`],
    ['Assessment Category', payment.category],
    ['Billing Period', payment.period],
    ['Payment Channel', payment.method],
    ['Reference Number', payment.referenceNo],
    ['Payment Status', payment.status],
    ['Date Posted', formatShortDate(payment.paidAt)],
  ];

  let y = 50;
  lines.forEach(([label, val]) => {
    doc.setDrawColor(226, 232, 240);
    doc.line(12, y + 6, 136, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 12, y + 3);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(String(val || '—'), 136, y + 3, { align: 'right' });
    y += 11;
  });

  doc.setFillColor(240, 253, 250);
  doc.roundedRect(12, y + 4, 124, 14, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Total Amount Paid', 16, y + 12.5);
  doc.setTextColor(15, 118, 110);
  doc.setFontSize(12);
  doc.text(formatPdfMoney(payment.amount, tenant.currencySymbol), 132, y + 12.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Issued electronically by ${tenant.brandName || 'HOA Portal'} · ${tenant.contactEmail}`, 12, 195);

  doc.save(`${payment.orNumber || 'Receipt'}.pdf`);
}

export function downloadReportPdf(
  tenant: TenantConfig,
  kpis: DashboardKPIs,
  homeowners: Homeowner[],
  payments: PaymentTransaction[]
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  drawHeaderBar(
    doc,
    tenant,
    'Financial & Collection Report',
    `Generated ${new Date().toLocaleDateString('en-PH')}`
  );

  let y = 40;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Executive Summary', 14, y);
  y += 6;

  const summaryItems: Array<[string, string]> = [
    ['Collections This Month', formatPdfMoney(kpis.collectionsThisMonth, tenant.currencySymbol)],
    ['Total Outstanding Dues', formatPdfMoney(kpis.outstandingDues, tenant.currencySymbol)],
    ['Active Homeowners', `${kpis.activeHomeowners} (${kpis.paidHomeownersCount} Paid / ${kpis.withBalanceCount} With Balance)`],
    ['Collection Rate', `${kpis.collectionRate}%`],
  ];

  summaryItems.forEach(([label, val]) => {
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 7, 196, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(label, 16, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(val, 194, y + 5, { align: 'right' });
    y += 9;
  });

  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Channel Settlement Mix', 14, y);
  y += 6;

  (['GCash', 'Maya', 'QR PH', 'Manual Payment', 'Cash / Check'] as const).forEach((ch) => {
    const total = payments
      .filter((p) => p.method === ch && p.status === 'Paid')
      .reduce((s, p) => s + p.amount, 0);
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 7, 196, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(ch, 16, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(formatPdfMoney(total, tenant.currencySymbol), 194, y + 5, { align: 'right' });
    y += 8.5;
  });

  y += 8;
  const delinquent = homeowners.filter(
    (h) => h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance > 0
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Homeowner Delinquency Watchlist (${delinquent.length})`, 14, y);
  y += 6;

  delinquent.forEach((h) => {
    if (y > 270) {
      doc.addPage();
      y = 20;
    }
    const total = h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance;
    doc.setDrawColor(226, 232, 240);
    doc.line(14, y + 7, 196, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(`${h.lot}, ${h.block} · ${h.name} (Last Paid: ${h.lastPaidPeriod})`, 16, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(180, 83, 9);
    doc.text(formatPdfMoney(total, tenant.currencySymbol), 194, y + 5, { align: 'right' });
    y += 8.5;
  });

  doc.save(`${tenant.brandName || 'HOA'}-Financial-Report.pdf`);
}

export function printElementInIframe(element: HTMLElement | null, title: string): boolean {
  if (!element || typeof document === 'undefined') {
    window.print();
    return true;
  }

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      document.body.removeChild(iframe);
      window.print();
      return true;
    }

    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
      .map((node) => node.outerHTML)
      .join('\n');

    doc.open();
    doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    ${styles}
    <style>
      @page { margin: 12mm; }
      html, body {
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0 !important;
        padding: 0 !important;
        height: auto !important;
        overflow: visible !important;
      }
      .no-print { display: none !important; }
      .print-page-break { break-after: page; page-break-after: always; }
      .print-page-break:last-child { break-after: auto; page-break-after: auto; }
    </style>
  </head>
  <body>
    <div class="p-4">${element.innerHTML}</div>
  </body>
</html>`);
    doc.close();

    const trigger = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      } finally {
        window.setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
      }
    };

    window.setTimeout(trigger, 250);
    return true;
  } catch {
    window.print();
    return false;
  }
}
