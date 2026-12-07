import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../../components/Badge';
import { money } from '../../lib/reservations';

interface BillingPayment {
  id: string;
  referenceNumber: string;
  statement: { referenceNumber: string; propertyId: string };
  payer: { firstName: string; lastName: string } | null;
  property: { code: string; block: string | null; lot: string | null } | null;
  amount: number;
  method: string;
  reference: string | null;
  status: string;
  verifiedBy: { firstName: string; lastName: string } | null;
  verifiedAt: string | null;
  createdAt: string;
}

export function PaymentsPage() {
  const { can } = useAuth();
  const canManage = can('billing.manage');

  const [payments, setPayments] = useState<BillingPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  useEffect(() => {
    if (!can('billing.view')) return;
    setLoading(true);
    setError('');
    api<{ items: BillingPayment[] }>('/api/billing/payments')
      .then((response) => {
        setPayments(response.items);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load payments'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = payments.filter((p) => {
    if (filterStatus && p.status !== filterStatus) return false;
    return true;
  });

  const totalCollected = filtered.reduce((sum, p) => sum + p.amount, 0);

  if (!can('billing.view')) {
    return <div className="alert alert-error">You need the <strong>billing.view</strong> permission to access payments.</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Payments</h1>
          <p>Record collections against invoices. Balances update automatically.</p>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Total Collected</span>
          <div className="stat-value positive">{money.format(totalCollected)}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Total Payments</span>
          <div className="stat-value">{filtered.length}</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Statement</th>
                <th>Property</th>
                <th>Payer</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="cell-strong">{p.referenceNumber}</td>
                  <td>{p.statement.referenceNumber}</td>
                  <td>{p.property?.code ?? '—'}</td>
                  <td>{p.payer ? `${p.payer.firstName} ${p.payer.lastName}` : '—'}</td>
                  <td>{money.format(p.amount)}</td>
                  <td>{p.method}</td>
                  <td>
                    <Badge tone={toneFor(p.status)}>{formatLabel(p.status)}</Badge>
                  </td>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty">No payments found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
