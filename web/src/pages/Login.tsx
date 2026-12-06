import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { useBranding } from '../branding';

function BrandMark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path
        d="M16 3 4.5 8.4v7.1c0 6.6 4.7 11.8 11.5 13.5 6.8-1.7 11.5-6.9 11.5-13.5V8.4L16 3Z"
        fill="currentColor"
        opacity="0.18"
      />
      <path
        d="M16 5.6 6.4 10v5.5c0 5.4 3.8 9.8 9.6 11.3 5.8-1.5 9.6-5.9 9.6-11.3V10L16 5.6Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="m11 17 5-4.4 5 4.4v5h-3.4v-3.1h-3.2V22H11v-5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M3 3l18 18M10.6 10.7a2 2 0 0 0 2.8 2.8M9.9 5.2A10.6 10.6 0 0 1 12 5c5 0 8.5 4 9.7 7-.4 1-1 2.1-1.9 3.1M6.3 6.3C4 8 2.6 10.2 2.3 12c1.2 3 4.7 7 9.7 7 1.4 0 2.6-.3 3.8-.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d="M2.3 12C3.5 9 7 5 12 5s8.5 4 9.7 7c-1.2 3-4.7 7-9.7 7S3.5 15 2.3 12Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" strokeWidth="1.7" />
    </svg>
  );
}

export function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@hoa.local');
  const [password, setPassword] = useState('Admin@12345');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { config } = useBranding();

  useEffect(() => {
    document.title = `${config.hoaName} · Sign in`;
  }, [config.hoaName]);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  const address = config.officeAddress || config.organizationAddress;

  return (
    <div className="login-page">
      <div className="login-shell">
        {/* Left column: hero image + brand + sign-in form */}
        <aside className="login-hero">
          <div
            className="login-hero-media"
            style={{ backgroundImage: `url("${config.loginHeroImage}")` }}
          >
            <div className="login-hero-overlay" />
            <div className="login-hero-brand">
              <span className="login-hero-logo">
                {config.logoImage ? (
                  <img
                    className="login-hero-logo-img"
                    src={config.logoImage}
                    alt={`${config.brandName} logo`}
                  />
                ) : (
                  <BrandMark />
                )}
              </span>
              <span className="login-hero-brand-text">
                <strong>{config.brandName}</strong>
                <small>{config.brandSubtitle}</small>
              </span>
            </div>
          </div>

          <div className="login-hero-body">
            <div>
              <h1>{config.hoaName}</h1>
            </div>

            {error ? (
              <div className="alert alert-error login-alert" role="alert">
                {error}
              </div>
            ) : null}

            <form className="login-form" onSubmit={submit}>
              <div className="field login-field">
                <label htmlFor="email">Email address</label>
                <div className="login-input">
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <rect
                      x="3"
                      y="5"
                      width="18"
                      height="14"
                      rx="2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    />
                    <path
                      d="m4 7 8 6 8-6"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    id="email"
                    type="email"
                    autoComplete="username"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="field login-field">
                <label htmlFor="password">Password</label>
                <div className="login-input">
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <rect
                      x="4.5"
                      y="10.5"
                      width="15"
                      height="9.5"
                      rx="2.2"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                    />
                    <path
                      d="M8 10.5V8a4 4 0 0 1 8 0v2.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                    />
                  </svg>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    className="login-reveal"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon hidden={showPassword} />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="login-submit"
                disabled={submitting}
              >
                {submitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <p className="login-register">
              Need an account? Contact your HOA administrator to have one created for you.
            </p>

            <div className="login-hero-contact">
              <div>
                <span className="login-label">Address</span>
                <p>{address}</p>
              </div>
              <div>
                <span className="login-label">Office contact</span>
                <p>{config.contactPhone}</p>
                <p>{config.contactEmail}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <p className="login-credit">
        Seeded demo login: <code>admin@hoa.local</code> / <code>Admin@12345</code>
      </p>
    </div>
  );
}
