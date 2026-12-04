import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Mail, Send, Server } from 'lucide-react';
import { apiRequest, formatShortDate } from '../lib/api';
import type { AuthSession, SmtpSettingsPublic, TenantConfig } from '../types/hoa';

interface SmtpSettingsPanelProps {
  session: AuthSession | null;
  tenant: TenantConfig;
  initialSmtp?: SmtpSettingsPublic;
  onRequireAdminAuth: () => void;
  onRefreshData: () => Promise<void>;
  onBanner: (msg: string) => void;
  onError: (msg: string) => void;
}

export const SmtpSettingsPanel: React.FC<SmtpSettingsPanelProps> = ({
  session,
  tenant,
  initialSmtp,
  onRequireAdminAuth,
  onRefreshData,
  onBanner,
  onError,
}) => {
  const [enabled, setEnabled] = useState(initialSmtp?.enabled ?? false);
  const [host, setHost] = useState(initialSmtp?.host ?? '');
  const [port, setPort] = useState<number>(initialSmtp?.port ?? 587);
  const [secure, setSecure] = useState(initialSmtp?.secure ?? false);
  const [username, setUsername] = useState(initialSmtp?.username ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [hasPassword, setHasPassword] = useState(initialSmtp?.hasPassword ?? false);
  const [fromName, setFromName] = useState(initialSmtp?.fromName ?? tenant.hoaName);
  const [fromEmail, setFromEmail] = useState(initialSmtp?.fromEmail ?? tenant.contactEmail);
  const [autoNotifyPayments, setAutoNotifyPayments] = useState(
    initialSmtp?.autoNotifyPayments ?? true
  );
  const [autoNotifyAnnouncements, setAutoNotifyAnnouncements] = useState(
    initialSmtp?.autoNotifyAnnouncements ?? true
  );
  const [autoNotifyTickets, setAutoNotifyTickets] = useState(
    initialSmtp?.autoNotifyTickets ?? true
  );
  const [lastTestedAt, setLastTestedAt] = useState(initialSmtp?.lastTestedAt);
  const [lastTestStatus, setLastTestStatus] = useState(initialSmtp?.lastTestStatus);

  const [testEmail, setTestEmail] = useState(session?.email || tenant.contactEmail || '');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (!initialSmtp) return;
    setEnabled(initialSmtp.enabled);
    setHost(initialSmtp.host);
    setPort(initialSmtp.port);
    setSecure(initialSmtp.secure);
    setUsername(initialSmtp.username);
    setHasPassword(initialSmtp.hasPassword);
    setFromName(initialSmtp.fromName);
    setFromEmail(initialSmtp.fromEmail);
    setAutoNotifyPayments(initialSmtp.autoNotifyPayments);
    setAutoNotifyAnnouncements(initialSmtp.autoNotifyAnnouncements);
    setAutoNotifyTickets(initialSmtp.autoNotifyTickets);
    setLastTestedAt(initialSmtp.lastTestedAt);
    setLastTestStatus(initialSmtp.lastTestStatus);
  }, [initialSmtp]);

  if (session?.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-slate-900">Administrator Sign-In Required</p>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Sign in as an authorized HOA Administrator to configure SMTP mail server settings and
          automatic email notifications for homeowners.
        </p>
        <button
          type="button"
          onClick={onRequireAdminAuth}
          style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
          className="px-4 py-2 rounded-xl text-white text-xs font-semibold cursor-pointer"
        >
          Sign In as Administrator
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ smtp: SmtpSettingsPublic }>('/api/smtp', {
        method: 'PATCH',
        token: session.token,
        body: {
          enabled,
          host,
          port: Number(port) || 587,
          secure,
          username,
          ...(password.trim() ? { password: password.trim() } : {}),
          fromName,
          fromEmail,
          autoNotifyPayments,
          autoNotifyAnnouncements,
          autoNotifyTickets,
        },
      });
      setPassword('');
      setHasPassword(res.smtp.hasPassword);
      setLastTestedAt(res.smtp.lastTestedAt);
      setLastTestStatus(res.smtp.lastTestStatus);
      onBanner('SMTP mail settings and homeowner email notification rules saved.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to save SMTP settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSavedPassword = async () => {
    setSaving(true);
    try {
      const res = await apiRequest<{ smtp: SmtpSettingsPublic }>('/api/smtp', {
        method: 'PATCH',
        token: session.token,
        body: { clearPassword: true },
      });
      setHasPassword(res.smtp.hasPassword);
      setPassword('');
      onBanner('Stored SMTP password cleared.');
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to clear password.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        message: string;
        smtp: SmtpSettingsPublic;
      }>('/api/smtp/test', {
        method: 'POST',
        token: session.token,
        body: { testEmail },
      });
      setLastTestedAt(res.smtp.lastTestedAt);
      setLastTestStatus(res.smtp.lastTestStatus);
      onBanner(res.message);
      await onRefreshData();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'SMTP verification test failed.');
    } finally {
      setTesting(false);
    }
  };

  const applyPreset = (preset: 'gmail' | 'outlook' | 'custom') => {
    if (preset === 'gmail') {
      setHost('smtp.gmail.com');
      setPort(587);
      setSecure(false);
    } else if (preset === 'outlook') {
      setHost('smtp.office365.com');
      setPort(587);
      setSecure(false);
    } else {
      setHost('');
      setPort(465);
      setSecure(true);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                SMTP Mail Server &amp; Homeowner Email Notifications
              </h2>
              <p className="text-xs text-slate-500">
                Forward Official Receipts, service ticket updates, and announcements directly to
                homeowners&apos; registered email addresses.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            Enable Email Forwarding
          </label>
        </div>

        {/* Provider Quick Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            1. Outgoing Mail Server (SMTP)
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('gmail')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-400 text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              Gmail SMTP (587)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('outlook')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-400 text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              Microsoft 365 (587)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('custom')}
              className="px-2.5 py-1 rounded-lg border border-slate-200 hover:border-slate-400 text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              Custom SSL (465)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">SMTP Host</label>
            <input
              type="text"
              placeholder="e.g. smtp.gmail.com"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Port</label>
            <input
              type="number"
              min={1}
              max={65535}
              value={port}
              onChange={(e) => setPort(Number(e.target.value) || 587)}
              className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-xl"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 mb-1">Encryption</label>
            <select
              value={secure ? 'ssl' : 'starttls'}
              onChange={(e) => setSecure(e.target.value === 'ssl')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
            >
              <option value="starttls">STARTTLS (587)</option>
              <option value="ssl">SSL / TLS (465)</option>
            </select>
          </div>

          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">SMTP Username</label>
            <input
              type="text"
              placeholder="e.g. billing@acaciaheights-hoa.ph"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>

          <div className="sm:col-span-6">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                SMTP Password / App Password
              </label>
              {hasPassword && (
                <button
                  type="button"
                  onClick={handleClearSavedPassword}
                  className="text-[11px] font-medium text-red-700 hover:underline cursor-pointer"
                >
                  Clear saved
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder={
                  hasPassword
                    ? 'Saved on server — leave blank to keep'
                    : 'Enter SMTP or App Password'
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">Sender Name</label>
            <input
              type="text"
              placeholder={tenant.hoaName}
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>

          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 mb-1">Sender Email</label>
            <input
              type="email"
              placeholder="noreply@acaciaheights-hoa.ph"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
        </div>

        {/* Auto-forwarding triggers */}
        <div className="pt-4 border-t border-slate-200 space-y-3">
          <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
            2. Automatic Homeowner Notification Forwarding
          </span>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={autoNotifyPayments}
                onChange={(e) => setAutoNotifyPayments(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <p className="font-semibold text-slate-900">Payment Official Receipts</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Email receipt details after manual, GCash, Maya, or QR PH payments.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={autoNotifyTickets}
                onChange={(e) => setAutoNotifyTickets(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <p className="font-semibold text-slate-900">Service Request Updates</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Notify homeowner when ticket status, assignee, or notes change.
                </p>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={autoNotifyAnnouncements}
                onChange={(e) => setAutoNotifyAnnouncements(e.target.checked)}
                className="mt-0.5"
              />
              <div>
                <p className="font-semibold text-slate-900">Community Announcements</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Broadcast newly published HOA announcements to active homeowners.
                </p>
              </div>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="text-xs text-slate-500">
            {lastTestStatus ? (
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                Last test: <strong>{lastTestStatus}</strong>
                {lastTestedAt ? ` · ${formatShortDate(lastTestedAt)}` : ''}
              </span>
            ) : (
              <span>Save configuration before running a connection test.</span>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: tenant.primaryColor || '#0F766E' }}
            className="px-5 py-2.5 rounded-xl hover:opacity-95 text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {saving ? 'Saving...' : 'Save SMTP Settings'}
          </button>
        </div>
      </form>

      {/* Send Test Email Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-teal-700" />
          <h3 className="text-sm font-bold text-slate-900">Verify SMTP Delivery</h3>
        </div>
        <p className="text-xs text-slate-500">
          Send a test email using the saved server settings above to confirm homeowner delivery works.
        </p>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="email"
            placeholder="Recipient test email address"
            value={testEmail}
            onChange={(e) => setTestEmail(e.target.value)}
            className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTest}
            style={{ backgroundColor: tenant.sidebarColor || '#0B253A' }}
            className="px-4 py-2 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            {testing ? 'Sending Test...' : 'Send Test Email'}
          </button>
        </div>
      </div>
    </div>
  );
};
