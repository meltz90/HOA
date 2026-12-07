export interface PermissionCategory {
  id: string;
  label: string;
  permissions: string[];
}

/**
 * Permission categories grouped by module for better UI organization.
 * Each category groups related permissions together with a display label.
 */
export const PERMISSION_CATEGORIES: PermissionCategory[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    permissions: ['dashboard.view'],
  },
  {
    id: 'users',
    label: 'Users & Roles',
    permissions: ['users.view', 'users.manage', 'roles.view', 'roles.manage'],
  },
  {
    id: 'settings',
    label: 'Settings',
    permissions: ['settings.view', 'settings.manage'],
  },
  {
    id: 'properties',
    label: 'Properties',
    permissions: ['properties.view', 'properties.manage'],
  },
  {
    id: 'residents',
    label: 'Residents',
    permissions: ['residents.view', 'residents.manage'],
  },
  {
    id: 'billing',
    label: 'Billing & Payments',
    permissions: ['billing.view', 'billing.manage', 'payments.view', 'payments.manage'],
  },
  {
    id: 'expenses',
    label: 'Expenses',
    permissions: ['expenses.view', 'expenses.manage'],
  },
  {
    id: 'violations',
    label: 'Violations',
    permissions: ['violations.view', 'violations.manage'],
  },
  {
    id: 'maintenance',
    label: 'Maintenance',
    permissions: ['maintenance.view', 'maintenance.manage'],
  },
  {
    id: 'amenities',
    label: 'Amenities & Reservations',
    permissions: ['amenities.view', 'amenities.manage', 'reservations.view', 'reservations.manage'],
  },
  {
    id: 'documents',
    label: 'Documents',
    permissions: ['documents.view', 'documents.manage'],
  },
  {
    id: 'announcements',
    label: 'Announcements',
    permissions: ['announcements.view', 'announcements.manage'],
  },
  {
    id: 'meetings',
    label: 'Meetings',
    permissions: ['meetings.view', 'meetings.manage'],
  },
  {
    id: 'workforce',
    label: 'Workforce',
    permissions: ['workforce.view', 'workforce.manage'],
  },
  {
    id: 'ai',
    label: 'AI Assistant',
    permissions: ['ai.view'],
  },
  {
    id: 'reports',
    label: 'Reports',
    permissions: ['reports.view'],
  },
];

/** Flat list of all permissions (derived from categories). */
export const PERMISSIONS: string[] = PERMISSION_CATEGORIES.flatMap((cat) => cat.permissions);

/**
 * Permission options with category grouping for the multiselect UI.
 * Each option includes a category field for grouping display.
 */
export interface PermissionOption {
  value: string;
  label: string;
  category: string;
  categoryLabel: string;
  isCategoryHeader?: boolean;
}

export const PERMISSION_OPTIONS: PermissionOption[] = PERMISSION_CATEGORIES.flatMap((category) =>
  [
    { value: `category:${category.id}`, label: category.label, category: category.id, categoryLabel: category.label, isCategoryHeader: true },
    ...category.permissions.map((perm) => ({
      value: perm,
      label: perm.replace('.', ' ').toUpperCase(),
      category: category.id,
      categoryLabel: category.label,
      isCategoryHeader: false,
    })),
  ]
);

/**
 * Get all permissions as a flat array (for backward compatibility).
 */
export function getAllPermissions(): string[] {
  return PERMISSIONS;
}