import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { useBranding } from '../branding';

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { config } = useBranding();

  useEffect(() => {
    let active = true;
    api('/dashboard/stats')
      .then((response) => {
        if (active) setData(response);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!data) return;
    let active = true;
    api('/documents')
      .then((response) => {
        if (active) setDocuments(response.items || response || []);
      })
      .catch(() => {
        // Documents may not be available for all roles; silently ignore.
      });
    return () => {
      active = false;
    };
  }, [data]);

  if (loading) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  return (
    <div className="dashboard-home">
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>Your community at a glance.</p>
        </div>
      </div>

      <div className="dashboard-layout">
        <div className="dashboard-cards">
          <div className="card">
            <div className="card-pad">
              <h3 className="card-title">Properties</h3>
              <p className="card-sub">Units on record in the community.</p>
              <div className="dashboard-big-number">{data.properties}</div>
            </div>
          </div>

          <div className="card">
            <div className="card-pad">
              <h3 className="card-title">Announcements</h3>
              <p className="card-sub">Published updates for residents.</p>
              <div className="stack">
                {data.recentAnnouncements.length === 0 ? (
                  <div className="empty">No announcements published.</div>
                ) : (
                  data.recentAnnouncements.slice(0, 5).map((a: any) => (
                    <div className="list-item" key={a.id}>
                      <div className="main-text">{a.title}</div>
                      <div className="sub-text">
                        {new Date(a.publishedAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-pad">
              <h3 className="card-title">Service Request</h3>
              <p className="card-sub">Maintenance and service tickets.</p>
              <div className="dashboard-big-number">{data.openWorkOrders}</div>
              <div className="card-sub" style={{ marginTop: 8 }}>
                Open requests needing attention
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-pad">
              <h3 className="card-title">Documents</h3>
              <p className="card-sub">Bylaws, policies, minutes, and forms.</p>
              <div className="stack">
                {documents.length === 0 ? (
                  <div className="empty">No documents available.</div>
                ) : (
                  documents.slice(0, 5).map((d: any) => (
                    <div className="list-item" key={d.id}>
                      <div className="main-text">{d.title}</div>
                      <div className="sub-text">{d.category}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-pad">
              <h3 className="card-title">Recent Payments</h3>
              <p className="card-sub">Latest collections across the community.</p>
              <div className="stack">
                {data.recentPayments.length === 0 ? (
                  <div className="empty">No payments recorded yet.</div>
                ) : (
                  data.recentPayments.slice(0, 5).map((payment: any) => (
                    <div className="list-item" key={payment.id}>
                      <div>
                        <div className="main-text">
                          {money.format(payment.amount)} ·{' '}
                          {payment.invoice.property.code}
                        </div>
                        <div className="sub-text">
                          Invoice {payment.invoice.number} ·{' '}
                          {payment.method.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {new Date(payment.paidAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="dashboard-image">
          {config.loginHeroImage ? (
            <img
              className="dashboard-image-img"
              src={config.loginHeroImage}
              alt="Community"
            />
          ) : (
            <div className="dashboard-image-fallback">Community Image</div>
          )}
        </div>
      </div>
    </div>
  );
}
