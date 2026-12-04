export type UserRole = 'admin' | 'homeowner';

export type AdminModuleKey =
  | 'dashboard'
  | 'homeowners'
  | 'billing'
  | 'soa'
  | 'payments'
  | 'tickets'
  | 'reports'
  | 'documents'
  | 'announcements'
  | 'workforce'
  | 'ai'
  | 'users_roles'
  | 'smtp'
  | 'customize';

export const ALL_ADMIN_MODULES: Array<{
  key: AdminModuleKey;
  label: string;
  description: string;
}> = [
  { key: 'dashboard', label: 'Dashboard', description: 'KPIs, collections trend, and overview' },
  { key: 'homeowners', label: 'Homeowners', description: 'Unit directory and resident balances' },
  { key: 'billing', label: 'Billing & Collections', description: 'Dues ledger and assessments' },
  { key: 'soa', label: 'Statement of Account', description: 'Single and bulk SOA PDF generation' },
  { key: 'payments', label: 'Payments', description: 'Transaction history, ORs, and refunds' },
  { key: 'tickets', label: 'Service Requests', description: 'Maintenance ticketing queue' },
  { key: 'reports', label: 'Reports & Analytics', description: 'Financial reports and CSV exports' },
  { key: 'documents', label: 'Documents', description: 'Bylaws, resolutions, and HOA forms' },
  { key: 'announcements', label: 'Announcements', description: 'Community updates and notices' },
  { key: 'workforce', label: 'Workforce & Payroll', description: 'Attendance logs and payroll deductions' },
  { key: 'ai', label: 'AI Assistant', description: 'Tenant-aware HOA AI assistant' },
  { key: 'users_roles', label: 'Users & Roles', description: 'Admin accounts and page access policies' },
  { key: 'smtp', label: 'SMTP & Email Alerts', description: 'Mail server & homeowner email notifications' },
  { key: 'customize', label: 'System Customization', description: 'Logo, colors, branding, and payment IDs' },
];

export type HeaderMenuKey =
  | 'admin_dashboard'
  | 'homeowner_portal'
  | 'service_tickets'
  | 'all_modules';

export const ALL_HEADER_MENUS: Array<{
  key: HeaderMenuKey;
  label: string;
  description: string;
}> = [
  {
    key: 'admin_dashboard',
    label: 'Admin Dashboard',
    description: 'Access the HOA Admin Web Workspace in the top header',
  },
  {
    key: 'homeowner_portal',
    label: 'Homeowner Portal',
    description: 'Preview or switch to the Homeowner Mobile Portal view',
  },
  {
    key: 'service_tickets',
    label: 'Service Tickets',
    description: 'Quick shortcut to Service Request Tickets in the header',
  },
  {
    key: 'all_modules',
    label: 'All Modules',
    description: 'View the Complete HOA Functionalities directory in the header',
  },
];

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  allowedModules: AdminModuleKey[];
  allowedHeaderMenus?: HeaderMenuKey[];
  isSystem?: boolean;
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  status: 'active' | 'disabled';
  hasPassword: boolean;
  createdAt: string;
}

export type PaymentMethod = 'GCash' | 'Maya' | 'QR PH' | 'Manual Payment' | 'Cash / Check';
export type PaymentCategory =
  | 'Monthly Dues'
  | 'Other Collections'
  | 'Construction Bond'
  | 'Clubhouse Rental'
  | 'Sticker Fee';

export type PaymentStatus = 'Paid' | 'Pending Verification' | 'Refunded';

export type TicketCategory =
  | 'Road & Drainage'
  | 'Street Lighting'
  | 'Security & Gate'
  | 'Landscaping'
  | 'Plumbing / Water'
  | 'Clubhouse Facility';

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Urgent';
export type TicketStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';

export type LogoPresetKey = 'shield_house' | 'palm_estate' | 'modern_gate' | 'leaf_crest';

export interface TenantConfig {
  hoaName: string;
  subdivisionName: string;
  brandName: string;
  brandSubtitle: string;
  monthlyDuesAmount: number;
  currencySymbol: string;
  accentTheme: 'teal' | 'emerald' | 'navy' | 'amber';
  primaryColor: string;
  sidebarColor: string;
  accentColor: string;
  logoType: 'preset' | 'custom';
  logoPreset: LogoPresetKey;
  customLogoDataUrl?: string;
  gcashMerchantNumber: string;
  gcashMerchantName: string;
  mayaMerchantNumber: string;
  qrPhMerchantId: string;
  officeAddress: string;
  contactEmail: string;
  contactPhone: string;
  disabledModules?: AdminModuleKey[];
  documentCategories?: string[];
}

export const DEFAULT_DOCUMENT_CATEGORIES: string[] = [
  'Bylaws & Deed Restrictions',
  'Board Resolutions',
  'Financial Audits',
  'Resident Forms',
];

export interface Homeowner {
  id: string;
  name: string;
  lot: string;
  block: string;
  email: string;
  phone: string;
  status: 'active' | 'inactive' | 'pending_activation';
  monthlyDuesBalance: number;
  otherCollectionsBalance: number;
  bondsBalance: number;
  lastPaidPeriod: string;
  accountActivated: boolean;
}

export interface PaymentTransaction {
  id: string;
  orNumber: string;
  homeownerId: string;
  homeownerName: string;
  unitLabel: string;
  category: PaymentCategory;
  period: string;
  amount: number;
  method: PaymentMethod;
  referenceNo: string;
  status: PaymentStatus;
  paidAt: string;
}

export interface ServiceTicket {
  id: string;
  homeownerId: string;
  homeownerName: string;
  unitLabel: string;
  category: TicketCategory;
  title: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  assignedStaff: string;
  createdAt: string;
  updatedAt: string;
  adminNotes: string;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'Community Update' | 'Advisory' | 'Billing Notice' | 'Event';
  summary: string;
  content: string;
  publishedAt: string;
  author: string;
  imageUrl?: string;
  pinned: boolean;
}

export interface HoaDocument {
  id: string;
  title: string;
  category: string;
  fileType: 'PDF' | 'DOCX' | 'XLSX';
  fileSize: string;
  updatedAt: string;
  description: string;
  contentPreview: string;
}

export interface WorkforceRecord {
  id: string;
  employeeName: string;
  role:
    | 'Head Security Guard'
    | 'Roving Guard'
    | 'Maintenance Lead'
    | 'Groundskeeper'
    | 'Admin Clerk';
  shift: string;
  timeIn: string | null;
  timeOut: string | null;
  attendanceStatus: 'On Duty' | 'Timed Out' | 'Absent' | 'Off';
  daysWorked: number;
  dailyRate: number;
  cashAdvanceDeduction: number;
  netPay: number;
}

export interface MonthlyTrendPoint {
  month: string;
  collected: number;
  target: number;
}

export interface DashboardKPIs {
  collectionsThisMonth: number;
  outstandingDues: number;
  activeHomeowners: number;
  paidHomeownersCount: number;
  withBalanceCount: number;
  collectionRate: number;
}

export interface AuthSession {
  token: string;
  role: UserRole;
  displayName: string;
  email?: string;
  adminUserId?: string;
  roleId?: string;
  roleName?: string;
  allowedModules?: AdminModuleKey[];
  allowedHeaderMenus?: HeaderMenuKey[];
  homeownerId?: string;
  unitLabel?: string;
  expiresAt: number;
}

export interface AuthStatusInfo {
  adminConfiguredViaEnv: boolean;
  adminClaimed: boolean;
}

export interface PublicOverviewResponse {
  tenant: TenantConfig;
  kpis: DashboardKPIs;
  collectionsTrend: MonthlyTrendPoint[];
  recentPaymentsSummary: Array<{
    id: string;
    unitLabel: string;
    category: PaymentCategory;
    period: string;
    amount: number;
    method: PaymentMethod;
    status: PaymentStatus;
    paidAt: string;
  }>;
  announcements: Announcement[];
  documents: HoaDocument[];
  sampleResidentAccount: {
    id: string;
    name: string;
    unitLabel: string;
    monthlyDuesBalance: number;
    otherCollectionsBalance: number;
    bondsBalance: number;
    lastPaidPeriod: string;
  };
  authStatus: AuthStatusInfo;
}

export interface SmtpSettingsPublic {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  hasPassword: boolean;
  fromName: string;
  fromEmail: string;
  autoNotifyPayments: boolean;
  autoNotifyAnnouncements: boolean;
  autoNotifyTickets: boolean;
  lastTestedAt?: string;
  lastTestStatus?: string;
}

export interface FullPortalData {
  tenant: TenantConfig;
  kpis: DashboardKPIs;
  collectionsTrend: MonthlyTrendPoint[];
  homeowners: Homeowner[];
  payments: PaymentTransaction[];
  tickets: ServiceTicket[];
  announcements: Announcement[];
  documents: HoaDocument[];
  workforce: WorkforceRecord[];
  adminUsers?: AdminUser[];
  roles?: RoleDefinition[];
  allowedModules?: AdminModuleKey[];
  allowedHeaderMenus?: HeaderMenuKey[];
  smtp?: SmtpSettingsPublic;
  authStatus: AuthStatusInfo;
}
