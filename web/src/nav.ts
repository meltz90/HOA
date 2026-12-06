export interface NavItem {
  to: string;
  label: string;
  icon: string;
  permission: string;
  end?: boolean;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: '🏠', permission: 'dashboard.view', end: true }],
  },
  {
    title: 'Community',
    items: [
      { to: '/residents', label: 'Homeowners', icon: '👥', permission: 'residents.view' },
      { to: '/properties', label: 'Properties', icon: '🏘️', permission: 'properties.view' },
    ],
  },
  {
    title: 'Finance',
    items: [
      {
        to: '/billing/invoices',
        label: 'Billing & Collections',
        icon: '🧾',
        permission: 'billing.view',
      },
      {
        to: '/billing/assessments',
        label: 'Assessments',
        icon: '📄',
        permission: 'billing.view',
      },
      { to: '/soa', label: 'Statement of Account', icon: '📑', permission: 'billing.view' },
      { to: '/payments', label: 'Payments', icon: '💳', permission: 'payments.view' },
      { to: '/expenses', label: 'Expenses', icon: '💰', permission: 'expenses.view' },
      { to: '/reports', label: 'Reports & Analytics', icon: '📊', permission: 'reports.view' },
    ],
  },
  {
    title: 'Operations',
    items: [
      {
        to: '/maintenance',
        label: 'Service Requests',
        icon: '🛠️',
        permission: 'maintenance.view',
      },
      {
        to: '/violations',
        label: 'Violations',
        icon: '⚠️',
        permission: 'violations.view',
      },
      { to: '/amenities', label: 'Amenities', icon: '🏊', permission: 'amenities.view' },
      {
        to: '/reservations',
        label: 'Reservations',
        icon: '📅',
        permission: 'amenities.view',
      },
    ],
  },
  {
    title: 'Communications',
    items: [
      {
        to: '/announcements',
        label: 'Announcements',
        icon: '📢',
        permission: 'announcements.view',
      },
      { to: '/documents', label: 'Documents', icon: '📁', permission: 'documents.view' },
      { to: '/meetings', label: 'Meetings', icon: '🗓️', permission: 'meetings.view' },
    ],
  },
  {
    title: 'Workforce',
    items: [
      {
        to: '/workforce',
        label: 'Workforce & Payroll',
        icon: '👷',
        permission: 'workforce.view',
      },
    ],
  },
  {
    title: 'Tools',
    items: [{ to: '/ai', label: 'AI Assistant', icon: '🤖', permission: 'ai.view' }],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'Users', icon: '🔐', permission: 'users.view' },
      { to: '/roles', label: 'Roles & Permissions', icon: '🛡️', permission: 'roles.view' },
      { to: '/settings', label: 'Settings', icon: '⚙️', permission: 'settings.view' },
    ],
  },
];
