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
  totalAmountDue: number;
  totalPaid: number;
  outstandingBalance: number;
  status: string;
}

interface BillingPayment {
  id: string;
  referenceNumber: string;
  statement: { referenceNumber: string; propertyId: string; period: { period: string }; totalAmountDue: number; outstandingBalance: number };
  payer: { firstName: string; lastName: string } | null;
  property: { code: string; block: string | null; lot: string | null } | null;
  amount: number;
  method: string;
  reference: string | null;
  status: string;
  verifiedBy: { firstName: string; lastName: string } | null;
  createdAt: string;
}

export function PaymentsPage() {
  const { can, user } = useAuth();
  const canManage = can('billing.manage');

  const [payments, setPayments] = useState<BillingPayment[]>([]);
  const [statements, setStatements] = useState<BillingStatement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterMethod, setFilterMethod] = useState('');

  // Record payment form state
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
    if (!can('billing.view')) return;
    setLoading(true);
    setError('');
    Promise.all([
      api<{ items: BillingPayment[] }>('/billing/payments'),
      api<{ items: BillingStatement[] }>('/billing/statements'),
    ])
      .then(([paymentResp, statementResp]) => {
        setPayments(paymentResp.items);
        setStatements(statementResp.items);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load payments'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = payments.filter((p) => {
    if (filterStatus && p.status !== filterStatus) return false;
    if (filterMethod && p.method !== filterMethod) return false;
    return true;
  });

  const totalCollected = filtered.reduce((sum, p) => sum + p.amount, 0);

  if (!can('billing.view')) {
    return <div className="alert alert-error">You need the <strong>billing.view</strong> permission to access payments.</div>;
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

    // Validate reference number for GCash, Maya, Bank Transfer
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

      // Refresh data
      await Promise.all([
        api<{ items: BillingPayment[] }>('/billing/payments'),
        api<{ items: BillingStatement[] }>('/billing/statements'),
      ]).then(([paymentResp, statementResp]) => {
        setPayments(paymentResp.items);
        setStatements(statementResp.items);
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
          <h1>Payments</h1>
          <p>Record collections against invoices. Balances update automatically.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {canManage && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowPaymentForm(true);
                setSelectedStatement(null);
                setPaymentAmount('');
                setPaymentMethod('Cash');
                setPaymentReference('');
                setPaymentDate(new Date().toISOString().slice(0, 16));
                setPaymentRemarks('');
                setPaymentError('');
                setPaymentNotice('');
              }}
            >
              Record Payment
            </button>
          )}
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
                <th>Payment Date</th>
                <th>Homeowner</th>
                <th>Property</th>
                <th>Block / Lot</th>
                <th>Billing Month</th>
                <th>Amount Due</th>
                <th>Amount Paid</th>
                <th>Method</th>
                <th>Reference No.</th>
                <th>Remaining Balance</th>
                <th>Status</th>
                <th>Recorded By</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id}>
                  <td className="cell-strong">{p.referenceNumber}</td>
                  <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                  <td>{p.payer ? `${p.payer.firstName} ${p.payer.lastName}` : '—'}</td>
                  <td>{p.property?.code ?? '—'}</td>
                  <td>{p.property?.block ?? '—'} / {p.property?.lot ?? '—'}</td>
                  <td>{p.statement?.period?.period ?? '—'}</td>
                  <td>{money.format(p.statement?.totalAmountDue ?? 0)}</td>
                  <td>{money.format(p.amount)}</td>
                  <td>{p.method}</td>
                  <td>{p.reference ?? '—'}</td>
                  <td>{money.format((p.statement?.outstandingBalance ?? 0) - p.amount)}</td>
                  <td>
                    <Badge tone={toneFor(p.status)}>{formatLabel(p.status)}</Badge>
                  </td>
                  <td>{p.verifiedBy ? `${p.verifiedBy.firstName} ${p.verifiedBy.lastName}` : '—'}</td>
                  <td>
                    <div className="actions" style={{ display: 'flex', gap: 4 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          // View payment details
                        }}
                      >
                        View
                      </button>
                      {canManage && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setSelectedStatement(p.statement as unknown as BillingStatement);
                            setPaymentAmount(p.amount.toString());
                            setPaymentMethod(p.method);
                            setPaymentReference(p.reference ?? '');
                            setPaymentDate(new Date(p.createdAt).toISOString().slice(0, 16));
                            setPaymentRemarks('');
                            setPaymentError('');
                            setPaymentNotice('');
                            setShowPaymentForm(true);
                          }}
                        >
                          Edit
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            if (window.confirm('Are you sure you want to void this payment? This will restore the invoice balance.')) {
                              setPaymentError('Void payment functionality not yet implemented');
                            }
                          }}
                        >
                          Void
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={13} className="empty">No payments found.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showPaymentForm && selectedStatement && (
        <div className="card card-pad" style={{ marginTop: 16 }}>
          <div className="page-header">
            <div>
              <h1>Record Payment</h1>
              <p>Record a payment for a billing statement</p>
            </div>
          </div>
          <div className="card card-pad">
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
            <div className="form-actions">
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
          </div>
        </div>
      )}
    </div>
  );
}

export default PaymentsPage;