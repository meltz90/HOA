import { useEffect, useState, useMemo } from 'react';
import { api, ApiError, fetchDashboardConfigs } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useBranding } from '../branding';

const DASHBOARD_CARD_LABELS: Record<string, string> = {
  properties: 'Properties',
  residents: 'Residents',
  billing: 'Billing Dues',
  payments: 'Recent Payments',
  collection_rate: 'Collection Rate',
  expenses: 'Expenses',
  violations: 'Open Violations',
  work_orders: 'Service Requests',
  announcements: 'Announcements',
  documents: 'Documents',
  meetings: 'Upcoming Meetings',
};

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

interface DashboardCardConfig {
  id: string;
  label: string;
  enabled: boolean;
  order: number;
}

export function Dashboard() {
  const { user } = useAuth();
  const { config } = useBranding();
  const [data, setData] = useState<any>(null);
  const [documents, setDocuments] = useState<any[]>([]);
  const [dashboardConfig, setDashboardConfig] = useState<DashboardCardConfig[] | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(new Date());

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

  // Load role-based dashboard config so each role can see a customized layout.
  useEffect(() => {
    let active = true;
    fetchDashboardConfigs()
      .then((configs) => {
        if (!active) return;
        const roleName = user?.role.name ?? '';
        const found = configs.find((c) => c.roleName === roleName);
        if (active) {
          setDashboardConfig(
            found
              ? found.config.cards.map((c) => ({
                  id: c.id,
                  label: c.label,
                  enabled: c.enabled,
                  order: c.order,
                }))
              : null,
          );
        }
      })
      .catch(() => {
        // Dashboard config is optional; fall back to default layout.
        if (active) setDashboardConfig(null);
      });
    return () => {
      active = false;
    };
  }, [user?.role.name]);

  // Update the clock every second for the dashboard image overlay.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Build the ordered list of enabled dashboard cards.
  const cards = useMemo(() => {
    const defaults: DashboardCardConfig[] = [
      { id: 'properties', label: 'Properties', enabled: true, order: 0 },
      { id: 'announcements', label: 'Announcements', enabled: true, order: 1 },
      { id: 'work_orders', label: 'Service Request', enabled: true, order: 2 },
      { id: 'documents', label: 'Documents', enabled: true, order: 3 },
      { id: 'payments', label: 'Recent Payments', enabled: true, order: 4 },
    ];
    const configured = dashboardConfig ?? defaults;
    return [...configured]
      .map((card) => ({
        ...card,
        label: DASHBOARD_CARD_LABELS[card.id] ?? card.label,
      }))
      .filter((card) => card.enabled)
      .sort((a, b) => a.order - b.order);
  }, [dashboardConfig]);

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
          <div className="dashboard-image-overlay">
            <span className="dashboard-image-date">{now.toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
            <span className="dashboard-image-time">{now.toLocaleTimeString('en-PH', { hour: '2-digit', minute: '2-digit' })}</span>
          </div>
        </div>

        <div className="dashboard-cards">
          {cards.map((card) => (
            <div className="card" key={card.id}>
              <div className="card-pad">
                <h3 className="card-title">{card.label}</h3>
                {renderCardContent(card.id)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  function renderCardContent(cardId: string) {
    switch (cardId) {
      case 'properties':
        return (
          <>
            <p className="card-sub">Units on record in the community.</p>
            <div className="dashboard-big-number">{data.properties}</div>
          </>
        );
      case 'residents':
        return (
          <>
            <p className="card-sub">Owners and tenants.</p>
            <div className="dashboard-big-number">{data.residents}</div>
          </>
        );
      case 'billing':
        return (
          <>
            <p className="card-sub">Outstanding balances across the community.</p>
            <div className="dashboard-big-number">{money.format(data.outstanding)}</div>
          </>
        );
      case 'collection_rate':
        return (
          <>
            <p className="card-sub">Billed versus collected.</p>
            <div className="dashboard-big-number">{data.collectionRate}%</div>
          </>
        );
      case 'expenses':
        return (
          <>
            <p className="card-sub">Recorded community expenses.</p>
            <div className="dashboard-big-number">{money.format(data.expensesThisMonth)}</div>
          </>
        );
      case 'violations':
        return (
          <>
            <p className="card-sub">Violations needing attention.</p>
            <div className="dashboard-big-number">{data.openViolations}</div>
          </>
        );
      case 'work_orders':
        return (
          <>
            <p className="card-sub">Maintenance and service tickets.</p>
            <div className="dashboard-big-number">{data.openWorkOrders}</div>
          </>
        );
      case 'announcements':
        return (
          <>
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
          </>
        );
      case 'documents':
        return (
          <>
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
          </>
        );
      case 'payments':
        return (
          <>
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
          </>
        );
      case 'meetings':
        return (
          <>
            <p className="card-sub">Scheduled board and community meetings.</p>
            <div className="stack">
              {data.upcomingMeetings.length === 0 ? (
                <div className="empty">No upcoming meetings scheduled.</div>
              ) : (
                data.upcomingMeetings.slice(0, 5).map((m: any) => (
                  <div className="list-item" key={m.id}>
                    <div className="main-text">{m.title}</div>
                    <div className="sub-text">{m.location ?? 'Location TBD'}</div>
                  </div>
                ))
              )}
            </div>
          </>
        );
      default:
        return null;
    }
  }
}
