import { useEffect, useState } from 'react';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';

interface BillingSettings {
  billingEnabled: string;
  monthlyDuesAmount: string;
  billingGenerationDay: string;
  paymentDueDay: string;
  gracePeriodDays: string;
  penaltyApplicationDay: string;
  defaultBillingStartDate: string;
  currency: string;
  timezone: string;
  fixedMonthlyAmount: string;
  lotAreaBasedComputation: string;
  ratePerSqMeter: string;
  automaticBalanceCarryover: string;
  advancePaymentSupport: string;
  partialPaymentSupport: string;
  automaticPenalty: string;
  penaltyType: string;
  fixedPenaltyAmount: string;
  percentagePenaltyRate: string;
  penaltyCalculationBasis: string;
  oneTimeOrRecurring: string;
  maximumPenaltyAmount: string;
  automaticBillingNotification: string;
  upcomingDueReminder: string;
  paymentDueReminder: string;
  gracePeriodReminder: string;
  overduePaymentReminder: string;
  penaltyNotification: string;
  paymentConfirmationNotification: string;
  automaticSOAGeneration: string;
  associationLogo: string;
  associationName: string;
  contactInformation: string;
  paymentInstructions: string;
  bankAccountDetails: string;
  soaFooterAndRemarks: string;
}

const BOOLEAN_OPTIONS = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];

const PENALTY_TYPE_OPTIONS = [
  { value: 'NONE', label: 'No Penalty' },
  { value: 'FIXED', label: 'Fixed Amount' },
  { value: 'PERCENTAGE', label: 'Percentage-Based' },
];

const PENALTY_BASIS_OPTIONS = [
  { value: 'OUTSTANDING', label: 'Outstanding Balance' },
  { value: 'CURRENT_DUES', label: 'Current Dues Only' },
];

export function BillingSettingsPage() {
  const { can } = useAuth();
  const canManage = can('billing.settings');

  const [settings, setSettings] = useState<BillingSettings>({
    billingEnabled: 'true',
    monthlyDuesAmount: '1000',
    billingGenerationDay: '1',
    paymentDueDay: '15',
    gracePeriodDays: '5',
    penaltyApplicationDay: '21',
    defaultBillingStartDate: '',
    currency: 'PHP',
    timezone: 'Asia/Manila',
    fixedMonthlyAmount: 'true',
    lotAreaBasedComputation: 'false',
    ratePerSqMeter: '0',
    automaticBalanceCarryover: 'true',
    advancePaymentSupport: 'true',
    partialPaymentSupport: 'true',
    automaticPenalty: 'false',
    penaltyType: 'NONE',
    fixedPenaltyAmount: '50',
    percentagePenaltyRate: '0',
    penaltyCalculationBasis: 'OUTSTANDING',
    oneTimeOrRecurring: 'ONE_TIME',
    maximumPenaltyAmount: '0',
    automaticBillingNotification: 'true',
    upcomingDueReminder: 'true',
    paymentDueReminder: 'true',
    gracePeriodReminder: 'true',
    overduePaymentReminder: 'true',
    penaltyNotification: 'true',
    paymentConfirmationNotification: 'true',
    automaticSOAGeneration: 'true',
    associationLogo: '',
    associationName: 'Amaia Series Nuvali Homeowners Association',
    contactInformation: '',
    paymentInstructions: '',
    bankAccountDetails: '',
    soaFooterAndRemarks: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!canManage) return;
    setLoading(true);
    api<{ settings: Record<string, string> }>('/api/billing/settings')
      .then((response) => setSettings(response.settings as unknown as BillingSettings))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load settings'))
      .finally(() => setLoading(false));
  }, [canManage]);

  if (!canManage) {
    return (
      <div className="alert alert-error">
        You need the <strong>billing.settings</strong> permission (Administrator) to manage billing settings.
      </div>
    );
  }

  const sections = [
    {
      title: 'General Billing Configuration',
      fields: [
        { key: 'billingEnabled', label: 'Enable Automatic Billing', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'monthlyDuesAmount', label: 'Monthly Association Dues Amount', type: 'number' as const },
        { key: 'billingGenerationDay', label: 'Billing Generation Day (1-31)', type: 'number' as const },
        { key: 'paymentDueDay', label: 'Payment Due Day (1-31)', type: 'number' as const },
        { key: 'gracePeriodDays', label: 'Grace Period Duration (days)', type: 'number' as const },
        { key: 'defaultBillingStartDate', label: 'Default Billing Start Date', type: 'date' as const },
        { key: 'currency', label: 'Currency', type: 'text' as const },
        { key: 'timezone', label: 'Timezone', type: 'text' as const },
      ],
    },
    {
      title: 'Billing Computation',
      fields: [
        { key: 'fixedMonthlyAmount', label: 'Fixed Monthly Amount', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'lotAreaBasedComputation', label: 'Lot Area-Based Computation', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'ratePerSqMeter', label: 'Rate per Square Meter', type: 'number' as const },
        { key: 'automaticBalanceCarryover', label: 'Automatic Outstanding Balance Carryover', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'advancePaymentSupport', label: 'Advance Payment Support', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'partialPaymentSupport', label: 'Partial Payment Support', type: 'select' as const, options: BOOLEAN_OPTIONS },
      ],
    },
    {
      title: 'Penalty Configuration',
      fields: [
        { key: 'automaticPenalty', label: 'Enable Automatic Penalty', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'penaltyType', label: 'Penalty Type', type: 'select' as const, options: PENALTY_TYPE_OPTIONS },
        { key: 'fixedPenaltyAmount', label: 'Fixed Penalty Amount', type: 'number' as const },
        { key: 'percentagePenaltyRate', label: 'Percentage Penalty Rate (%)', type: 'number' as const },
        { key: 'penaltyApplicationDay', label: 'Penalty Application Day (1-31)', type: 'number' as const },
        { key: 'penaltyCalculationBasis', label: 'Penalty Calculation Basis', type: 'select' as const, options: PENALTY_BASIS_OPTIONS },
        { key: 'oneTimeOrRecurring', label: 'One-Time or Recurring Penalty', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'maximumPenaltyAmount', label: 'Maximum Penalty Amount', type: 'number' as const },
      ],
    },
    {
      title: 'Notification Configuration',
      fields: [
        { key: 'automaticBillingNotification', label: 'Automatic Billing Notification', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'upcomingDueReminder', label: 'Upcoming Due Date Reminder', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'paymentDueReminder', label: 'Payment Due Date Reminder', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'gracePeriodReminder', label: 'Grace Period Reminder', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'overduePaymentReminder', label: 'Overdue Payment Reminder', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'penaltyNotification', label: 'Penalty Notification', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'paymentConfirmationNotification', label: 'Payment Confirmation Notification', type: 'select' as const, options: BOOLEAN_OPTIONS },
      ],
    },
    {
      title: 'Statement of Account Configuration',
      fields: [
        { key: 'automaticSOAGeneration', label: 'Automatic SOA Generation', type: 'select' as const, options: BOOLEAN_OPTIONS },
        { key: 'associationName', label: 'Association Name', type: 'text' as const },
        { key: 'contactInformation', label: 'Contact Information', type: 'textarea' as const },
        { key: 'paymentInstructions', label: 'Payment Instructions', type: 'textarea' as const },
        { key: 'bankAccountDetails', label: 'Bank Account Details', type: 'textarea' as const },
        { key: 'soaFooterAndRemarks', label: 'SOA Footer and Remarks', type: 'textarea' as const },
      ],
    },
  ];

  async function saveSettings() {
    setError('');
    setNotice('');
    try {
      await api('/api/billing/settings', {
        method: 'PUT',
        body: { settings },
      });
      setNotice('Billing settings saved successfully.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save settings');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Billing Settings</h1>
          <p>Configure billing rules, penalties, and notification preferences.</p>
        </div>
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card card-pad">
        <div className="alert alert-warning">
          <strong>Warning:</strong> Changes to billing settings will not modify previously generated bills.
          Administrator confirmation of actual billing rates and policies is required before enabling production billing.
        </div>
      </div>

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : (
        sections.map((section) => (
          <div className="card card-pad" key={section.title} style={{ marginTop: 16 }}>
            <h3 className="section-title">{section.title}</h3>
            <div className="form-grid">
              {section.fields.map((field) => (
                <div className="field span-2" key={field.key}>
                  <label htmlFor={`setting-${field.key}`}>
                    {field.label}
                  </label>
                  {field.type === 'select' ? (
                    <select
                      id={`setting-${field.key}`}
                      value={settings[field.key as keyof BillingSettings] ?? ''}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          [field.key]: event.target.value,
                        } as BillingSettings)}
                    >
                      {field.options!.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      id={`setting-${field.key}`}
                      value={settings[field.key as keyof BillingSettings] ?? ''}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          [field.key]: event.target.value,
                        } as BillingSettings)}
                    />
                  ) : (
                    <input
                      id={`setting-${field.key}`}
                      type={field.type}
                      value={settings[field.key as keyof BillingSettings] ?? ''}
                      onChange={(event) =>
                        setSettings({
                          ...settings,
                          [field.key]: event.target.value,
                        } as BillingSettings)}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        ))
      )}

      <div className="form-actions">
        <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>
          Reset
        </button>
        <button type="button" className="btn btn-primary" onClick={saveSettings}>
          Save Settings
        </button>
      </div>
    </div>
  );
}
