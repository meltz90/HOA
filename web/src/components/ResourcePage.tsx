import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { reportError } from '../lib/errorPopup';
import type { FieldDef, Option, ResourceConfig } from '../types';
import { Badge, formatLabel, toneFor } from './Badge';
import { FormField } from './FormField';
import { Modal } from './Modal';

function getValue(item: any, path: string): any {
  return path.split('.').reduce((acc: any, key) => (acc == null ? acc : acc[key]), item);
}

function toDateInput(value: any): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function toDateTimeInput(value: any): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function renderCell(
  field: FieldDef,
  item: any,
  relationOptions: Record<string, Option[]>,
) {
  if (field.render) return field.render(item);
  const value = getValue(item, field.name);

  if (value === null || value === undefined || value === '') {
    return <span className="muted">—</span>;
  }

  if (field.type === 'select' || field.name === 'status' || field.name === 'priority') {
    return <Badge tone={toneFor(String(value))}>{formatLabel(String(value))}</Badge>;
  }

  if (field.relation) {
    const match = relationOptions[field.name]?.find((option) => option.value === String(value));
    return match?.label ?? String(value);
  }

  if (field.type === 'multiselect') {
    const count = Array.isArray(value) ? value.length : 0;
    return <span className="muted">{count} selected</span>;
  }

  if (field.type === 'number') {
    return typeof value === 'number' ? value.toLocaleString() : String(value);
  }

  if (field.type === 'date') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
  }

  if (field.type === 'datetime') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
  }

  return String(value);
}

export function ResourcePage({ config }: { config: ResourceConfig }) {
  const { can } = useAuth();
  const navigate = useNavigate();
  const canManage = can(
    config.managePermission ?? config.permission.replace(/\.view$/, '.manage'),
  );

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [relationOptions, setRelationOptions] = useState<Record<string, Option[]>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);

  const listFields = config.fields.filter((field) => field.list !== false);
  const formFields = config.fields.filter((field) => field.form !== false);
  const DetailsComponent = config.detailsComponent;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const suffix = query ? `&q=${encodeURIComponent(query)}` : '';
      const response = await api<any>(
        `${config.endpoint}?page=${page}&pageSize=${pageSize}${suffix}`
      );
      setItems(response.items ?? []);
      setTotal(response.total ?? 0);
      setTotal(response.total ?? 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load records');
    } finally {
      setLoading(false);
    }
  }, [config.endpoint, query, page, pageSize]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const relationFields = config.fields.filter((field) => field.relation);
    if (relationFields.length === 0) return;
    let active = true;
    Promise.all(
      relationFields.map(async (field) => {
        try {
          const response = await api<any>(field.relation!.endpoint);
          const rows = Array.isArray(response) ? response : (response.items ?? []);
          const options: Option[] = rows.map((row: any) => ({
            value: String(row[field.relation!.value ?? 'id']),
            label: field.relation!.label(row),
          }));
          return [field.name, options] as const;
        } catch {
          return [field.name, [] as Option[]] as const;
        }
      }),
    ).then((entries) => {
      if (active) setRelationOptions(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [config]);

  function initialForm(item?: any) {
    const next: Record<string, any> = {};
    for (const field of formFields) {
      const raw = item ? getValue(item, field.name) : field.defaultValue;
      if (field.type === 'date') next[field.name] = item ? toDateInput(raw) : (raw ?? '');
      else if (field.type === 'datetime')
        next[field.name] = item ? toDateTimeInput(raw) : (raw ?? '');
      else if (field.type === 'multiselect')
        next[field.name] = Array.isArray(raw) ? raw : [];
      else if (field.type === 'checkbox') next[field.name] = Boolean(raw);
      else next[field.name] = raw ?? '';
    }
    return next;
  }

  function openCreate() {
    if (config.createPath) {
      navigate(config.createPath);
      return;
    }
    setEditing(null);
    setForm(initialForm());
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(item: any) {
    setEditing(item);
    setForm(initialForm(item));
    setFormError('');
    setModalOpen(true);
  }

  function optionsFor(field: FieldDef): Option[] {
    if (field.options) return field.options;
    if (field.relation) return relationOptions[field.name] ?? [];
    return [];
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const payload: Record<string, unknown> = {};
      for (const field of formFields) {
        let value = form[field.name];

        if (field.type === 'password') {
          if (!value) continue;
          payload[field.name] = value;
          continue;
        }

        if (field.type === 'number') {
          value = value === '' || value === null ? 0 : Number(value);
        } else if (field.type === 'multiselect') {
          value = Array.isArray(value) ? value : [];
        } else if (field.type === 'checkbox') {
          value = Boolean(value);
        } else if (value === '' && (field.type === 'date' || field.type === 'datetime')) {
          // Omit empty dates so database defaults (e.g. issuedAt, paidAt) apply.
          continue;
        } else if (value === '' && field.required) {
          // keep empty so the API returns a clear validation error
        } else if (value === '') {
          value = null;
        }

        payload[field.name] = value;
      }

      if (editing) {
        await api(`${config.endpoint}/${editing.id}`, { method: 'PATCH', body: payload });
      } else {
        await api(config.endpoint, { method: 'POST', body: payload });
      }

      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save record');
    } finally {
      setSaving(false);
    }
  }

  async function remove(item: any) {
    if (!window.confirm(`Delete this ${config.singular.toLowerCase()}? This cannot be undone.`)) {
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      await api(`${config.endpoint}/${item.id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to delete record';
      setFormError(msg);
      reportError(err, { source: 'api' });
    } finally {
      setSaving(false);
    }
  }

  const allowCreate = (config.allowCreate ?? true) && canManage;
  const allowEdit = (config.allowEdit ?? true) && canManage;
  const allowDelete = (config.allowDelete ?? true) && canManage;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{config.title}</h1>
          {config.subtitle ? <p>{config.subtitle}</p> : null}
        </div>
        {allowCreate ? (
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            + New {config.singular}
          </button>
        ) : null}
      </div>

      <div className="card">
        <div className="table-toolbar">
          <input
            className="search-input"
            placeholder={config.searchPlaceholder ?? `Search ${config.title.toLowerCase()}…`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()}>
            Refresh
          </button>
          <span className="muted" style={{ marginLeft: 'auto', fontSize: 12.5 }}>
            {loading ? 'Loading…' : `${items.length} record${items.length === 1 ? '' : 's'}`}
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
        ) : items.length === 0 ? (
          <div className="empty">
            No {config.title.toLowerCase()} found.
            {allowCreate ? ' Use the button above to add one.' : ''}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {listFields.map((field) => (
                    <th key={field.name}>{field.label}</th>
                  ))}
                  {allowEdit || allowDelete ? <th style={{ textAlign: 'right' }}>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    {listFields.map((field) => (
                      <td key={field.name}>{renderCell(field, item, relationOptions)}</td>
                    ))}
                    {allowEdit || allowDelete ? (
                      <td>
                        <div className="actions">
                          {allowEdit ? (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => openEdit(item)}
                            >
                              Edit
                            </button>
                          ) : null}
                          {allowDelete ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => void remove(item)}
                            >
                              Delete
                            </button>
                          ) : null}
                        </div>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {items.length > 0 && total > pageSize && (
          <div className="pagination">
            <div className="pagination-info">
              Page {page} of {Math.ceil(total / pageSize)} ({total} total)
            </div>
            <div className="pagination-controls">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Prev
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={page * pageSize >= total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {modalOpen ? (
        <Modal
          title={editing ? `Edit ${config.singular}` : `New ${config.singular}`}
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
            </>
          }
        >
          <form id="resource-form" onSubmit={submit}>
            {formError ? <div className="alert alert-error">{formError}</div> : null}
            <div className="form-grid">
              {formFields.map((field) => (
                <FormField
                  key={field.name}
                  field={field}
                  value={form[field.name]}
                  options={optionsFor(field)}
                  required={
                    field.name === 'password' && editing ? false : field.required
                  }
                  onChange={(name, value) =>
                    setForm((current) => ({ ...current, [name]: value }))
                  }
                />
              ))}
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Saving…' : editing ? 'Save changes' : `Create ${config.singular}`}
              </button>
            </div>
          </form>
          {editing && DetailsComponent ? (
            <DetailsComponent item={editing} onChanged={() => void load()} />
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}
