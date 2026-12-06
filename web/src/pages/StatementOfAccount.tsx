import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function StatementOfAccount() {
  const { user } = useAuth();
  const isHomeowner = user?.role.name === 'Homeowner';
  const [properties, setProperties] = useState<any[]>([]);
  const [propertyId, setPropertyId] = useState('');
  const [data, setData] = useState<any>(null);
  const [organization, setOrganization] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isHomeowner) {
      api<any>('/homeowners/me')
        .then((resident) => {
          const items = (resident.homeownerProperties ?? [])
            .filter((row: any) => row.assignmentStatus === 'ACTIVE')
            .map((row: any) => row.property);
          if (items.length === 0 && resident.property) items.push(resident.property);
          setProperties(items);
          if (items[0]) setPropertyId(items[0].id);
        })
        .catch((err) =>
          setError(err instanceof ApiError ? err.message : 'Unable to load your property'),
        );
    } else {
      api<any>('/properties')
        .then((response) => {
          const items = response.items ?? response;
          setProperties(items);
          if (items[0]) setPropertyId(items[0].id);
        })
        .catch((err) =>
          setError(err instanceof ApiError ? err.message : 'Unable to load properties'),
        );
    }

    api<{ settings: Record<string, string> }>('/settings')
      .then((response) => setOrganization(response.settings))
      .catch(() => undefined);
  }, [isHomeowner]);

  useEffect(() => {
    if (!propertyId) return;
    let active = true;
    setLoading(true);
    setError('');
    api(`/soa/${propertyId}`)
      .then((response) => {
        if (active) setData(response);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to build statement');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [propertyId]);

  const orgName = organization.organizationName ?? 'Homeowners Association';
  const orgAddress = organization.organizationAddress ?? '';
  const orgContact = [organization.contactPhone, organization.contactEmail]
    .filter(Boolean)
    .join(' · ');

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1>Statement of Account</h1>
          <p>
            {isHomeowner
              ? 'Your printable statement for your property.'
              : 'Generate a printable statement for any property.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <select
            className="search-input"
            value={propertyId}
            onChange={(event) => setPropertyId(event.target.value)}
          >
            {properties.map((property) => (
              <option key={property.id} value={property.id}>
                {property.code} — {property.address}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => window.print()}
            disabled={!data}
          >
            Print / Save PDF
          </button>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : null}

      {data && !loading ? (
        <div className="card card-pad statement">
          <div className="statement-head">
            <div>
              <h2 style={{ margin: 0 }}>{orgName}</h2>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
                {orgAddress}
              </div>
              <div className="muted" style={{ fontSize: 12.5 }}>
                {orgContact}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="stat-label">Statement of Account</div>
              <div style={{ fontWeight: 700, marginTop: 4 }}>
                Unit {data.property.code}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                Generated {new Date().toLocaleDateString()}
              </div>
            </div>
          </div>

          <div className="statement-meta">
            <div>
              <div className="stat-label">Property</div>
              <div>{data.property.address}</div>
              <div className="muted" style={{ fontSize: 12 }}>
                Block {data.property.block ?? '—'} · Lot {data.property.lot ?? '—'}
              </div>
            </div>
            <div>
              <div className="stat-label">Resident(s)</div>
              {data.residents.length === 0 ? (
                <div className="muted">No residents on record</div>
              ) : (
                data.residents.map((resident: any) => (
                  <div key={resident.id}>
                    {resident.firstName} {resident.lastName}{' '}
                    <span className="muted">({resident.type})</span>
                  </div>
                ))
              )}
            </div>
            <div>
              <div className="stat-label">Balance due</div>
              <div className="statement-balance">{money.format(data.totals.balance)}</div>
            </div>
          </div>

          <div className="statement-totals">
            <div>
              <span className="muted">Total billed</span>
              <strong>{money.format(data.totals.totalBilled)}</strong>
            </div>
            <div>
              <span className="muted">Total paid</span>
              <strong>{money.format(data.totals.totalPaid)}</strong>
            </div>
            <div>
              <span className="muted">Outstanding</span>
              <strong className={data.totals.balance > 0 ? 'negative-text' : ''}>
                {money.format(data.totals.balance)}
              </strong>
            </div>
          </div>

          <h3 className="section-title">Charges</h3>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Due date</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.ledger.map((row: any) => (
                  <tr key={row.id}>
                    <td className="cell-strong">{row.number}</td>
                    <td>{new Date(row.date).toLocaleDateString()}</td>
                    <td>
                      {row.description}
                      {row.period ? <span className="muted"> · {row.period}</span> : null}
                    </td>
                    <td>{money.format(row.amount)}</td>
                    <td>{money.format(row.balance)}</td>
                    <td>{row.status}</td>
                  </tr>
                ))}
                {data.ledger.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      No charges on record.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <h3 className="section-title">Payments</h3>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>OR / Reference</th>
                  <th>Invoice</th>
                  <th>Description</th>
                  <th>Method</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map((row: any) => (
                  <tr key={row.id}>
                    <td>{new Date(row.date).toLocaleDateString()}</td>
                    <td>{row.reference}</td>
                    <td>{row.invoiceNumber}</td>
                    <td>{row.description}</td>
                    <td>{row.method}</td>
                    <td>{money.format(row.amount)}</td>
                  </tr>
                ))}
                {data.transactions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="muted">
                      No payments on record.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="statement-foot muted">
            This statement is generated from the HOA management system. Please report any
            discrepancies to the admin office.
          </div>
        </div>
      ) : null}
    </div>
  );
}
