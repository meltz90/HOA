import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, ShieldCheck, UserPlus, Users, X } from 'lucide-react';
import { signInWithGooglePopup } from '../firebase';
import { apiRequest } from '../lib/api';
import type { AuthSession, AuthStatusInfo, TenantConfig } from '../types/hoa';
import { HoaBrandLogo } from './HoaBrandLogo';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  authStatus: AuthStatusInfo;
  tenant: TenantConfig;
  initialTab?: 'admin' | 'homeowner' | 'activate';
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  authStatus,
  tenant,
  initialTab = 'admin',
  onAuthenticated,
}) => {
  const [tab, setTab] = useState<'admin' | 'homeowner' | 'activate'>(initialTab);
  const [adminName, setAdminName] = useState('HOA Super Administrator');
  const [adminEmail, setAdminEmail] = useState(tenant.contactEmail || 'admin@acaciaheights-hoa.ph');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [identifier, setIdentifier] = useState('Lot 18, Block 3');
  const [residentPassword, setResidentPassword] = useState('');
  const [showResidentPassword, setShowResidentPassword] = useState(false);

  const [regName, setRegName] = useState('Juan Dela Cruz');
  const [regLot, setRegLot] = useState('Lot 18');
  const [regBlock, setRegBlock] = useState('Block 3');
  const [regEmail, setRegEmail] = useState('juan.delacruz@acaciaheights.ph');
  const [regPhone, setRegPhone] = useState('0917-512-3489');
  const [regPassword, setRegPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      const cred = await signInWithGooglePopup();
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<AuthSession>('/api/auth/firebase-session', {
        method: 'POST',
        body: { idToken },
      });
      onAuthenticated(res);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedPass = adminPassword.trim();
    if (!authStatus.adminClaimed) {
      if (trimmedPass.length < 6) {
        setError('Please enter an administrator password of at least 6 characters.');
        return;
      }
      setLoading(true);
      try {
        const res = await apiRequest<AuthSession>('/api/auth/setup-admin', {
          method: 'POST',
          body: {
            name: adminName.trim(),
            email: adminEmail.trim(),
            passcode: trimmedPass,
          },
        });
        onAuthenticated(res);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to create administrator account.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: {
          role: 'admin',
          email: adminEmail.trim(),
          password: trimmedPass,
        },
      });
      onAuthenticated(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in as administrator.');
    } finally {
      setLoading(false);
    }
  };

  const handleHomeownerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: { role: 'homeowner', identifier, password: residentPassword },
      });
      onAuthenticated(res);
      onClose();
    } catch (err) {
      const eObj = err as Error & { payload?: { needsActivation?: boolean } };
      setError(eObj.message);
      if (eObj.payload?.needsActivation) {
        setTab('activate');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleHomeownerRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regPassword.length < 6) {
      setError('Please choose a password with at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<AuthSession>('/api/auth/register-homeowner', {
        method: 'POST',
        body: {
          name: regName,
          lot: regLot,
          block: regBlock,
          email: regEmail,
          phone: regPhone,
          password: regPassword,
        },
      });
      onAuthenticated(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate resident account.');
    } finally {
      setLoading(false);
    }
  };

  const fillUnitPreset = (preset: {
    name: string;
    lot: string;
    block: string;
    email: string;
    phone: string;
  }) => {
    setRegName(preset.name);
    setRegLot(preset.lot);
    setRegBlock(preset.block);
    setRegEmail(preset.email);
    setRegPhone(preset.phone);
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="portal-auth-title"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div
          className="flex items-center justify-between px-6 py-4 text-white"
          style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <HoaBrandLogo className="w-8 h-8 shrink-0" tenant={tenant} />
            <div className="min-w-0">
              <h2 id="portal-auth-title" className="text-base font-semibold truncate">
                Portal Access
              </h2>
              <p className="text-xs text-slate-300 truncate">{tenant.hoaName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close portal access dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading || loading}
            className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer mb-4"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            <span>
              {googleLoading ? 'Connecting to Cloud Firestore...' : 'Continue with Google (Cloud Firestore)'}
            </span>
          </button>

          <div className="relative flex items-center justify-center mb-4">
            <div className="border-t border-slate-200 w-full" />
            <span className="px-3 bg-white text-[11px] font-medium text-slate-400 whitespace-nowrap">
              or sign in with HOA credentials
            </span>
            <div className="border-t border-slate-200 w-full" />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'admin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('homeowner');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'homeowner'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Resident
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('activate');
                setError(null);
              }}
              className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer ${
                tab === 'activate'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Activate
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {tab === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-4">
              {!authStatus.adminClaimed ? (
                <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 space-y-1">
                  <p className="font-semibold">First-Time Super Admin Setup</p>
                  <p className="text-teal-800">
                    No admin password is set yet. Choose your Super Administrator email and
                    password below to activate your account immediately.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Sign in with any active Admin User email and password (or leave email blank for
                  primary Super Admin).
                </p>
              )}

              {!authStatus.adminClaimed && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Administrator Name
                  </label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@acaciaheights-hoa.ph"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {authStatus.adminClaimed ? 'Password / Passcode' : 'Create Admin Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword(!showAdminPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                  >
                    {showAdminPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                className="w-full py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
              >
                {loading
                  ? 'Verifying...'
                  : authStatus.adminClaimed
                    ? 'Sign In to Admin Portal'
                    : 'Create Super Admin & Sign In'}
              </button>
            </form>
          )}

          {tab === 'homeowner' && (
            <form onSubmit={handleHomeownerLogin} className="space-y-4">
              <p className="text-xs text-slate-600">
                Sign in using your registered email or Lot &amp; Block unit to pay dues via GCash,
                Maya, or QR PH and track service requests.
              </p>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email or Unit (e.g. Lot 18, Block 3)
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Lot 18, Block 3 or email"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Resident Password
                </label>
                <div className="relative">
                  <input
                    type={showResidentPassword ? 'text' : 'password'}
                    required
                    value={residentPassword}
                    onChange={(e) => setResidentPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResidentPassword(!showResidentPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showResidentPassword ? 'Hide password' : 'Show password'}
                  >
                    {showResidentPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
                className="w-full py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Signing In...' : 'Sign In to Homeowner Portal'}
              </button>

              <p className="text-xs text-center text-slate-500">
                First time accessing your digital SOA?{' '}
                <button
                  type="button"
                  onClick={() => setTab('activate')}
                  className="text-teal-700 font-semibold hover:underline cursor-pointer"
                >
                  Activate your unit account
                </button>
              </p>
            </form>
          )}

          {tab === 'activate' && (
            <form onSubmit={handleHomeownerRegister} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 pb-1">
                <span className="text-xs text-slate-500">Quick-fill unit:</span>
                <button
                  type="button"
                  onClick={() =>
                    fillUnitPreset({
                      name: 'Juan Dela Cruz',
                      lot: 'Lot 18',
                      block: 'Block 3',
                      email: 'juan.delacruz@acaciaheights.ph',
                      phone: '0917-512-3489',
                    })
                  }
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Lot 18, Blk 3 (Dela Cruz)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fillUnitPreset({
                      name: 'Elena Villanueva',
                      lot: 'Lot 4',
                      block: 'Block 2',
                      email: 'elena.v@acaciaheights.ph',
                      phone: '0919-630-8824',
                    })
                  }
                  className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
                >
                  Lot 4, Blk 2 (With Balance)
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Lot</label>
                  <input
                    type="text"
                    required
                    value={regLot}
                    onChange={(e) => setRegLot(e.target.value)}
                    placeholder="Lot 18"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Block</label>
                  <input
                    type="text"
                    required
                    value={regBlock}
                    onChange={(e) => setRegBlock(e.target.value)}
                    placeholder="Block 3"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Set Portal Password
                </label>
                <input
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
                className="w-full py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Activating...' : 'Activate & Enter Resident Portal'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
