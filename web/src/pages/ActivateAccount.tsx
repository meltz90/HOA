import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';

interface Invitation {
  firstName: string;
  lastName: string;
  email: string;
  property: { code: string; address: string } | null;
  expiresAt: string;
}

export function ActivateAccount() {
  const { token = '' } = useParams();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    api<Invitation>(`/auth/activation/${encodeURIComponent(token)}`)
      .then((response) => {
        if (active) setInvitation(response);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to verify this link');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      await api('/auth/activate', {
        method: 'POST',
        body: { token, password },
        token: null,
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to activate the account');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="activate-page">
      <div className="card card-pad activate-card">
        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
          </div>
        ) : done ? (
          <>
            <h1>Account activated</h1>
            <p className="muted">
              Your password has been set. You can now sign in with your email address.
            </p>
            <Link to="/login" className="btn btn-primary">
              Go to sign in
            </Link>
          </>
        ) : !invitation ? (
          <>
            <h1>Activation link problem</h1>
            <div className="alert alert-error">{error || 'This link is not valid.'}</div>
            <p className="muted">
              Contact your HOA administrator to request a new activation invitation.
            </p>
            <Link to="/login" className="btn btn-ghost">
              Back to sign in
            </Link>
          </>
        ) : (
          <>
            <h1>Activate your account</h1>
            <p className="muted">
              Welcome, {invitation.firstName} {invitation.lastName}. Set a password for{' '}
              <strong>{invitation.email}</strong>
              {invitation.property ? ` (${invitation.property.code})` : ''}.
            </p>

            {error ? <div className="alert alert-error">{error}</div> : null}

            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="activate-password">New password</label>
                <input
                  id="activate-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={8}
                  required
                />
                <div className="field-help">At least 8 characters.</div>
              </div>
              <div className="field">
                <label htmlFor="activate-confirm">Confirm password</label>
                <input
                  id="activate-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  minLength={8}
                  required
                />
              </div>
              <div className="form-actions">
                <Link to="/login" className="btn btn-ghost">
                  Cancel
                </Link>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Activating…' : 'Activate account'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
