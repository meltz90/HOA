import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { FormPreviewModal } from '../components/FormPreviewModal';
import { Modal } from '../components/Modal';
import {
  DownloadableForm,
  FORM_CATEGORIES,
  FormAuditEntry,
  downloadFormFile,
  fileIcon,
  formatFileSize,
  isPreviewableForm,
} from '../lib/formFiles';

interface EditorProps {
  form: DownloadableForm | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function FormEditorModal({ form, onClose, onSaved }: EditorProps) {
  const [formName, setFormName] = useState(form?.formName ?? '');
  const [description, setDescription] = useState(form?.description ?? '');
  const [category, setCategory] = useState(form?.category ?? FORM_CATEGORIES[6]);
  const [visibility, setVisibility] = useState(form?.visibility ?? 'ALL');
  const [status, setStatus] = useState(form?.status ?? 'DRAFT');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!form && !file) {
      setError('Select a file to upload.');
      return;
    }
    setSaving(true);
    try {
      const body = new FormData();
      body.append('formName', formName);
      body.append('description', description);
      body.append('category', category);
      body.append('visibility', visibility);
      body.append('status', status);
      if (file) body.append('file', file);

      if (form) {
        await api(`/forms/${form.id}`, { method: 'PATCH', body });
        onSaved(`“${formName}” updated.`);
      } else {
        await api('/forms', { method: 'POST', body });
        onSaved(`“${formName}” uploaded.`);
      }
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save the form');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={form ? `Edit: ${form.formName}` : 'Upload New Form'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
        </>
      }
    >
      <form id="form-editor" onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="form-name">
              Form name<span className="req">*</span>
            </label>
            <input
              id="form-name"
              value={formName}
              onChange={(event) => setFormName(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="form-category">Category</label>
            <select
              id="form-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {FORM_CATEGORIES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="form-visibility">Visibility</label>
            <select
              id="form-visibility"
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
            >
              <option value="ALL">All signed-in residents</option>
              <option value="HOMEOWNERS">Homeowners only</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="form-status">Status</label>
            <select
              id="form-status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="DRAFT">Draft</option>
              <option value="PUBLISHED">Published</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="form-file">
              {form ? 'Replace file' : 'File'}
              {!form ? <span className="req">*</span> : null}
            </label>
            <input
              id="form-file"
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            />
            <div className="field-help">
              PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG or PNG · maximum 10 MB.
              {form ? ` Current: ${form.originalFilename}` : ''}
            </div>
          </div>
          <div className="field span-2">
            <label htmlFor="form-description">Description</label>
            <textarea
              id="form-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : form ? 'Save changes' : 'Upload form'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function DownloadableFormsAdmin() {
  const { can } = useAuth();
  const canManage = can('documents.manage');

  const [forms, setForms] = useState<DownloadableForm[]>([]);
  const [audit, setAudit] = useState<FormAuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<DownloadableForm | null>(null);
  const [preview, setPreview] = useState<DownloadableForm | null>(null);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [formResponse, auditResponse] = await Promise.all([
        api<{ items: DownloadableForm[] }>('/forms'),
        api<{ items: FormAuditEntry[] }>('/forms/audit').catch(() => ({ items: [] })),
      ]);
      setForms(formResponse.items);
      setAudit(auditResponse.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load downloadable forms');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (canManage) void load();
  }, [canManage, load]);

  const categories = useMemo(
    () => [...new Set([...FORM_CATEGORIES, ...forms.map((form) => form.category)])].sort(),
    [forms],
  );

  const filtered = forms.filter((form) => {
    const matchesQuery = form.formName.toLowerCase().includes(query.trim().toLowerCase());
    const matchesCategory = !category || form.category === category;
    const matchesStatus = !status || form.status === status;
    return matchesQuery && matchesCategory && matchesStatus;
  });

  const stats = useMemo(
    () => ({
      total: forms.length,
      published: forms.filter((form) => form.status === 'PUBLISHED').length,
      draft: forms.filter((form) => form.status === 'DRAFT').length,
      archived: forms.filter((form) => form.status === 'ARCHIVED').length,
    }),
    [forms],
  );

  async function setFormStatus(form: DownloadableForm, nextStatus: string) {
    setBusyId(form.id);
    setError('');
    try {
      await api(`/forms/${form.id}`, { method: 'PATCH', body: { status: nextStatus } });
      setNotice(
        nextStatus === 'PUBLISHED'
          ? `“${form.formName}” is now published.`
          : `“${form.formName}” is now ${nextStatus.toLowerCase()}.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update the form');
    } finally {
      setBusyId('');
    }
  }

  async function remove(form: DownloadableForm) {
    if (!window.confirm(`Delete “${form.formName}”? The file will be removed permanently.`)) {
      return;
    }
    setBusyId(form.id);
    setError('');
    try {
      await api(`/forms/${form.id}`, { method: 'DELETE' });
      setNotice(`“${form.formName}” deleted.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to delete the form');
    } finally {
      setBusyId('');
    }
  }

  async function download(form: DownloadableForm) {
    setBusyId(form.id);
    setError('');
    try {
      await downloadFormFile(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download the form');
    } finally {
      setBusyId('');
    }
  }

  if (!canManage) {
    return (
      <div className="alert alert-error">
        You need the <strong>documents.manage</strong> permission to manage downloadable forms.
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Manage Downloadable Forms</h1>
          <p>Upload, organize, publish, and archive forms available to homeowners.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditing(null);
            setEditorOpen(true);
          }}
        >
          Upload New Form
        </button>
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">Total Forms</span>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Published</span>
          <div className="stat-value positive">{stats.published}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Draft</span>
          <div className="stat-value">{stats.draft}</div>
        </div>
        <div className="stat-card">
          <span className="stat-label">Archived</span>
          <div className="stat-value">{stats.archived}</div>
        </div>
      </div>

      <div className="card">
        <div className="table-toolbar">
          <input
            className="search-input"
            placeholder="Search forms…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="search-input"
            style={{ maxWidth: 220 }}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {categories.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select
            className="search-input"
            style={{ maxWidth: 160 }}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="PUBLISHED">Published</option>
            <option value="DRAFT">Draft</option>
            <option value="ARCHIVED">Archived</option>
          </select>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">No downloadable forms found.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Form Name</th>
                  <th>Category</th>
                  <th>File Type</th>
                  <th>File Size</th>
                  <th>Date Uploaded</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((form) => (
                  <tr key={form.id}>
                    <td>
                      <div className="cell-strong">
                        {fileIcon(form.fileType)} {form.formName}
                      </div>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {form.originalFilename}
                      </div>
                    </td>
                    <td>{form.category}</td>
                    <td>{form.fileType}</td>
                    <td>{formatFileSize(form.fileSize)}</td>
                    <td>{new Date(form.createdAt).toLocaleDateString()}</td>
                    <td>
                      <Badge tone={toneFor(form.status)}>{formatLabel(form.status)}</Badge>
                    </td>
                    <td>
                      <div className="actions" style={{ justifyContent: 'flex-end' }}>
                        {isPreviewableForm(form) ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setPreview(form)}
                          >
                            Preview
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={busyId === form.id}
                          onClick={() => void download(form)}
                        >
                          Download
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditing(form);
                            setEditorOpen(true);
                          }}
                        >
                          Edit
                        </button>
                        {form.status === 'PUBLISHED' ? (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busyId === form.id}
                            onClick={() => void setFormStatus(form, 'DRAFT')}
                          >
                            Unpublish
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busyId === form.id}
                            onClick={() => void setFormStatus(form, 'PUBLISHED')}
                          >
                            Publish
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === form.id}
                          onClick={() => void remove(form)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <h3 className="section-title" style={{ marginTop: 0 }}>
          Recent activity
        </h3>
        {audit.length === 0 ? (
          <div className="empty">No activity recorded yet.</div>
        ) : (
          <div className="audit-list">
            {audit.slice(0, 10).map((entry) => (
              <div className="audit-item" key={entry.id}>
                <Badge tone={toneFor(entry.action)}>{formatLabel(entry.action)}</Badge>
                <div>
                  <strong>{entry.formName}</strong>
                  {entry.details ? <span className="muted"> · {entry.details}</span> : null}
                </div>
                <span className="muted audit-meta">
                  {entry.actor ? `${entry.actor.firstName} ${entry.actor.lastName}` : 'System'} ·{' '}
                  {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {editorOpen ? (
        <FormEditorModal
          form={editing}
          onClose={() => setEditorOpen(false)}
          onSaved={(message) => {
            setNotice(message);
            void load();
          }}
        />
      ) : null}

      {preview ? <FormPreviewModal form={preview} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
