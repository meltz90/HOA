import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../../components/Badge';
import { Modal } from '../../components/Modal';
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
  isOverdue: boolean;
  penalties: number;
}

interface BillingPayment {
  id: string;
  referenceNumber: string;
  property: { id: string; code: string; block: string | null; lot: string | null };
  payer: { firstName: string; lastName: string } | null;
  amount: number;
  method: string;
  reference: string | null;
  status: string;
  createdAt: string;
}

interface Property {
  id: string;
  code: string;
  block: string | null;
  lot: string | null;
  address: string;
}

export function MyBillingPage() {
  const { user } = useAuth();

  if (user?.role.name !== 'Homeowner') {
    return <div className="alert alert-error">This page is for homeowners only.</div>;
  }

  const [statements, setStatements] = useState<BillingStatement[]>([]);
  const [payments, setPayments] = useState<BillingPayment[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedProperty, setSelectedProperty] = useState<string>('');
  const [filterPeriod, setFilterPeriod] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  // Payment form state
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [selectedStatement, setSelectedStatement] = useState<BillingStatement | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(new Date().toISOString().slice(0, 16));
  const [paymentRemarks, setPaymentRemarks] = useState<string>('');
  const [paymentError, setPaymentError] = useState<string>('');
  const [paymentNotice, setPaymentNotice] = useState<string>('');
  const [recording, setRecording] = useState<boolean>(false);

  const paymentMethods = [
    { value: 'Cash', label: 'Cash' },
    { value: 'GCash', label: 'GCash' },
    { value: 'Maya', label: 'Maya' },
    { value: 'Bank Transfer', label: 'Bank Transfer' },
  ];

  useEffect(() => {
    if (!user || user.role.name !== 'Homeowner') return;
    setLoading(true);
    setError('');
    Promise.all([
      api<{ items: BillingStatement[] }>('/billing/statements'),
      api<{ properties: any[] }>('/homeowners/me'),
    ])
      .then(([statementResp, propertyResp]) => {
        const homeownerStatements = statementResp.items.filter(
          (s) => s.resident?.id === paymentResidentId
        );
        setStatements(homeownerStatements);

        const props = (propertyResp.properties ?? [])
          .filter((row: any) => row.assignmentStatus === 'ACTIVE')
          .map((row: any) => row.property);
        setProperties(props);
        if (props.length > 0) setSelectedProperty(props[0].id);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load billing statements'))
      .finally(() => setLoading(false));
  }, []);

  let paymentResidentId = '';
  useEffect(() => {
    if (!user) return;
    api<{ id: string }>('/homeowners/me')
      .then((resident) => {
        paymentResidentId = resident.id;
      })
      .catch(() => undefined);
  }, [user]);

  const filtered = statements.filter((s) => {
    if (selectedProperty && selectedProperty !== 'all') {
      return s.property.id === selectedProperty;
    }
    return true;
  }).filter((s) => {
    if (filterPeriod && s.period.id !== filterPeriod) return false;
    return true;
  }).filter((s) => {
    if (filterStatus && s.status !== filterStatus) return false;
    return true;
  });

  const totalOutstanding = filtered.reduce((sum, s) => sum + s.outstandingBalance, 0);
  const totalBilled = filtered.reduce((sum, s) => sum + s.totalAmountDue, 0);
  const totalPaid = filtered.reduce((sum, s) => sum + s.totalPaid, 0);

  if (!user || user.role.name !== 'Homeowner') {
    return <div className="alert alert-error">This page is for homeowners only.</div>;
  }

  const handleSelectStatement = (statement: BillingStatement) => {
    setSelectedStatement(statement);
    setPaymentAmount(statement.outstandingBalance.toString());
    setPaymentMethod('Cash');
    setPaymentReference('');
    setPaymentDate(new Date().toISOString().slice(0, 16));
    setPaymentRemarks('');
    setPaymentError('');
    setPaymentNotice('');
    setShowPaymentForm(true);
  };

  const handleSavePayment = async () => {
    if (!selectedStatement) return;

    const amountNum = parseFloat(paymentAmount);
    if (!amountNum || amountNum <= 0) {
      setPaymentError('Please enter a valid payment amount');
      return;
    }

    const outstanding = selectedStatement.outstandingBalance;
    if (amountNum > outstanding) {
      setPaymentError(`Payment amount (₱${amountNum.toFixed(2)}) exceeds outstanding balance (₱${outstanding.toFixed(2)})`);
      return;
    }

    if ((paymentMethod === 'GCash' || paymentMethod === 'Maya' || paymentMethod === 'Bank Transfer') && !paymentReference.trim()) {
      setPaymentError(`Reference number is required for ${paymentMethod} payments`);
      return;
    }

    setRecording(true);
    setPaymentError('');
    setPaymentNotice('');

    try {
      const response = await api<{ referenceNumber: string; amount: number; status: string; method: string; createdAt: string }>(
        `/billing/statements/${selectedStatement.id}/pay`,
        {
          method: 'POST',
          body: {
            amount: amountNum,
            method: paymentMethod,
            reference: paymentReference.trim() || null,
          },
        },
      );

      setPaymentNotice(`Payment of ${money.format(amountNum)} recorded successfully`);
      setPaymentAmount('');
      setPaymentReference('');
      setPaymentRemarks('');
      setSelectedStatement(null);
      setShowPaymentForm(false);

      await Promise.all([
        api<{ items: BillingPayment[] }>('/billing/payments'),
        api<{ items: BillingStatement[] }>('/billing/statements'),
      ]).then(([paymentResp, statementResp]) => {
        const homeownerStatements = statementResp.items.filter(
          (s: any) => s.resident?.id === paymentResidentId
        );
        setPayments(paymentResp.items);
        setStatements(homeownerStatements);
      });
    } catch (err) {
      setPaymentError(err instanceof ApiError ? err.message : 'Unable to record payment');
    } finally {
      setRecording(false);
    }
  };

  const handleCancelPayment = () => {
    setSelectedStatement(null);
    setPaymentAmount('');
    setPaymentMethod('Cash');
    setPaymentReference('');
    setPaymentDate(new Date().toISOString().slice(0, 16));
    setPaymentRemarks('');
    setPaymentError('');
    setPaymentNotice('');
    setShowPaymentForm(false);
  };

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
          <label style={{ marginLeft: 16 }}>Billing Month</label>
          <select
            className="search-input"
            style={{ width: 150 }}
            value={filterPeriod}
            onChange={(event) => setFilterPeriod(event.target.value)}
          >
            <option value="">All Periods</option>
            {[...new Set(filtered.map((s) => s.period.id))].map((periodId) => {
              const period = statements.find((s) => s.period.id === periodId);
              return <option key={periodId} value={periodId}>{period?.period?.period ?? periodId}</option>;
            })}
          </select>
          <label style={{ marginLeft: 16 }}>Status</label>
          <select
            className="search-input"
            style={{ width: 140 }}
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
          >
            <option value="">All Status</option>
            <option value="UNPAID">Unpaid</option>
            <option value="PARTIALLY_PAID">Partially Paid</option>
            <option value="PAID">Paid</option>
            <option value="OVERDUE">Overdue</option>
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
                <th>Block / Lot</th>
                <th>Billing Month</th>
                <th>Amount Due</th>
                <th>Amount Paid</th>
                <th>Balance</th>
                <th>Due Date</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td className="cell-strong">{s.referenceNumber}</td>
                  <td>{s.property.code}</td>
                  <td>Block {s.property.block ?? '—'} / Lot {s.property.lot ?? '—'}</td>
                  <td>{s.period?.period}</td>
                  <td>{money.format(s.totalAmountDue)}</td>
                  <td>{money.format(s.totalPaid)}</td>
                  <td>{money.format(s.outstandingBalance)}</td>
                  <td>{new Date(s.dueDate).toLocaleDateString()}</td>
                  <td>
                    <Badge tone={toneFor(s.status)}>{formatLabel(s.status)}</Badge>
                  </td>
                  <td>
                    <div className="actions" style={{ display: 'flex', gap: 4 }}>
                      {s.outstandingBalance > 0 ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleSelectStatement(s)}
                        >
                          {s.status === 'PAID' ? 'View' : 'Pay'}
                        </button>
                      ) : (
                        <button type="button" className="btn btn-ghost btn-sm" disabled>
                          View
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={11} className="empty">No billing statements found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPaymentForm && selectedStatement && (
        <Modal title="Record Payment" onClose={handleCancelPayment}>
          <div className="alert alert-info">
            <strong>Homeowner:</strong> {selectedStatement.resident?.firstName} {selectedStatement.resident?.lastName ?? '—'} &nbsp;|&nbsp;
            <strong>Property:</strong> {selectedStatement.property.code} · Block {selectedStatement.property.block ?? '—'} / Lot {selectedStatement.property.lot ?? '—'} &nbsp;|&nbsp;
            <strong>Billing Month:</strong> {selectedStatement.period?.period} &nbsp;|&nbsp;
            <strong>Reference:</strong> {selectedStatement.referenceNumber}
          </div>
          <div className="form-grid" style={{ marginTop: 16 }}>
            <div className="field span-2">
              <label htmlFor="payment-amount">
                Amount Due <span className="req">*</span>
              </label>
              <input
                id="payment-amount"
                type="number"
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
                required
                readOnly
              />
              <div className="field-help">
                Previously Paid: {money.format(selectedStatement.totalPaid)} &nbsp;|&nbsp;
                Balance: {money.format(selectedStatement.outstandingBalance)}
              </div>
            </div>
            <div className="field">
              <label htmlFor="payment-method">
                Payment Method <span className="req">*</span>
              </label>
              <select
                id="payment-method"
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                required
              >
                {paymentMethods.map((pm) => (
                  <option key={pm.value} value={pm.value}>
                    {pm.label}
                  </option>
                ))}
              </select>
              <div className="field-help">
                GCash, Maya, and Bank Transfer require a reference number.
              </div>
            </div>
            <div className="field">
              <label htmlFor="payment-reference">
                Reference No.
              </label>
              <input
                id="payment-reference"
                type="text"
                value={paymentReference}
                onChange={(event) => setPaymentReference(event.target.value)}
                placeholder="Enter transaction reference number"
              />
              <div className="field-help">
                Required for GCash, Maya, and Bank Transfer payments.
              </div>
            </div>
            <div className="field">
              <label htmlFor="payment-date">
                Payment Date <span className="req">*</span>
              </label>
              <input
                id="payment-date"
                type="datetime-local"
                value={paymentDate}
                onChange={(event) => setPaymentDate(event.target.value)}
                required
              />
            </div>
            <div className="field span-2">
              <label htmlFor="payment-remarks">
                Remarks
              </label>
              <textarea
                id="payment-remarks"
                value={paymentRemarks}
                onChange={(event) => setPaymentRemarks(event.target.value)}
              />
            </div>
          </div>
          {paymentError ? <div className="alert alert-error">{paymentError}</div> : null}
          {paymentNotice ? <div className="alert alert-info">{paymentNotice}</div> : null}
          <div className="modal-footer" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="btn btn-ghost" onClick={handleCancelPayment}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleSavePayment}
              disabled={recording}
            >
              {recording ? 'Recording Payment…' : 'Record Payment'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default MyBillingPage;