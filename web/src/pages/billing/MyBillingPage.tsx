import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../../components/Badge';
import { money } from '../../lib/reservations';

interface BillingStatement {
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
  penalties: number;
}

export function MyBillingPage() {
  const { user } = useAuth();
  const [statements, setStatements] = useState<BillingStatement[]>([]);
  const [properties, setProperties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedProperty, setSelectedProperty] = useState<string>('');

  useEffect(() => {
    if (user?.role.name !== 'Homeowner') return;
    setLoading(true);
    api<{ items: BillingStatement[] }>('/api/billing/statements')
      .then((response) => {
        // Filter to only homeowner's statements
        const residentId = response.items.find((s) => s.resident?.id)?.resident?.id;
        const homeownerStatements = response.items.filter((s) => s.resident?.id === residentId);
        setStatements(homeownerStatements);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load billing'))
      .finally(() => setLoading(false));

    // Load assigned properties
    api('/homeowners/me')
      .then((resident: any) => {
        const props = (resident.homeownerProperties ?? [])
          .filter((row: any) => row.assignmentStatus === 'ACTIVE')
          .map((row: any) => row.property);
        setProperties(props);
        if (props[0]) setSelectedProperty(props[0].id);
      })
      .catch(() => undefined);
  }, [user]);

  const filtered = statements.filter((s) => {
    if (selectedProperty && selectedProperty !== 'all') {
      return s.property.id === selectedProperty;
    }
    return true;
  });

  const totalOutstanding = filtered.reduce((sum, s) => sum + s.outstandingBalance, 0);
  const totalBilled = filtered.reduce((sum, s) => sum + s.totalAmountDue, 0);
  const totalPaid = filtered.reduce((sum, s) => sum + s.totalPaid, 0);

  if (user?.role.name !== 'Homeowner') {
    return <div className="alert alert-error">This page is for homeowners only.</div>;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>My Monthly Dues</h1>
          <p>View and manage your association dues and payments.</p>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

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
          <span className="stat-label">Available Credits</span>
          <div className="stat-value positive">₱0.00</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Overdue Balance</span>
          <div className="stat-value negative">₱0.00</div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <div className="table-toolbar">
          <label>Property</label>
          <select
            className="search-input"
            value={selectedProperty}
            onChange={(event) => setSelectedProperty(event.target.value)}
          >
            <option value="all">All Properties</option>
            {properties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · Block {p.block ?? '—'} / Lot {p.lot ?? '—'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card card-pad">
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Property</th>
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
                  <td>{s.property.code}</td>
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
                  <td colSpan={7} className="empty">No billing statements found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
