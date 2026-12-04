import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  FileText,
  FolderOpen,
  Home,
  Megaphone,
  Plus,
  QrCode,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest, formatPesoExact, formatShortDate } from '../lib/api';
import { downloadSoaPdf } from '../lib/pdfExport';
import type {
  AdminModuleKey,
  Announcement,
  AuthSession,
  HoaDocument,
  Homeowner,
  PaymentTransaction,
  ServiceTicket,
  TenantConfig,
  TicketCategory,
  TicketPriority,
} from '../types/hoa';
import { AiAssistantPanel } from './AiAssistantPanel';
import { HoaBrandLogo } from './HoaBrandLogo';

export type ResidentTab = 'home' | 'payments' | 'updates' | 'profile';
export type ResidentSubView =
  | 'overview'
  | 'account_balance'
  | 'soa'
  | 'announcements'
  | 'documents'
  | 'tickets'
  | 'ai';

interface ResidentMobileViewProps {
  session: AuthSession | null;
  onRequireResidentAuth: () => void;
  tenant: TenantConfig;
  resident: Homeowner;
  payments: PaymentTransaction[];
  tickets: ServiceTicket[];
  announcements: Announcement[];
  documents: HoaDocument[];
  onOpenPaymentModal: (homeownerId?: string) => void;
  onOpenSoaModal: (homeownersList: Homeowner[], mode: 'single' | 'bulk') => void;
  onRefreshData: () => Promise<void>;
  onReportError?: (err: unknown, title?: string) => void;
}

export const ResidentMobileView: React.FC<ResidentMobileViewProps> = ({
  session,
  onRequireResidentAuth,
  tenant,
  resident,
  payments,
  tickets,
  announcements,
  documents,
  onOpenPaymentModal,
  onOpenSoaModal,
  onRefreshData,
  onReportError,
}) => {
  const [activeTab, setActiveTab] = useState<ResidentTab>('home');
  const [subView, setSubView] = useState<ResidentSubView>('overview');
  const [mobileBalanceOpen, setMobileBalanceOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<HoaDocument | null>(null);

  // Service ticket submission form
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [ticketTitle, setTicketTitle] = useState('');
  const [ticketCategory, setTicketCategory] = useState<TicketCategory>('Street Lighting');
  const [ticketPriority, setTicketPriority] = useState<TicketPriority>('Medium');
  const [ticketDescription, setTicketDescription] = useState('');
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // Profile edit
  const [editPhone, setEditPhone] = useState(resident.phone);
  const [editEmail, setEditEmail] = useState(resident.email);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setEditPhone(resident.phone);
    setEditEmail(resident.email);
  }, [resident.phone, resident.email]);

  useEffect(() => {
    if (errorMsg && onReportError) {
      onReportError(errorMsg, 'Resident Portal Error');
    }
  }, [errorMsg, onReportError]);

  const disabledSet = useMemo(
    () => new Set<AdminModuleKey>(tenant.disabledModules ?? []),
    [tenant.disabledModules]
  );

  const totalOutstanding =
    resident.monthlyDuesBalance + resident.otherCollectionsBalance + resident.bondsBalance;
  const residentPayments = payments.filter((p) => p.homeownerId === resident.id);
  const residentTickets = tickets.filter((t) => t.homeownerId === resident.id);
  const pinnedCount = announcements.filter((a) => a.pinned).length;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!session) {
      onRequireResidentAuth();
      return;
    }
    setSubmittingTicket(true);
    try {
      await apiRequest('/api/tickets', {
        method: 'POST',
        token: session.token,
        body: {
          homeownerId: resident.id,
          title: ticketTitle,
          category: ticketCategory,
          priority: ticketPriority,
          description: ticketDescription,
        },
      });
      setTicketTitle('');
      setTicketDescription('');
      setShowTicketForm(false);
      setProfileMsg('Service request submitted to HOA Engineering & Security.');
      await onRefreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit service request.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setProfileMsg(null);
    if (!session) {
      onRequireResidentAuth();
      return;
    }
    try {
      await apiRequest(`/api/homeowners/${resident.id}`, {
        method: 'PATCH',
        token: session.token,
        body: { phone: editPhone, email: editEmail },
      });
      setProfileMsg('Resident contact details saved.');
      await onRefreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update profile.');
    }
  };

  const brandParts = useMemo(() => {
    const raw = (tenant.brandName || 'HOAhub').trim();
    if (raw.toLowerCase() === 'hoahub') {
      return { prefix: 'HOA', suffix: 'hub' };
    }
    return { prefix: raw, suffix: '' };
  }, [tenant.brandName]);

  const rawQuickTiles: Array<{
    id: ResidentSubView | 'pay_now';
    label: string;
    icon: React.ReactNode;
    hidden?: boolean;
  }> = [
    {
      id: 'account_balance',
      label: 'My Account & Balance',
      icon: <Wallet className="w-8 h-8 text-cyan-600" strokeWidth={1.9} />,
    },
    {
      id: 'pay_now',
      label: 'Pay Dues Online',
      icon: <CreditCard className="w-8 h-8 text-teal-600" strokeWidth={1.9} />,
      hidden: disabledSet.has('payments'),
    },
    {
      id: 'soa',
      label: 'SOA Statement',
      icon: <FileText className="w-8 h-8 text-[#0B253A]" strokeWidth={1.9} />,
      hidden: disabledSet.has('soa'),
    },
    {
      id: 'announcements',
      label: 'Announcements',
      icon: <Megaphone className="w-8 h-8 text-indigo-700" strokeWidth={1.9} />,
      hidden: disabledSet.has('announcements'),
    },
    {
      id: 'documents',
      label: 'Documents',
      icon: <FolderOpen className="w-8 h-8 text-amber-500" strokeWidth={1.9} />,
      hidden: disabledSet.has('documents'),
    },
    {
      id: 'tickets',
      label: 'Community Updates',
      icon: <Users className="w-8 h-8 text-emerald-600" strokeWidth={1.9} />,
      hidden: disabledSet.has('tickets') && disabledSet.has('announcements'),
    },
  ];

  const quickTiles = rawQuickTiles.filter((t) => !t.hidden);

  const handleTileClick = (tileId: ResidentSubView | 'pay_now') => {
    if (tileId === 'pay_now') {
      onOpenPaymentModal(resident.id);
      return;
    }
    if (tileId === 'soa') {
      onOpenSoaModal([resident], 'single');
      return;
    }
    if (tileId === 'announcements') {
      setMobileBalanceOpen(false);
      setActiveTab('updates');
      setSubView('announcements');
      return;
    }
    if (tileId === 'tickets') {
      setMobileBalanceOpen(false);
      setActiveTab('updates');
      setSubView(disabledSet.has('tickets') ? 'announcements' : 'tickets');
      return;
    }
    if (tileId === 'documents') {
      setMobileBalanceOpen(false);
      setActiveTab('updates');
      setSubView('documents');
      return;
    }
    // My Account & Balance
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileBalanceOpen(true);
    } else {
      setActiveTab('payments');
      setSubView('account_balance');
    }
  };

  const renderAccountBalanceCard = (withBackOnMobile = false) => (
    <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
      {withBackOnMobile && (
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 bg-white">
          <button
            type="button"
            onClick={() => setMobileBalanceOpen(false)}
            className="min-w-[40px] min-h-[40px] -ml-1 rounded-xl flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Back to Resident Home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-sm font-bold text-slate-900">My Account &amp; Balance</span>
        </div>
      )}

      {/* Deep Emerald/Teal Balance Header */}
      <div
        className="p-6 text-white"
        style={{
          background: `linear-gradient(135deg, ${tenant.primaryColor || '#0F766E'}, ${tenant.sidebarColor || '#0B253A'})`,
        }}
      >
        <p className="text-xs text-teal-100 font-medium">Outstanding Balance</p>
        <p className="mt-1.5 text-3xl font-bold font-mono-num">
          {formatPesoExact(totalOutstanding, tenant.currencySymbol)}
        </p>
        <p className="mt-2 text-xs font-medium text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {totalOutstanding === 0
            ? 'Account is up to date'
            : 'Payment due for current billing cycle'}
        </p>
      </div>

      {/* Itemized Breakdown */}
      <div className="p-5 divide-y divide-slate-100 text-xs">
        <div className="py-3 flex items-center justify-between">
          <div>
            <p className="font-semibold text-slate-900">
              Monthly Dues ({resident.lastPaidPeriod})
            </p>
            <p className="text-[11px] text-slate-500">
              Standard {formatPesoExact(tenant.monthlyDuesAmount, tenant.currencySymbol)}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono-num font-bold text-slate-900">
              {resident.monthlyDuesBalance === 0
                ? formatPesoExact(tenant.monthlyDuesAmount, tenant.currencySymbol)
                : formatPesoExact(resident.monthlyDuesBalance, tenant.currencySymbol)}
            </p>
            <p
              className={`text-[11px] font-semibold ${
                resident.monthlyDuesBalance === 0 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {resident.monthlyDuesBalance === 0 ? 'Paid' : 'Balance Due'}
            </p>
          </div>
        </div>

        <div className="py-3 flex items-center justify-between">
          <span className="font-medium text-slate-700">Other Collections</span>
          <span className="font-mono-num font-semibold text-slate-900">
            {formatPesoExact(resident.otherCollectionsBalance, tenant.currencySymbol)}
          </span>
        </div>

        <div className="py-3 flex items-center justify-between">
          <span className="font-medium text-slate-700">Bonds</span>
          <span className="font-mono-num font-semibold text-slate-900">
            {formatPesoExact(resident.bondsBalance, tenant.currencySymbol)}
          </span>
        </div>
      </div>

      <div className="px-5 pb-5 space-y-2.5">
        {!disabledSet.has('payments') && (
          <button
            type="button"
            onClick={() => onOpenPaymentModal(resident.id)}
            style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
            className="w-full py-3 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity cursor-pointer flex items-center justify-center gap-2"
          >
            <QrCode className="w-4 h-4" />
            Pay Online (GCash · Maya · QR PH)
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileBalanceOpen(false);
            setActiveTab('payments');
            setSubView('account_balance');
          }}
          className="w-full px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-800 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-slate-500" />
            Payment History
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>

        {!disabledSet.has('soa') && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenSoaModal([resident], 'single')}
              className="px-3 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-slate-600" />
              Preview SOA
            </button>
            <button
              type="button"
              onClick={() => downloadSoaPdf(tenant, [resident], payments, 'single')}
              className="px-3 py-3 rounded-xl border border-rose-200 bg-rose-50/50 hover:bg-rose-50 flex items-center justify-center gap-1.5 text-xs font-semibold text-rose-700 cursor-pointer"
            >
              <Download className="w-4 h-4 text-rose-600" />
              Save SOA PDF
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100vh-64px)] bg-slate-50 pb-24 md:pb-10">
      <div className="max-w-6xl mx-auto px-0 sm:px-6 sm:py-6 space-y-5">
        {/* Desktop Sub-Navigation Bar */}
        <div className="hidden md:flex items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl px-5 py-3">
          <div className="flex items-center gap-3">
            <HoaBrandLogo className="w-8 h-8" tenant={tenant} />
            <div>
              <p className="text-sm font-bold text-slate-900">{tenant.subdivisionName}</p>
              <p className="text-xs text-slate-500">
                Resident Portal · {resident.lot}, {resident.block}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { key: 'home', label: 'Home' },
                { key: 'payments', label: 'Payments & SOA' },
                { key: 'updates', label: 'Updates & Tickets' },
                { key: 'profile', label: 'Profile' },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setMobileBalanceOpen(false);
                  setActiveTab(t.key);
                  setSubView('overview');
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === t.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {profileMsg && (
          <div className="mx-4 sm:mx-0 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between">
            <span>{profileMsg}</span>
            <button
              type="button"
              onClick={() => setProfileMsg(null)}
              className="font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}
        {errorMsg && (
          <div className="mx-4 sm:mx-0 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: HOME (Matches attached mobile dashboard design + responsive desktop Balance view) */}
        {activeTab === 'home' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Primary Mobile Homeowner Dashboard Screen */}
            <div className="lg:col-span-5">
              {mobileBalanceOpen ? (
                <div className="px-4 pt-4 lg:hidden">{renderAccountBalanceCard(true)}</div>
              ) : null}

              <div
                className={`${mobileBalanceOpen ? 'hidden lg:block' : 'block'} bg-[#F8FAFC] sm:bg-white sm:rounded-3xl sm:border sm:border-slate-200 sm:shadow-sm overflow-hidden`}
              >
                {/* Tropical Subdivision Sky Banner with Centered Logo & Sweeping White Arch */}
                <div className="relative h-48 sm:h-52 overflow-hidden bg-sky-100">
                  <img
                    src="/src/assets/images/subdivision_gate_hero_1796286665164.jpg"
                    alt={tenant.subdivisionName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center"
                  />
                  {/* Bright sky wash at top so logo + HOAhub wordmark stay ultra legible */}
                  <div className="absolute inset-0 bg-gradient-to-b from-white/95 via-sky-50/75 to-transparent" />

                  {/* Top-Right Notification Bell */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('updates');
                      setSubView('announcements');
                    }}
                    aria-label="Open HOA notifications and announcements"
                    className="absolute top-3.5 right-3.5 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/90 hover:bg-white border border-slate-200/80 shadow-xs flex items-center justify-center text-slate-900 cursor-pointer"
                  >
                    <Bell className="w-5 h-5 fill-slate-900 text-slate-900" />
                    {pinnedCount > 0 && (
                      <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-600 ring-2 ring-white" />
                    )}
                  </button>

                  {/* Centered Logo & Brand Wordmark */}
                  <div className="relative z-10 pt-5 px-6 flex flex-col items-center text-center">
                    <HoaBrandLogo className="w-14 h-14 drop-shadow-xs" tenant={tenant} />
                    <h2 className="mt-1 text-2xl font-extrabold tracking-tight leading-none">
                      <span style={{ color: tenant.sidebarColor || '#0B253A' }}>
                        {brandParts.prefix}
                      </span>
                      {brandParts.suffix && (
                        <span style={{ color: tenant.accentColor || '#10B981' }}>
                          {brandParts.suffix}
                        </span>
                      )}
                    </h2>
                    <p
                      className="text-[11px] font-bold tracking-tight mt-0.5"
                      style={{ color: tenant.sidebarColor || '#0B253A' }}
                    >
                      {tenant.brandSubtitle || tenant.hoaName}
                    </p>
                  </div>

                  {/* Sweeping White Arch matching reference design */}
                  <svg
                    viewBox="0 0 1440 96"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute -bottom-px left-0 right-0 w-full h-12 z-10 pointer-events-none"
                  >
                    <path
                      d="M0,18 C390,-6 920,34 1440,88 L1440,96 L0,96 Z"
                      fill="#FFFFFF"
                    />
                  </svg>
                </div>

                {/* Greeting Block + 2x3 Service Grid */}
                <div className="bg-white px-5 pt-1 pb-6 space-y-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-600">Hello,</p>
                      <h1 className="text-xl font-extrabold text-slate-900 tracking-tight leading-snug">
                        {resident.name}
                      </h1>
                      <p className="text-xs font-medium text-slate-500 mt-0.5">
                        {resident.lot}, {resident.block}
                      </p>
                    </div>
                    {!session && (
                      <button
                        type="button"
                        onClick={onRequireResidentAuth}
                        style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                        className="px-3.5 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Sign In / Activate
                      </button>
                    )}
                  </div>

                  {/* 2x3 Centered Icon Tiles */}
                  <div className="grid grid-cols-2 gap-3.5">
                    {quickTiles.map((tile) => (
                      <button
                        key={tile.id}
                        type="button"
                        onClick={() => handleTileClick(tile.id)}
                        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.05)] hover:border-teal-400 hover:shadow-md transition-all active:scale-[0.98] px-3 py-5 min-h-[114px] flex flex-col items-center justify-center text-center gap-2.5 cursor-pointer"
                      >
                        <div className="flex items-center justify-center">{tile.icon}</div>
                        <span className="text-xs font-bold text-slate-800 leading-tight max-w-[120px]">
                          {tile.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Desktop Right Column: Live Account Balance & Community Updates */}
            <div className="hidden lg:block lg:col-span-7 space-y-5">
              {renderAccountBalanceCard(false)}

              {!disabledSet.has('announcements') && announcements.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-3xl p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-bold text-slate-900">Latest Community Update</h3>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('updates');
                        setSubView('announcements');
                      }}
                      className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                  {announcements.slice(0, 1).map((ann) => (
                    <div key={ann.id} className="flex items-start gap-3.5">
                      {ann.imageUrl && (
                        <img
                          src={ann.imageUrl}
                          alt={ann.title}
                          referrerPolicy="no-referrer"
                          className="w-24 h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      )}
                      <div>
                        <p className="text-xs font-bold text-slate-900">{ann.title}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">{ann.publishedAt}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ann.summary}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PAYMENTS & SOA */}
        {activeTab === 'payments' && (
          <div className="px-4 sm:px-0 pt-4 sm:pt-0 space-y-5">
            {renderAccountBalanceCard(false)}

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">My Payment History</h3>
                {!disabledSet.has('payments') && (
                  <button
                    type="button"
                    onClick={() => onOpenPaymentModal(resident.id)}
                    style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                    className="px-3.5 py-1.5 rounded-xl text-white text-xs font-semibold cursor-pointer"
                  >
                    Pay Now
                  </button>
                )}
              </div>
              {residentPayments.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No online payments posted yet for {resident.lot}, {resident.block}.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {residentPayments.map((p) => (
                    <div
                      key={p.id}
                      className="px-5 py-4 flex items-center justify-between gap-4 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {p.orNumber} · {p.category} ({p.period})
                        </p>
                        <p className="text-slate-500 mt-0.5 font-mono-num">
                          {p.method} · {p.referenceNo} · {formatShortDate(p.paidAt)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-num font-bold text-slate-900">
                          {formatPesoExact(p.amount, tenant.currencySymbol)}
                        </p>
                        <p
                          className={`font-semibold ${
                            p.status === 'Paid' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {p.status}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: UPDATES, SERVICE TICKETS & DOCUMENTS */}
        {activeTab === 'updates' &&
          (() => {
            const updatesTabs = (
              [
                { key: 'announcements' as const, label: 'Announcements' },
                { key: 'tickets' as const, label: 'Service Requests' },
                { key: 'documents' as const, label: 'Documents' },
              ]
            ).filter((item) => !disabledSet.has(item.key));
            const activeUpdatesKey =
              subView === 'overview' || disabledSet.has(subView as AdminModuleKey)
                ? updatesTabs[0]?.key
                : subView;

            return (
              <div className="px-4 sm:px-0 pt-4 sm:pt-0 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
                    {updatesTabs.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSubView(item.key)}
                        className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap ${
                          activeUpdatesKey === item.key
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {!disabledSet.has('tickets') &&
                    (activeUpdatesKey === 'tickets' || activeUpdatesKey === 'announcements') && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!session) {
                            onRequireResidentAuth();
                            return;
                          }
                          setSubView('tickets');
                          setShowTicketForm(!showTicketForm);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#0B253A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        Submit Service Request
                      </button>
                    )}
                </div>

                {updatesTabs.length === 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                    Community updates, service requests, and documents are currently disabled by
                    your HOA Super Administrator.
                  </div>
                )}

                {!disabledSet.has('announcements') && activeUpdatesKey === 'announcements' && (
                  <div className="space-y-4">
                    {announcements.map((ann) => (
                      <div
                        key={ann.id}
                        className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col sm:flex-row gap-4"
                      >
                        {ann.imageUrl && (
                          <img
                            src={ann.imageUrl}
                            alt={ann.title}
                            referrerPolicy="no-referrer"
                            className="w-full sm:w-44 h-36 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        )}
                        <div>
                          <p className="text-xs text-slate-500">
                            {ann.category} · {ann.publishedAt}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 mt-0.5">{ann.title}</h3>
                          <p className="text-xs text-slate-700 mt-2 whitespace-pre-line leading-relaxed">
                            {ann.content}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {!disabledSet.has('tickets') && activeUpdatesKey === 'tickets' && (
                  <div className="space-y-4">
                    {showTicketForm && (
                      <form
                        onSubmit={handleSubmitTicket}
                        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
                      >
                        <h3 className="text-sm font-bold text-slate-900">
                          New Maintenance / Service Request
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <input
                            type="text"
                            required
                            placeholder="Short title (e.g. Gate RFID or street light)"
                            value={ticketTitle}
                            onChange={(e) => setTicketTitle(e.target.value)}
                            className="px-3 py-2 text-sm border border-slate-300 rounded-xl"
                          />
                          <select
                            value={ticketCategory}
                            onChange={(e) => setTicketCategory(e.target.value as TicketCategory)}
                            className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                          >
                            <option value="Street Lighting">Street Lighting</option>
                            <option value="Road & Drainage">Road &amp; Drainage</option>
                            <option value="Security & Gate">Security &amp; Gate</option>
                            <option value="Landscaping">Landscaping</option>
                            <option value="Plumbing / Water">Plumbing / Water</option>
                            <option value="Clubhouse Facility">Clubhouse Facility</option>
                          </select>
                          <select
                            value={ticketPriority}
                            onChange={(e) => setTicketPriority(e.target.value as TicketPriority)}
                            className="px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                          >
                            <option value="Low">Low Priority</option>
                            <option value="Medium">Medium Priority</option>
                            <option value="High">High Priority</option>
                            <option value="Urgent">Urgent</option>
                          </select>
                        </div>
                        <textarea
                          required
                          rows={3}
                          placeholder="Describe the location and issue..."
                          value={ticketDescription}
                          onChange={(e) => setTicketDescription(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={submittingTicket}
                            className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                          >
                            {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="space-y-3">
                      {residentTickets.length === 0 ? (
                        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-xs text-slate-500">
                          You have no active service requests. Tap &ldquo;Submit Service
                          Request&rdquo; to report an issue.
                        </div>
                      ) : (
                        residentTickets.map((t) => (
                          <div
                            key={t.id}
                            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-mono-num font-bold text-slate-900">
                                {t.id} · {t.category}
                              </span>
                              <span
                                className={`font-semibold ${
                                  t.status === 'Resolved'
                                    ? 'text-emerald-700'
                                    : t.status === 'In Progress'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-slate-900">{t.title}</h4>
                            <p className="text-xs text-slate-600">{t.description}</p>
                            {t.adminNotes && (
                              <p className="text-xs text-teal-800 pt-1">
                                HOA Response: {t.adminNotes}
                              </p>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {!disabledSet.has('documents') && activeUpdatesKey === 'documents' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <p className="text-xs text-slate-500">
                              {doc.category} · {doc.fileType} ({doc.fileSize})
                            </p>
                            <h3 className="text-sm font-bold text-slate-900 mt-1">{doc.title}</h3>
                            <p className="text-xs text-slate-600 mt-1">{doc.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedDoc(doc)}
                            className="self-start px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                          >
                            Read Document
                          </button>
                        </div>
                      ))}
                    </div>

                    {selectedDoc && (
                      <div className="bg-white border border-slate-300 rounded-2xl p-5 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-bold text-slate-900">{selectedDoc.title}</h4>
                          <button
                            type="button"
                            onClick={() => setSelectedDoc(null)}
                            className="text-xs font-semibold text-slate-500 cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                        <pre className="p-3 rounded-xl bg-slate-50 text-xs text-slate-700 whitespace-pre-wrap font-sans">
                          {selectedDoc.contentPreview}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

        {/* TAB 4: PROFILE & HOMEOWNER AI ASSISTANT */}
        {activeTab === 'profile' && (
          <div className="px-4 sm:px-0 pt-4 sm:pt-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleUpdateProfile}
              className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
                <div className="w-11 h-11 rounded-xl bg-[#0B253A] text-white flex items-center justify-center font-bold">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{resident.name}</h3>
                  <p className="text-xs text-slate-500">
                    {resident.lot}, {resident.block} · {tenant.subdivisionName}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-[#0B253A] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Update Contact Details
              </button>
            </form>

            {!disabledSet.has('ai') && (
              <div className="lg:col-span-7">
                <AiAssistantPanel
                  session={session}
                  onRequireAuth={onRequireResidentAuth}
                  tenant={tenant}
                  mode="homeowner"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Fixed Mobile Bottom Tab Bar (Home · Payments · Updates · Profile) */}
      <nav
        aria-label="Mobile Resident Navigation"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 items-center"
      >
        {(
          [
            { key: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
            { key: 'payments', label: 'Payments', icon: <CreditCard className="w-5 h-5" /> },
            { key: 'updates', label: 'Updates', icon: <Megaphone className="w-5 h-5" /> },
            { key: 'profile', label: 'Profile', icon: <User className="w-5 h-5" /> },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setMobileBalanceOpen(false);
                setActiveTab(tab.key);
                setSubView('overview');
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-[#0284C7]' : 'text-slate-500'
              }`}
            >
              {tab.icon}
              <span className="text-[10px] font-semibold tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
