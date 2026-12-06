import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useBranding } from '../branding';
import { Badge, formatLabel, toneFor } from '../components/Badge';

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

interface HomeownerDashboardData {
  profile: {
    id: string;
    homeownerCode: string | null;
    firstName: string;
    middleName: string | null;
    lastName: string;
    email: string | null;
    phone: string | null;
    status: string;
    accountStatus: string | null;
    memberSince: string;
  };
  property: {
    id: string;
    code: string;
    block: string | null;
    lot: string | null;
    address: string;
    type: string;
  };
  properties: Array<{
    id: string;
    code: string;
    block: string | null;
    lot: string | null;
    address: string;
    type: string;
  }>;
  primaryPropertyId: string;
  summary: {
    billed: number;
    outstanding: number;
    paid: number;
    openViolations: number;
    openWorkOrders: number;
  };
  invoices: any[];
  payments: any[];
  violations: any[];
  workOrders: any[];
  reservations: any[];
  announcements: any[];
  meetings: any[];
  documents: any[];
}

export function HomeownerDashboard() {
  const { config } = useBranding();
  const [data, setData] = useState<HomeownerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());
  const [selectedPropertyId, setSelectedPropertyId] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const suffix = selectedPropertyId
      ? `?propertyId=${encodeURIComponent(selectedPropertyId)}`
      : '';
    api<HomeownerDashboardData>(`/homeowners/me/dashboard${suffix}`)
      .then((response) => {
        if (!active) return;
        setData(response);
        setSelectedPropertyId((current) => current || response.property.id);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError ? err.message : 'Unable to load your homeowner dashboard',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPropertyId]);

  if (loading && !data) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="alert alert-error" role="alert">
        {error || 'Your homeowner dashboard is unavailable.'}
      </div>
    );
  }

  if (!data) return null;

  const { profile, property, summary } = data;

  return (
    <div className="dashboard-home">
      <div className="page-header">
        <div>
          <h1>
            Welcome home, {profile.firstName}
            {profile.middleName ? ` ${profile.middleName}` : ''}
          </h1>
          <p>
            {property.code} · {property.address} · Block {property.block ?? '—'} / Lot{' '}
            {property.lot ?? '—'}
          </p>
        </div>
        <Link to="/soa" className="btn btn-primary">
          View statement of account
        </Link>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="property-tabs" role="tablist" aria-label="Assigned properties">
        {data.properties.map((assigned) => (
          <button
            key={assigned.id}
            type="button"
            role="tab"
            aria-selected={assigned.id === property.id}
            className={`property-tab ${assigned.id === property.id ? 'active' : ''}`}
            onClick={() => setSelectedPropertyId(assigned.id)}
          >
            <strong>
              Block {assigned.block ?? '—'} – Lot {assigned.lot ?? '—'}
            </strong>
            <span>
              {assigned.code} · {assigned.address}
            </span>
          </button>
        ))}
      </div>

      <div className="dashboard-image" style={{ marginBottom: 22 }}>
        {config.loginHeroImage ? (
          <img className="dashboard-image-img" src={config.loginHeroImage} alt="Community" />
        ) : (
          <div className="dashboard-image-fallback">Community Image</div>
        )}
        <div className="dashboard-image-overlay">
          <span className="dashboard-image-date">
            {now.toLocaleDateString('en-PH', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            })}
          </span>
          <span className="dashboard-image-time">
            {now.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Outstanding balance</span>
          <div className={`stat-value ${summary.outstanding > 0 ? 'negative' : 'positive'}`}>
            {money.format(summary.outstanding)}
          </div>
          <span className="stat-hint">Across all your invoices</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total billed</span>
          <div className="stat-value">{money.format(summary.billed)}</div>
          <span className="stat-hint">Lifetime assessments</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total paid</span>
          <div className="stat-value positive">{money.format(summary.paid)}</div>
          <span className="stat-hint">Completed payments</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Open violations</span>
          <div className="stat-value">{summary.openViolations}</div>
          <span className="stat-hint">Needs your attention</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Open service requests</span>
          <div className="stat-value">{summary.openWorkOrders}</div>
          <span className="stat-hint">In progress or waiting</span>
        </div>
      </div>

      <div className="homeowner-grid">
        <section className="card card-pad">
          <h3 className="card-title">My profile</h3>
          <div className="detail-grid detail-grid-single">
            <div>
              <span className="stat-label">Homeowner ID</span>
              <strong>{profile.homeownerCode ?? '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Email</span>
              <strong>{profile.email ?? '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Contact number</span>
              <strong>{profile.phone ?? '—'}</strong>
            </div>
            <div>
              <span className="stat-label">Homeowner status</span>
              <Badge tone={toneFor(profile.status)}>{formatLabel(profile.status)}</Badge>
            </div>
          </div>
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Announcements</h3>
          {data.announcements.length === 0 ? (
            <div className="empty">No announcements published.</div>
          ) : (
            <div className="stack">
              {data.announcements.map((announcement) => (
                <div className="list-item" key={announcement.id}>
                  <div className="main-text">{announcement.title}</div>
                  <div className="sub-text">
                    {announcement.category} ·{' '}
                    {announcement.publishedAt
                      ? new Date(announcement.publishedAt).toLocaleDateString()
                      : new Date(announcement.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad homeowner-span-2">
          <h3 className="card-title">My invoices</h3>
          {data.invoices.length === 0 ? (
            <div className="empty">No invoices on record.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice</th>
                    <th>Description</th>
                    <th>Due date</th>
                    <th>Amount</th>
                    <th>Balance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map((invoice) => (
                    <tr key={invoice.id}>
                      <td className="cell-strong">{invoice.number}</td>
                      <td>
                        {invoice.assessment?.title ?? 'Invoice'}
                        {invoice.assessment?.period ? (
                          <span className="muted"> · {invoice.assessment.period}</span>
                        ) : null}
                      </td>
                      <td>{new Date(invoice.dueDate).toLocaleDateString()}</td>
                      <td>{money.format(invoice.amount)}</td>
                      <td>{money.format(invoice.balance)}</td>
                      <td>
                        <Badge tone={toneFor(invoice.status)}>{formatLabel(invoice.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Recent payments</h3>
          {data.payments.length === 0 ? (
            <div className="empty">No payments recorded.</div>
          ) : (
            <div className="stack">
              {data.payments.map((payment) => (
                <div className="list-item" key={payment.id}>
                  <div>
                    <div className="main-text">
                      {money.format(payment.amount)} · {payment.method}
                    </div>
                    <div className="sub-text">
                      Invoice {payment.invoice?.number ?? '—'} ·{' '}
                      {new Date(payment.paidAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge tone={toneFor(payment.status)}>{formatLabel(payment.status)}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Service requests</h3>
          {data.workOrders.length === 0 ? (
            <div className="empty">No service requests submitted.</div>
          ) : (
            <div className="stack">
              {data.workOrders.map((order) => (
                <div className="list-item" key={order.id}>
                  <div>
                    <div className="main-text">{order.title}</div>
                    <div className="sub-text">
                      {order.category} · {new Date(order.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge tone={toneFor(order.status)}>{formatLabel(order.status)}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Violations</h3>
          {data.violations.length === 0 ? (
            <div className="empty">No violations on record.</div>
          ) : (
            <div className="stack">
              {data.violations.map((violation) => (
                <div className="list-item" key={violation.id}>
                  <div>
                    <div className="main-text">{violation.type}</div>
                    <div className="sub-text">
                      {new Date(violation.issuedAt).toLocaleDateString()}
                      {violation.fineAmount > 0
                        ? ` · Fine ${money.format(violation.fineAmount)}`
                        : ''}
                    </div>
                  </div>
                  <Badge tone={toneFor(violation.status)}>
                    {formatLabel(violation.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">My reservations</h3>
          {data.reservations.length === 0 ? (
            <div className="empty">No amenity reservations.</div>
          ) : (
            <div className="stack">
              {data.reservations.map((reservation) => (
                <div className="list-item" key={reservation.id}>
                  <div>
                    <div className="main-text">{reservation.amenity?.name ?? 'Amenity'}</div>
                    <div className="sub-text">
                      {new Date(reservation.startTime).toLocaleString()}
                    </div>
                  </div>
                  <Badge tone={toneFor(reservation.status)}>
                    {formatLabel(reservation.status)}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Upcoming meetings</h3>
          {data.meetings.length === 0 ? (
            <div className="empty">No upcoming meetings.</div>
          ) : (
            <div className="stack">
              {data.meetings.map((meeting) => (
                <div className="list-item" key={meeting.id}>
                  <div className="main-text">{meeting.title}</div>
                  <div className="sub-text">
                    {new Date(meeting.scheduledAt).toLocaleString()}
                    {meeting.location ? ` · ${meeting.location}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h3 className="card-title">Documents</h3>
          {data.documents.length === 0 ? (
            <div className="empty">No documents available.</div>
          ) : (
            <div className="stack">
              {data.documents.map((document) => (
                <a
                  className="list-item"
                  key={document.id}
                  href={document.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <div className="main-text">{document.title}</div>
                  <div className="sub-text">{formatLabel(document.category)}</div>
                </a>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
