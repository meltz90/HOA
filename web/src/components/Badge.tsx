import type { ReactNode } from 'react';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const SUCCESS = [
  'PAID',
  'COMPLETED',
  'APPROVED',
  'ACTIVE',
  'AVAILABLE',
  'RESOLVED',
  'PUBLISHED',
  'OCCUPIED',
  'ON_DUTY',
];
const WARNING = [
  'PARTIAL',
  'PENDING',
  'IN_PROGRESS',
  'NOTICE_SENT',
  'DRAFT',
  'ON_HOLD',
  'MAINTENANCE',
  'UNDER_MAINTENANCE',
];
const DANGER = ['UNPAID', 'OVERDUE', 'OPEN', 'URGENT', 'HIGH', 'SUSPENDED', 'VOID', 'ABSENT'];
const INFO = ['SCHEDULED', 'LOW', 'MEDIUM', 'TIMED_OUT'];

export function toneFor(value: string): BadgeTone {
  const normalized = value.toUpperCase();
  if (SUCCESS.includes(normalized)) return 'success';
  if (WARNING.includes(normalized)) return 'warning';
  if (DANGER.includes(normalized)) return 'danger';
  if (INFO.includes(normalized)) return 'info';
  return 'neutral';
}

export function formatLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
