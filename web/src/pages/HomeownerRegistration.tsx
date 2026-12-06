import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { FormField } from '../components/FormField';
import type { FieldDef } from '../types';

const homeownerFields: FieldDef[] = [
  { name: 'firstName', label: 'First name', required: true },
  { name: 'middleName', label: 'Middle name' },
  { name: 'lastName', label: 'Last name', required: true },
  {
    name: 'email',
    label: 'Email address',
    type: 'email',
    required: true,
    help: 'Used as the login username and for the activation email.',
  },
  { name: 'contactNumber', label: 'Contact number' },
  {
    name: 'status',
    label: 'Homeowner status',
    type: 'select',
    defaultValue: 'ACTIVE',
    options: [
      { value: 'ACTIVE', label: 'Active' },
      { value: 'INACTIVE', label: 'Inactive' },
    ],
  },
];

const propertyFields: FieldDef[] = [
  { name: 'blockNumber', label: 'Block number', required: true },
  { name: 'lotNumber', label: 'Lot number', required: true },
  {
    name: 'propertyAddress',
    label: 'Property address',
    required: true,
    span2: true,
  },
  {
    name: 'propertyType',
    label: 'Property type',
    type: 'select',
    defaultValue: 'HOUSE',
    options: ['HOUSE', 'TOWNHOUSE', 'CONDO', 'APARTMENT', 'COMMERCIAL'].map((value) => ({
      value,
      label: value.charAt(0) + value.slice(1).toLowerCase(),
    })),
  },
];

interface ExistingHomeowner {
  residentId: string | null;
  homeownerCode: string | null;
  name: string;
  email: string | null;
  accountStatus: string;
  property: { id: string; code: string; block: string | null; lot: string | null; address: string } | null;
}

interface Conflict {
  code: string;
  message: string;
  existing: ExistingHomeowner | null;
}

interface RegistrationResult {
  message: string;
  homeowner: {
    id: string;
    homeownerCode: string | null;
    firstName: string;
    middleName: string | null;
    lastName: string;
    email: string | null;
    contactNumber: string | null;
    status: string;
  };
  account: { id: string; email: string; status: string; role: string };
  property: { id: string; code: string; block: string | null; lot: string | null; address: string };
  activation: {
    url: string;
    expiresAt: string;
    emailSent: boolean;
    emailError: string | null;
  };
  linkedExisting: boolean;
}

export function HomeownerRegistration() {
  const { can } = useAuth();
  const canManage = can('residents.manage');

  const [form, setForm] = useState<Record<string, any>>({
    status: 'ACTIVE',
    propertyType: 'HOUSE',
    sendInvite: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [result, setResult] = useState<RegistrationResult | null>(null);
  const [copied, setCopied] = useState(false);

  function setField(name: string, value: unknown) {
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function submit(
    event?: FormEvent,
    options: { linkResidentId?: string } = {},
  ) {
    event?.preventDefault();
    setSaving(true);
    setError('');
    try {
      const response = await api<RegistrationResult>('/homeowners/register', {
        method: 'POST',
        body: { ...form, linkResidentId: options.linkResidentId },
      });
      setResult(response);
      setConflict(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict({
          code: err.data?.code ?? 'DUPLICATE',
          message: err.message,
          existing: err.data?.existing ?? null,
        });
      } else {
        setError(err instanceof ApiError ? err.message : 'Unable to register homeowner');
      }
    } finally {
      setSaving(false);
    }
  }

  async function copyLink() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.activation.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function reset() {
    setForm({ status: 'ACTIVE', propertyType: 'HOUSE', sendInvite: true });
    setConflict(null);
    setResult(null);
    setError('');
    setCopied(false);
  }

  if (!canManage) {
    return (
      <div className="alert alert-error">
        You need the <strong>residents.manage</strong> permission to register homeowners.
      </div>
    );
  }

  if (result) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1>Homeowner registered</h1>
            <p>The homeowner profile and login account were created together.</p>
          </div>
          <Link to="/residents" className="btn btn-ghost">
            Back to homeowners
          </Link>
        </div>

        <div className="card card-pad registration-success">
          <div className="alert alert-info" role="status">
            {result.message} The account is <strong>pending activation</strong> until the
            homeowner sets a password.
          </div>

          <div className="detail-grid">
            <div>
              <span className="stat-label">Homeowner ID</span>
              <strong>{result.homeowner.homeownerCode}</strong>
            </div>
            <div>
              <span className="stat-label">Name</span>
              <strong>
                {[result.homeowner.firstName, result.homeowner.middleName, result.homeowner.lastName]
                  .filter(Boolean)
                  .join(' ')}
              </strong>
            </div>
            <div>
              <span className="stat-label">Property</span>
              <strong>
                {result.property.code} · Block {result.property.block ?? '—'} / Lot{' '}
                {result.property.lot ?? '—'}
              </strong>
              <div className="muted">{result.property.address}</div>
            </div>
            <div>
              <span className="stat-label">Login email</span>
              <strong>{result.account.email}</strong>
              <div className="muted">Role: {result.account.role}</div>
            </div>
          </div>

          <h3 className="section-title">Activation link</h3>
          <p className="muted" style={{ marginTop: 0 }}>
            Share this secure link with the homeowner so they can set their password. It
            expires on {new Date(result.activation.expiresAt).toLocaleString()}.
          </p>
          <div className="activation-link-row">
            <input readOnly value={result.activation.url} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-ghost" onClick={() => void copyLink()}>
              {copied ? 'Copied!' : 'Copy link'}
            </button>
          </div>

          {result.activation.emailSent ? (
            <div className="alert alert-info" style={{ marginTop: 14 }}>
              An activation email was sent to {result.account.email}.
            </div>
          ) : (
            <div className="alert alert-error" style={{ marginTop: 14 }}>
              The activation email was not sent
              {result.activation.emailError ? `: ${result.activation.emailError}` : '.'} Deliver
              the link manually.
            </div>
          )}

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={reset}>
              Register another homeowner
            </button>
            <Link to="/residents" className="btn btn-primary">
              Done
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Register Homeowner</h1>
          <p>
            Create the homeowner profile and its login account in one step. The homeowner
            activates the account by email.
          </p>
        </div>
        <Link to="/residents" className="btn btn-ghost">
          Back to homeowners
        </Link>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {conflict ? (
        <div className="card card-pad conflict-panel">
          <h3 className="card-title">Registration blocked</h3>
          <p>{conflict.message}</p>
          {conflict.existing ? (
            <div className="detail-grid">
              <div>
                <span className="stat-label">Existing homeowner</span>
                <strong>{conflict.existing.name}</strong>
                <div className="muted">{conflict.existing.homeownerCode ?? 'No homeowner ID'}</div>
              </div>
              <div>
                <span className="stat-label">Email</span>
                <strong>{conflict.existing.email ?? '—'}</strong>
                <div className="muted">
                  Account: {conflict.existing.accountStatus.replace(/_/g, ' ')}
                </div>
              </div>
              <div>
                <span className="stat-label">Property</span>
                <strong>
                  {conflict.existing.property
                    ? `${conflict.existing.property.code} · Block ${
                        conflict.existing.property.block ?? '—'
                      } / Lot ${conflict.existing.property.lot ?? '—'}`
                    : '—'}
                </strong>
                <div className="muted">{conflict.existing.property?.address ?? ''}</div>
              </div>
            </div>
          ) : null}

          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setConflict(null)}>
              Cancel
            </button>
            {conflict.existing?.residentId && conflict.code !== 'ACCOUNT_EXISTS' ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={saving}
                onClick={() =>
                  void submit(undefined, {
                    linkResidentId: conflict.existing!.residentId!,
                  })
                }
              >
                {saving ? 'Linking…' : 'Link to existing homeowner'}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      <form onSubmit={(event) => void submit(event)}>
        <div className="card card-pad">
          <h3 className="section-title" style={{ marginTop: 0 }}>
            Homeowner information
          </h3>
          <div className="form-grid">
            {homeownerFields.map((field) => (
              <FormField
                key={field.name}
                field={field}
                value={form[field.name]}
                options={field.options ?? []}
                onChange={setField}
              />
            ))}
          </div>
        </div>

        <div className="card card-pad" style={{ marginTop: 16 }}>
          <h3 className="section-title" style={{ marginTop: 0 }}>
            Property details
          </h3>
          <div className="form-grid">
            {propertyFields.map((field) => (
              <FormField
                key={field.name}
                field={field}
                value={form[field.name]}
                options={field.options ?? []}
                onChange={setField}
              />
            ))}
          </div>
        </div>

        <div className="card card-pad" style={{ marginTop: 16 }}>
          <h3 className="section-title" style={{ marginTop: 0 }}>
            Login account
          </h3>
          <p className="muted" style={{ marginTop: 0 }}>
            The account uses the homeowner's email address as its username and is assigned the{' '}
            <strong>Homeowner</strong> role. The homeowner sets their own password through the
            activation link.
          </p>
          <label className="checkbox-item" style={{ fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={form.sendInvite !== false}
              onChange={(event) => setField('sendInvite', event.target.checked)}
            />
            Send the activation email now (requires SMTP to be configured)
          </label>

          <div className="form-actions">
            <Link to="/residents" className="btn btn-ghost">
              Cancel
            </Link>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Registering…' : 'Register homeowner'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
