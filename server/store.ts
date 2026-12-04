import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_ADMIN_MODULES,
  DEFAULT_DOCUMENT_CATEGORIES,
  type AdminUser,
  type Announcement,
  type DashboardKPIs,
  type HoaDocument,
  type Homeowner,
  type MonthlyTrendPoint,
  type PaymentTransaction,
  type RoleDefinition,
  type ServiceTicket,
  type SmtpSettingsPublic,
  type TenantConfig,
  type WorkforceRecord,
} from '../src/types/hoa.js';

export interface StoredHomeowner extends Homeowner {
  passwordHash?: string;
}

export interface StoredAdminUser extends Omit<AdminUser, 'hasPassword'> {
  passwordHash?: string;
}

export interface StoredSmtpSettings extends Omit<SmtpSettingsPublic, 'hasPassword'> {
  password?: string;
}

export interface HoaDatabase {
  adminPasswordHash?: string;
  roles: RoleDefinition[];
  adminUsers: StoredAdminUser[];
  tenant: TenantConfig;
  smtp: StoredSmtpSettings;
  baseActiveHomeownersCount: number;
  baseCollectionsThisMonth: number;
  collectionsTrend: MonthlyTrendPoint[];
  homeowners: StoredHomeowner[];
  payments: PaymentTransaction[];
  tickets: ServiceTicket[];
  announcements: Announcement[];
  documents: HoaDocument[];
  workforce: WorkforceRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'hoa-db.json');

export function createDefaultRoles(): RoleDefinition[] {
  return [
    {
      id: 'role-super-admin',
      name: 'Super Administrator',
      description: 'Full access to all HOA modules, user management, and system customization.',
      allowedModules: ALL_ADMIN_MODULES.map((m) => m.key),
      allowedHeaderMenus: ['admin_dashboard', 'homeowner_portal', 'service_tickets', 'all_modules'],
      isSystem: true,
    },
    {
      id: 'role-treasurer',
      name: 'Treasurer / Billing Officer',
      description: 'Manages monthly dues, payments, statements of account, and financial reports.',
      allowedModules: [
        'dashboard',
        'homeowners',
        'billing',
        'soa',
        'payments',
        'reports',
        'documents',
        'ai',
      ],
      allowedHeaderMenus: ['admin_dashboard', 'all_modules'],
    },
    {
      id: 'role-maintenance',
      name: 'Property & Maintenance Lead',
      description: 'Handles resident service request tickets, announcements, and staff attendance.',
      allowedModules: [
        'dashboard',
        'tickets',
        'announcements',
        'documents',
        'workforce',
        'ai',
      ],
      allowedHeaderMenus: ['admin_dashboard', 'service_tickets'],
    },
    {
      id: 'role-secretary',
      name: 'HOA Secretary & Comms',
      description: 'Publishes member announcements, manages documents, and assists homeowners.',
      allowedModules: [
        'dashboard',
        'homeowners',
        'announcements',
        'documents',
        'tickets',
        'ai',
      ],
      allowedHeaderMenus: ['admin_dashboard', 'service_tickets', 'all_modules'],
    },
  ];
}

export function createDefaultAdminUsers(): StoredAdminUser[] {
  return [
    {
      id: 'adm-001',
      name: 'HOA Super Administrator',
      email: 'admin@acaciaheights-hoa.ph',
      roleId: 'role-super-admin',
      status: 'active',
      createdAt: '2025-07-01T00:00:00.000Z',
    },
  ];
}

function createInitialDatabase(): HoaDatabase {
  return {
    roles: createDefaultRoles(),
    adminUsers: createDefaultAdminUsers(),
    tenant: {
      hoaName: 'Acacia Heights Homeowners Association',
      subdivisionName: 'Acacia Heights Subdivision',
      brandName: 'HOAhub',
      brandSubtitle: 'Technology Services',
      monthlyDuesAmount: 1500,
      currencySymbol: '₱',
      accentTheme: 'teal',
      primaryColor: '#0F766E',
      sidebarColor: '#0B253A',
      accentColor: '#10B981',
      logoType: 'preset',
      logoPreset: 'shield_house',
      gcashMerchantNumber: '0917-842-5510',
      gcashMerchantName: 'Acacia Heights HOA Inc.',
      mayaMerchantNumber: '0918-773-9021',
      qrPhMerchantId: 'PH-HOA-ACACIA-001',
      officeAddress: 'Clubhouse Admin Office, Acacia Boulevard, Acacia Heights',
      contactEmail: 'admin@acaciaheights-hoa.ph',
      contactPhone: '(02) 8555-0192',
      disabledModules: [],
      documentCategories: [...DEFAULT_DOCUMENT_CATEGORIES],
    },
    smtp: {
      enabled: false,
      host: '',
      port: 587,
      secure: false,
      username: '',
      fromName: 'Acacia Heights Homeowners Association',
      fromEmail: 'admin@acaciaheights-hoa.ph',
      autoNotifyPayments: true,
      autoNotifyAnnouncements: true,
      autoNotifyTickets: true,
    },
    baseActiveHomeownersCount: 312,
    baseCollectionsThisMonth: 428750,
    collectionsTrend: [
      { month: 'Jan', collected: 215000, target: 450000 },
      { month: 'Feb', collected: 268000, target: 450000 },
      { month: 'Mar', collected: 295000, target: 450000 },
      { month: 'Apr', collected: 342000, target: 450000 },
      { month: 'May', collected: 390000, target: 450000 },
      { month: 'Jun', collected: 428750, target: 450000 },
    ],
    homeowners: [
      {
        id: 'ho-001',
        name: 'Juan Dela Cruz',
        lot: 'Lot 18',
        block: 'Block 3',
        email: 'juan.delacruz@acaciaheights.ph',
        phone: '0917-512-3489',
        status: 'active',
        monthlyDuesBalance: 0,
        otherCollectionsBalance: 0,
        bondsBalance: 0,
        lastPaidPeriod: 'Jul 2025',
        accountActivated: true,
      },
      {
        id: 'ho-002',
        name: 'Maria Santos',
        lot: 'Lot 7',
        block: 'Block 1',
        email: 'maria.santos@acaciaheights.ph',
        phone: '0918-402-1190',
        status: 'active',
        monthlyDuesBalance: 0,
        otherCollectionsBalance: 0,
        bondsBalance: 0,
        lastPaidPeriod: 'Jul 2025',
        accountActivated: true,
      },
      {
        id: 'ho-003',
        name: 'Roberto Reyes',
        lot: 'Lot 12',
        block: 'Block 5',
        email: 'roberto.reyes@acaciaheights.ph',
        phone: '0917-891-4421',
        status: 'active',
        monthlyDuesBalance: 4500,
        otherCollectionsBalance: 1500,
        bondsBalance: 10000,
        lastPaidPeriod: 'Apr 2025',
        accountActivated: true,
      },
      {
        id: 'ho-004',
        name: 'Elena Villanueva',
        lot: 'Lot 4',
        block: 'Block 2',
        email: 'elena.v@acaciaheights.ph',
        phone: '0919-630-8824',
        status: 'active',
        monthlyDuesBalance: 3000,
        otherCollectionsBalance: 500,
        bondsBalance: 0,
        lastPaidPeriod: 'May 2025',
        accountActivated: false,
      },
      {
        id: 'ho-005',
        name: 'Carlos Mendoza',
        lot: 'Lot 21',
        block: 'Block 6',
        email: 'carlos.mendoza@acaciaheights.ph',
        phone: '0927-315-7703',
        status: 'active',
        monthlyDuesBalance: 6000,
        otherCollectionsBalance: 2000,
        bondsBalance: 15000,
        lastPaidPeriod: 'Mar 2025',
        accountActivated: true,
      },
      {
        id: 'ho-006',
        name: 'Teresa Bautista',
        lot: 'Lot 9',
        block: 'Block 4',
        email: 'teresa.bautista@acaciaheights.ph',
        phone: '0917-204-9951',
        status: 'active',
        monthlyDuesBalance: 1500,
        otherCollectionsBalance: 0,
        bondsBalance: 0,
        lastPaidPeriod: 'Jun 2025',
        accountActivated: true,
      },
      {
        id: 'ho-007',
        name: 'Miguel Aquino',
        lot: 'Lot 15',
        block: 'Block 7',
        email: 'miguel.aquino@acaciaheights.ph',
        phone: '0998-741-2230',
        status: 'active',
        monthlyDuesBalance: 4500,
        otherCollectionsBalance: 1000,
        bondsBalance: 5000,
        lastPaidPeriod: 'Apr 2025',
        accountActivated: false,
      },
      {
        id: 'ho-008',
        name: 'Patricia Lim',
        lot: 'Lot 2',
        block: 'Block 8',
        email: 'patricia.lim@acaciaheights.ph',
        phone: '0917-668-1402',
        status: 'active',
        monthlyDuesBalance: 3000,
        otherCollectionsBalance: 500,
        bondsBalance: 4500,
        lastPaidPeriod: 'May 2025',
        accountActivated: true,
      },
      {
        id: 'ho-009',
        name: 'Andres Navarro',
        lot: 'Lot 11',
        block: 'Block 1',
        email: 'andres.navarro@acaciaheights.ph',
        phone: '0917-334-9012',
        status: 'active',
        monthlyDuesBalance: 0,
        otherCollectionsBalance: 0,
        bondsBalance: 0,
        lastPaidPeriod: 'Jul 2025',
        accountActivated: true,
      },
      {
        id: 'ho-010',
        name: 'Clarissa Ramos',
        lot: 'Lot 19',
        block: 'Block 2',
        email: 'clarissa.ramos@acaciaheights.ph',
        phone: '0918-990-4521',
        status: 'active',
        monthlyDuesBalance: 0,
        otherCollectionsBalance: 0,
        bondsBalance: 0,
        lastPaidPeriod: 'Jul 2025',
        accountActivated: true,
      },
    ],
    payments: [
      {
        id: 'pay-001',
        orNumber: 'OR-2025-0891',
        homeownerId: 'ho-001',
        homeownerName: 'Juan Dela Cruz',
        unitLabel: 'Lot 18, Block 3 - Dela Cruz',
        category: 'Monthly Dues',
        period: 'Jul 2025',
        amount: 1500,
        method: 'GCash',
        referenceNo: 'GC-9084127731',
        status: 'Paid',
        paidAt: '2025-07-21T09:14:00.000Z',
      },
      {
        id: 'pay-002',
        orNumber: 'OR-2025-0890',
        homeownerId: 'ho-002',
        homeownerName: 'Maria Santos',
        unitLabel: 'Lot 7, Block 1 - Santos',
        category: 'Monthly Dues',
        period: 'Jul 2025',
        amount: 1500,
        method: 'QR PH',
        referenceNo: 'QRPH-554102938',
        status: 'Paid',
        paidAt: '2025-07-20T16:40:00.000Z',
      },
      {
        id: 'pay-003',
        orNumber: 'OR-2025-0889',
        homeownerId: 'ho-009',
        homeownerName: 'Andres Navarro',
        unitLabel: 'Lot 11, Block 1 - Navarro',
        category: 'Monthly Dues',
        period: 'Jul 2025',
        amount: 1500,
        method: 'Maya',
        referenceNo: 'MY-773190224',
        status: 'Paid',
        paidAt: '2025-07-19T11:05:00.000Z',
      },
      {
        id: 'pay-004',
        orNumber: 'OR-2025-0888',
        homeownerId: 'ho-010',
        homeownerName: 'Clarissa Ramos',
        unitLabel: 'Lot 19, Block 2 - Ramos',
        category: 'Clubhouse Rental',
        period: 'Jul 2025',
        amount: 4500,
        method: 'GCash',
        referenceNo: 'GC-9081143209',
        status: 'Paid',
        paidAt: '2025-07-18T14:22:00.000Z',
      },
      {
        id: 'pay-005',
        orNumber: 'OR-2025-0887',
        homeownerId: 'ho-006',
        homeownerName: 'Teresa Bautista',
        unitLabel: 'Lot 9, Block 4 - Bautista',
        category: 'Monthly Dues',
        period: 'Jun 2025',
        amount: 1500,
        method: 'Cash / Check',
        referenceNo: 'CHK-0041298',
        status: 'Paid',
        paidAt: '2025-07-15T10:00:00.000Z',
      },
    ],
    tickets: [
      {
        id: 'SR-2025-104',
        homeownerId: 'ho-001',
        homeownerName: 'Juan Dela Cruz',
        unitLabel: 'Lot 18, Block 3',
        category: 'Street Lighting',
        title: 'Flickering LED street lamp near Block 3 corner',
        description:
          'Lamp post #14 outside Lot 18 turns off intermittently around 10 PM. Needs ballast or driver inspection.',
        priority: 'Medium',
        status: 'In Progress',
        assignedStaff: 'Engr. Danilo Perez (Maintenance Lead)',
        createdAt: '2025-07-19T08:30:00.000Z',
        updatedAt: '2025-07-20T13:15:00.000Z',
        adminNotes: 'Replacement LED driver ordered; scheduled installation tomorrow 9:00 AM.',
      },
      {
        id: 'SR-2025-103',
        homeownerId: 'ho-003',
        homeownerName: 'Roberto Reyes',
        unitLabel: 'Lot 12, Block 5',
        category: 'Road & Drainage',
        title: 'Storm drain grate clearing along Acacia East Loop',
        description:
          'Leaves and silt accumulated near catch basin #8 causing slow runoff during heavy afternoon rain.',
        priority: 'High',
        status: 'Open',
        assignedStaff: 'Unassigned',
        createdAt: '2025-07-21T07:45:00.000Z',
        updatedAt: '2025-07-21T07:45:00.000Z',
        adminNotes: '',
      },
      {
        id: 'SR-2025-102',
        homeownerId: 'ho-002',
        homeownerName: 'Maria Santos',
        unitLabel: 'Lot 7, Block 1',
        category: 'Security & Gate',
        title: 'Additional RFID vehicle sticker activation',
        description:
          'Requesting RFID reader sync for second family vehicle (Plate NBG-4120) at Main Gate.',
        priority: 'Low',
        status: 'Resolved',
        assignedStaff: 'Sgt. Ramon Tolentino (Head Security)',
        createdAt: '2025-07-16T10:12:00.000Z',
        updatedAt: '2025-07-17T15:30:00.000Z',
        adminNotes: 'RFID tag #4419 tested and verified active on Gate 1 & Gate 2 barriers.',
      },
      {
        id: 'SR-2025-101',
        homeownerId: 'ho-005',
        homeownerName: 'Carlos Mendoza',
        unitLabel: 'Lot 21, Block 6',
        category: 'Landscaping',
        title: 'Tree branch trimming near perimeter wall',
        description:
          'Acacia branches overhanging near the Block 6 perimeter fence require preventive trimming before typhoon season.',
        priority: 'Medium',
        status: 'Open',
        assignedStaff: 'Noel Garcia (Groundskeeper)',
        createdAt: '2025-07-18T11:20:00.000Z',
        updatedAt: '2025-07-18T11:20:00.000Z',
        adminNotes: 'Queued for Saturday morning grounds crew schedule.',
      },
    ],
    announcements: [
      {
        id: 'ann-001',
        title: 'Road Rehabilitation Update',
        category: 'Community Update',
        summary:
          'Phase 2 asphalt resurfacing along Acacia Main Boulevard is now 90% complete with new thermoplastic lane markings.',
        content:
          'Dear Homeowners,\n\nWe are pleased to share that Phase 2 of our Subdivision Road Rehabilitation Program along Acacia Main Boulevard and Block 1–4 intersections is nearly complete. Fresh asphalt overlay, curb repainting, and speed hump reflectors have been installed.\n\nPlease observe the 20 km/h speed limit while curing completes this week. Thank you for your prompt monthly dues contributions that funded this infrastructure upgrade.',
        publishedAt: 'Jul 20, 2025',
        author: 'HOA Board & Engineering Committee',
        imageUrl: '/src/assets/images/road_rehab_update_1796286664605.jpg',
        pinned: true,
      },
      {
        id: 'ann-002',
        title: 'Online Dues Payment via GCash, Maya & QR PH Now Live',
        category: 'Billing Notice',
        summary:
          'Settle monthly association dues, bonds, and facility fees anytime via our integrated QR PH, GCash, and Maya checkout with instant Official Receipts.',
        content:
          'Homeowners can now settle Monthly Dues (₱1,500), Other Collections, and Construction Bonds directly through the HOAhub Resident Portal using GCash, Maya, or any QR PH banking app.\n\nOfficial Receipts (PDF/Digital OR) are generated immediately upon confirmation and synced to your Statement of Account.',
        publishedAt: 'Jul 15, 2025',
        author: 'Treasury & Billing Office',
        pinned: true,
      },
      {
        id: 'ann-003',
        title: 'Q3 Homeowners General Assembly & Security Briefing',
        category: 'Event',
        summary:
          'Join the Board of Directors on August 9, 2025 (9:00 AM) at the Acacia Clubhouse Pavilion for the mid-year financial report and RFID gate upgrade rollout.',
        content:
          'Agenda:\n1. Mid-Year Financial & Collection Report (98% collection milestone)\n2. Completion of Road Rehabilitation Phase 2\n3. Gate 2 Automated RFID Barrier Upgrade\n4. Open Forum & Service Ticket Feedback\n\nLight refreshments will be served. Homeowners in good standing are eligible to vote on Board Resolution 2025-08.',
        publishedAt: 'Jul 10, 2025',
        author: 'Acacia Heights HOA Secretariat',
        pinned: false,
      },
    ],
    documents: [
      {
        id: 'doc-001',
        title: 'Acacia Heights Amended Bylaws & Deed Restrictions (2025)',
        category: 'Bylaws & Deed Restrictions',
        fileType: 'PDF',
        fileSize: '2.4 MB',
        updatedAt: 'Jun 12, 2025',
        description:
          'Official subdivision governance bylaws, architectural setbacks, construction bond rules, and noise/curfew ordinances.',
        contentPreview:
          'ARTICLE IV — ASSOCIATION DUES & ASSESSMENTS\nSection 1. Monthly Association Dues are fixed at ₱1,500.00 per residential lot due on or before the 10th day of each month.\nSection 2. Construction Bonds of ₱15,000.00 are refundable upon Engineering Committee clearance.',
      },
      {
        id: 'doc-002',
        title: 'Board Resolution No. 2025-06: Digital Payment & QR PH Adoption',
        category: 'Board Resolutions',
        fileType: 'PDF',
        fileSize: '840 KB',
        updatedAt: 'Jul 02, 2025',
        description:
          'Approved resolution authorizing digital Official Receipts and online collection via GCash, Maya, and QR PH.',
        contentPreview:
          'RESOLVED, AS IT IS HEREBY RESOLVED, that the Acacia Heights Homeowners Association authorizes the deployment of HOAhub Digital Billing and QR PH / e-Wallet settlement channels effective July 2025.',
      },
      {
        id: 'doc-003',
        title: 'H1 2025 Audited Financial & Collection Summary',
        category: 'Financial Audits',
        fileType: 'XLSX',
        fileSize: '1.1 MB',
        updatedAt: 'Jul 05, 2025',
        description:
          'Breakdown of January–June 2025 monthly dues collections, security payroll, road rehabilitation disbursements, and reserve funds.',
        contentPreview:
          'H1 2025 Total Collections: ₱1,938,750.00\nSecurity & Gate Operations: ₱612,000.00\nRoad & Drainage Maintenance: ₱485,000.00\nReserve Fund Balance: ₱841,750.00',
      },
      {
        id: 'doc-004',
        title: 'Home Renovation & Construction Clearance Application Form',
        category: 'Resident Forms',
        fileType: 'DOCX',
        fileSize: '420 KB',
        updatedAt: 'May 28, 2025',
        description:
          'Required permit form for exterior repairs, gate pass issuance for workers, and refundable construction bond assessment.',
        contentPreview:
          'Requirements: (1) Updated Statement of Account showing zero overdue dues, (2) Architectural floor/elevation plan, (3) List of contractor personnel for Gate Security log.',
      },
    ],
    workforce: [
      {
        id: 'emp-001',
        employeeName: 'Sgt. Ramon Tolentino',
        role: 'Head Security Guard',
        shift: '06:00 AM – 06:00 PM',
        timeIn: '05:54 AM',
        timeOut: null,
        attendanceStatus: 'On Duty',
        daysWorked: 15,
        dailyRate: 850,
        cashAdvanceDeduction: 1000,
        netPay: 11750,
      },
      {
        id: 'emp-002',
        employeeName: 'Engr. Danilo Perez',
        role: 'Maintenance Lead',
        shift: '08:00 AM – 05:00 PM',
        timeIn: '07:58 AM',
        timeOut: null,
        attendanceStatus: 'On Duty',
        daysWorked: 14,
        dailyRate: 920,
        cashAdvanceDeduction: 0,
        netPay: 12880,
      },
      {
        id: 'emp-003',
        employeeName: 'Marco Villalobos',
        role: 'Roving Guard',
        shift: '06:00 PM – 06:00 AM',
        timeIn: '05:50 PM',
        timeOut: '06:05 AM',
        attendanceStatus: 'Timed Out',
        daysWorked: 15,
        dailyRate: 720,
        cashAdvanceDeduction: 1500,
        netPay: 9300,
      },
      {
        id: 'emp-004',
        employeeName: 'Noel Garcia',
        role: 'Groundskeeper',
        shift: '07:00 AM – 04:00 PM',
        timeIn: '06:55 AM',
        timeOut: null,
        attendanceStatus: 'On Duty',
        daysWorked: 13,
        dailyRate: 650,
        cashAdvanceDeduction: 500,
        netPay: 7950,
      },
      {
        id: 'emp-005',
        employeeName: 'Liza Evangelista',
        role: 'Admin Clerk',
        shift: '08:30 AM – 05:30 PM',
        timeIn: '08:25 AM',
        timeOut: null,
        attendanceStatus: 'On Duty',
        daysWorked: 15,
        dailyRate: 780,
        cashAdvanceDeduction: 0,
        netPay: 11700,
      },
    ],
  };
}

let dbCache: HoaDatabase | null = null;

function migrateDatabase(db: HoaDatabase): HoaDatabase {
  let changed = false;
  if (!Array.isArray(db.roles) || db.roles.length === 0) {
    db.roles = createDefaultRoles();
    changed = true;
  }
  if (!Array.isArray(db.adminUsers) || db.adminUsers.length === 0) {
    db.adminUsers = createDefaultAdminUsers();
    if (db.adminPasswordHash) {
      db.adminUsers[0].passwordHash = db.adminPasswordHash;
    }
    changed = true;
  }
  if (!db.tenant.primaryColor) {
    db.tenant.primaryColor = '#0F766E';
    changed = true;
  }
  if (!db.tenant.sidebarColor) {
    db.tenant.sidebarColor = '#0B253A';
    changed = true;
  }
  if (!db.tenant.accentColor) {
    db.tenant.accentColor = '#10B981';
    changed = true;
  }
  if (!db.tenant.logoType) {
    db.tenant.logoType = 'preset';
    changed = true;
  }
  if (!db.tenant.logoPreset) {
    db.tenant.logoPreset = 'shield_house';
    changed = true;
  }
  if (!db.smtp) {
    db.smtp = {
      enabled: false,
      host: '',
      port: 587,
      secure: false,
      username: '',
      fromName: db.tenant.hoaName,
      fromEmail: db.tenant.contactEmail,
      autoNotifyPayments: true,
      autoNotifyAnnouncements: true,
      autoNotifyTickets: true,
    };
    changed = true;
  }
  const superAdminRole = db.roles.find((r) => r.id === 'role-super-admin');
  if (superAdminRole && !superAdminRole.allowedModules.includes('smtp')) {
    superAdminRole.allowedModules = [...superAdminRole.allowedModules, 'smtp'];
    changed = true;
  }
  if (!Array.isArray(db.tenant.disabledModules)) {
    db.tenant.disabledModules = [];
    changed = true;
  }
  if (!Array.isArray(db.tenant.documentCategories) || db.tenant.documentCategories.length === 0) {
    db.tenant.documentCategories = [...DEFAULT_DOCUMENT_CATEGORIES];
    changed = true;
  }
  const defaultRoles = createDefaultRoles();
  for (const role of db.roles) {
    if (!Array.isArray(role.allowedHeaderMenus)) {
      const defMatch = defaultRoles.find((d) => d.id === role.id);
      role.allowedHeaderMenus = defMatch?.allowedHeaderMenus ?? ['admin_dashboard'];
      changed = true;
    }
  }
  if (changed) {
    saveDb(db);
  }
  return db;
}

export function getDb(): HoaDatabase {
  if (dbCache) return dbCache;
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      dbCache = migrateDatabase(JSON.parse(raw) as HoaDatabase);
      return dbCache;
    }
  } catch (err) {
    console.error('Failed to read HOA database file, reinitializing:', err);
  }
  dbCache = createInitialDatabase();
  saveDb(dbCache);
  return dbCache;
}

export function saveDb(db: HoaDatabase): void {
  dbCache = db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function computeKpis(db: HoaDatabase): DashboardKPIs {
  const activeRosterCount = Math.max(db.baseActiveHomeownersCount, db.homeowners.length);
  const withBalanceSampleCount = db.homeowners.filter(
    (h) => h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance > 0
  ).length;

  const totalOutstanding = db.homeowners.reduce(
    (sum, h) => sum + h.monthlyDuesBalance + h.otherCollectionsBalance + h.bondsBalance,
    0
  );

  const paidHomeownersCount = Math.max(0, activeRosterCount - withBalanceSampleCount);
  const collectionRate =
    activeRosterCount > 0 ? Math.round((paidHomeownersCount / activeRosterCount) * 100) : 100;

  return {
    collectionsThisMonth: db.baseCollectionsThisMonth,
    outstandingDues: totalOutstanding,
    activeHomeowners: activeRosterCount,
    paidHomeownersCount,
    withBalanceCount: withBalanceSampleCount,
    collectionRate,
  };
}

export function sanitizeHomeowner(h: StoredHomeowner): Homeowner {
  const { passwordHash: _ignored, ...rest } = h;
  return rest;
}

export function sanitizeAdminUser(u: StoredAdminUser): AdminUser {
  const { passwordHash, ...rest } = u;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
  };
}

export function sanitizeSmtpSettings(s: StoredSmtpSettings): SmtpSettingsPublic {
  const { password, ...rest } = s;
  return {
    ...rest,
    hasPassword: Boolean(password && password.length > 0),
  };
}
