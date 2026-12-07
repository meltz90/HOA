import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { Modal } from '../components/Modal';
import { FormField } from '../components/FormField';
import type { FieldDef } from '../types';

interface Props {
  /** API resource name, e.g. "properties", "residents", "invoices" */
  resource: string;
  /** The record to edit */
  record: Record<string, unknown>;
  /** Field definitions (from resourceConfigs) */
  fields: FieldDef[];
  /** Optional relation options pre-loaded, keyed by field name */
  relationOptions?: Record<string, { value: string; label: string }[]>;
  /** Callback after successful save */
  onSaved: () => void;
  /** Callback when modal closes */
  onClose: () => void;
}

/** Generic edit modal that works for any CRUD resource. */
export function GenericEditModal({ resource, record, fields, relationOptions = {}, onSaved, onClose }: Props) {
  const [form, setForm] = useState<Record<string, unknown>>(() => {
    const next: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = record[field.name];
      if (field.type === 'multiselect') {
        next[field.name] = Array.isArray(raw) ? raw : [];
      } else if (field.type === 'checkbox') {
        next[field.name] = Boolean(raw);
      } else if (field.type === 'date' || field.type === 'datetime') {
        next[field.name] = raw ?? '';
      } else {
        next[field.name] = raw ?? '';
      }
    }
    return next;
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const initialRef = useRef<Record<string, unknown>>({ ...form });

  const formFields = fields.filter((field) => field.form !== false);

  const hasUnsavedChanges = () => {
    for (const field of formFields) {
      if (form[field.name] !== initialRef.current[field.name]) return true;
    }
    return false;
  };

  const optionsFor = (field: FieldDef) => {
    if (field.options) return field.options;
    if (field.relation) return relationOptions[field.name] ?? [];
    return [];
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');

    // Build payload from form fields only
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
        continue;
      } else if (value === '' && field.required) {
        // keep empty so API returns validation error
      } else if (value === '') {
        value = null;
      }
      payload[field.name] = value;
    }

    // Validate required fields
    for (const field of formFields) {
      if (field.required && (payload[field.name] === undefined || payload[field.name] === null || payload[field.name] === '')) {
        setError(`${field.label} is required.`);
        return;
      }
    }

    setSaving(true);
    try {
      await api(`/${resource}/${record.id}`, {
        method: 'PATCH',
        body: payload,
      });
      initialRef.current = { ...form };
      setNotice(`${formatLabel(resource)} updated successfully.`);
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Unable to update ${formatLabel(resource)}.`);
    } finally {
      setSaving(false);
    }
  }

  // Prompt before closing if there are unsaved changes
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges() && !saving) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [hasUnsavedChanges, saving, formFields.length]);

  return (
    <Modal title={`Edit ${formatLabel(resource)}`} onClose={onClose}>
      <form onSubmit={submit}>
        {error ? <div className="alert alert-error">{error}</div> : null}
        {notice ? <div className="alert alert-info">{notice}</div> : null}

        <div className="form-grid">
          {formFields.map((field) => (
            <FormField
              key={field.name}
              field={field}
              value={form[field.name]}
              options={optionsFor(field)}
              required={
                field.name === 'password' ? false : field.required
              }
              onChange={(name, value) =>
                setForm((current) => ({ ...current, [name]: value }))
              }
            />
          ))}
        </div>

        <div className="form-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              if (hasUnsavedChanges() && !window.confirm('You have unsaved changes. Discard them and close?')) {
                return;
              }
              onClose();
            }}
          >
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
