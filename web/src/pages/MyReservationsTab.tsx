import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { Modal } from '../components/Modal';
import { formatDate, formatDateTime, Reservation, timeSlot } from '../lib/reservations';

export function MyReservationsTab() {
  const [items, setItems] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancelling, setCancelling] = useState<Reservation | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api<{ items: Reservation[] }>('/reservations/mine');
      setItems(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load your reservations');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitCancel(event: FormEvent) {
    event.preventDefault();
    if (!cancelling) return;
    setSaving(true);
    setError('');
    try {
      await api(`/reservations/${cancelling.id}/cancel`, {
        method: 'POST',
        body: { reason },
      });
      setNotice(`Reservation ${cancelling.reference ?? ''} cancelled.`);
      setCancelling(null);
      setReason('');
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to cancel the reservation');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div>
      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card card-pad">
        <div className="panel-head">
          <h3 className="section-title" style={{ margin: 0 }}>
            My Reservations
          </h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty">You have no reservations yet.</div>
        ) : (
          <div className="reservation-card-list">
            {items.map((row) => {
              const latestRemark =
                row.rejectionReason ??
                row.cancellationReason ??
                row.logs?.slice(-1)[0]?.remarks ??
                null;
              const canCancel = ['PENDING', 'APPROVED'].includes(row.status);
              return (
                <article className="reservation-card" key={row.id}>
                  <div className="reservation-card-head">
                    <div>
                      <strong>{row.reference ?? row.id}</strong>
                      <div className="muted">
                        {row.amenity.name ?? 'Amenity'} ·{' '}
                        {row.property
                          ? `${row.property.code} (Block ${row.property.block ?? '—'} / Lot ${
                              row.property.lot ?? '—'
                            })`
                          : 'No property'}
                      </div>
                    </div>
                    <Badge tone={toneFor(row.status)}>{formatLabel(row.status)}</Badge>
                  </div>

                  <div className="reservation-card-meta">
                    <span>📅 {formatDate(row.startTime)}</span>
                    <span>🕒 {timeSlot(row)}</span>
                    <span>👥 {row.guestCount} guests</span>
                    <span>Submitted {formatDateTime(row.createdAt)}</span>
                  </div>

                  {row.purpose ? <p className="muted">Purpose: {row.purpose}</p> : null}
                  {latestRemark ? (
                    <div className="reservation-remark">
                      <strong>Remarks:</strong> {latestRemark}
                    </div>
                  ) : null}
                  {row.approvedBy ? (
                    <div className="muted" style={{ fontSize: 12 }}>
                      Processed by {row.approvedBy}
                      {row.approvedAt ? ` on ${formatDateTime(row.approvedAt)}` : ''}
                    </div>
                  ) : null}

                  {canCancel ? (
                    <div className="form-actions" style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setCancelling(row);
                          setReason('');
                        }}
                      >
                        Cancel Reservation
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {cancelling ? (
        <Modal
          title={`Cancel ${cancelling.reference ?? 'reservation'}`}
          onClose={() => setCancelling(null)}
        >
          <form onSubmit={submitCancel}>
            <p className="muted">
              {cancelling.status === 'APPROVED'
                ? 'Approved reservations can only be cancelled within the amenity cancellation policy.'
                : 'This will release the requested time slot.'}
            </p>
            <div className="field">
              <label htmlFor="cancel-reason">
                Reason<span className="req">*</span>
              </label>
              <textarea
                id="cancel-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
              />
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setCancelling(null)}>
                Keep reservation
              </button>
              <button type="submit" className="btn btn-danger" disabled={saving}>
                {saving ? 'Cancelling…' : 'Confirm cancellation'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  );
}
