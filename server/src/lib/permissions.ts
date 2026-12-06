export const PERMISSIONS = [
  'dashboard.view',
  'users.view',
  'users.manage',
  'roles.view',
  'roles.manage',
  'settings.view',
  'settings.manage',
  'properties.view',
  'properties.manage',
  'residents.view',
  'residents.manage',
  'billing.view',
  'billing.manage',
  'payments.view',
  'payments.manage',
  'expenses.view',
  'expenses.manage',
  'violations.view',
  'violations.manage',
  'maintenance.view',
  'maintenance.manage',
  'amenities.view',
  'amenities.manage',
  'documents.view',
  'documents.manage',
  'announcements.view',
  'announcements.manage',
  'meetings.view',
  'meetings.manage',
  'workforce.view',
  'workforce.manage',
  'ai.view',
  'reports.view',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export function permissionsForModule(module: string): string[] {
  return PERMISSIONS.filter((permission) => permission.startsWith(`${module}.`));
}
