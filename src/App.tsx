import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bot,
  Building2,
  Check,
  CreditCard,
  FileText,
  FolderOpen,
  LogOut,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { auth, signOutFirebase } from './firebase';
import { apiRequest } from './lib/api';
import {
  checkIsFirebaseAdmin,
  ensureFirestoreSeeded,
  subscribeToHoaFirestore,
  syncFullPortalSnapshotToFirestore,
  syncTenantDocToFirestore,
} from './lib/firestoreSync';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import {
  ErrorPopupModal,
  formatReadableAppError,
  type AppErrorPopupState,
} from './components/ErrorPopupModal';
import { HoaBrandLogo } from './components/HoaBrandLogo';
import { LoginPage } from './components/LoginPage';
import { PaymentModal } from './components/PaymentModal';
import { ResidentMobileView } from './components/ResidentMobileView';
import { SoaPrintModal } from './components/SoaPrintModal';
import type {
  AdminModuleKey,
  AuthSession,
  DashboardKPIs,
  FullPortalData,
  HeaderMenuKey,
  Homeowner,
  MonthlyTrendPoint,
  PaymentCategory,
  PaymentMethod,
  PublicOverviewResponse,
  TenantConfig,
} from './types/hoa';

type WorkspaceMode = 'admin' | 'resident' | 'modules';

function computeClientKpis(
  homeowners: Homeowner[],
  baseActiveHomeownersCount: number,
  baseCollectionsThisMonth: number
): DashboardKPIs {
  const activeRosterCount = Math.max(baseActiveHomeownersCount, homeowners.length);
  const withBalanceSampleCount = homeowners.filter(
    (h) => h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance > 0
  ).length;
  const totalOutstanding = homeowners.reduce(
    (sum, h) => sum + h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance,
    0
  );
  const paidHomeownersCount = Math.max(0, activeRosterCount - withBalanceSampleCount);
  const collectionRate =
    activeRosterCount > 0 ? Math.round((paidHomeownersCount / activeRosterCount) * 100) : 100;

  return {
    collectionsThisMonth: baseCollectionsThisMonth,
    outstandingDues: totalOutstanding,
    activeHomeowners: activeRosterCount,
    paidHomeownersCount,
    withBalanceCount: withBalanceSampleCount,
    collectionRate,
  };
}

export function App() {
  const [workspace, setWorkspace] = useState<WorkspaceMode>('admin');
  const [adminModule, setAdminModule] = useState<AdminModuleKey>('dashboard');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [overview, setOverview] = useState<PublicOverviewResponse | null>(null);
  const [portalData, setPortalData] = useState<FullPortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [errorPopup, setErrorPopup] = useState<AppErrorPopupState | null>(null);

  const showErrorPopup = useCallback((raw: unknown, title?: string) => {
    setErrorPopup(formatReadableAppError(raw, title));
  }, []);

  // Firebase Auth & Firestore Sync state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isFirebaseAuthReady, setIsFirebaseAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);

  const sessionRef = useRef<AuthSession | null>(null);
  sessionRef.current = session;
  const portalDataRef = useRef<FullPortalData | null>(null);
  portalDataRef.current = portalData;
  const overviewRef = useRef<PublicOverviewResponse | null>(null);
  overviewRef.current = overview;
  const hydratedServerForUidRef = useRef<string | null>(null);
  const firestoreStatsRef = useRef<{
    baseActiveHomeownersCount: number;
    baseCollectionsThisMonth: number;
    collectionsTrend: MonthlyTrendPoint[];
  } | null>(null);
  const firestoreBufferRef = useRef<Record<string, unknown>>({});

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialTab, setAuthInitialTab] = useState<'admin' | 'homeowner' | 'activate'>('admin');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentTargetHomeownerId, setPaymentTargetHomeownerId] = useState<string | undefined>(
    undefined
  );
  const [paymentPrefill, setPaymentPrefill] = useState<{
    method?: PaymentMethod;
    category?: PaymentCategory;
    period?: string;
    amount?: number;
  }>({});
  const [soaModalState, setSoaModalState] = useState<{
    open: boolean;
    homeowners: Homeowner[];
    mode: 'single' | 'bulk';
  }>({ open: false, homeowners: [], mode: 'single' });

  useEffect(() => {
    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason || '');
      if (msg.includes('AbortError') || msg.includes('WebSocket')) return;
      showErrorPopup(reason, 'Unexpected Application Error');
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => window.removeEventListener('unhandledrejection', onUnhandledRejection);
  }, [showErrorPopup]);

  const loadOverview = useCallback(async () => {
    try {
      const data = await apiRequest<PublicOverviewResponse>('/api/overview');
      setOverview(data);
      setLoadError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load HOA portal.';
      setLoadError(message);
      showErrorPopup(err, 'Connection Error');
    }
  }, [showErrorPopup]);

  const loadAuthenticatedPortal = useCallback(
    async (activeSession: AuthSession): Promise<FullPortalData | null> => {
      try {
        const data = await apiRequest<FullPortalData>('/api/portal', {
          token: activeSession.token,
        });
        setPortalData(data);
        return data;
      } catch (err) {
        console.error('Failed to load authenticated portal:', err);
        showErrorPopup(err, 'Failed to Load Portal Data');
        return null;
      }
    },
    [showErrorPopup]
  );

  const refreshAll = useCallback(async () => {
    await loadOverview();
    if (session) {
      const fresh = await loadAuthenticatedPortal(session);
      if (fresh && firebaseUser && isFirebaseAdmin) {
        try {
          await syncFullPortalSnapshotToFirestore(firebaseUser, true, fresh);
        } catch (err) {
          showErrorPopup(err, 'Cloud Firestore Sync Error');
        }
      }
    }
  }, [loadOverview, loadAuthenticatedPortal, session, firebaseUser, isFirebaseAdmin, showErrorPopup]);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await loadOverview();
      setLoading(false);
    })();
  }, [loadOverview]);

  const handleAuthenticated = useCallback(
    async (newSession: AuthSession) => {
      setSession(newSession);
      await loadAuthenticatedPortal(newSession);
      if (newSession.role === 'homeowner') {
        setWorkspace('resident');
      } else {
        setWorkspace('admin');
        setAdminModule((prev) => {
          if (
            newSession.allowedModules &&
            newSession.allowedModules.length > 0 &&
            !newSession.allowedModules.includes(prev)
          ) {
            return newSession.allowedModules[0];
          }
          return prev;
        });
      }
    },
    [loadAuthenticatedPortal]
  );

  // Firebase Authentication listener (runs once and restores Express session if needed)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsFirebaseAdmin(false);
        hydratedServerForUidRef.current = null;
        firestoreStatsRef.current = null;
        firestoreBufferRef.current = {};
        setIsFirebaseAuthReady(true);
        return;
      }

      try {
        const adminFlag = await checkIsFirebaseAdmin(user);
        setIsFirebaseAdmin(adminFlag);

        if (!sessionRef.current) {
          const idToken = await user.getIdToken();
          const restored = await apiRequest<AuthSession>('/api/auth/firebase-session', {
            method: 'POST',
            body: { idToken },
          });
          await handleAuthenticated(restored);
        }
      } catch (err) {
        console.error('Firebase auth initialization error:', err);
      } finally {
        setIsFirebaseAuthReady(true);
      }
    });

    return () => unsub();
  }, [handleAuthenticated]);

  // Real-time Firestore seeding, hydration, and listeners (only when Firebase auth is ready)
  useEffect(() => {
    if (!isFirebaseAuthReady || !firebaseUser) return;
    if (isFirebaseAdmin && !portalDataRef.current) return;

    let cancelled = false;
    let unsubFirestore: (() => void) | null = null;
    let hydrateTimer: number | null = null;

    const scheduleServerHydration = () => {
      if (!isFirebaseAdmin || hydratedServerForUidRef.current === firebaseUser.uid) return;
      const activeSession = sessionRef.current;
      if (!activeSession || activeSession.role !== 'admin') return;

      if (hydrateTimer !== null) {
        window.clearTimeout(hydrateTimer);
      }
      hydrateTimer = window.setTimeout(async () => {
        if (cancelled || hydratedServerForUidRef.current === firebaseUser.uid) return;
        const payload = firestoreBufferRef.current;
        if (Object.keys(payload).length === 0) return;
        hydratedServerForUidRef.current = firebaseUser.uid;
        try {
          await apiRequest('/api/portal/hydrate', {
            method: 'POST',
            token: activeSession.token,
            body: payload,
          });
        } catch (err) {
          console.error('Failed to hydrate Express runtime from Firestore:', err);
        }
      }, 300);
    };

    const startSync = async () => {
      try {
        if (isFirebaseAdmin && portalDataRef.current) {
          const didSeed = await ensureFirestoreSeeded(firebaseUser, true, portalDataRef.current);
          if (didSeed) {
            hydratedServerForUidRef.current = firebaseUser.uid;
          }
        }
        if (cancelled) return;

      unsubFirestore = subscribeToHoaFirestore(firebaseUser, isFirebaseAdmin, {
        onTenant: (nextTenant) => {
          firestoreBufferRef.current.tenant = nextTenant;
          setOverview((prev) => (prev ? { ...prev, tenant: nextTenant } : prev));
          setPortalData((prev) => (prev ? { ...prev, tenant: nextTenant } : prev));
          scheduleServerHydration();
        },
        onStats: (stats) => {
          firestoreStatsRef.current = stats;
          firestoreBufferRef.current.baseActiveHomeownersCount = stats.baseActiveHomeownersCount;
          firestoreBufferRef.current.baseCollectionsThisMonth = stats.baseCollectionsThisMonth;
          firestoreBufferRef.current.collectionsTrend = stats.collectionsTrend;
          setOverview((prev) =>
            prev ? { ...prev, collectionsTrend: stats.collectionsTrend } : prev
          );
          setPortalData((prev) => {
            if (!prev) return prev;
            const kpis = computeClientKpis(
              prev.homeowners,
              stats.baseActiveHomeownersCount,
              stats.baseCollectionsThisMonth
            );
            return { ...prev, collectionsTrend: stats.collectionsTrend, kpis };
          });
          scheduleServerHydration();
        },
        onHomeowners: (homeowners) => {
          firestoreBufferRef.current.homeowners = homeowners;
          setPortalData((prev) => {
            if (!prev) return prev;
            const stats = firestoreStatsRef.current;
            const kpis = stats
              ? computeClientKpis(
                  homeowners,
                  stats.baseActiveHomeownersCount,
                  stats.baseCollectionsThisMonth
                )
              : computeClientKpis(
                  homeowners,
                  prev.kpis.activeHomeowners,
                  prev.kpis.collectionsThisMonth
                );
            return { ...prev, homeowners, kpis };
          });
          scheduleServerHydration();
        },
        onPayments: (payments) => {
          firestoreBufferRef.current.payments = payments;
          setPortalData((prev) => (prev ? { ...prev, payments } : prev));
          scheduleServerHydration();
        },
        onTickets: (tickets) => {
          firestoreBufferRef.current.tickets = tickets;
          setPortalData((prev) => (prev ? { ...prev, tickets } : prev));
          scheduleServerHydration();
        },
        onAnnouncements: (announcements) => {
          firestoreBufferRef.current.announcements = announcements;
          setOverview((prev) => (prev ? { ...prev, announcements } : prev));
          setPortalData((prev) => (prev ? { ...prev, announcements } : prev));
          scheduleServerHydration();
        },
        onDocuments: (documents) => {
          firestoreBufferRef.current.documents = documents;
          setOverview((prev) => (prev ? { ...prev, documents } : prev));
          setPortalData((prev) => (prev ? { ...prev, documents } : prev));
          scheduleServerHydration();
        },
        onWorkforce: (workforce) => {
          firestoreBufferRef.current.workforce = workforce;
          setPortalData((prev) => (prev ? { ...prev, workforce } : prev));
          scheduleServerHydration();
        },
        onRoles: (roles) => {
          const isSuper = sessionRef.current?.roleId === 'role-super-admin';
          const scopedRoles = isSuper
            ? roles
            : roles.filter((r) => r.id !== 'role-super-admin');
          firestoreBufferRef.current.roles = scopedRoles;
          setPortalData((prev) => (prev ? { ...prev, roles: scopedRoles } : prev));
          scheduleServerHydration();
        },
        onAdminUsers: (adminUsers) => {
          const isSuper = sessionRef.current?.roleId === 'role-super-admin';
          const scopedUsers = isSuper
            ? adminUsers
            : adminUsers.filter((u) => u.roleId !== 'role-super-admin' && u.id !== 'adm-001');
          firestoreBufferRef.current.adminUsers = scopedUsers;
          setPortalData((prev) => (prev ? { ...prev, adminUsers: scopedUsers } : prev));
          scheduleServerHydration();
        },
        onSmtpConfig: (smtp) => {
          firestoreBufferRef.current.smtp = smtp;
          setPortalData((prev) => (prev ? { ...prev, smtp } : prev));
          scheduleServerHydration();
        },
      });
      } catch (err) {
        if (!cancelled) {
          showErrorPopup(err, 'Cloud Firestore Sync Error');
        }
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (hydrateTimer !== null) window.clearTimeout(hydrateTimer);
      if (unsubFirestore) unsubFirestore();
    };
  }, [isFirebaseAuthReady, firebaseUser, isFirebaseAdmin, Boolean(portalData), showErrorPopup]);

  const handleSignOut = async () => {
    await signOutFirebase().catch(() => {});
    setSession(null);
    setPortalData(null);
    setIsFirebaseAdmin(false);
    hydratedServerForUidRef.current = null;
    setWorkspace('admin');
  };

  // Enforce homeowner isolation from Admin Dashboard and role/module workspace boundaries
  useEffect(() => {
    const disabledSet = new Set<AdminModuleKey>(
      ((portalData?.tenant ?? overview?.tenant)?.disabledModules ?? []).filter(
        (m) => m !== 'users_roles'
      )
    );

    if (session?.role === 'homeowner') {
      if (workspace !== 'resident') {
        setWorkspace('resident');
      }
      return;
    }

    if (session?.role === 'admin') {
      const headerMenus =
        portalData?.allowedHeaderMenus ?? session.allowedHeaderMenus ?? ['admin_dashboard'];
      const allowedMods = portalData?.allowedModules ?? session.allowedModules ?? [];
      const activeAllowedMods = allowedMods.filter((m) => !disabledSet.has(m));

      if (activeAllowedMods.length > 0 && !activeAllowedMods.includes(adminModule)) {
        setAdminModule(activeAllowedMods[0]);
      }

      if (workspace === 'admin' && !headerMenus.includes('admin_dashboard')) {
        if (headerMenus.includes('homeowner_portal')) setWorkspace('resident');
        else if (headerMenus.includes('all_modules')) setWorkspace('modules');
      } else if (workspace === 'resident' && !headerMenus.includes('homeowner_portal')) {
        setWorkspace(headerMenus.includes('admin_dashboard') ? 'admin' : 'modules');
      } else if (workspace === 'modules' && !headerMenus.includes('all_modules')) {
        setWorkspace(headerMenus.includes('admin_dashboard') ? 'admin' : 'resident');
      }
    }
  }, [session, portalData, overview, workspace, adminModule]);

  if ((loading || !isFirebaseAuthReady) && !overview) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full space-y-3">
          <div className="h-5 w-40 bg-slate-200 rounded" />
          <div className="h-4 w-64 bg-slate-100 rounded" />
          <div className="h-24 w-full bg-slate-100 rounded-xl" />
        </div>
      </div>
    );
  }

  if (loadError || !overview) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-red-200 rounded-2xl p-6 max-w-md w-full space-y-3 text-center">
          <h1 className="text-base font-bold text-slate-900">Unable to Connect to HOA Server</h1>
          <p className="text-xs text-slate-600">{loadError}</p>
          <button
            type="button"
            onClick={refreshAll}
            className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  const tenant: TenantConfig = portalData?.tenant ?? overview.tenant;

  if (!session) {
    if (!isFirebaseAuthReady) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full space-y-3">
            <div className="h-5 w-40 bg-slate-200 rounded" />
            <div className="h-4 w-64 bg-slate-100 rounded" />
            <div className="h-24 w-full bg-slate-100 rounded-xl" />
          </div>
        </div>
      );
    }

    return (
      <>
        <LoginPage
          authStatus={portalData?.authStatus ?? overview.authStatus}
          tenant={tenant}
          initialMode={authInitialTab}
          onAuthenticated={handleAuthenticated}
          onReportError={showErrorPopup}
        />
        <ErrorPopupModal
          error={errorPopup}
          primaryColor={tenant.primaryColor || '#0F766E'}
          onClose={() => setErrorPopup(null)}
          onRetry={refreshAll}
        />
      </>
    );
  }
  const kpis = portalData?.kpis ?? overview.kpis;
  const collectionsTrend = portalData?.collectionsTrend ?? overview.collectionsTrend;
  const announcements = portalData?.announcements ?? overview.announcements;
  const documents = portalData?.documents ?? overview.documents;

  // Fallback preview data before Admin signs in (non-sensitive summary)
  const previewHomeowners: Homeowner[] = portalData?.homeowners ?? [
    {
      id: overview.sampleResidentAccount.id,
      name: overview.sampleResidentAccount.name,
      lot: overview.sampleResidentAccount.unitLabel.split(',')[0]?.trim() || 'Lot 18',
      block: overview.sampleResidentAccount.unitLabel.split(',')[1]?.trim() || 'Block 3',
      email: 'resident@acaciaheights.ph',
      phone: '0917-512-3489',
      status: 'active',
      monthlyDuesBalance: overview.sampleResidentAccount.monthlyDuesBalance,
      otherCollectionsBalance: overview.sampleResidentAccount.otherCollectionsBalance,
      bondsBalance: overview.sampleResidentAccount.bondsBalance,
      lastPaidPeriod: overview.sampleResidentAccount.lastPaidPeriod,
      accountActivated: true,
    },
    {
      id: 'ho-002',
      name: 'Maria Santos',
      lot: 'Lot 7',
      block: 'Block 1',
      email: 'resident@acaciaheights.ph',
      phone: '0918-402-1190',
      status: 'active',
      monthlyDuesBalance: 0,
      otherCollectionsBalance: 0,
      bondsBalance: 0,
      lastPaidPeriod: 'Jul 2025',
      accountActivated: true,
    },
  ];

  const previewPayments =
    portalData?.payments ??
    overview.recentPaymentsSummary.map((p, idx) => ({
      id: p.id,
      orNumber: `OR-2025-089${1 - idx}`,
      homeownerId: idx === 0 ? 'ho-001' : 'ho-002',
      homeownerName: p.unitLabel,
      unitLabel: p.unitLabel,
      category: p.category,
      period: p.period,
      amount: p.amount,
      method: p.method,
      referenceNo: p.method === 'GCash' ? 'GC-9084127731' : 'QRPH-554102938',
      status: p.status,
      paidAt: p.paidAt,
    }));

  const previewTickets = portalData?.tickets ?? [
    {
      id: 'SR-2025-104',
      homeownerId: 'ho-001',
      homeownerName: 'Juan Dela Cruz',
      unitLabel: 'Lot 18, Block 3',
      category: 'Street Lighting' as const,
      title: 'Flickering LED street lamp near Block 3 corner',
      description:
        'Lamp post #14 outside Lot 18 turns off intermittently around 10 PM. Needs ballast or driver inspection.',
      priority: 'Medium' as const,
      status: 'In Progress' as const,
      assignedStaff: 'Engr. Danilo Perez (Maintenance Lead)',
      createdAt: '2025-07-19T08:30:00.000Z',
      updatedAt: '2025-07-20T13:15:00.000Z',
      adminNotes: 'Replacement LED driver ordered; scheduled installation tomorrow 9:00 AM.',
    },
  ];

  const activeResident =
    (session?.role === 'homeowner'
      ? previewHomeowners.find((h) => h.id === session.homeownerId)
      : undefined) ?? previewHomeowners[0];

  const disabledModulesSet = new Set<AdminModuleKey>(
    (tenant.disabledModules ?? []).filter((m) => m !== 'users_roles')
  );
  const effectiveAdminModules =
    session?.role === 'admin'
      ? (portalData?.allowedModules ?? session.allowedModules ?? []).filter(
          (m) => !disabledModulesSet.has(m)
        )
      : null;

  const isHomeowner = session?.role === 'homeowner';
  const effectiveHeaderMenus: HeaderMenuKey[] = isHomeowner
    ? ['homeowner_portal']
    : session?.role === 'admin'
      ? portalData?.allowedHeaderMenus ?? session.allowedHeaderMenus ?? ['admin_dashboard']
      : ['admin_dashboard', 'homeowner_portal', 'service_tickets', 'all_modules'];

  const canSeeHeaderMenu = (key: HeaderMenuKey): boolean => {
    if (!effectiveHeaderMenus.includes(key)) return false;
    if (key === 'service_tickets' && disabledModulesSet.has('tickets')) return false;
    if (
      key === 'service_tickets' &&
      effectiveAdminModules &&
      !effectiveAdminModules.includes('tickets')
    ) {
      return false;
    }
    return true;
  };

  const rawCapabilitiesCards: Array<{
    title: string;
    moduleKey: AdminModuleKey;
    icon: React.ReactNode;
    items: string[];
    target: { mode: WorkspaceMode; adminMod?: AdminModuleKey };
  }> = [
    {
      title: 'Billing & Collections',
      moduleKey: 'billing',
      icon: <CreditCard className="w-5 h-5 text-teal-700" />,
      items: [
        'Monthly Dues',
        'Other Collections',
        'Bonds',
        'Manual & Online Payments (GCash, Maya, QR PH)',
        'Official Receipts & Refunds',
      ],
      target: { mode: 'admin', adminMod: 'billing' },
    },
    {
      title: 'Statement of Account',
      moduleKey: 'soa',
      icon: <FileText className="w-5 h-5 text-teal-700" />,
      items: [
        'Per Homeowner SOA',
        'Bulk SOA PDF for Active Homeowners',
        'Preview & Download',
      ],
      target: { mode: 'admin', adminMod: 'soa' },
    },
    {
      title: 'Homeowner Portal',
      moduleKey: 'homeowners',
      icon: <Users className="w-5 h-5 text-teal-700" />,
      items: [
        'Self Registration & Digital Account Activation',
        'Profile Management',
        'View Balances & Payment Access',
      ],
      target: { mode: 'resident' },
    },
    {
      title: 'Website & Mobile App',
      moduleKey: 'customize',
      icon: <Smartphone className="w-5 h-5 text-teal-700" />,
      items: [
        'Tenant-Aware Branding',
        'Per-HOA Login Page',
        'Responsive Web + Mobile Layout',
      ],
      target: { mode: 'admin', adminMod: 'customize' },
    },
    {
      title: 'Documents & Community',
      moduleKey: 'documents',
      icon: <FolderOpen className="w-5 h-5 text-teal-700" />,
      items: [
        'Document Repository',
        'Announcements & Community Updates',
        'Service Request Ticketing',
      ],
      target: { mode: 'admin', adminMod: 'documents' },
    },
    {
      title: 'Workforce & Payroll',
      moduleKey: 'workforce',
      icon: <Building2 className="w-5 h-5 text-teal-700" />,
      items: [
        'Employee Attendance',
        'Time In / Time Out',
        'Payroll Support & Cash Advance Deduction',
      ],
      target: { mode: 'admin', adminMod: 'workforce' },
    },
    {
      title: 'Reports & Analytics',
      moduleKey: 'reports',
      icon: <ShieldCheck className="w-5 h-5 text-teal-700" />,
      items: [
        'Financial Reports & CSV Export',
        'Homeowner Balance Report',
        'Collection Monitoring & Dashboard Analytics',
      ],
      target: { mode: 'admin', adminMod: 'reports' },
    },
    {
      title: 'AI-Powered Assistance',
      moduleKey: 'ai',
      icon: <Bot className="w-5 h-5 text-teal-700" />,
      items: [
        'Admin AI Assistant',
        'Homeowner AI Assistant',
        'Tenant-Aware Responses',
      ],
      target: { mode: 'admin', adminMod: 'ai' },
    },
  ];

  const capabilitiesCards = rawCapabilitiesCards.filter((card) => {
    if (disabledModulesSet.has(card.moduleKey)) return false;
    if (effectiveAdminModules && card.target.adminMod && !effectiveAdminModules.includes(card.target.adminMod)) {
      return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="no-print sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark + logo */}
        <button
          type="button"
          onClick={() => {
            if (isHomeowner) {
              setWorkspace('resident');
            } else if (canSeeHeaderMenu('admin_dashboard')) {
              setWorkspace('admin');
              setAdminModule(effectiveAdminModules?.[0] || 'dashboard');
            }
          }}
          style={{ color: tenant.sidebarColor || '#0B253A' }}
          className="flex items-center gap-2 text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HoaBrandLogo className="w-7 h-7 shrink-0" tenant={tenant} />
          <span>{tenant.brandName}</span>
        </button>

        {/* Zone 2: Clean role-filtered single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {!isHomeowner && canSeeHeaderMenu('admin_dashboard') && (
            <button
              type="button"
              onClick={() => setWorkspace('admin')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                workspace === 'admin'
                  ? 'text-[#0F766E] font-semibold underline underline-offset-8'
                  : 'hover:text-slate-900'
              }`}
            >
              Admin Dashboard
            </button>
          )}
          {canSeeHeaderMenu('homeowner_portal') && (
            <button
              type="button"
              onClick={() => setWorkspace('resident')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                workspace === 'resident'
                  ? 'text-[#0F766E] font-semibold underline underline-offset-8'
                  : 'hover:text-slate-900'
              }`}
            >
              Homeowner Portal
            </button>
          )}
          {!isHomeowner && canSeeHeaderMenu('service_tickets') && (
            <button
              type="button"
              onClick={() => {
                setWorkspace('admin');
                setAdminModule('tickets');
              }}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Service Tickets
            </button>
          )}
          {!isHomeowner && canSeeHeaderMenu('all_modules') && (
            <button
              type="button"
              onClick={() => setWorkspace('modules')}
              className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                workspace === 'modules'
                  ? 'text-[#0F766E] font-semibold underline underline-offset-8'
                  : 'hover:text-slate-900'
              }`}
            >
              All Modules
            </button>
          )}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          {session ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out ({session.role === 'admin' ? 'Admin' : session.displayName.split(' ')[0]})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthInitialTab(workspace === 'resident' ? 'homeowner' : 'admin');
                setAuthModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-[#0B253A] hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Portal Sign In
            </button>
          )}
        </div>
      </header>

      {/* Compact Mobile View Switcher (role-filtered; homeowners never see Admin Web) */}
      <div className="no-print md:hidden bg-white border-b border-slate-200 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
        {!isHomeowner && canSeeHeaderMenu('admin_dashboard') && (
          <button
            type="button"
            onClick={() => setWorkspace('admin')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              workspace === 'admin' ? 'bg-[#0F766E] text-white' : 'text-slate-600'
            }`}
          >
            Admin Web
          </button>
        )}
        {canSeeHeaderMenu('homeowner_portal') && (
          <button
            type="button"
            onClick={() => setWorkspace('resident')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              workspace === 'resident' ? 'bg-[#0F766E] text-white' : 'text-slate-600'
            }`}
          >
            Homeowner Mobile
          </button>
        )}
        {!isHomeowner && canSeeHeaderMenu('all_modules') && (
          <button
            type="button"
            onClick={() => setWorkspace('modules')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
              workspace === 'modules' ? 'bg-[#0F766E] text-white' : 'text-slate-600'
            }`}
          >
            All Modules
          </button>
        )}
      </div>

      {/* Active Workspace (Homeowners are strictly prevented from rendering AdminDashboardView) */}
      {!isHomeowner && workspace === 'admin' && (
        <AdminDashboardView
          activeModule={adminModule}
          onSelectModule={setAdminModule}
          session={session}
          onRequireAdminAuth={() => {
            setAuthInitialTab('admin');
            setAuthModalOpen(true);
          }}
          tenant={tenant}
          kpis={kpis}
          collectionsTrend={collectionsTrend}
          homeowners={previewHomeowners}
          payments={previewPayments}
          tickets={previewTickets}
          announcements={announcements}
          documents={documents}
          workforce={portalData?.workforce ?? []}
          adminUsers={portalData?.adminUsers ?? []}
          roles={portalData?.roles ?? []}
          allowedModules={portalData?.allowedModules ?? session?.allowedModules}
          smtp={portalData?.smtp}
          onOpenPaymentModal={(homeownerId, prefill) => {
            setPaymentTargetHomeownerId(homeownerId);
            setPaymentPrefill(prefill ?? {});
            setPaymentModalOpen(true);
          }}
          onOpenSoaModal={(list, mode) =>
            setSoaModalState({ open: true, homeowners: list, mode })
          }
          onRefreshData={refreshAll}
          onUpdateTenantLocal={(next) => {
            setOverview((prev) => (prev ? { ...prev, tenant: next } : prev));
            setPortalData((prev) => (prev ? { ...prev, tenant: next } : prev));
            if (firebaseUser && isFirebaseAdmin) {
              void syncTenantDocToFirestore(next).catch((err) =>
                showErrorPopup(err, 'Cloud Firestore Sync Error')
              );
            }
          }}
          onReportError={showErrorPopup}
        />
      )}

      {(isHomeowner || workspace === 'resident') && (
        <ResidentMobileView
          session={session}
          onRequireResidentAuth={() => {
            setAuthInitialTab('activate');
            setAuthModalOpen(true);
          }}
          tenant={tenant}
          resident={activeResident}
          payments={previewPayments}
          tickets={previewTickets}
          announcements={announcements}
          documents={documents}
          onOpenPaymentModal={(homeownerId) => {
            setPaymentTargetHomeownerId(homeownerId);
            setPaymentModalOpen(true);
          }}
          onOpenSoaModal={(list, mode) =>
            setSoaModalState({ open: true, homeowners: list, mode })
          }
          onRefreshData={refreshAll}
          onReportError={showErrorPopup}
        />
      )}

      {/* Complete Functionalities Grid matching the bottom half of the HOAhub image */}
      {!isHomeowner && workspace === 'modules' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                Complete HOA Functionalities
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Every module featured in {tenant.brandName} for {tenant.hoaName}. Click any card
                to launch that workspace directly.
              </p>
            </div>
            {!disabledModulesSet.has('customize') &&
              (!effectiveAdminModules || effectiveAdminModules.includes('customize')) && (
                <button
                  type="button"
                  onClick={() => {
                    setWorkspace('admin');
                    setAdminModule('customize');
                  }}
                  className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-semibold cursor-pointer"
                >
                  Customize HOA Settings
                </button>
              )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {capabilitiesCards.map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={() => {
                  setWorkspace(card.target.mode);
                  if (card.target.adminMod) setAdminModule(card.target.adminMod);
                }}
                className="bg-white border border-slate-200 hover:border-teal-600 rounded-2xl p-5 text-left transition-colors flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center shrink-0">
                      {card.icon}
                    </div>
                    <h2 className="text-sm font-bold text-slate-900">{card.title}</h2>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {card.items.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-slate-600">
                        <Check className="w-3.5 h-3.5 text-teal-700 mt-0.5 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <span className="text-xs font-semibold text-teal-700">Open Module →</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      {authModalOpen && (
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          authStatus={portalData?.authStatus ?? overview.authStatus}
          tenant={tenant}
          initialTab={authInitialTab}
          onAuthenticated={handleAuthenticated}
        />
      )}

      {paymentModalOpen && (
        <PaymentModal
          isOpen={paymentModalOpen}
          onClose={() => {
            setPaymentModalOpen(false);
            setPaymentPrefill({});
          }}
          session={session}
          onRequireAuth={() => {
            setPaymentModalOpen(false);
            setAuthInitialTab(workspace === 'resident' ? 'activate' : 'admin');
            setAuthModalOpen(true);
          }}
          tenant={tenant}
          homeowners={previewHomeowners}
          defaultHomeownerId={paymentTargetHomeownerId}
          defaultMethod={paymentPrefill.method}
          defaultCategory={paymentPrefill.category}
          defaultPeriod={paymentPrefill.period}
          defaultAmount={paymentPrefill.amount}
          onPaymentSuccess={async () => {
            await refreshAll();
          }}
        />
      )}

      {soaModalState.open && (
        <SoaPrintModal
          isOpen={soaModalState.open}
          onClose={() => setSoaModalState({ ...soaModalState, open: false })}
          tenant={tenant}
          homeowners={soaModalState.homeowners}
          payments={previewPayments}
          mode={soaModalState.mode}
        />
      )}

      <ErrorPopupModal
        error={errorPopup}
        primaryColor={tenant.primaryColor || '#0F766E'}
        onClose={() => setErrorPopup(null)}
        onRetry={refreshAll}
      />
    </div>
  );
}

export default App;
