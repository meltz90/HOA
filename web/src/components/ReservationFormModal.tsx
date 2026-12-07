import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Modal } from './Modal';
import {
  addMinutesToTime,
  Amenity,
  AvailabilityResponse,
  formatTime,
  money,
} from '../lib/reservations';

interface Props {
  amenity: Amenity;
  onClose: () => void;
  onSubmitted: (message: string) => void;
}

interface HomeownerProfile {
  id: string;
  homeownerCode: string | null;
  firstName: string;
  middleName: string | null;
  lastName: string;
  property: { id: string; code: string; block: string | null; lot: string | null };
  homeownerProperties: Array<{
    assignmentStatus: string;
    property: { id: string; code: string; block: string | null; lot: string | null };
  }>;
}

function todayString(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;
}

export function ReservationFormModal({ amenity, onClose, onSubmitted }: Props) {
  const [profile, setProfile] = useState<HomeownerProfile | null>(null);
  const [propertyId, setPropertyId] = useState('');
  const [date, setDate] = useState(todayString(Math.max(amenity.advanceBookingDays, 0)));
  const [duration, setDuration] = useState(amenity.minDurationMinutes);
  const [startTime, setStartTime] = useState('');
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [purpose, setPurpose] = useState('');
  const [guestCount, setGuestCount] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api<HomeownerProfile>('/homeowners/me')
      .then((response) => {
        if (!active) return;
        setProfile(response);
        const assigned = (response.homeownerProperties ?? []).filter(
          (row) => row.assignmentStatus === 'ACTIVE',
        );
        setPropertyId(assigned[0]?.property.id ?? response.property?.id ?? '');
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Unable to load your homeowner profile');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!date) return;
    let active = true;
    setLoadingAvailability(true);
    setError('');
    api<AvailabilityResponse>(
      `/reservations/availability?amenityId=${encodeURIComponent(
        amenity.id,
      )}&date=${date}&duration=${duration}`,
    )
      .then((response) => {
        if (!active) return;
        setAvailability(response);
        setStartTime((current) => {
          const stillFree = response.slots.some(
            (slot) => slot.available && slot.start === current,
          );
          return stillFree ? current : (response.slots.find((slot) => slot.available)?.start ?? '');
        });
      })
      .catch((err) => {
        if (active) {
          setAvailability(null);
          setError(err instanceof ApiError ? err.message : 'Unable to check availability');
        }
      })
      .finally(() => {
        if (active) setLoadingAvailability(false);
      });
    return () => {
      active = false;
    };
  }, [amenity.id, date, duration]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!startTime) {
      setError('Select an available time slot.');
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append('amenityId', amenity.id);
      body.append('propertyId', propertyId);
      body.append('date', date);
      body.append('startTime', startTime);
      body.append('endTime', addMinutesToTime(startTime, duration));
      body.append('purpose', purpose);
      body.append('guestCount', guestCount || '0');
      body.append('specialRequests', specialRequests);
      if (attachment) body.append('attachment', attachment);

      const created = await api<{ reference: string | null }>('/reservations', {
        method: 'POST',
        body,
      });
      onSubmitted(
        `Reservation ${created.reference ?? ''} submitted. It is pending staff approval.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to submit the reservation');
    } finally {
      setSubmitting(false);
    }
  }

  const assignedProperties = (profile?.homeownerProperties ?? []).filter(
    (row) => row.assignmentStatus === 'ACTIVE',
  );
  const durationOptions: number[] = [];
  for (let value = amenity.minDurationMinutes; value <= amenity.maxDurationMinutes; value += 30) {
    durationOptions.push(value);
  }

  return (
    <Modal title={`Reserve ${amenity.name}`} onClose={onClose}>
      <form onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}

        <div className="form-grid">
          <div className="field">
            <label>Homeowner</label>
            <input
              readOnly
              value={
                profile
                  ? `${profile.firstName} ${profile.middleName ?? ''} ${profile.lastName}`
                      .replace(/\s+/g, ' ')
                      .trim()
                  : 'Loading…'
              }
            />
          </div>
          <div className="field">
            <label>Homeowner ID</label>
            <input readOnly value={profile?.homeownerCode ?? 'Loading…'} />
          </div>
          <div className="field">
            <label htmlFor="reservation-property">Assigned property</label>
            <select
              id="reservation-property"
              value={propertyId}
              onChange={(event) => setPropertyId(event.target.value)}
              required
            >
              {assignedProperties.length === 0 && profile?.property ? (
                <option value={profile.property.id}>
                  {profile.property.code} · Block {profile.property.block ?? '—'} / Lot{' '}
                  {profile.property.lot ?? '—'}
                </option>
              ) : null}
              {assignedProperties.map((row) => (
                <option key={row.property.id} value={row.property.id}>
                  {row.property.code} · Block {row.property.block ?? '—'} / Lot{' '}
                  {row.property.lot ?? '—'}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="reservation-date">Reservation date</label>
            <input
              id="reservation-date"
              type="date"
              value={date}
              min={todayString(amenity.advanceBookingDays)}
              max={todayString(amenity.maxAdvanceDays)}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="reservation-duration">Duration</label>
            <select
              id="reservation-duration"
              value={duration}
              onChange={(event) => setDuration(Number(event.target.value))}
            >
              {durationOptions.map((value) => (
                <option key={value} value={value}>
                  {value} minutes
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="reservation-guests">Number of guests</label>
            <input
              id="reservation-guests"
              type="number"
              min={0}
              max={amenity.capacity || undefined}
              value={guestCount}
              onChange={(event) => setGuestCount(event.target.value)}
              placeholder={amenity.capacity ? `Maximum ${amenity.capacity}` : 'Optional'}
            />
          </div>
        </div>

        <div className="field" style={{ marginTop: 14 }}>
          <label>Available time slots</label>
          {loadingAvailability ? (
            <div className="muted">Checking availability…</div>
          ) : !availability || availability.slots.length === 0 ? (
            <div className="alert alert-error">
              {availability?.reason ?? 'No bookable slots for this date.'}
            </div>
          ) : (
            <div className="slot-grid">
              {availability.slots.map((slot) => (
                <button
                  key={slot.start}
                  type="button"
                  className={`slot ${slot.available ? 'is-available' : 'is-unavailable'} ${
                    startTime === slot.start ? 'is-selected' : ''
                  }`}
                  disabled={!slot.available}
                  title={slot.reason ?? `${slot.start} – ${slot.end}`}
                  onClick={() => setStartTime(slot.start)}
                >
                  {slot.start}
                </button>
              ))}
            </div>
          )}
          {startTime ? (
            <div className="field-help">
              Selected: {startTime} – {addMinutesToTime(startTime, duration)}
            </div>
          ) : null}
        </div>

        {availability && (availability.busy.length > 0 || availability.blocked.length > 0) ? (
          <div className="reservation-notes">
            {availability.busy.length > 0 ? (
              <div>
                <strong>Already booked:</strong>{' '}
                {availability.busy.map((row) => `${row.start}–${row.end}`).join(', ')}
              </div>
            ) : null}
            {availability.blocked.length > 0 ? (
              <div>
                <strong>Blocked for maintenance:</strong>{' '}
                {availability.blocked
                  .map((row) => row.reason || 'unavailable')
                  .join(', ')}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="form-grid" style={{ marginTop: 14 }}>
          <div className="field span-2">
            <label htmlFor="reservation-purpose">
              Purpose of reservation<span className="req">*</span>
            </label>
            <textarea
              id="reservation-purpose"
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
              required
            />
          </div>
          <div className="field span-2">
            <label htmlFor="reservation-requests">Special requests</label>
            <textarea
              id="reservation-requests"
              value={specialRequests}
              onChange={(event) => setSpecialRequests(event.target.value)}
            />
          </div>
          <div className="field span-2">
            <label htmlFor="reservation-attachment">Supporting document (optional)</label>
            <input
              id="reservation-attachment"
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
              onChange={(event) => setAttachment(event.target.files?.[0] ?? null)}
            />
            <div className="field-help">PDF, DOC, DOCX, XLS, XLSX, JPG or PNG · max 10 MB</div>
          </div>
        </div>

        <div className="reservation-summary">
          <span>Reservation fee</span>
          <strong>{money.format(amenity.fee)}</strong>
          <span className="muted">
            {amenity.requiresApproval
              ? 'Requests are reviewed by HOA staff before confirmation.'
              : 'This amenity does not require approval.'}
          </span>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting…' : 'Submit Reservation'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
