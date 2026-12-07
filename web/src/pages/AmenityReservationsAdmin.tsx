import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { Modal } from '../components/Modal';
import {
  Amenity,
  downloadReservationAttachment,
  formatDate,
  formatDateTime,
  money,
  Reservation,
  RESERVATION_STATUS_OPTIONS,
  timeSlot,
} from '../lib/reservations';

interface Summary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  cancelled: number;
  completed: number;
}

type ActionType = 'approve' | 'reject' | 'cancel' | 'complete';

const ACTION_LABELS: Record<ActionType, string> = {
  approve: 'Approve',
  reject: 'Reject',
  cancel: 'Cancel',
  complete: 'Mark completed',
};

const EMPTY_SUMMARY: Summary = {
  total: 0,
  pending: 0,
  approved: 0,
  rejected: 0,
  cancelled: 0,
  completed: 0,
};

export function AmenityReservationsAdmin() {
  const { can } = useAuth();
  const canManage = can('reservations.manage');

  const [items, setItems] = useState<Reservation[]>([]);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [status, setStatus] = useState('');
  const [amenityId, setAmenityId] = useState('');
  const [date, setDate] = useState('');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState('createdAt:desc');

  const [detail, setDetail] = useState<Reservation | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [action, setAction] = useState<{ type: ActionType; reservation: Reservation } | null>(null);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sortBy, sortDir] = sort.split(':');
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (amenityId) params.set('amenityId', amenityId);
      if (date) params.set('date', date);
      if (debouncedQuery) params.set('q', debouncedQuery);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);

      const response = await api<{ items: Reservation[]; summary: Summary }>(
        `/reservations?${params.toString()}`,
      );
      setItems(response.items);
      setSummary(response.summary);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load reservations');
    } finally {
      setLoading(false);
    }
  }, [status, amenityId, date, debouncedQuery, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api<{ items: Amenity[] }>('/amenities?pageSize=500')
      .then((response) => setAmenities(response.items))
      .catch(() => undefined);
  }, []);

  async function openDetail(row: Reservation) {
    setDetailLoading(true);
    setError('');
    try {
      setDetail(await api<Reservation>(`/reservations/${row.id}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load the reservation');
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitAction(event: FormEvent) {
    event.preventDefault();
    if (!action) return;
    if ((action.type === 'reject' || action.type === 'cancel') && !remarks.trim()) {
      setError('Enter a reason before continuing.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await api(`/reservations/${action.reservation.id}/${action.type}`, {
        method: 'POST',
        body:
          action.type === 'reject' || action.type === 'cancel'
            ? { reason: remarks }
            : { remarks },
      });
      setNotice(
        `Reservation ${action.reservation.reference ?? ''} ${ACTION_LABELS[
          action.type
        ].toLowerCase()}.`,
      );
      setAction(null);
      setRemarks('');
      setDetail(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update the reservation');
    } finally {
      setSaving(false);
    }
  }

  if (!canManage) {
    return (
      <div className="alert alert-error">
        You need the <strong>reservations.manage</strong> permission (staff or administrator) to
        process reservation requests.
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Amenity Reservations</h1>
          <p>Review, approve, reject, and monitor reservation requests.</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
          Refresh
        </button>
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Total Reservations</span>
          <div className="stat-value">{summary.total}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Pending Requests</span>
          <div className="stat-value">{summary.pending}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Approved</span>
          <div className="stat-value positive">{summary.approved}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Rejected</span>
          <div className="stat-value">{summary.rejected}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Cancelled</span>
          <div className="stat-value">{summary.cancelled}</div>
        </div>
      </div>

      <div className="card">
        <div className="table-toolbar" style={{ flexWrap: 'wrap' }}>
          <input
            className="search-input"
            placeholder="Search reference, homeowner, block/lot…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="search-input"
            style={{ maxWidth: 170 }}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            {RESERVATION_STATUS_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {formatLabel(option)}
              </option>
            ))}
          </select>
          <select
            className="search-input"
            style={{ maxWidth: 190 }}
            value={amenityId}
            onChange={(event) => setAmenityId(event.target.value)}
          >
            <option value="">All amenities</option>
            {amenities.map((amenity) => (
              <option key={amenity.id} value={amenity.id}>
                {amenity.name}
              </option>
            ))}
          </select>
          <input
            className="search-input"
            style={{ maxWidth: 170 }}
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <select
            className="search-input"
            style={{ maxWidth: 190 }}
            value={sort}
            onChange={(event) => setSort(event.target.value)}
          >
            <option value="createdAt:desc">Newest submitted</option>
            <option value="createdAt:asc">Oldest submitted</option>
            <option value="date:asc">Reservation date ↑</option>
            <option value="date:desc">Reservation date ↓</option>
            <option value="status:asc">Status</option>
            <option value="amenity:asc">Amenity</option>
            <option value="homeowner:asc">Homeowner</option>
          </select>
        </div>

        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
          </div>
        ) : items.length === 0 ? (
          <div className="empty">No reservations match the filters.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Homeowner</th>
                  <th>Block / Lot</th>
                  <th>Amenity</th>
                  <th>Reservation</th>
                  <th>Time Slot</th>
                  <th>Guests</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td className="cell-strong">{row.reference ?? '—'}</td>
                    <td>
                      {row.homeowner?.name ?? '—'}
                      <div className="muted" style={{ fontSize: 12 }}>
                        {row.homeowner?.homeownerCode ?? ''}
                      </div>
                    </td>
                    <td>
                      {row.property
                        ? `${row.property.block ?? '—'} / ${row.property.lot ?? '—'}`
                        : '—'}
                    </td>
                    <td>{row.amenity.name ?? '—'}</td>
                    <td>{formatDate(row.startTime)}</td>
                    <td>{timeSlot(row)}</td>
                    <td>{row.guestCount}</td>
                    <td>{formatDateTime(row.createdAt)}</td>
                    <td>
                      <Badge tone={toneFor(row.status)}>{formatLabel(row.status)}</Badge>
                    </td>
                    <td>
                      <div className="actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void openDetail(row)}
                        >
                          View
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailLoading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : null}

      {detail ? (
        <Modal
          title={`Reservation ${detail.reference ?? ''}`}
          onClose={() => setDetail(null)}
        >
          <div className="detail-grid">
            <div>
              <span className="stat-label">Status</span>
              <Badge tone={toneFor(detail.status)}>{formatLabel(detail.status)}</Badge>
            </div>
            <div>
              <span className="stat-label">Amenity</span>
              <strong>{detail.amenity.name ?? '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Homeowner</span>
              <strong>{detail.homeowner?.name ?? '—'}</strong>
              <span className="muted">{detail.homeowner?.homeownerCode ?? ''}</span>
            </div>
            <div>
              <span className="stat-label">Property</span>
              <strong>
                {detail.property
                  ? `${detail.property.code} · Block ${detail.property.block ?? '—'} / Lot ${
                      detail.property.lot ?? '—'
                    }`
                  : '—'}
              </strong>
            </div>
            <div>
              <span className="stat-label">Date</span>
              <strong>{formatDate(detail.startTime)}</strong>
            </div>
            <div>
              <span className="stat-label">Time</span>
              <strong>{timeSlot(detail)}</strong>
            </div>
            <div>
              <span className="stat-label">Guests</span>
              <strong>{detail.guestCount}</strong>
            </div>
            <div>
              <span className="stat-label">Fee</span>
              <strong>{money.format(detail.fee)}</strong>
            </div>
            <div>
              <span className="stat-label">Submitted</span>
              <strong>{formatDateTime(detail.createdAt)}</strong>
            </div>
            <div>
              <span className="stat-label">Processed by</span>
              <strong>{detail.approvedBy ?? '—'}</strong>
              <span className="muted">
                {detail.approvedAt ? formatDateTime(detail.approvedAt) : ''}
              </span>
            </div>
          </div>

          {detail.purpose ? (
            <>
              <h3 className="section-title">Purpose</h3>
              <p>{detail.purpose}</p>
            </>
          ) : null}
          {detail.specialRequests ? (
            <>
              <h3 className="section-title">Special requests</h3>
              <p>{detail.specialRequests}</p>
            </>
          ) : null}
          {detail.rejectionReason ? (
            <div className="alert alert-error">Rejected: {detail.rejectionReason}</div>
          ) : null}
          {detail.cancellationReason ? (
            <div className="alert alert-error">Cancelled: {detail.cancellationReason}</div>
          ) : null}
          {detail.attachmentName ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                void downloadReservationAttachment(detail.id, detail.attachmentName!).catch(
                  (err) => setError(err instanceof Error ? err.message : 'Download failed'),
                )
              }
            >
              📎 Download {detail.attachmentName}
            </button>
          ) : null}

          <h3 className="section-title">Activity log</h3>
          {!detail.logs || detail.logs.length === 0 ? (
            <div className="empty">No activity recorded.</div>
          ) : (
            <div className="timeline">
              {detail.logs.map((log, index) => (
                <div className="timeline-item" key={`${log.action}-${index}`}>
                  <span className="timeline-dot" />
                  <div>
                    <strong>{formatLabel(log.action)}</strong>
                    <span className="muted">
                      {' '}
                      {log.previousStatus ? `${log.previousStatus} → ` : ''}
                      {log.newStatus ?? ''}
                    </span>
                    {log.remarks ? <div className="sub-text">{log.remarks}</div> : null}
                    <div className="sub-text">
                      {log.performedBy ?? 'System'} · {formatDateTime(log.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="form-actions">
            {detail.status === 'PENDING' ? (
              <>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => setAction({ type: 'reject', reservation: detail })}
                >
                  Reject
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setAction({ type: 'approve', reservation: detail })}
                >
                  Approve
                </button>
              </>
            ) : null}
            {detail.status === 'APPROVED' ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setAction({ type: 'cancel', reservation: detail })}
                >
                  Cancel reservation
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setAction({ type: 'complete', reservation: detail })}
                >
                  Mark completed
                </button>
              </>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {action ? (
        <Modal
          title={`${ACTION_LABELS[action.type]}: ${action.reservation.reference ?? ''}`}
          onClose={() => setAction(null)}
        >
          <form onSubmit={submitAction}>
            <p className="muted">
              {action.type === 'approve'
                ? 'The reserved time slot becomes unavailable once approved.'
                : action.type === 'reject'
                  ? 'The homeowner will be notified and the time slot released.'
                  : action.type === 'cancel'
                    ? 'The time slot will be released. A reason is required.'
                    : 'Mark the activity as finished.'}
            </p>
            <div className="field">
              <label htmlFor="action-remarks">
                {action.type === 'reject' || action.type === 'cancel'
                  ? 'Reason'
                  : 'Remarks (optional)'}
                {action.type === 'reject' || action.type === 'cancel' ? (
                  <span className="req">*</span>
                ) : null}
              </label>
              <textarea
                id="action-remarks"
                value={remarks}
                onChange={(event) => setRemarks(event.target.value)}
                required={action.type === 'reject' || action.type === 'cancel'}
              />
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setAction(null)}>
                Back
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : `Confirm ${ACTION_LABELS[action.type].toLowerCase()}`}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
