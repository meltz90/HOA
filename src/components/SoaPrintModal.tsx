import React, { useRef, useState } from 'react';
import { Check, Download, Printer, X } from 'lucide-react';
import { formatPesoExact, formatShortDate } from '../lib/api';
import { downloadSoaPdf, printElementInIframe } from '../lib/pdfExport';
import type { Homeowner, PaymentTransaction, TenantConfig } from '../types/hoa';
import { HoaBrandLogo } from './HoaBrandLogo';

interface SoaPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: TenantConfig;
  homeowners: Homeowner[];
  payments: PaymentTransaction[];
  mode: 'single' | 'bulk';
}

export const SoaPrintModal: React.FC<SoaPrintModalProps> = ({
  isOpen,
  onClose,
  tenant,
  homeowners,
  payments,
  mode,
}) => {
  const printContentRef = useRef<HTMLDivElement>(null);
  const [pdfSaved, setPdfSaved] = useState(false);

  if (!isOpen || homeowners.length === 0) return null;

  const list = mode === 'bulk' ? homeowners : [homeowners[0]];

  const handleSavePdf = () => {
    downloadSoaPdf(tenant, list, payments, mode);
    setPdfSaved(true);
    window.setTimeout(() => setPdfSaved(false), 2500);
  };

  const handlePrint = () => {
    const title =
      mode === 'bulk'
        ? `${tenant.brandName} Bulk SOA (${list.length} Active)`
        : `${tenant.brandName} SOA - ${list[0].lot}, ${list[0].block}`;
    printElementInIframe(printContentRef.current, title);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="soa-modal-title"
    >
      <div className="print-modal-container w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#0B253A] text-white shrink-0">
          <div>
            <h2 id="soa-modal-title" className="text-base font-semibold">
              {mode === 'bulk'
                ? `Bulk Statement of Account (${list.length} Active Homeowners)`
                : `Statement of Account — ${list[0].lot}, ${list[0].block}`}
            </h2>
            <p className="text-xs text-slate-300">
              Preview, print statement, or download a formatted PDF copy
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              type="button"
              onClick={handleSavePdf}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {pdfSaved ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              {pdfSaved ? 'PDF Downloaded' : 'Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close statement of account"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          ref={printContentRef}
          className="print-scroll-body p-6 overflow-y-auto space-y-8 bg-slate-50"
        >
          {list.map((resident) => {
            const totalDue =
              resident.monthlyDuesBalance +
              resident.otherCollectionsBalance +
              resident.bondsBalance;
            const residentPayments = payments.filter((p) => p.homeownerId === resident.id);

            return (
              <div
                key={resident.id}
                className="print-page-break bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
                  <div className="flex items-center gap-3">
                    <HoaBrandLogo className="w-10 h-10" tenant={tenant} />
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{tenant.hoaName}</h3>
                      <p className="text-xs text-slate-500">{tenant.officeAddress}</p>
                      <p className="text-xs text-slate-500">
                        {tenant.contactPhone} · {tenant.contactEmail}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                      Statement of Account
                    </p>
                    <p className="text-xs text-slate-500 font-mono-num">
                      SOA-{resident.id.toUpperCase()} · {new Date().toLocaleDateString('en-PH')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Billed To</p>
                    <p className="text-sm font-bold text-slate-900">{resident.name}</p>
                    <p className="text-slate-600">
                      {resident.lot}, {resident.block} · {tenant.subdivisionName}
                    </p>
                    <p className="text-slate-500">{resident.email}</p>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-slate-500">Account Status</p>
                    <p
                      className={`text-sm font-bold ${
                        totalDue === 0 ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {totalDue === 0 ? 'Account is Up to Date' : 'Balance Due'}
                    </p>
                    <p className="text-slate-500">Last Paid Period: {resident.lastPaidPeriod}</p>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="text-left px-4 py-2.5 font-semibold">Assessment Item</th>
                        <th className="text-left px-4 py-2.5 font-semibold">Billing Notes</th>
                        <th className="text-right px-4 py-2.5 font-semibold">Amount Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          Monthly Association Dues
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          Standard rate{' '}
                          {formatPesoExact(tenant.monthlyDuesAmount, tenant.currencySymbol)} / mo
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">
                          {formatPesoExact(resident.monthlyDuesBalance, tenant.currencySymbol)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          Other Collections
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          RFID stickers, facility fees, special assessments
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">
                          {formatPesoExact(resident.otherCollectionsBalance, tenant.currencySymbol)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-2.5 font-medium text-slate-900">
                          Construction / Security Bonds
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">
                          Refundable renovation or gate pass deposit
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">
                          {formatPesoExact(resident.bondsBalance, tenant.currencySymbol)}
                        </td>
                      </tr>
                      <tr className="bg-teal-50/70">
                        <td colSpan={2} className="px-4 py-3 font-bold text-slate-900">
                          Total Outstanding Balance
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-sm font-bold text-teal-800">
                          {formatPesoExact(totalDue, tenant.currencySymbol)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {residentPayments.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      Recent Posted Payments
                    </p>
                    <div className="space-y-1.5">
                      {residentPayments.slice(0, 3).map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 last:border-0"
                        >
                          <span className="text-slate-600">
                            {p.orNumber} · {p.category} ({p.period}) · {p.method}
                          </span>
                          <span className="font-mono-num font-medium text-slate-900">
                            {formatPesoExact(p.amount, tenant.currencySymbol)} ·{' '}
                            {formatShortDate(p.paidAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Pay online via GCash ({tenant.gcashMerchantNumber}), Maya (
                    {tenant.mayaMerchantNumber}), or QR PH ({tenant.qrPhMerchantId})
                  </span>
                  <span className="flex items-center gap-1 text-teal-700 font-medium">
                    <Download className="w-3.5 h-3.5" />
                    Digital SOA Verified
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
