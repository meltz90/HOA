import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { signInWithGooglePopup } from '../firebase';
import { apiRequest } from '../lib/api';
import type { AuthSession, AuthStatusInfo, TenantConfig } from '../types/hoa';
import { HoaBrandLogo } from './HoaBrandLogo';

interface LoginPageProps {
  authStatus: AuthStatusInfo;
  tenant: TenantConfig;
  initialMode?: 'homeowner' | 'admin' | 'activate';
  onAuthenticated: (session: AuthSession) => Promise<void> | void;
  onReportError?: (err: unknown, title?: string) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  authStatus,
  tenant,
  initialMode = 'homeowner',
  onAuthenticated,
  onReportError,
}) => {
  const [portalType, setPortalType] = useState<'homeowner' | 'admin'>(
    initialMode === 'admin' ? 'admin' : 'homeowner'
  );
  const [residentMode, setResidentMode] = useState<'signin' | 'activate'>(
    initialMode === 'activate' ? 'activate' : 'signin'
  );

  // Admin / Staff Users login state
  const [adminName, setAdminName] = useState('HOA Super Administrator');
  const [adminEmail, setAdminEmail] = useState(
    tenant.contactEmail || 'admin@acaciaheights-hoa.ph'
  );
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Homeowner sign-in state
  const [identifier, setIdentifier] = useState('Lot 18, Block 3');
  const [residentPassword, setResidentPassword] = useState('');
  const [showResidentPassword, setShowResidentPassword] = useState(false);

  // Homeowner account activation state
  const [regName, setRegName] = useState('Juan Dela Cruz');
  const [regLot, setRegLot] = useState('Lot 18');
  const [regBlock, setRegBlock] = useState('Block 3');
  const [regEmail, setRegEmail] = useState('juan.delacruz@acaciaheights.ph');
  const [regPhone, setRegPhone] = useState('0917-512-3489');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryColor = tenant.primaryColor || '#0F766E';
  const sidebarColor = tenant.sidebarColor || '#0B253A';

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
      await onAuthenticated(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
        onReportError?.(err, 'Google Sign-In Error');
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
        await onAuthenticated(res);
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
      await onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in to Users & Admin portal.');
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
      await onAuthenticated(res);
    } catch (err) {
      const eObj = err as Error & { payload?: { needsActivation?: boolean } };
      setError(eObj.message);
      if (eObj.payload?.needsActivation) {
        setResidentMode('activate');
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
      await onAuthenticated(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate homeowner account.');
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
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Left Branded Community Panel */}
        <div
          className="lg:col-span-5 relative text-white flex flex-col justify-between p-6 sm:p-8 min-h-[240px] lg:min-h-[620px]"
          style={{ backgroundColor: sidebarColor }}
        >
          <img
            src="/src/assets/images/subdivision_gate_hero_1796286665164.jpg"
            alt={tenant.subdivisionName}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-30"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(160deg, ${sidebarColor}EB 0%, ${primaryColor}CC 100%)`,
            }}
          />

          <div className="relative z-10 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-white p-1.5 shadow-sm flex items-center justify-center shrink-0">
                <HoaBrandLogo className="w-full h-full" tenant={tenant} />
              </div>
              <div>
                <p className="text-xl font-extrabold tracking-tight text-white">
                  {tenant.brandName}
                </p>
                <p className="text-xs text-teal-100 font-medium">{tenant.brandSubtitle}</p>
              </div>
            </div>

            <div className="pt-2">
              <p className="text-xs uppercase tracking-wider font-semibold text-teal-200">
                {tenant.subdivisionName}
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-1 leading-tight">
                {tenant.hoaName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-2 leading-relaxed">
                Unified portal for homeowners, village administrators, billing collections, and
                community service tracking.
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-6 space-y-3 hidden sm:block">
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 flex items-start gap-3">
              <Users className="w-5 h-5 text-teal-200 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-white">Homeowners Portal</p>
                <p className="text-[11px] text-slate-200 mt-0.5">
                  View unit balances, pay dues via GCash, Maya, or QR PH, download SOA PDFs, and
                  file maintenance tickets.
                </p>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/10 backdrop-blur-sm border border-white/15 flex items-start gap-3">
              <Building2 className="w-5 h-5 text-teal-200 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-white">HOA Staff &amp; Admin Users</p>
                <p className="text-[11px] text-slate-200 mt-0.5">
                  Manage homeowner ledgers, official receipts, community announcements, and
                  role-based operations.
                </p>
              </div>
            </div>
            <p className="text-[11px] text-slate-300 pt-1">
              {tenant.officeAddress} · {tenant.contactPhone}
            </p>
          </div>
        </div>

        {/* Right Sign-In & Activation Form Panel */}
        <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
          <div className="max-w-md w-full mx-auto space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">Sign In to Your Portal</h2>
              <p className="text-xs text-slate-500 mt-1">
                Choose Homeowner or HOA User (Admin / Staff) access below.
              </p>
            </div>

            {/* 2-Role Account Type Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setPortalType('homeowner');
                  setError(null);
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  portalType === 'homeowner'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-4 h-4" />
                Homeowner
              </button>
              <button
                type="button"
                onClick={() => {
                  setPortalType('admin');
                  setError(null);
                }}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  portalType === 'admin'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Users / Admin
              </button>
            </div>

            {error && (
              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {error}
              </div>
            )}

            {/* HOMEOWNER PORTAL LOGIN + UNIT ACTIVATION */}
            {portalType === 'homeowner' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setResidentMode('signin');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      residentMode === 'signin'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    Resident Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResidentMode('activate');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      residentMode === 'activate'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Activate Unit Account
                  </button>
                </div>

                {residentMode === 'signin' ? (
                  <form onSubmit={handleHomeownerLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Unit (Lot &amp; Block) or Registered Email
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="Lot 18, Block 3 or email"
                          className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Resident Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showResidentPassword ? 'text' : 'password'}
                          required
                          value={residentPassword}
                          onChange={(e) => setResidentPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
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
                      style={{ backgroundColor: primaryColor }}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? 'Signing In...' : 'Sign In to Homeowner Dashboard'}
                    </button>

                    <p className="text-xs text-center text-slate-500">
                      First time using the homeowner portal?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setResidentMode('activate');
                          setError(null);
                        }}
                        className="font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        Activate your unit account
                      </button>
                    </p>
                  </form>
                ) : (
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
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Block
                        </label>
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
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Juan Dela Cruz"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Mobile
                        </label>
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
                        Create Portal Password
                      </label>
                      <div className="relative">
                        <input
                          type={showRegPassword ? 'text' : 'password'}
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full px-3 pr-10 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-600"
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPassword(!showRegPassword)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                          aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        >
                          {showRegPassword ? (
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
                      style={{ backgroundColor: primaryColor }}
                      className="w-full min-h-[44px] py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
                    >
                      {loading ? 'Activating...' : 'Activate & Enter Homeowner Portal'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* HOA USERS (ADMIN & STAFF) LOGIN */}
            {portalType === 'admin' && (
              <form onSubmit={handleAdminSubmit} className="space-y-4">
                {!authStatus.adminClaimed ? (
                  <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 space-y-1">
                    <p className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-700" />
                      First-Time Super Admin Setup
                    </p>
                    <p className="text-teal-800">
                      Set your Super Administrator email and password below to activate HOA staff
                      and dashboard management.
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    Sign in using your active HOA User / Staff email and password assigned by your
                    administrator.
                  </p>
                )}

                {!authStatus.adminClaimed && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    User / Admin Email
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                  style={{ backgroundColor: sidebarColor }}
                  className="w-full min-h-[44px] py-2.5 px-4 rounded-xl hover:opacity-95 text-white text-sm font-semibold transition-opacity disabled:opacity-60 cursor-pointer"
                >
                  {loading
                    ? 'Verifying...'
                    : authStatus.adminClaimed
                      ? 'Sign In to User / Admin Dashboard'
                      : 'Create Super Admin & Sign In'}
                </button>
              </form>
            )}

            <div className="relative flex items-center justify-center pt-1">
              <div className="border-t border-slate-200 w-full" />
              <span className="px-3 bg-white text-[11px] font-medium text-slate-400 whitespace-nowrap">
                or single sign-on
              </span>
              <div className="border-t border-slate-200 w-full" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer"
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
                {googleLoading
                  ? 'Connecting to Cloud Firestore...'
                  : 'Continue with Google (Cloud Firestore)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
