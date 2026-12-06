import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api/client';

interface Assignment {
  id: string;
  propertyId: string;
  assignmentStatus: string;
  assignedDate: string;
  updatedAt: string;
  property: {
    id: string;
    code: string;
    block: string | null;
    lot: string | null;
    address: string;
    status: string;
  };
}

interface PropertyOption {
  id: string;
  code: string;
  block: string | null;
  lot: string | null;
  address: string;
  status: string;
}

interface Props {
  item: any;
  onChanged: () => void;
}

export function HomeownerPropertiesPanel({ item, onChanged }: Props) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [primaryPropertyId, setPrimaryPropertyId] = useState('');
  const [properties, setProperties] = useState<PropertyOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [assignmentResponse, propertyResponse] = await Promise.all([
        api<{ items: Assignment[]; primaryPropertyId: string }>(
          `/homeowners/${item.id}/properties`,
        ),
        api<any>('/properties?pageSize=500'),
      ]);
      setAssignments(assignmentResponse.items);
      setPrimaryPropertyId(assignmentResponse.primaryPropertyId);
      setProperties(propertyResponse.items ?? propertyResponse ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load property assignments');
    } finally {
      setLoading(false);
    }
  }, [item.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeAssignments = assignments.filter((row) => row.assignmentStatus === 'ACTIVE');
  const assignedIds = new Set(activeAssignments.map((row) => row.propertyId));

  const filtered = properties.filter((property) => {
    const haystack = [property.block, property.lot, property.code, property.address]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  function toggle(propertyId: string) {
    setSelected((current) =>
      current.includes(propertyId)
        ? current.filter((id) => id !== propertyId)
        : [...current, propertyId],
    );
  }

  function closePicker() {
    setPickerOpen(false);
    setQuery('');
    setSelected([]);
  }

  async function assign() {
    if (selected.length === 0) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api(`/homeowners/${item.id}/properties`, {
        method: 'POST',
        body: { propertyIds: selected },
      });
      setNotice(
        `${selected.length} propert${selected.length === 1 ? 'y' : 'ies'} assigned successfully.`,
      );
      closePicker();
      await load();
      onChanged();
    } catch (err) {
      if (err instanceof ApiError) {
        const extra = err.data?.existing?.name
          ? ` Existing occupant: ${err.data.existing.name}.`
          : '';
        setError(`${err.message}${extra}`);
      } else {
        setError('Unable to assign the selected properties');
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove(assignment: Assignment) {
    const label = `Block ${assignment.property.block ?? '—'} – Lot ${assignment.property.lot ?? '—'}`;
    if (!window.confirm(`Remove ${label} from this homeowner?`)) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api(`/homeowners/${item.id}/properties/${assignment.id}`, { method: 'DELETE' });
      setNotice(`${label} removed. The assignment is kept in history as inactive.`);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove this assignment');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="homeowner-properties-panel">
      <div className="panel-head">
        <h3 className="section-title" style={{ margin: 0 }}>
          Property assignments
        </h3>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => (pickerOpen ? closePicker() : setPickerOpen(true))}
          disabled={saving}
        >
          {pickerOpen ? 'Close' : '+ Assign Additional Property'}
        </button>
      </div>

      {notice ? <div className="alert alert-info">{notice}</div> : null}
      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : assignments.length === 0 ? (
        <div className="empty">No properties assigned.</div>
      ) : (
        <div className="assignment-list">
          {assignments.map((assignment) => (
            <div
              key={assignment.id}
              className={`assignment-row ${
                assignment.assignmentStatus === 'ACTIVE' ? '' : 'is-inactive'
              }`}
            >
              <div className="assignment-main">
                <div>
                  <strong>
                    Block {assignment.property.block ?? '—'} – Lot{' '}
                    {assignment.property.lot ?? '—'}
                  </strong>
                  <span className="muted"> · {assignment.property.code}</span>
                  {assignment.propertyId === primaryPropertyId ? (
                    <span className="badge badge-info" style={{ marginLeft: 8 }}>
                      Primary
                    </span>
                  ) : null}
                </div>
                <div className="sub-text">
                  {assignment.property.address} · Property status: {assignment.property.status}
                </div>
              </div>
              <div className="assignment-actions">
                <span
                  className={`badge ${
                    assignment.assignmentStatus === 'ACTIVE' ? 'badge-success' : 'badge-neutral'
                  }`}
                >
                  {assignment.assignmentStatus}
                </span>
                {assignment.assignmentStatus === 'ACTIVE' ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={saving}
                    onClick={() => void remove(assignment)}
                  >
                    Remove
                  </button>
                ) : (
                  <span className="muted" style={{ fontSize: 12 }}>
                    removed {new Date(assignment.updatedAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {pickerOpen ? (
        <div className="assign-picker">
          <input
            className="search-input"
            placeholder="Search by Block Number, Lot Number, code or address…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoFocus
          />
          <div className="assign-options">
            {filtered.length === 0 ? (
              <div className="empty">No matching properties.</div>
            ) : (
              filtered.map((property) => {
                const assigned = assignedIds.has(property.id);
                return (
                  <label
                    key={property.id}
                    className={`assign-option ${assigned ? 'is-assigned' : ''}`}
                  >
                    <input
                      type="checkbox"
                      disabled={assigned}
                      checked={assigned || selected.includes(property.id)}
                      onChange={() => toggle(property.id)}
                    />
                    <span className="assign-option-main">
                      <strong>
                        Block {property.block ?? '—'} – Lot {property.lot ?? '—'}
                      </strong>
                      <span className="muted"> · {property.code}</span>
                    </span>
                    <span className="assign-option-meta">
                      {property.address} · {property.status}
                      {assigned ? ' · already assigned' : ''}
                    </span>
                  </label>
                );
              })
            )}
          </div>
          <div className="form-actions">
            <button type="button" className="btn btn-ghost" onClick={closePicker}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={selected.length === 0 || saving}
              onClick={() => void assign()}
            >
              {saving
                ? 'Saving…'
                : `Assign ${selected.length || ''} propert${selected.length === 1 ? 'y' : 'ies'}`}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
