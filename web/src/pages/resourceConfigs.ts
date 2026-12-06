import type { ResourceConfig } from '../types';
import { PERMISSION_OPTIONS } from '../lib/permissions';

const invoiceLabel = (invoice: any) =>
  `${invoice.number}${invoice.property ? ` (${invoice.property.code})` : ''}`;

export const resourceConfigs: Record<string, ResourceConfig> = {
  properties: {
    title: 'Properties',
    subtitle: 'Units, lots, and blocks in the community.',
    singular: 'Property',
    endpoint: '/properties',
    permission: 'properties.view',
    fields: [
      { name: 'code', label: 'Unit code', required: true },
      { name: 'block', label: 'Block' },
      { name: 'lot', label: 'Lot' },
      { name: 'address', label: 'Address', required: true },
      {
        name: 'type',
        label: 'Type',
        type: 'select',
        defaultValue: 'HOUSE',
        options: ['HOUSE', 'TOWNHOUSE', 'CONDO', 'APARTMENT', 'COMMERCIAL'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'OCCUPIED',
        options: ['OCCUPIED', 'VACANT', 'UNDER_MAINTENANCE'].map((value) => ({
          value,
          label: value.replace(/_/g, ' '),
        })),
      },
    ],
  },

  residents: {
    title: 'Homeowners',
    subtitle: 'Owners and tenants registered against properties.',
    singular: 'Homeowner',
    endpoint: '/residents',
    permission: 'residents.view',
    fields: [
      { name: 'firstName', label: 'First name', required: true },
      { name: 'lastName', label: 'Last name', required: true },
      {
        name: 'propertyId',
        label: 'Property',
        required: true,
        relation: {
          endpoint: '/properties',
          label: (property) => `${property.code} — ${property.address}`,
        },
      },
      {
        name: 'type',
        label: 'Resident type',
        type: 'select',
        defaultValue: 'OWNER',
        options: [
          { value: 'OWNER', label: 'Owner' },
          { value: 'TENANT', label: 'Tenant' },
        ],
      },
      { name: 'email', label: 'Email', type: 'email', list: false },
      { name: 'phone', label: 'Phone', list: false },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'ACTIVE',
        options: ['ACTIVE', 'INACTIVE', 'MOVED_OUT'].map((value) => ({
          value,
          label: value.replace(/_/g, ' '),
        })),
      },
    ],
  },

  'billing/assessments': {
    title: 'Assessments',
    subtitle: 'Dues and special assessments charged to properties.',
    singular: 'Assessment',
    endpoint: '/assessments',
    permission: 'billing.view',
    fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'period', label: 'Period', help: 'e.g. 2026-Q1 or January 2026' },
      { name: 'amount', label: 'Amount', type: 'number', required: true },
      { name: 'dueDate', label: 'Due date', type: 'date', required: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'ACTIVE',
        options: ['ACTIVE', 'CLOSED', 'DRAFT'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
    ],
  },

  'billing/invoices': {
    title: 'Billing & Collections',
    subtitle: 'Amounts billed to properties and their payment status.',
    singular: 'Invoice',
    endpoint: '/invoices',
    permission: 'billing.view',
    fields: [
      { name: 'number', label: 'Invoice #', help: 'Leave blank to auto-generate' },
      {
        name: 'propertyId',
        label: 'Property',
        required: true,
        relation: {
          endpoint: '/properties',
          label: (property) => `${property.code} — ${property.address}`,
        },
      },
      {
        name: 'assessmentId',
        label: 'Assessment',
        relation: { endpoint: '/assessments', label: (assessment) => assessment.title },
      },
      { name: 'amount', label: 'Amount', type: 'number', required: true },
      { name: 'balance', label: 'Balance', type: 'number', list: true, form: false },
      { name: 'dueDate', label: 'Due date', type: 'date', required: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'UNPAID',
        options: ['UNPAID', 'PARTIAL', 'PAID', 'OVERDUE'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
    ],
  },

  payments: {
    title: 'Payments',
    subtitle: 'Record collections against invoices. Balances update automatically.',
    singular: 'Payment',
    endpoint: '/payments',
    permission: 'payments.view',
    managePermission: 'payments.manage',
    allowEdit: false,
    fields: [
      { name: 'orNumber', label: 'OR #', help: 'Leave blank to auto-generate' },
      {
        name: 'invoiceId',
        label: 'Invoice',
        required: true,
        relation: { endpoint: '/invoices', label: invoiceLabel },
      },
      { name: 'amount', label: 'Amount', type: 'number', required: true },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'Monthly Dues',
        options: [
          'Monthly Dues',
          'Other Collections',
          'Construction Bond',
          'Clubhouse Rental',
          'Sticker Fee',
        ].map((value) => ({ value, label: value })),
      },
      { name: 'period', label: 'Period', help: 'e.g. 2026-01' },
      {
        name: 'method',
        label: 'Method',
        type: 'select',
        defaultValue: 'Cash / Check',
        options: ['GCash', 'Maya', 'QR PH', 'Manual Payment', 'Cash / Check'].map((value) => ({
          value,
          label: value,
        })),
      },
      { name: 'reference', label: 'Reference', list: false },
      { name: 'paidAt', label: 'Paid at', type: 'datetime' },
    ],
  },

  expenses: {
    title: 'Expenses',
    subtitle: 'Track community spending by category and vendor.',
    singular: 'Expense',
    endpoint: '/expenses',
    permission: 'expenses.view',
    fields: [
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        required: true,
        options: [
          'Maintenance',
          'Utilities',
          'Security',
          'Landscaping',
          'Insurance',
          'Administrative',
          'Repairs',
          'Other',
        ].map((value) => ({ value, label: value })),
      },
      { name: 'vendor', label: 'Vendor' },
      { name: 'amount', label: 'Amount', type: 'number', required: true },
      { name: 'date', label: 'Date', type: 'date', required: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'PAID',
        options: ['PAID', 'PENDING', 'VOID'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
    ],
  },

  violations: {
    title: 'Violations',
    subtitle: 'Community rule violations, notices, and fines.',
    singular: 'Violation',
    endpoint: '/violations',
    permission: 'violations.view',
    fields: [
      {
        name: 'propertyId',
        label: 'Property',
        required: true,
        relation: {
          endpoint: '/properties',
          label: (property) => `${property.code} — ${property.address}`,
        },
      },
      { name: 'type', label: 'Violation type', required: true },
      { name: 'fineAmount', label: 'Fine', type: 'number' },
      { name: 'issuedAt', label: 'Issued at', type: 'date' },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'OPEN',
        options: ['OPEN', 'NOTICE_SENT', 'RESOLVED', 'DISMISSED'].map((value) => ({
          value,
          label: value.replace(/_/g, ' '),
        })),
      },
      { name: 'resolvedAt', label: 'Resolved at', type: 'date', list: false },
      {
        name: 'description',
        label: 'Description',
        type: 'textarea',
        required: true,
        list: false,
        span2: true,
      },
    ],
  },

  maintenance: {
    title: 'Service Requests',
    subtitle: 'Maintenance and service tickets submitted by residents.',
    singular: 'Service Request',
    endpoint: '/work-orders',
    permission: 'maintenance.view',
    fields: [
      { name: 'title', label: 'Title', required: true },
      {
        name: 'propertyId',
        label: 'Property',
        relation: {
          endpoint: '/properties',
          label: (property) => `${property.code} — ${property.address}`,
        },
      },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'General',
        options: [
          'Road & Drainage',
          'Street Lighting',
          'Security & Gate',
          'Landscaping',
          'Plumbing / Water',
          'Clubhouse Facility',
          'General',
        ].map((value) => ({ value, label: value })),
      },
      {
        name: 'priority',
        label: 'Priority',
        type: 'select',
        defaultValue: 'MEDIUM',
        options: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'OPEN',
        options: ['OPEN', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED'].map((value) => ({
          value,
          label: value.replace(/_/g, ' '),
        })),
      },
      {
        name: 'assignedToId',
        label: 'Assigned to',
        relation: {
          endpoint: '/users',
          label: (user) => `${user.firstName} ${user.lastName}`,
        },
      },
      { name: 'cost', label: 'Cost', type: 'number' },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
      { name: 'adminNotes', label: 'Admin notes', type: 'textarea', list: false, span2: true },
    ],
  },

  amenities: {
    title: 'Amenities',
    subtitle: 'Shared facilities available to residents.',
    singular: 'Amenity',
    endpoint: '/amenities',
    permission: 'amenities.view',
    fields: [
      { name: 'name', label: 'Name', required: true },
      { name: 'capacity', label: 'Capacity', type: 'number' },
      { name: 'fee', label: 'Reservation fee', type: 'number' },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'AVAILABLE',
        options: ['AVAILABLE', 'MAINTENANCE', 'CLOSED'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
    ],
  },

  reservations: {
    title: 'Reservations',
    subtitle: 'Facility bookings requested by residents.',
    singular: 'Reservation',
    endpoint: '/reservations',
    permission: 'amenities.view',
    fields: [
      {
        name: 'amenityId',
        label: 'Amenity',
        required: true,
        relation: { endpoint: '/amenities', label: (amenity) => amenity.name },
      },
      {
        name: 'residentId',
        label: 'Resident',
        required: true,
        relation: {
          endpoint: '/residents',
          label: (resident) => `${resident.firstName} ${resident.lastName}`,
        },
      },
      { name: 'startTime', label: 'Start', type: 'datetime', required: true },
      { name: 'endTime', label: 'End', type: 'datetime', required: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'PENDING',
        options: ['PENDING', 'APPROVED', 'CANCELLED', 'COMPLETED'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'fee', label: 'Fee', type: 'number' },
    ],
  },

  documents: {
    title: 'Documents',
    subtitle: 'Bylaws, policies, minutes, and forms.',
    singular: 'Document',
    endpoint: '/documents',
    permission: 'documents.view',
    fields: [
      { name: 'title', label: 'Title', required: true },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'OTHER',
        options: ['BYLAWS', 'POLICIES', 'MINUTES', 'FINANCIALS', 'FORMS', 'OTHER'].map(
          (value) => ({ value, label: value.charAt(0) + value.slice(1).toLowerCase() }),
        ),
      },
      { name: 'fileUrl', label: 'File URL', required: true, help: 'Link to the hosted file' },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
    ],
  },

  announcements: {
    title: 'Announcements',
    subtitle: 'Community notices and updates for residents.',
    singular: 'Announcement',
    endpoint: '/announcements',
    permission: 'announcements.view',
    fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'summary', label: 'Summary', span2: true },
      {
        name: 'category',
        label: 'Category',
        type: 'select',
        defaultValue: 'Community Update',
        options: ['Community Update', 'Advisory', 'Billing Notice', 'Event'].map((value) => ({
          value,
          label: value,
        })),
      },
      {
        name: 'audience',
        label: 'Audience',
        type: 'select',
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Everyone' },
          { value: 'OWNERS', label: 'Owners' },
          { value: 'TENANTS', label: 'Tenants' },
          { value: 'BOARD', label: 'Board' },
        ],
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'DRAFT',
        options: ['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      {
        name: 'pinned',
        label: 'Pin to top',
        type: 'checkbox',
        list: false,
        help: 'Pinned announcements appear first.',
      },
      { name: 'publishedAt', label: 'Published', type: 'datetime', form: false },
      { name: 'body', label: 'Body', type: 'textarea', required: true, list: false, span2: true },
    ],
  },

  meetings: {
    title: 'Meetings',
    subtitle: 'Board and community meeting schedule and minutes.',
    singular: 'Meeting',
    endpoint: '/meetings',
    permission: 'meetings.view',
    fields: [
      { name: 'title', label: 'Title', required: true },
      { name: 'scheduledAt', label: 'Scheduled at', type: 'datetime', required: true },
      { name: 'location', label: 'Location' },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'SCHEDULED',
        options: ['SCHEDULED', 'COMPLETED', 'CANCELLED'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'description', label: 'Description', type: 'textarea', list: false, span2: true },
      { name: 'minutes', label: 'Minutes', type: 'textarea', list: false, span2: true },
    ],
  },

  workforce: {
    title: 'Workforce & Payroll',
    subtitle: 'Attendance, daily rates, cash advances, and net pay.',
    singular: 'Workforce Record',
    endpoint: '/workforce',
    permission: 'workforce.view',
    fields: [
      { name: 'employeeName', label: 'Employee', required: true },
      {
        name: 'role',
        label: 'Role',
        type: 'select',
        defaultValue: 'Roving Guard',
        options: [
          'Head Security Guard',
          'Roving Guard',
          'Maintenance Lead',
          'Groundskeeper',
          'Admin Clerk',
        ].map((value) => ({ value, label: value })),
      },
      { name: 'shift', label: 'Shift', help: 'e.g. 6AM – 2PM' },
      {
        name: 'attendanceStatus',
        label: 'Attendance',
        type: 'select',
        defaultValue: 'ON_DUTY',
        options: ['ON_DUTY', 'TIMED_OUT', 'ABSENT', 'OFF'].map((value) => ({
          value,
          label: value.replace(/_/g, ' '),
        })),
      },
      { name: 'daysWorked', label: 'Days worked', type: 'number' },
      { name: 'dailyRate', label: 'Daily rate', type: 'number' },
      { name: 'cashAdvanceDeduction', label: 'Cash advance', type: 'number' },
      { name: 'netPay', label: 'Net pay', type: 'number', form: false },
      { name: 'timeIn', label: 'Time in', type: 'datetime', list: false },
      { name: 'timeOut', label: 'Time out', type: 'datetime', list: false },
    ],
  },

  users: {
    title: 'Users',
    subtitle: 'Accounts that can sign in to the system.',
    singular: 'User',
    endpoint: '/users',
    permission: 'users.view',
    managePermission: 'users.manage',
    fields: [
      { name: 'firstName', label: 'First name', required: true },
      { name: 'lastName', label: 'Last name', required: true },
      {
        name: 'email',
        label: 'Email',
        type: 'email',
        required: true,
      },
      {
        name: 'roleId',
        label: 'Role',
        required: true,
        relation: { endpoint: '/roles', label: (role) => role.name },
      },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        defaultValue: 'ACTIVE',
        options: ['ACTIVE', 'INACTIVE', 'SUSPENDED'].map((value) => ({
          value,
          label: value.charAt(0) + value.slice(1).toLowerCase(),
        })),
      },
      { name: 'phone', label: 'Phone', list: false },
      {
        name: 'password',
        label: 'Password',
        type: 'password',
        list: false,
        help: 'Minimum 8 characters. Leave blank when editing to keep the current password.',
      },
    ],
  },

  roles: {
    title: 'Roles & Permissions',
    subtitle: 'Define what each type of user can access.',
    singular: 'Role',
    endpoint: '/roles',
    permission: 'roles.view',
    managePermission: 'roles.manage',
    fields: [
      { name: 'name', label: 'Role name', required: true },
      { name: 'description', label: 'Description' },
      {
        name: 'permissions',
        label: 'Permissions',
        type: 'multiselect',
        options: PERMISSION_OPTIONS,
        list: false,
        span2: true,
        help: 'Select the modules and actions this role may use.',
      },
    ],
  },
};
