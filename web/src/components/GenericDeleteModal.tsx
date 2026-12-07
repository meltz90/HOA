import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api/client';
import { formatLabel } from '../components/Badge';
import { Modal } from '../components/Modal';

interface Props {
  /** API resource name, e.g. "properties", "residents", "invoices" */
  resource: string;
  /** The record to delete (must have id and name fields) */
  record: { id: string; name?: string; [key: string]: unknown };
  /** Optional endpoint to check if deletion is allowed */
  canDeleteEndpoint?: string;
  /** Callback after successful delete */
  onDeleted: () => void;
  /** Callback when modal closes */
  onClose: () => void;
}

/** Generic delete confirmation modal that works for any CRUD resource. */
export function GenericDeleteModal({ resource, record, canDeleteEndpoint, onDeleted, onClose }: Props) {
  const [checking, setChecking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [blockReason, setBlockReason] = useState('');

  const recordName = record.name ?? record.id;

  const checkCanDelete = useCallback(async () => {
    if (!canDeleteEndpoint) return;
    setChecking(true);
    setError('');
    try {
      const response = await api<{ canDelete: boolean; reason?: string; activeCount?: number }>(
        canDeleteEndpoint,
      );
      setBlocked(!response.canDelete);
      setBlockReason(response.reason ?? '');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to check deletion eligibility.');
    } finally {
      setChecking(false);
    }
  }, [canDeleteEndpoint]);

  useEffect(() => {
    void checkCanDelete();
  }, [checkCanDelete]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setNotice('');
    setDeleting(true);
    try {
      await api(`/${resource}/${record.id}`, { method: 'DELETE' });
      setNotice(`${formatLabel(resource)} deleted successfully.`);
      await onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Unable to delete ${formatLabel(resource)}.`);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal title={`Delete ${formatLabel(resource)}`} onClose={onClose}>
      <form onSubmit={submit}>
        {checking ? (
          <div className="loading-box">
            <div className="spinner" />
            <div className="muted" style={{ marginTop: 8 }}>Checking for dependent records…</div>
          </div>
        ) : blocked ? (
          <>
            <div className="alert alert-error">
              Cannot delete <strong>{recordName}</strong>.
            </div>
            <div className="muted">{blockReason}</div>
            <div className="muted" style={{ marginTop: 10 }}>
              Recommendation: set the status to <strong>INACTIVE</strong> or{' '}
              <strong>Maintenance</strong> instead of deleting, to preserve related history.
            </div>
            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="alert alert-warning" role="alert">
              Are you sure you want to delete{' '}
              <strong>{recordName}</strong>? This action may affect related records.
            </div>

            {error ? <div className="alert alert-error">{error}</div> : null}
            {notice ? <div className="alert alert-info">{notice}</div> : null}

            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-danger"
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
