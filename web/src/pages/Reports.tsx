import { useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';

const money = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' });

export function Reports() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api('/reports/financial')
      .then((response) => {
        if (active) setData(response);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load reports');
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

  const totals = data.totals;
  const maxMonthly = Math.max(
    1,
    ...data.monthly.map((month: any) => Math.max(month.collected, month.expenses)),
  );
  const maxCategory = Math.max(1, ...data.expenseByCategory.map((row: any) => row.amount));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Reports</h1>
          <p>Financial performance over the last six months.</p>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">Total billed</div>
          <div className="stat-value">{money.format(totals.totalBilled)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total collected</div>
          <div className="stat-value positive">{money.format(totals.totalCollected)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Outstanding</div>
          <div className="stat-value negative">{money.format(totals.totalOutstanding)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total expenses</div>
          <div className="stat-value">{money.format(totals.totalExpenses)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Net position</div>
          <div className={`stat-value ${totals.net >= 0 ? 'positive' : 'negative'}`}>
            {money.format(totals.net)}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Overdue invoices</div>
          <div className="stat-value">{totals.overdueCount}</div>
          <div className="stat-hint">{money.format(totals.overdueAmount)} past due</div>
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="card">
          <div className="card-pad">
            <h3 className="card-title">Collections vs expenses</h3>
            <p className="card-sub">Monthly totals for the last six months.</p>
            <div className="legend">
              <span>
                <span className="legend-dot" style={{ background: 'var(--primary)' }} />
                Collected
              </span>
              <span>
                <span className="legend-dot" style={{ background: '#f59e0b' }} />
                Expenses
              </span>
            </div>
            <div className="bar-chart">
              {data.monthly.map((month: any) => (
                <div className="bar-row" key={month.month}>
                  <span className="muted">{month.month}</span>
                  <div className="bar-track">
                    <div
                      className="bar"
                      style={{ width: `${(month.collected / maxMonthly) * 100}%` }}
                      title={`Collected: ${money.format(month.collected)}`}
                    />
                    <div
                      className="bar expense"
                      style={{ width: `${(month.expenses / maxMonthly) * 100}%` }}
                      title={`Expenses: ${money.format(month.expenses)}`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-pad">
            <h3 className="card-title">Expenses by category</h3>
            <p className="card-sub">Where the community is spending.</p>
            {data.expenseByCategory.length === 0 ? (
              <div className="empty">No expenses recorded yet.</div>
            ) : (
              <div>
                {data.expenseByCategory.map((row: any) => (
                  <div className="category-row" key={row.category}>
                    <span>{row.category}</span>
                    <strong>{money.format(row.amount)}</strong>
                  </div>
                ))}
                <div className="bar-chart" style={{ marginTop: 16 }}>
                  {data.expenseByCategory.map((row: any) => (
                    <div className="bar-row" key={row.category}>
                      <span className="muted">{row.category}</span>
                      <div className="bar-track">
                        <div
                          className="bar expense"
                          style={{ width: `${(row.amount / maxCategory) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
