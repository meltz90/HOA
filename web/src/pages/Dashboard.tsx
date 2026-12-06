import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function Dashboard() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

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

  if (loading) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const stats = [
    { label: 'Properties', value: data.properties, hint: 'Units on record' },
    { label: 'Active residents', value: data.residents, hint: 'Owners and tenants' },
    { label: 'Outstanding dues', value: money.format(data.outstanding), hint: `${money.format(data.billed)} billed` },
    { label: 'Collected this month', value: money.format(data.collectedThisMonth), hint: 'Completed payments' },
    { label: 'Collection rate', value: `${data.collectionRate}%`, hint: 'All-time billed vs paid' },
    { label: 'Expenses this month', value: money.format(data.expensesThisMonth), hint: 'Recorded expenses' },
    { label: 'Open violations', value: data.openViolations, hint: 'Needs attention' },
    { label: 'Open work orders', value: data.openWorkOrders, hint: 'Maintenance queue' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Dashboard</h1>
          <p>Community overview and key figures.</p>
        </div>
        <div className="card card-pad" style={{ padding: '12px 18px' }}>
          <div className="stat-label">Net this month</div>
          <div className={`stat-value ${data.netThisMonth >= 0 ? 'positive' : 'negative'}`}>
            {money.format(data.netThisMonth)}
          </div>
        </div>
      </div>

      <div className="stat-grid">
        {stats.map((stat) => (
          <div className="stat-card" key={stat.label}>
            <div className="stat-label">{stat.label}</div>
            <div className="stat-value">{stat.value}</div>
            <div className="stat-hint">{stat.hint}</div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <div className="card">
          <div className="card-pad">
            <h3 className="card-title">Recent payments</h3>
            <p className="card-sub">Latest collections across the community.</p>
            {data.recentPayments.length === 0 ? (
              <div className="empty">No payments recorded yet.</div>
            ) : (
              <div className="stack">
                {data.recentPayments.map((payment: any) => (
                  <div className="list-item" key={payment.id}>
                    <div>
                      <div className="main-text">
                        {money.format(payment.amount)} · {payment.invoice.property.code}
                      </div>
                      <div className="sub-text">
                        Invoice {payment.invoice.number} · {payment.method.replace(/_/g, ' ')}
                      </div>
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      {new Date(payment.paidAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-pad">
            <h3 className="card-title">Announcements</h3>
            <p className="card-sub">Published updates for residents.</p>
            {data.recentAnnouncements.length === 0 ? (
              <div className="empty">No announcements published.</div>
            ) : (
              <div className="stack">
                {data.recentAnnouncements.map((announcement: any) => (
                  <div className="list-item" key={announcement.id}>
                    <div>
                      <div className="main-text">{announcement.title}</div>
                      <div className="sub-text">
                        {announcement.audience} ·{' '}
                        {announcement.publishedAt
                          ? new Date(announcement.publishedAt).toLocaleDateString()
                          : 'Draft'}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-pad">
          <h3 className="card-title">Upcoming meetings</h3>
          <p className="card-sub">Scheduled board and community meetings.</p>
          {data.upcomingMeetings.length === 0 ? (
            <div className="empty">No upcoming meetings scheduled.</div>
          ) : (
            <div className="stack">
              {data.upcomingMeetings.map((meeting: any) => (
                <div className="list-item" key={meeting.id}>
                  <div>
                    <div className="main-text">{meeting.title}</div>
                    <div className="sub-text">{meeting.location ?? 'Location TBD'}</div>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {new Date(meeting.scheduledAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
