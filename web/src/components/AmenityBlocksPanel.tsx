import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';

interface Block {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

interface Props {
  item: any;
  onChanged: () => void;
}

/** Maintenance / blocked date ranges shown inside the Amenity edit modal. */
export function AmenityBlocksPanel({ item, onChanged }: Props) {
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api<{ items: Block[] }>(`/amenities/${item.id}/blocks`);
      setBlocks(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load blocked dates');
    } finally {
      setLoading(false);
    }
  }, [item.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api(`/amenities/${item.id}/blocks`, {
        method: 'POST',
        body: { startDate, endDate: endDate || startDate, reason },
      });
      setStartDate('');
      setEndDate('');
      setReason('');
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to add the blocked dates');
    } finally {
      setSaving(false);
    }
  }

  async function remove(block: Block) {
    if (!window.confirm('Remove this blocked date range?')) return;
    setSaving(true);
    setError('');
    try {
      await api(`/amenities/${item.id}/blocks/${block.id}`, { method: 'DELETE' });
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove the blocked dates');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="homeowner-properties-panel">
      <div className="panel-head">
        <h3 className="section-title" style={{ margin: 0 }}>
          Maintenance & blocked dates
        </h3>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-box">
          <div className="spinner" />
        </div>
      ) : blocks.length === 0 ? (
        <div className="empty">No blocked dates.</div>
      ) : (
        <div className="assignment-list">
          {blocks.map((block) => (
            <div className="assignment-row" key={block.id}>
              <div>
                <strong>
                  {new Date(block.startDate).toLocaleDateString()} –{' '}
                  {new Date(block.endDate).toLocaleDateString()}
                </strong>
                <div className="sub-text">{block.reason ?? 'Maintenance'}</div>
              </div>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={saving}
                onClick={() => void remove(block)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <form className="assign-picker" onSubmit={add} style={{ marginTop: 14 }}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="block-start">Start date</label>
            <input
              id="block-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="block-end">End date</label>
            <input
              id="block-end"
              type="date"
              value={endDate}
              min={startDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </div>
          <div className="field span-2">
            <label htmlFor="block-reason">Reason</label>
            <input
              id="block-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="e.g. Pool maintenance"
            />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !startDate}>
            {saving ? 'Saving…' : 'Add blocked dates'}
          </button>
        </div>
      </form>
    </div>
  );
}
