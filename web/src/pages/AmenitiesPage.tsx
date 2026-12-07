import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { Modal } from '../components/Modal';
import { ReservationFormModal } from '../components/ReservationFormModal';
import { MyReservationsTab } from './MyReservationsTab';
import { ResourcePage } from '../components/ResourcePage';
import { resourceConfigs } from './resourceConfigs';
import { Amenity, money } from '../lib/reservations';

type Tab = 'browse' | 'mine' | 'manage';

function amenityEmoji(name: string): string {
  const value = name.toLowerCase();
  if (value.includes('pool')) return '🏊';
  if (value.includes('basketball') || value.includes('court')) return '🏀';
  if (value.includes('club')) return '🏛️';
  if (value.includes('function') || value.includes('hall')) return '🎉';
  return '🏟️';
}

export function AmenitiesPage() {
  const { can, user } = useAuth();
  const canManage = can('amenities.manage');
  const isHomeowner = user?.role.name === 'Homeowner';

  const [tab, setTab] = useState<Tab>('browse');
  const [amenities, setAmenities] = useState<Amenity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [details, setDetails] = useState<Amenity | null>(null);
  const [reserving, setReserving] = useState<Amenity | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api<{ items: Amenity[] }>('/amenities?pageSize=500');
      setAmenities(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load amenities');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="page-tabs" role="tablist" aria-label="Amenities">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'browse'}
          className={`page-tab ${tab === 'browse' ? 'active' : ''}`}
          onClick={() => setTab('browse')}
        >
          Amenities
        </button>
        {isHomeowner ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'mine'}
            className={`page-tab ${tab === 'mine' ? 'active' : ''}`}
            onClick={() => setTab('mine')}
          >
            My Reservations
          </button>
        ) : null}
        {canManage ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'manage'}
            className={`page-tab ${tab === 'manage' ? 'active' : ''}`}
            onClick={() => setTab('manage')}
          >
            Manage Amenities
          </button>
        ) : null}
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error && tab === 'browse' ? <div className="alert alert-error">{error}</div> : null}

      {tab === 'browse' ? (
        <div>
          <div className="page-header">
            <div>
              <h1>Amenities</h1>
              <p>Browse community facilities and reserve them online.</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
              Refresh
            </button>
          </div>

          {loading ? (
            <div className="loading-box">
              <div className="spinner" />
            </div>
          ) : amenities.length === 0 ? (
            <div className="empty">No amenities are available.</div>
          ) : (
            <div className="amenity-grid">
              {amenities.map((amenity) => (
                <article className="amenity-card" key={amenity.id}>
                  {amenity.imageUrl ? (
                    <img className="amenity-image" src={amenity.imageUrl} alt={amenity.name} />
                  ) : (
                    <div className="amenity-image amenity-image-fallback" aria-hidden="true">
                      {amenityEmoji(amenity.name)}
                    </div>
                  )}
                  <div className="amenity-body">
                    <div className="amenity-head">
                      <h3>{amenity.name}</h3>
                      <Badge tone={toneFor(amenity.status)}>{formatLabel(amenity.status)}</Badge>
                    </div>
                    <p className="amenity-description">
                      {amenity.description ?? 'Community facility'}
                    </p>
                    <div className="amenity-meta">
                      {amenity.location ? <span>📍 {amenity.location}</span> : null}
                      <span>👥 Capacity {amenity.capacity || '—'}</span>
                      <span>
                        🕒 {amenity.openingTime} – {amenity.closingTime}
                      </span>
                      <span>💵 {amenity.fee > 0 ? money.format(amenity.fee) : 'Free'}</span>
                    </div>
                    <div className="amenity-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setDetails(amenity)}
                      >
                        View Details
                      </button>
                      {isHomeowner ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={amenity.status !== 'AVAILABLE'}
                          title={
                            amenity.status !== 'AVAILABLE'
                              ? 'This amenity is not accepting reservations.'
                              : undefined
                          }
                          onClick={() => setReserving(amenity)}
                        >
                          Reserve
                        </button>
                      ) : null}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'mine' ? (
        <MyReservationsTab />
      ) : (
        <ResourcePage config={resourceConfigs.amenities} />
      )}

      {details ? (
        <Modal title={details.name} onClose={() => setDetails(null)}>
          {details.imageUrl ? (
            <img className="amenity-detail-image" src={details.imageUrl} alt={details.name} />
          ) : null}
          <div className="detail-grid">
            <div>
              <span className="stat-label">Status</span>
              <Badge tone={toneFor(details.status)}>{formatLabel(details.status)}</Badge>
            </div>
            <div>
              <span className="stat-label">Location</span>
              <strong>{details.location ?? '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Capacity</span>
              <strong>{details.capacity || '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Operating hours</span>
              <strong>
                {details.openingTime} – {details.closingTime}
              </strong>
              <span className="muted">
                {(details.operatingDays.length > 0
                  ? details.operatingDays
                  : ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']
                ).join(', ')}
              </span>
            </div>
            <div>
              <span className="stat-label">Reservation fee</span>
              <strong>{details.fee > 0 ? money.format(details.fee) : 'Free'}</strong>
            </div>
            <div>
              <span className="stat-label">Duration</span>
              <strong>
                {details.minDurationMinutes} – {details.maxDurationMinutes} minutes
              </strong>
            </div>
            <div>
              <span className="stat-label">Booking window</span>
              <strong>
                {details.advanceBookingDays} to {details.maxAdvanceDays} days ahead
              </strong>
            </div>
          </div>
          {details.description ? (
            <>
              <h3 className="section-title">Description</h3>
              <p>{details.description}</p>
            </>
          ) : null}
          {details.rules ? (
            <>
              <h3 className="section-title">Reservation rules</h3>
              <p className="pre-line">{details.rules}</p>
            </>
          ) : null}
          {details.cancellationPolicy ? (
            <>
              <h3 className="section-title">Cancellation policy</h3>
              <p className="pre-line">{details.cancellationPolicy}</p>
            </>
          ) : null}
          {details.maintenanceNote ? (
            <div className="alert alert-info">Maintenance: {details.maintenanceNote}</div>
          ) : null}
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setDetails(null)}>
              Close
            </button>
            {isHomeowner ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={details.status !== 'AVAILABLE'}
                onClick={() => {
                  setReserving(details);
                  setDetails(null);
                }}
              >
                Reserve
              </button>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {reserving ? (
        <ReservationFormModal
          amenity={reserving}
          onClose={() => setReserving(null)}
          onSubmitted={(message) => setNotice(message)}
        />
      ) : null}
    </div>
  );
}
