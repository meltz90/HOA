import React, { useEffect, useRef, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Printer,
  QrCode,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, formatPesoExact, formatShortDate } from '../lib/api';
import { downloadReceiptPdf, printElementInIframe } from '../lib/pdfExport';
import type {
  AuthSession,
  DashboardKPIs,
  Homeowner,
  MonthlyTrendPoint,
  PaymentCategory,
  PaymentMethod,
  PaymentTransaction,
  TenantConfig,
} from '../types/hoa';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: AuthSession | null;
  onRequireAuth: () => void;
  tenant: TenantConfig;
  homeowners: Homeowner[];
  defaultHomeownerId?: string;
  defaultMethod?: PaymentMethod;
  defaultCategory?: PaymentCategory;
  defaultPeriod?: string;
  defaultAmount?: number;
  onPaymentSuccess: (result: {
    transaction: PaymentTransaction;
    homeowner: Homeowner;
    kpis: DashboardKPIs;
    collectionsTrend: MonthlyTrendPoint[];
    emailNotification?: { sent: boolean; detail: string };
  }) => void;
}

interface PaymentIntentResponse {
  referenceNo: string;
  method: PaymentMethod;
  amount: number;
  merchantName: string;
  merchantNumber: string;
  qrPhMerchantId: string;
  qrDataUrl: string;
}

export const PaymentModal: React.FC<PaymentModalProps> = ({
  isOpen,
  onClose,
  session,
  onRequireAuth,
  tenant,
  homeowners,
  defaultHomeownerId,
  defaultMethod,
  defaultCategory,
  defaultPeriod,
  defaultAmount,
  onPaymentSuccess,
}) => {
  const initialHomeowner =
    homeowners.find((h) => h.id === (defaultHomeownerId || session?.homeownerId)) ||
    homeowners[0];

  const [selectedHomeownerId, setSelectedHomeownerId] = useState<string>(
    initialHomeowner?.id || 'ho-001'
  );
  const [method, setMethod] = useState<PaymentMethod>(defaultMethod || 'GCash');
  const [category, setCategory] = useState<PaymentCategory>(defaultCategory || 'Monthly Dues');
  const [period, setPeriod] = useState(defaultPeriod || 'Aug 2025');
  const [manualReference, setManualReference] = useState('');
  const [amountInput, setAmountInput] = useState<string>(
    String(
      defaultAmount ??
        ((initialHomeowner?.monthlyDuesBalance || 0) > 0
          ? initialHomeowner.monthlyDuesBalance
          : tenant.monthlyDuesAmount)
    )
  );
  const [step, setStep] = useState<'configure' | 'qr_checkout' | 'receipt'>('configure');
  const [intent, setIntent] = useState<PaymentIntentResponse | null>(null);
  const [receipt, setReceipt] = useState<PaymentTransaction | null>(null);
  const [emailStatus, setEmailStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const nextHo =
      homeowners.find((h) => h.id === (defaultHomeownerId || session?.homeownerId)) ||
      homeowners[0];
    if (nextHo) {
      setSelectedHomeownerId(nextHo.id);
      const fallbackAmt =
        nextHo.monthlyDuesBalance > 0 ? nextHo.monthlyDuesBalance : tenant.monthlyDuesAmount;
      setAmountInput(String(defaultAmount ?? fallbackAmt));
    }
    setMethod(defaultMethod ?? 'GCash');
    setCategory(defaultCategory ?? 'Monthly Dues');
    setPeriod(defaultPeriod ?? 'Aug 2025');
  }, [
    isOpen,
    defaultHomeownerId,
    defaultMethod,
    defaultCategory,
    defaultPeriod,
    defaultAmount,
    homeowners,
    session?.homeownerId,
    tenant.monthlyDuesAmount,
  ]);

  if (!isOpen) return null;

  const activeHomeowner =
    homeowners.find((h) => h.id === selectedHomeownerId) || initialHomeowner;

  const handleGenerateCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!session) {
      onRequireAuth();
      return;
    }

    const amount = Number(amountInput);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Please enter a valid positive payment amount.');
      return;
    }

    if (method === 'Cash / Check' || method === 'Manual Payment') {
      const prefix = method === 'Manual Payment' ? 'MAN' : 'OTC';
      await handleConfirmPayment(
        manualReference.trim() || `${prefix}-${Date.now().toString().slice(-6)}`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<PaymentIntentResponse>('/api/payments/intent', {
        method: 'POST',
        token: session.token,
        body: {
          homeownerId: activeHomeowner?.id,
          method,
          amount,
        },
      });
      setIntent(res);
      setStep('qr_checkout');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start payment checkout.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmPayment = async (refOverride?: string) => {
    if (!session) {
      onRequireAuth();
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{
        transaction: PaymentTransaction;
        homeowner: Homeowner;
        kpis: DashboardKPIs;
        collectionsTrend: MonthlyTrendPoint[];
        emailNotification?: { sent: boolean; detail: string };
      }>('/api/payments/confirm', {
        method: 'POST',
        token: session.token,
        body: {
          homeownerId: activeHomeowner?.id,
          amount: Number(amountInput),
          method,
          category,
          period,
          referenceNo: refOverride || intent?.referenceNo,
        },
      });
      setReceipt(res.transaction);
      setEmailStatus(res.emailNotification?.sent ? res.emailNotification.detail : null);
      setStep('receipt');
      onPaymentSuccess(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment confirmation failed.');
    } finally {
      setLoading(false);
    }
  };

  const resetAndClose = () => {
    setStep('configure');
    setIntent(null);
    setReceipt(null);
    setEmailStatus(null);
    setManualReference('');
    setError(null);
    onClose();
  };

  const channels: Array<{
    id: PaymentMethod;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }> = [
    {
      id: 'GCash',
      label: 'GCash',
      subtitle: 'Instant e-wallet',
      icon: <Smartphone className="w-4 h-4 text-sky-600" />,
    },
    {
      id: 'Maya',
      label: 'Maya',
      subtitle: 'Wallet or card',
      icon: <Wallet className="w-4 h-4 text-emerald-600" />,
    },
    {
      id: 'QR PH',
      label: 'QR PH',
      subtitle: 'Any PH bank / e-wallet',
      icon: <QrCode className="w-4 h-4 text-teal-700" />,
    },
    {
      id: 'Manual Payment',
      label: 'Manual Payment',
      subtitle: 'Walk-in / direct counter',
      icon: <Banknote className="w-4 h-4 text-amber-700" />,
      adminOnly: true,
    },
    {
      id: 'Cash / Check',
      label: 'Cash / Check',
      subtitle: 'Dated check deposit',
      icon: <CreditCard className="w-4 h-4 text-slate-600" />,
      adminOnly: true,
    },
  ];

  const visibleChannels =
    session?.role === 'admin' ? channels : channels.filter((c) => !c.adminOnly);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-modal-title"
    >
      <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0B253A] text-white shrink-0">
          <div className="min-w-0">
            <h2 id="payment-modal-title" className="text-base font-semibold truncate">
              {step === 'receipt'
                ? 'Official Payment Receipt'
                : step === 'qr_checkout'
                  ? `${method} Payment Checkout`
                  : 'Pay HOA Dues & Collections'}
            </h2>
            <p className="text-xs text-slate-300 truncate">{tenant.hoaName}</p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close payment modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {step === 'configure' && (
            <form onSubmit={handleGenerateCheckout} className="space-y-4">
              {session?.role === 'admin' && homeowners.length > 1 ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Select Homeowner Unit
                  </label>
                  <select
                    value={selectedHomeownerId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedHomeownerId(nextId);
                      const found = homeowners.find((h) => h.id === nextId);
                      if (found) {
                        const bal =
                          found.monthlyDuesBalance > 0
                            ? found.monthlyDuesBalance
                            : tenant.monthlyDuesAmount;
                        setAmountInput(String(bal));
                      }
                    }}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    {homeowners.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.lot}, {h.block} — {h.name} (Bal:{' '}
                        {formatPesoExact(
                          h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance,
                          tenant.currencySymbol
                        )}
                        )
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                activeHomeowner && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {activeHomeowner.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {activeHomeowner.lot}, {activeHomeowner.block}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Current Balance</p>
                      <p className="text-sm font-bold text-slate-900 font-mono-num">
                        {formatPesoExact(
                          activeHomeowner.monthlyDuesBalance +
                            activeHomeowner.otherCollectionsBalance +
                            activeHomeowner.bondsBalance,
                          tenant.currencySymbol
                        )}
                      </p>
                    </div>
                  </div>
                )
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-2">
                  Payment Channel
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {visibleChannels.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setMethod(ch.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        method === ch.id
                          ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-600'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-1">
                        {ch.icon}
                        <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                          {ch.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">{ch.subtitle}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Collection Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as PaymentCategory)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-teal-600"
                  >
                    <option value="Monthly Dues">Monthly Dues</option>
                    <option value="Other Collections">Other Collections</option>
                    <option value="Construction Bond">Construction Bond</option>
                    <option value="Clubhouse Rental">Clubhouse Rental</option>
                    <option value="Sticker Fee">Sticker Fee</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Billing Period
                  </label>
                  <input
                    type="text"
                    required
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="Aug 2025"
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Amount ({tenant.currencySymbol})
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    required
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full px-3 py-2.5 text-base font-semibold font-mono-num border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>

                {(method === 'Manual Payment' || method === 'Cash / Check') && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Manual Ref / Receipt Note
                    </label>
                    <input
                      type="text"
                      value={manualReference}
                      onChange={(e) => setManualReference(e.target.value)}
                      placeholder="Optional (auto-generated if blank)"
                      className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? 'Processing...'
                  : method === 'Manual Payment' || method === 'Cash / Check'
                    ? 'Record Manual Payment & Issue OR'
                    : `Proceed to ${method} QR Checkout`}
              </button>
            </form>
          )}

          {step === 'qr_checkout' && intent && (
            <div className="space-y-4 text-center">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 inline-flex flex-col items-center">
                <img
                  src={intent.qrDataUrl}
                  alt={`${intent.method} payment QR code`}
                  className="w-48 h-48 rounded-lg bg-white p-2 border border-slate-200"
                />
                <p className="mt-3 text-xs font-medium text-slate-600">
                  Scan using {intent.method === 'QR PH' ? 'any QR PH banking app' : intent.method}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Merchant</span>
                  <span className="font-semibold text-slate-900">{intent.merchantName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Account / Merchant ID</span>
                  <span className="font-mono-num text-slate-900">
                    {intent.method === 'QR PH' ? intent.qrPhMerchantId : intent.merchantNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference Number</span>
                  <span className="font-mono-num font-semibold text-teal-700">
                    {intent.referenceNo}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200">
                  <span className="text-slate-700 font-medium">Amount Due</span>
                  <span className="text-base font-bold text-slate-900 font-mono-num">
                    {formatPesoExact(intent.amount, tenant.currencySymbol)}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setStep('configure')}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleConfirmPayment()}
                  className="flex-2 py-2.5 px-4 rounded-xl bg-[#0F766E] hover:bg-[#0D9488] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {loading ? 'Verifying...' : 'Confirm & Issue Receipt'}
                </button>
              </div>
            </div>
          )}

          {step === 'receipt' && receipt && (
            <div className="space-y-4">
              <div ref={receiptRef} className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-emerald-900">
                      Payment Verified &amp; Posted
                    </p>
                    <p className="text-xs text-emerald-800">
                      Official Receipt {receipt.orNumber} has been recorded to the HOA ledger.
                      {emailStatus ? ` ${emailStatus}.` : ''}
                    </p>
                  </div>
                </div>

                <div className="p-5 rounded-xl border border-slate-200 space-y-2.5 text-xs bg-white">
                  <div className="pb-2 border-b border-slate-100">
                    <p className="font-bold text-slate-900">{tenant.hoaName}</p>
                    <p className="text-[11px] text-slate-500">{tenant.officeAddress}</p>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Official Receipt No.</span>
                    <span className="font-mono-num font-bold text-slate-900">{receipt.orNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Resident / Unit</span>
                    <span className="font-semibold text-slate-900">{receipt.unitLabel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Category &amp; Period</span>
                    <span className="text-slate-900">
                      {receipt.category} · {receipt.period}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Channel &amp; Reference</span>
                    <span className="font-mono-num text-slate-900">
                      {receipt.method} · {receipt.referenceNo}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Payment Date</span>
                    <span className="text-slate-900">{formatShortDate(receipt.paidAt)}</span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-slate-200">
                    <span className="text-sm font-semibold text-slate-900">Total Paid</span>
                    <span className="text-base font-bold text-emerald-700 font-mono-num">
                      {formatPesoExact(receipt.amount, tenant.currencySymbol)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printElementInIframe(receiptRef.current, `Receipt-${receipt.orNumber}`)
                  }
                  className="flex-1 py-2.5 px-3 rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => downloadReceiptPdf(tenant, receipt)}
                  className="flex-1 py-2.5 px-3 rounded-xl border border-teal-600 text-teal-700 text-xs font-semibold hover:bg-teal-50 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Save PDF
                </button>
                <button
                  type="button"
                  onClick={resetAndClose}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-[#0B253A] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
