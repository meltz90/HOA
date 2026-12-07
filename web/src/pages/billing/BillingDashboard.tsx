import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../../components/Badge';
import { money } from '../../lib/reservations';

interface BillingSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  totalOverdue: number;
  totalPenalties: number;
  totalPaidProperties: number;
  totalWithOutstanding: number;
  collectionEfficiencyRate: number;
}

interface MonthlyTrend {
  period: string;
  billed: number;
  collected: number;
}

interface Aging {
  current: number;
  '1-30': number;
  '31-60': number;
  '61-90': number;
  '90+': number;
}

interface StatementRow {
  id: string;
  referenceNumber: string;
  property: { id: string; code: string; block: string | null; lot: string | null; address: string };
  resident: { id: string; firstName: string; lastName: string; homeownerCode: string | null } | null;
  period: { id: string; period: string };
  billingDate: string;
  dueDate: string;
  totalAmountDue: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  isOverdue: boolean;
  penalties: number;
}

export function BillingDashboard() {
  const { can, user } = useAuth();
  const canView = can('billing.view');
  const canManage = can('billing.settings');
  const isHomeowner = user?.role.name === 'Homeowner';

  const [summary, setSummary] = useState<BillingSummary>({
    totalBilled: 0,
    totalCollected: 0,
    totalOutstanding: 0,
    totalOverdue: 0,
    totalPenalties: 0,
    totalPaidProperties: 0,
    totalWithOutstanding: 0,
    collectionEfficiencyRate: 0,
  });
  const [trend, setTrend] = useState<MonthlyTrend[]>([]);
  const [aging, setAging] = useState<Aging>({ current: 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 });
  const [statusDistribution, setStatusDistribution] = useState<Record<string, number>>({});
  const [statements, setStatements] = useState<StatementRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [period, setPeriod] = useState('');

  useEffect(() => {
    if (!canView) return;
    setLoading(true);
    setError('');
    const url = new URL('/api/dashboard/stats', window.location.origin);
    if (period) url.searchParams.set('period', period);

    fetch(url, {
      headers: { Authorization: `Bearer ${localStorage.getItem('hoa_token')}` },
    })
      .then((r) => {
        if (!r.ok) throw new Error('Failed to load dashboard');
        return r.json();
      })
      .then((data: any) => {
        setSummary({
          totalBilled: data.billed ?? 0,
          totalCollected: data.collectedThisMonth ?? 0,
          totalOutstanding: data.outstanding ?? 0,
          totalOverdue: 0,
          totalPenalties: 0,
          totalPaidProperties: 0,
          totalWithOutstanding: 0,
          collectionEfficiencyRate: data.collectionRate ?? 0,
        });
        setTrend(data.monthlyTrend || []);
        setAging(data.aging || { current: 0, '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 });
        setStatusDistribution(data.statusDistribution || {});
        setStatements(data.recentStatements || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load billing dashboard'))
      .finally(() => setLoading(false));
  }, [period, canView]);

  if (!canView) {
    return (
      <div className="alert alert-error">
        You need the <strong>billing.view</strong> permission to access the billing dashboard.
      </div>
    );
  }

  const statuses = Object.entries(statusDistribution || {});

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Billing Dashboard</h1>
          <p>Real-time financial summaries for the association.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <input
            className="search-input"
            placeholder="Filter by billing period…"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPeriod('')}>
            Clear
          </button>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : (
        <>
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-label">Total Monthly Billings</span>
              <div className="stat-value">{money.format(summary.totalBilled)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Collections</span>
              <div className="stat-value positive">{money.format(summary.totalCollected)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Outstanding Balance</span>
              <div className="stat-value negative">{money.format(summary.totalOutstanding)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Overdue Balance</span>
              <div className="stat-value negative">{money.format(summary.totalOverdue)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Penalties</span>
              <div className="stat-value">{money.format(summary.totalPenalties)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Collection Efficiency Rate</span>
              <div className="stat-value">{summary.collectionEfficiencyRate}%</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Fully Paid Properties</span>
              <div className="stat-value positive">{summary.totalPaidProperties}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Properties with Outstanding Balances</span>
              <div className="stat-value negative">{summary.totalWithOutstanding}</div>
            </div>
          </div>

          <div className="card card-pad" style={{ marginTop: 16 }}>
            <h3 className="section-title">Monthly Billing vs. Collections</h3>
            <div className="chart-placeholder">
              <div className="chart-empty">Chart visualization would render here (monthly trend data available)</div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Period</th>
                    <th>Billed</th>
                    <th>Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {trend.map((t) => (
                    <tr key={t.period}>
                      <td>{t.period}</td>
                      <td>{money.format(t.billed)}</td>
                      <td>{money.format(t.collected)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16, marginTop: 16 }}>
            <div className="card card-pad">
              <h3 className="section-title">Outstanding Balance Aging</h3>
              <table className="table">
                <tbody>
                  <tr><td>Current</td><td>{money.format(aging.current)}</td></tr>
                  <tr><td>1–30 Days Overdue</td><td>{money.format(aging['1-30'])}</td></tr>
                  <tr><td>31–60 Days Overdue</td><td>{money.format(aging['31-60'])}</td></tr>
                  <tr><td>61–90 Days Overdue</td><td>{money.format(aging['61-90'])}</td></tr>
                  <tr><td>Over 90 Days Overdue</td><td>{money.format(aging['90+'])}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="card card-pad">
              <h3 className="section-title">Billing Status Distribution</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {statuses.map(([status, count]) => (
                  <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Badge tone={toneFor(status)}>{formatLabel(status)}</Badge>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card card-pad" style={{ marginTop: 16 }}>
            <h3 className="section-title">Recent Billing Statements</h3>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Property</th>
                    <th>Homeowner</th>
                    <th>Period</th>
                    <th>Due Date</th>
                    <th>Amount Due</th>
                    <th>Outstanding</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {statements.map((s) => (
                    <tr key={s.id}>
                      <td className="cell-strong">{s.referenceNumber}</td>
                      <td>{s.property.code} · Block {s.property.block ?? '—'} / Lot {s.property.lot ?? '—'}</td>
                      <td>{s.resident ? `${s.resident.firstName} ${s.resident.lastName}` : '—'}</td>
                      <td>{s.period?.period}</td>
                      <td>{new Date(s.dueDate).toLocaleDateString()}</td>
                      <td>{money.format(s.totalAmountDue)}</td>
                      <td>{money.format(s.outstandingBalance)}</td>
                      <td>
                        <Badge tone={toneFor(s.status)}>{formatLabel(s.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                  {statements.length === 0 && (
                    <tr>
                      <td colSpan={8} className="empty">No billing statements found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
