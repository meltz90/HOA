import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../../components/Badge';
import { money } from '../../lib/reservations';

interface BillingStatement {
  id: string;
  referenceNumber: string;
  periodId: string;
  property: { id: string; code: string; block: string | null; lot: string | null; address: string };
  resident: { id: string; firstName: string; lastName: string; homeownerCode: string | null } | null;
  period: { id: string; period: string };
  billingDate: string;
  dueDate: string;
  currentDues: number;
  totalAmountDue: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
  isOverdue: boolean;
  penalties: number;
}

interface BillingPeriod {
  id: string;
  period: string;
  startDate: string;
  endDate: string;
  status: string;
  duesAmount: number;
}

export function MonthlyBillingPage() {
  const { can } = useAuth();
  const canManage = can('billing.settings');

  const [statements, setStatements] = useState<BillingStatement[]>([]);
  const [periods, setPeriods] = useState<BillingPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filterPeriod, setFilterPeriod] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!can('billing.view')) return;
    setLoading(true);
    setError('');
    Promise.all([
      api<{ items: BillingStatement[] }>('/api/billing/statements'),
      api<{ items: BillingPeriod[] }>('/api/billing/periods'),
    ])
      .then(([stmtResp, periodResp]) => {
        setStatements(stmtResp.items);
        setPeriods(periodResp.items);
        if (periodResp.items.length > 0 && !filterPeriod) {
          setFilterPeriod(periodResp.items[0].id);
        }
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load billing statements'))
      .finally(() => setLoading(false));
  }, [filterPeriod]);

  async function generateBilling() {
    if (!filterPeriod) {
      setError('Please select a billing period.');
      return;
    }
    setError('');
    setNotice('');
    setGenerating(true);
    try {
      // Find the period to get start/end dates
      const period = periods.find((p) => p.id === filterPeriod);
      if (!period) {
        setError('Invalid period selected.');
        return;
      }

      await api('/api/billing/statements/generate', {
        method: 'POST',
        body: { periodId: period.period, startDate: period.startDate, endDate: period.endDate },
      });
      setNotice('Billing statements generated successfully.');
      // Refresh
      const stmtResp = await api<{ items: BillingStatement[] }>('/api/billing/statements');
      setStatements(stmtResp.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate billing');
    } finally {
      setGenerating(false);
    }
  }

  const filtered = statements.filter((s) => {
    if (filterPeriod && s.periodId !== filterPeriod) return false;
    if (filterStatus && s.status !== filterStatus) return false;
    return true;
  });

  const totalOutstanding = filtered.reduce((sum, s) => sum + s.outstandingBalance, 0);
  const totalBilled = filtered.reduce((sum, s) => sum + s.totalAmountDue, 0);
  const totalPaid = filtered.reduce((sum, s) => sum + s.totalPaid, 0);

  if (!can('billing.view')) {
    return <div className="alert alert-error">You need the <strong>billing.view</strong> permission to access billing.</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Monthly Billing</h1>
          <p>Generate and manage monthly association dues for properties.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {canManage && (
            <>
              <select className="search-input" value={filterPeriod} onChange={(event) => setFilterPeriod(event.target.value)}>
                <option value="">Select billing period</option>
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.period}
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-primary" onClick={() => void generateBilling()} disabled={generating || !filterPeriod}>
                {generating ? 'Generating…' : 'Generate Monthly Billing'}
              </button>
            </>
          )}
        </div>
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : (
        <div className="card card-pad">
          <div className="stat-grid">
            <div className="stat-card">
              <span className="stat-label">Total Monthly Dues</span>
              <div className="stat-value">{money.format(totalBilled)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Outstanding Balance</span>
              <div className="stat-value negative">{money.format(totalOutstanding)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Total Paid</span>
              <div className="stat-value positive">{money.format(totalPaid)}</div>
            </div>
            <div className="stat-card">
              <span className="stat-label">Statements</span>
              <div className="stat-value">{filtered.length}</div>
            </div>
          </div>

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
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td className="cell-strong">{s.referenceNumber}</td>
                    <td>
                      {s.property.code} · Block {s.property.block ?? '—'} / Lot {s.property.lot ?? '—'}
                    </td>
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
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="empty">No billing statements found.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
