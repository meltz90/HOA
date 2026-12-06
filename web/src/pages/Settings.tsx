import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { api, ApiError, uploadFile } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { applyBrandingTheme, normalizeHex, useBranding } from '../branding';

type SettingType =
  | 'text'
  | 'email'
  | 'number'
  | 'textarea'
  | 'password'
  | 'select'
  | 'color'
  | 'image';

interface SettingMeta {
  label: string;
  type?: SettingType;
  help?: string;
  hidden?: boolean;
  options?: Array<{ value: string; label: string }>;
}

const COLOR_FALLBACKS: Record<string, string> = {
  primaryColor: '#0f766e',
  sidebarColor: '#0f172a',
  accentColor: '#14b8a6',
};

const BOOL = [
  { value: 'true', label: 'Enabled' },
  { value: 'false', label: 'Disabled' },
];
const YES_NO = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];

const LABELS: Record<string, SettingMeta> = {
  organizationName: { label: 'Organization name' },
  organizationAddress: { label: 'Address', type: 'textarea' },
  contactEmail: { label: 'Contact email', type: 'email' },
  contactPhone: { label: 'Contact phone' },
  timezone: { label: 'Time zone', help: 'IANA time zone, e.g. Asia/Manila' },
  dateFormat: { label: 'Date format' },
  currency: { label: 'Currency', help: 'ISO 4217 code, e.g. PHP' },
  fiscalYearStart: { label: 'Fiscal year start', help: 'MM-DD format' },
  monthlyDues: { label: 'Default monthly dues', type: 'number' },
  lateFeePercent: { label: 'Late fee (%)', type: 'number' },
  gracePeriodDays: { label: 'Grace period (days)', type: 'number' },

  hoaName: { label: 'HOA name' },
  subdivisionName: { label: 'Subdivision name' },
  brandName: { label: 'Brand name' },
  brandSubtitle: { label: 'Brand subtitle' },
  currencySymbol: { label: 'Currency symbol' },
  monthlyDuesAmount: { label: 'Monthly dues amount', type: 'number' },
  accentTheme: {
    label: 'Accent theme',
    type: 'select',
    options: ['teal', 'emerald', 'navy', 'amber'].map((value) => ({ value, label: value })),
  },
  primaryColor: { label: 'Primary color', type: 'color', help: 'Used for buttons and links.' },
  sidebarColor: { label: 'Sidebar color', type: 'color', help: 'Background of the navigation sidebar.' },
  accentColor: { label: 'Accent color', type: 'color', help: 'Secondary highlight color.' },
  logoPreset: { label: 'Logo preset', hidden: true },
  logoImage: {
    label: 'System logo',
    type: 'image',
    help: 'Shown in the sidebar and on the sign-in screen. Square image works best.',
  },
  officeAddress: { label: 'Office address', type: 'textarea' },
  gcashMerchantNumber: { label: 'GCash merchant number' },
  gcashMerchantName: { label: 'GCash merchant name' },
  mayaMerchantNumber: { label: 'Maya merchant number' },
  qrPhMerchantId: { label: 'QR PH merchant ID' },
  documentCategories: {
    label: 'Document categories',
    type: 'textarea',
    help: 'Comma-separated list of document categories.',
  },
  loginHeroImage: {
    label: 'Login page image',
    type: 'image',
    help: 'Photo shown behind the brand on the sign-in screen.',
  },

  smtpEnabled: { label: 'Email notifications', type: 'select', options: BOOL },
  smtpHost: { label: 'SMTP host' },
  smtpPort: { label: 'SMTP port', type: 'number' },
  smtpSecure: {
    label: 'Use SSL/TLS',
    type: 'select',
    options: [
      { value: 'true', label: 'Yes (SSL/TLS)' },
      { value: 'false', label: 'No (STARTTLS)' },
    ],
  },
  smtpUsername: { label: 'SMTP username' },
  smtpPassword: { label: 'SMTP password', type: 'password' },
  smtpFromName: { label: 'From name' },
  smtpFromEmail: { label: 'From email', type: 'email' },
  autoNotifyPayments: { label: 'Email receipts for payments', type: 'select', options: YES_NO },
  autoNotifyAnnouncements: {
    label: 'Email announcements to residents',
    type: 'select',
    options: YES_NO,
  },
  autoNotifyTickets: {
    label: 'Email service request updates',
    type: 'select',
    options: YES_NO,
  },
};

const GROUP_TITLES: Record<string, string> = {
  general: 'General information',
  billing: 'Billing & finance',
  customization: 'System customization',
  smtp: 'SMTP & email alerts',
};

const GROUP_ORDER = ['general', 'billing', 'customization', 'smtp'];

interface ImageUploadProps {
  id: string;
  value: string;
  disabled?: boolean;
  contain?: boolean;
  onChange: (url: string) => void;
}

function ImageUpload({ id, value, disabled, contain, onChange }: ImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError('');
    try {
      const result = await uploadFile(file);
      onChange(result.url);
    } catch (err) {
      setUploadError(err instanceof ApiError ? err.message : 'Unable to upload image');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="image-upload">
      <div className={`image-upload-preview ${contain ? 'is-contain' : ''}`}>
        {value ? (
          <img src={value} alt="" />
        ) : (
          <span>No image selected</span>
        )}
      </div>
      <div className="image-upload-actions">
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          onChange={pick}
        />
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? 'Uploading…' : value ? 'Replace image' : 'Upload image'}
        </button>
        {value ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={disabled || uploading}
            onClick={() => onChange('')}
          >
            Remove
          </button>
        ) : null}
        <span className="image-upload-hint">PNG, JPG, WebP or GIF · max 6 MB</span>
      </div>
      {uploadError ? <div className="field-error">{uploadError}</div> : null}
    </div>
  );
}

export function Settings() {
  const { can } = useAuth();
  const canManage = can('settings.manage');
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [groups, setGroups] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingGroup, setSavingGroup] = useState<string | null>(null);
  const [groupStatus, setGroupStatus] = useState<
    Record<string, { type: 'info' | 'error'; message: string }>
  >({});
  const { config, reload } = useBranding();
  const savedBranding = useRef(config);

  useEffect(() => {
    savedBranding.current = config;
  }, [config]);

  // Live preview: paint the chosen colours immediately.
  useEffect(() => {
    if (loading) return;
    applyBrandingTheme({
      primaryColor: settings.primaryColor || savedBranding.current.primaryColor,
      sidebarColor: settings.sidebarColor || savedBranding.current.sidebarColor,
      accentColor: settings.accentColor || savedBranding.current.accentColor,
    });
  }, [settings.primaryColor, settings.sidebarColor, settings.accentColor, loading]);

  // Discard any unsaved preview when leaving the page.
  useEffect(() => {
    return () => {
      applyBrandingTheme(savedBranding.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    api<{ settings: Record<string, string>; groups: Record<string, string[]> }>('/settings')
      .then((response) => {
        if (!active) return;
        setSettings(response.settings);
        setGroups(response.groups);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Unable to load settings');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveGroup(event: FormEvent<HTMLFormElement>, group: string) {
    event.preventDefault();
    const keys = groups[group] ?? [];
    const payload = Object.fromEntries(keys.map((key) => [key, settings[key] ?? '']));

    setSavingGroup(group);
    setGroupStatus((current) => {
      const next = { ...current };
      delete next[group];
      return next;
    });
    try {
      await api('/settings', { method: 'PUT', body: { settings: payload } });
      if (group === 'customization') await reload();
      setGroupStatus((current) => ({
        ...current,
        [group]: { type: 'info', message: 'Settings saved.' },
      }));
    } catch (err) {
      setGroupStatus((current) => ({
        ...current,
        [group]: {
          type: 'error',
          message: err instanceof ApiError ? err.message : 'Unable to save settings',
        },
      }));
    } finally {
      setSavingGroup(null);
    }
  }

  if (loading) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  const groupEntries = Object.entries(groups).sort(([a], [b]) => {
    const ai = GROUP_ORDER.indexOf(a);
    const bi = GROUP_ORDER.indexOf(b);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <p>
            Configure your organization profile, billing rules, branding, and email alerts.
          </p>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}
      {!canManage ? (
        <div className="alert alert-info">
          You have read-only access to settings. Ask an administrator for the
          <code> settings.manage </code> permission to make changes.
        </div>
      ) : null}

      {groupEntries.length === 0 ? (
        <div className="card card-pad empty">No settings have been configured yet.</div>
      ) : (
        groupEntries.map(([group, keys]) => {
          const status = groupStatus[group];
          return (
            <form
              className="card card-pad settings-group"
              key={group}
              onSubmit={(event) => saveGroup(event, group)}
            >
              <div className="settings-group-head">
                <h3>{GROUP_TITLES[group] ?? group}</h3>
                {canManage ? (
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={savingGroup === group}
                  >
                    {savingGroup === group ? 'Saving…' : 'Save'}
                  </button>
                ) : null}
              </div>
              {status ? (
                <div
                  className={`alert settings-status ${
                    status.type === 'error' ? 'alert-error' : 'alert-info'
                  }`}
                >
                  {status.message}
                </div>
              ) : null}
              <div className="form-grid">
                {keys
                  .filter((key) => !LABELS[key]?.hidden)
                  .map((key) => {
                    const meta = LABELS[key] ?? { label: key };
                    const value = settings[key] ?? '';
                    const setValue = (next: string) =>
                      setSettings((current) => ({ ...current, [key]: next }));

                    if (meta.type === 'image') {
                      return (
                        <div className="field span-2" key={key}>
                          <label htmlFor={`setting-${key}`}>{meta.label}</label>
                          <ImageUpload
                            id={`setting-${key}`}
                            value={value}
                            disabled={!canManage}
                            contain={key === 'logoImage'}
                            onChange={setValue}
                          />
                          {meta.help ? <div className="field-help">{meta.help}</div> : null}
                        </div>
                      );
                    }

                    if (meta.type === 'color') {
                      return (
                        <div className="field" key={key}>
                          <label htmlFor={`setting-${key}`}>{meta.label}</label>
                          <div className="color-input">
                            <input
                              id={`setting-${key}`}
                              type="color"
                              value={normalizeHex(value, COLOR_FALLBACKS[key] ?? '#0f766e')}
                              disabled={!canManage}
                              onChange={(event) => setValue(event.target.value)}
                            />
                            <input
                              className="color-hex"
                              type="text"
                              value={value}
                              disabled={!canManage}
                              placeholder={COLOR_FALLBACKS[key] ?? '#0f766e'}
                              onChange={(event) => setValue(event.target.value)}
                            />
                          </div>
                          {meta.help ? <div className="field-help">{meta.help}</div> : null}
                        </div>
                      );
                    }

                    const common = {
                      id: `setting-${key}`,
                      value,
                      disabled: !canManage,
                      onChange: (
                        event: ChangeEvent<
                          HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                        >,
                      ) => setValue(event.target.value),
                    };

                    return (
                      <div
                        className={`field ${meta.type === 'textarea' ? 'span-2' : ''}`}
                        key={key}
                      >
                        <label htmlFor={`setting-${key}`}>{meta.label}</label>
                        {meta.type === 'textarea' ? (
                          <textarea {...common} />
                        ) : meta.type === 'select' ? (
                          <select {...common}>
                            {(meta.options ?? []).map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            {...common}
                            type={
                              meta.type === 'password'
                                ? 'password'
                                : meta.type === 'email'
                                  ? 'email'
                                  : meta.type === 'number'
                                    ? 'number'
                                    : 'text'
                            }
                          />
                        )}
                        {meta.help ? <div className="field-help">{meta.help}</div> : null}
                      </div>
                    );
                  })}
              </div>
            </form>
          );
        })
      )}
    </div>
  );
}
