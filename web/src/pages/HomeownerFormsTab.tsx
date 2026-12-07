import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api/client';
import {
  DownloadableForm,
  downloadFormFile,
  fileIcon,
  formatFileSize,
  isPreviewableForm,
} from '../lib/formFiles';
import { FormPreviewModal } from '../components/FormPreviewModal';

export function HomeownerFormsTab() {
  const [forms, setForms] = useState<DownloadableForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [preview, setPreview] = useState<DownloadableForm | null>(null);
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api<{ items: DownloadableForm[] }>('/forms');
      setForms(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load downloadable forms');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const published = forms.filter((form) => form.status === 'PUBLISHED');
  const categories = useMemo(
    () => [...new Set(published.map((form) => form.category))].sort(),
    [published],
  );
  const filtered = published.filter((form) => {
    const matchesQuery = form.formName.toLowerCase().includes(query.trim().toLowerCase());
    const matchesCategory = !category || form.category === category;
    return matchesQuery && matchesCategory;
  });

  async function download(form: DownloadableForm) {
    setBusyId(form.id);
    setError('');
    try {
      await downloadFormFile(form);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download this form');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Downloadable Forms</h1>
          <p>Official forms you can view, download, and print.</p>
        </div>
      </div>

      <div className="card">
        <div className="table-toolbar">
          <input
            className="search-input"
            placeholder="Search forms by name…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            className="search-input"
            style={{ maxWidth: 240 }}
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
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
          <span className="muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
            {loading ? 'Loading…' : `${filtered.length} form${filtered.length === 1 ? '' : 's'}`}
          </span>
        </div>

        {error ? (
          <div className="alert alert-error" style={{ margin: 16 }}>
            {error}
          </div>
        ) : null}

        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty">
            {published.length === 0
              ? 'No downloadable forms are available yet. Please check back later.'
              : 'No forms match your search.'}
          </div>
        ) : (
          <div className="form-card-grid">
            {filtered.map((form) => (
              <article className="form-card" key={form.id}>
                <div className="form-card-head">
                  <span className="form-icon" aria-hidden="true">
                    {fileIcon(form.fileType)}
                  </span>
                  <div>
                    <h3>{form.formName}</h3>
                    <span className="muted">{form.category}</span>
                  </div>
                </div>
                {form.description ? <p className="form-description">{form.description}</p> : null}
                <div className="form-meta">
                  <span>{form.fileType}</span>
                  <span>{formatFileSize(form.fileSize)}</span>
                  <span>{new Date(form.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="form-card-actions">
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
                    className="btn btn-primary btn-sm"
                    disabled={busyId === form.id}
                    onClick={() => void download(form)}
                  >
                    {busyId === form.id ? 'Downloading…' : 'Download'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {preview ? <FormPreviewModal form={preview} onClose={() => setPreview(null)} /> : null}
    </div>
  );
}
