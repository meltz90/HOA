import { API_BASE, getToken } from '../api/client';

export interface Amenity {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  imageUrl: string | null;
  capacity: number;
  fee: number;
  status: string;
  operatingDays: string[];
  openingTime: string;
  closingTime: string;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  advanceBookingDays: number;
  maxAdvanceDays: number;
  rules: string | null;
  cancellationPolicy: string | null;
  cancellationHours: number;
  allowCancellation: boolean;
  requiresApproval: boolean;
  maintenanceNote: string | null;
}

export interface ReservationLog {
  action: string;
  previousStatus: string | null;
  newStatus: string | null;
  remarks: string | null;
  createdAt: string;
  performedBy: string | null;
}

export interface Reservation {
  id: string;
  reference: string | null;
  amenity: { id: string; name?: string };
  homeowner: { id: string; name: string; homeownerCode: string | null } | null;
  property: { id: string; code: string; block: string | null; lot: string | null } | null;
  reservationDate: string;
  startTime: string;
  endTime: string;
  purpose: string | null;
  guestCount: number;
  specialRequests: string | null;
  attachmentName: string | null;
  status: string;
  rejectionReason: string | null;
  cancellationReason: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  fee: number;
  createdAt: string;
  updatedAt: string;
  logs?: ReservationLog[];
}

export interface AvailabilitySlot {
  start: string;
  end: string;
  available: boolean;
  reason?: string;
}

export interface AvailabilityResponse {
  amenity: Amenity;
  date: string;
  duration: number;
  available: boolean;
  reason?: string;
  slots: AvailabilitySlot[];
  busy: Array<{
    id: string;
    reference: string | null;
    start: string;
    end: string;
    status: string;
    homeowner: string;
  }>;
  blocked: Array<{ id: string; start: string; end: string; reason: string | null }>;
}

export const RESERVATION_STATUS_OPTIONS = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
];

export const WEEKDAYS = [
  { value: 'MON', label: 'Monday' },
  { value: 'TUE', label: 'Tuesday' },
  { value: 'WED', label: 'Wednesday' },
  { value: 'THU', label: 'Thursday' },
  { value: 'FRI', label: 'Friday' },
  { value: 'SAT', label: 'Saturday' },
  { value: 'SUN', label: 'Sunday' },
];

export const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function amenityEmoji(name: string): string {
  const value = name.toLowerCase();
  if (value.includes('pool')) return '🏊';
  if (value.includes('basketball') || value.includes('court')) return '🏀';
  if (value.includes('club')) return '🏛️';
  if (value.includes('function') || value.includes('hall')) return '🎉';
  return '🏟️';
}

export function timeSlot(row: Pick<Reservation, 'startTime' | 'endTime'>): string {
  return `${formatTime(row.startTime)} – ${formatTime(row.endTime)}`;
}

export function toTimeInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [hours, mins] = time.split(':').map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(
    2,
    '0',
  )}`;
}

/** Downloads a reservation attachment through the authenticated endpoint. */
export async function downloadReservationAttachment(
  reservationId: string,
  filename: string,
): Promise<void> {
  const token = getToken();
  const response = await fetch(`${API_BASE}/reservations/${reservationId}/attachment`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error('Unable to download the attachment');
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
