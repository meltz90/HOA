import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminUser,
  Announcement,
  FullPortalData,
  HoaDocument,
  Homeowner,
  MonthlyTrendPoint,
  PaymentTransaction,
  RoleDefinition,
  ServiceTicket,
  SmtpSettingsPublic,
  TenantConfig,
  WorkforceRecord,
} from '../types/hoa';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mg.catuiran@gmail.com';

function clip(val: string | undefined, max: number): string {
  if (!val) return '';
  return val.length > max ? val.slice(0, max) : val;
}

export function sanitizeTenantPayload(t: TenantConfig): TenantConfig {
  const payload: TenantConfig = {
    hoaName: clip(t.hoaName, 140) || 'Acacia Heights Homeowners Association',
    subdivisionName: clip(t.subdivisionName, 140) || 'Acacia Heights Subdivision',
    brandName: clip(t.brandName, 80) || 'HOAhub',
    brandSubtitle: clip(t.brandSubtitle, 80) || 'Technology Services',
    monthlyDuesAmount: Math.min(100000, Math.max(100, Math.round(Number(t.monthlyDuesAmount) || 1500))),
    currencySymbol: clip(t.currencySymbol, 10) || '₱',
    accentTheme: t.accentTheme || 'teal',
    primaryColor: /^#[0-9A-Fa-f]{6}$/.test(t.primaryColor) ? t.primaryColor : '#0F766E',
    sidebarColor: /^#[0-9A-Fa-f]{6}$/.test(t.sidebarColor) ? t.sidebarColor : '#0B253A',
    accentColor: /^#[0-9A-Fa-f]{6}$/.test(t.accentColor) ? t.accentColor : '#10B981',
    logoType: t.logoType === 'custom' ? 'custom' : 'preset',
    logoPreset: t.logoPreset || 'shield_house',
    gcashMerchantNumber: clip(t.gcashMerchantNumber, 40),
    gcashMerchantName: clip(t.gcashMerchantName, 120),
    mayaMerchantNumber: clip(t.mayaMerchantNumber, 40),
    qrPhMerchantId: clip(t.qrPhMerchantId, 60),
    officeAddress: clip(t.officeAddress, 200),
    contactEmail: clip(t.contactEmail, 120),
    contactPhone: clip(t.contactPhone, 40),
    disabledModules: Array.isArray(t.disabledModules) ? t.disabledModules.slice(0, 20) : [],
    documentCategories: Array.isArray(t.documentCategories)
      ? t.documentCategories
          .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          .map((c) => clip(c.trim(), 60))
          .slice(0, 25)
      : [],
  };
  if (t.customLogoDataUrl && t.customLogoDataUrl.length <= 750000) {
    payload.customLogoDataUrl = t.customLogoDataUrl;
  }
  return payload;
}

function sanitizeHomeownerPayload(h: Homeowner & { ownerUid?: string }) {
  const docData: Record<string, unknown> = {
    id: clip(h.id, 64),
    name: clip(h.name, 100),
    lot: clip(h.lot, 40),
    block: clip(h.block, 40),
    email: clip(h.email, 120),
    phone: clip(h.phone, 40),
    status: h.status,
    monthlyDuesBalance: Math.max(0, Number(h.monthlyDuesBalance) || 0),
    otherCollectionsBalance: Math.max(0, Number(h.otherCollectionsBalance) || 0),
    bondsBalance: Math.max(0, Number(h.bondsBalance) || 0),
    lastPaidPeriod: clip(h.lastPaidPeriod, 40),
    accountActivated: Boolean(h.accountActivated),
  };
  if (h.ownerUid) docData.ownerUid = clip(h.ownerUid, 128);
  return docData;
}

function sanitizePaymentPayload(p: PaymentTransaction & { ownerUid?: string }) {
  const docData: Record<string, unknown> = {
    id: clip(p.id, 64),
    orNumber: clip(p.orNumber, 40),
    homeownerId: clip(p.homeownerId, 64),
    homeownerName: clip(p.homeownerName, 100),
    unitLabel: clip(p.unitLabel, 100),
    category: p.category,
    period: clip(p.period, 40),
    amount: Math.min(500000, Math.max(1, Number(p.amount) || 1)),
    method: p.method,
    referenceNo: clip(p.referenceNo, 80),
    status: p.status,
    paidAt: clip(p.paidAt, 40),
  };
  if (p.ownerUid) docData.ownerUid = clip(p.ownerUid, 128);
  return docData;
}

function sanitizeTicketPayload(t: ServiceTicket & { ownerUid?: string }) {
  const docData: Record<string, unknown> = {
    id: clip(t.id, 64),
    homeownerId: clip(t.homeownerId, 64),
    homeownerName: clip(t.homeownerName, 100),
    unitLabel: clip(t.unitLabel, 80),
    category: t.category,
    title: clip(t.title, 160),
    description: clip(t.description, 1200),
    priority: t.priority,
    status: t.status,
    assignedStaff: clip(t.assignedStaff, 100),
    createdAt: clip(t.createdAt, 40),
    updatedAt: clip(t.updatedAt, 40),
    adminNotes: clip(t.adminNotes, 500),
  };
  if (t.ownerUid) docData.ownerUid = clip(t.ownerUid, 128);
  return docData;
}

function sanitizeAnnouncementPayload(a: Announcement) {
  const docData: Record<string, unknown> = {
    id: clip(a.id, 64),
    title: clip(a.title, 180),
    category: a.category,
    summary: clip(a.summary, 320),
    content: clip(a.content, 2500),
    publishedAt: clip(a.publishedAt, 40),
    author: clip(a.author, 120),
    pinned: Boolean(a.pinned),
    visibility: 'community',
  };
  if (a.imageUrl) docData.imageUrl = clip(a.imageUrl, 750000);
  return docData;
}

function sanitizeDocumentPayload(d: HoaDocument) {
  return {
    id: clip(d.id, 64),
    title: clip(d.title, 180),
    category: clip(d.category, 60) || 'Board Resolutions',
    fileType: d.fileType,
    fileSize: clip(d.fileSize, 30),
    updatedAt: clip(d.updatedAt, 40),
    description: clip(d.description, 400),
    contentPreview: clip(d.contentPreview, 2000),
    visibility: 'community',
  };
}

function sanitizeWorkforcePayload(w: WorkforceRecord) {
  return {
    id: clip(w.id, 64),
    employeeName: clip(w.employeeName, 100),
    role: w.role,
    shift: clip(w.shift, 60),
    timeIn: w.timeIn ? clip(w.timeIn, 30) : null,
    timeOut: w.timeOut ? clip(w.timeOut, 30) : null,
    attendanceStatus: w.attendanceStatus,
    daysWorked: Math.max(0, Number(w.daysWorked) || 0),
    dailyRate: Math.max(0, Number(w.dailyRate) || 0),
    cashAdvanceDeduction: Math.max(0, Number(w.cashAdvanceDeduction) || 0),
    netPay: Math.max(0, Number(w.netPay) || 0),
  };
}

function sanitizeSmtpConfigPayload(s: SmtpSettingsPublic) {
  const docData: Record<string, unknown> = {
    enabled: Boolean(s.enabled),
    host: clip(s.host, 255),
    port: Math.min(65535, Math.max(1, Math.round(Number(s.port) || 587))),
    secure: Boolean(s.secure),
    username: clip(s.username, 160),
    hasPassword: Boolean(s.hasPassword),
    fromName: clip(s.fromName, 120),
    fromEmail: clip(s.fromEmail, 160),
    autoNotifyPayments: Boolean(s.autoNotifyPayments),
    autoNotifyAnnouncements: Boolean(s.autoNotifyAnnouncements),
    autoNotifyTickets: Boolean(s.autoNotifyTickets),
  };
  if (s.lastTestedAt) docData.lastTestedAt = clip(s.lastTestedAt, 40);
  if (s.lastTestStatus) docData.lastTestStatus = clip(s.lastTestStatus, 160);
  return docData;
}

export async function checkIsFirebaseAdmin(user: User): Promise<boolean> {
  if (user.emailVerified && user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureFirestoreSeeded(
  user: User,
  isAdmin: boolean,
  portalData: FullPortalData
): Promise<boolean> {
  if (!isAdmin) return false;

  let tenantSnap;
  try {
    tenantSnap = await getDoc(doc(db, 'tenant', 'default'));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'tenant/default');
  }

  if (tenantSnap.exists()) {
    return false;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'tenant', 'default'), sanitizeTenantPayload(portalData.tenant));
  batch.set(doc(db, 'dashboardStats', 'summary'), {
    baseActiveHomeownersCount: portalData.kpis.activeHomeowners,
    baseCollectionsThisMonth: portalData.kpis.collectionsThisMonth,
    collectionsTrend: portalData.collectionsTrend.slice(0, 24),
  });
  batch.set(doc(db, 'admins', user.uid), {
    uid: user.uid,
    email: clip(user.email || BOOTSTRAPPED_ADMIN_EMAIL, 120),
    roleId: 'role-super-admin',
  });

  for (const r of portalData.roles ?? []) {
    batch.set(doc(db, 'roles', r.id), {
      id: clip(r.id, 64),
      name: clip(r.name, 60),
      description: clip(r.description, 240),
      allowedModules: r.allowedModules.slice(0, 20),
      ...(Array.isArray(r.allowedHeaderMenus)
        ? { allowedHeaderMenus: r.allowedHeaderMenus.slice(0, 10) }
        : {}),
      ...(typeof r.isSystem === 'boolean' ? { isSystem: r.isSystem } : {}),
    });
  }
  for (const u of portalData.adminUsers ?? []) {
    batch.set(doc(db, 'adminUsers', u.id), {
      id: clip(u.id, 64),
      name: clip(u.name, 80),
      email: clip(u.email, 120),
      roleId: clip(u.roleId, 64),
      status: u.status,
      hasPassword: Boolean(u.hasPassword),
      createdAt: clip(u.createdAt, 40),
    });
  }
  for (const h of portalData.homeowners) {
    batch.set(doc(db, 'homeowners', h.id), sanitizeHomeownerPayload(h));
  }
  for (const p of portalData.payments) {
    batch.set(doc(db, 'payments', p.id), sanitizePaymentPayload(p));
  }
  for (const t of portalData.tickets) {
    batch.set(doc(db, 'tickets', t.id), sanitizeTicketPayload(t));
  }
  for (const a of portalData.announcements) {
    batch.set(doc(db, 'announcements', a.id), sanitizeAnnouncementPayload(a));
  }
  for (const d of portalData.documents) {
    batch.set(doc(db, 'documents', d.id), sanitizeDocumentPayload(d));
  }
  for (const w of portalData.workforce) {
    batch.set(doc(db, 'workforce', w.id), sanitizeWorkforcePayload(w));
  }
  if (portalData.smtp) {
    batch.set(doc(db, 'smtpConfig', 'default'), sanitizeSmtpConfigPayload(portalData.smtp));
  }

  try {
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'initial-seed-batch');
  }
}

export interface FirestoreLiveHandlers {
  onTenant: (tenant: TenantConfig) => void;
  onStats: (stats: {
    baseActiveHomeownersCount: number;
    baseCollectionsThisMonth: number;
    collectionsTrend: MonthlyTrendPoint[];
  }) => void;
  onHomeowners: (homeowners: Homeowner[]) => void;
  onPayments: (payments: PaymentTransaction[]) => void;
  onTickets: (tickets: ServiceTicket[]) => void;
  onAnnouncements: (announcements: Announcement[]) => void;
  onDocuments: (documents: HoaDocument[]) => void;
  onWorkforce?: (workforce: WorkforceRecord[]) => void;
  onRoles?: (roles: RoleDefinition[]) => void;
  onAdminUsers?: (adminUsers: AdminUser[]) => void;
  onSmtpConfig?: (smtp: SmtpSettingsPublic) => void;
}

export function subscribeToHoaFirestore(
  user: User,
  isAdmin: boolean,
  handlers: FirestoreLiveHandlers
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  unsubs.push(
    onSnapshot(
      doc(db, 'tenant', 'default'),
      (snap) => {
        if (snap.exists()) {
          handlers.onTenant(snap.data() as TenantConfig);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'tenant/default')
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'dashboardStats', 'summary'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as {
            baseActiveHomeownersCount: number;
            baseCollectionsThisMonth: number;
            collectionsTrend: MonthlyTrendPoint[];
          };
          handlers.onStats(data);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'dashboardStats/summary')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'announcements'), where('visibility', '==', 'community')),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Announcement);
        if (items.length > 0 || isAdmin) handlers.onAnnouncements(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'documents'), where('visibility', '==', 'community')),
      (snap) => {
        const items = snap.docs.map((d) => d.data() as HoaDocument);
        if (items.length > 0 || isAdmin) handlers.onDocuments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'documents')
    )
  );

  const homeownersTarget = isAdmin
    ? collection(db, 'homeowners')
    : query(collection(db, 'homeowners'), where('ownerUid', '==', user.uid));
  unsubs.push(
    onSnapshot(
      homeownersTarget,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as Homeowner);
        if (items.length > 0 || isAdmin) handlers.onHomeowners(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'homeowners')
    )
  );

  const paymentsTarget = isAdmin
    ? collection(db, 'payments')
    : query(collection(db, 'payments'), where('ownerUid', '==', user.uid));
  unsubs.push(
    onSnapshot(
      paymentsTarget,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as PaymentTransaction)
          .sort((a, b) => b.paidAt.localeCompare(a.paidAt));
        if (items.length > 0 || isAdmin) handlers.onPayments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'payments')
    )
  );

  const ticketsTarget = isAdmin
    ? collection(db, 'tickets')
    : query(collection(db, 'tickets'), where('ownerUid', '==', user.uid));
  unsubs.push(
    onSnapshot(
      ticketsTarget,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as ServiceTicket)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        if (items.length > 0 || isAdmin) handlers.onTickets(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'tickets')
    )
  );

  if (isAdmin) {
    unsubs.push(
      onSnapshot(
        collection(db, 'workforce'),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as WorkforceRecord);
          handlers.onWorkforce?.(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'workforce')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'roles'),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as RoleDefinition);
          handlers.onRoles?.(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'roles')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'adminUsers'),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as AdminUser);
          handlers.onAdminUsers?.(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'adminUsers')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'smtpConfig', 'default'),
        (snap) => {
          if (snap.exists()) {
            handlers.onSmtpConfig?.(snap.data() as SmtpSettingsPublic);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'smtpConfig/default')
      )
    );
  }

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}

export async function syncFullPortalSnapshotToFirestore(
  user: User,
  isAdmin: boolean,
  portalData: FullPortalData
): Promise<void> {
  if (!isAdmin) return;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tenant', 'default'), sanitizeTenantPayload(portalData.tenant));
    batch.set(doc(db, 'dashboardStats', 'summary'), {
      baseActiveHomeownersCount: portalData.kpis.activeHomeowners,
      baseCollectionsThisMonth: portalData.kpis.collectionsThisMonth,
      collectionsTrend: portalData.collectionsTrend.slice(0, 24),
    });
    batch.set(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email: clip(user.email || BOOTSTRAPPED_ADMIN_EMAIL, 120),
      roleId: 'role-super-admin',
    });

    for (const r of portalData.roles ?? []) {
      batch.set(doc(db, 'roles', r.id), {
        id: clip(r.id, 64),
        name: clip(r.name, 60),
        description: clip(r.description, 240),
        allowedModules: r.allowedModules.slice(0, 20),
        ...(Array.isArray(r.allowedHeaderMenus)
          ? { allowedHeaderMenus: r.allowedHeaderMenus.slice(0, 10) }
          : {}),
        ...(typeof r.isSystem === 'boolean' ? { isSystem: r.isSystem } : {}),
      });
    }
    for (const u of portalData.adminUsers ?? []) {
      batch.set(doc(db, 'adminUsers', u.id), {
        id: clip(u.id, 64),
        name: clip(u.name, 80),
        email: clip(u.email, 120),
        roleId: clip(u.roleId, 64),
        status: u.status,
        hasPassword: Boolean(u.hasPassword),
        createdAt: clip(u.createdAt, 40),
      });
    }
    for (const h of portalData.homeowners) {
      batch.set(doc(db, 'homeowners', h.id), sanitizeHomeownerPayload(h));
    }
    for (const p of portalData.payments) {
      batch.set(doc(db, 'payments', p.id), sanitizePaymentPayload(p));
    }
    for (const t of portalData.tickets) {
      batch.set(doc(db, 'tickets', t.id), sanitizeTicketPayload(t));
    }
    for (const a of portalData.announcements) {
      batch.set(doc(db, 'announcements', a.id), sanitizeAnnouncementPayload(a));
    }
    for (const d of portalData.documents) {
      batch.set(doc(db, 'documents', d.id), sanitizeDocumentPayload(d));
    }
    for (const w of portalData.workforce) {
      batch.set(doc(db, 'workforce', w.id), sanitizeWorkforcePayload(w));
    }
    if (portalData.smtp) {
      batch.set(doc(db, 'smtpConfig', 'default'), sanitizeSmtpConfigPayload(portalData.smtp));
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sync-full-snapshot');
  }
}

export async function syncTenantDocToFirestore(tenant: TenantConfig): Promise<void> {
  try {
    await setDoc(doc(db, 'tenant', 'default'), sanitizeTenantPayload(tenant));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tenant/default');
  }
}

export async function removeAnnouncementFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
  }
}

export async function removeAdminUserFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'adminUsers', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `adminUsers/${id}`);
  }
}

export async function removeRoleFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'roles', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `roles/${id}`);
  }
}

export async function removeHomeownerFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'homeowners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `homeowners/${id}`);
  }
}

export async function removePaymentFromFirestore(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'payments', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `payments/${id}`);
  }
}
