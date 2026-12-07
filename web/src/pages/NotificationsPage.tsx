import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { Badge, formatLabel, toneFor } from '../components/Badge';

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  detail: string;
  status: string;
  link: string;
  createdAt: string;
  notificationId?: string;
  isRead?: boolean;
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api<{ items: NotificationItem[] }>('/notifications');
      setItems(response.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function open(item: NotificationItem) {
    if (item.notificationId && !item.isRead) {
      try {
        await api(`/notifications/${item.notificationId}/read`, { method: 'POST' });
        setItems((current) =>
          current.map((row) =>
            row.id === item.id ? { ...row, isRead: true, status: 'READ' } : row,
          ),
        );
      } catch {
        // navigation still works
      }
    }
    navigate(item.link);
  }

  async function markAllRead() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
    } catch {
      // ignore; local state still updates
    }
    setItems((current) =>
      current.map((item) =>
        item.notificationId ? { ...item, isRead: true, status: 'READ' } : item,
      ),
    );
  }

  const hasUnread = items.some((item) => item.notificationId && !item.isRead);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p>Recent updates and items that need your attention.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="btn btn-ghost" onClick={() => void load()}>
            Refresh
          </button>
          {hasUnread ? (
            <button type="button" className="btn btn-primary" onClick={() => void markAllRead()}>
              Mark all as read
            </button>
          ) : null}
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      <div className="card">
        {loading ? (
          <div className="loading-box">
            <div className="spinner" />
          </div>
        ) : items.length === 0 ? (
          <div className="empty">You're all caught up.</div>
        ) : (
          <div className="notification-page-list">
            {items.map((item) => {
              const unread = item.notificationId ? !item.isRead : false;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`notification-page-item ${unread ? 'is-unread' : ''}`}
                  onClick={() => void open(item)}
                >
                  <div>
                    <strong>{item.title}</strong>
                    <div className="sub-text">{item.detail}</div>
                  </div>
                  <div className="notification-page-meta">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    <Badge tone={toneFor(item.status)}>{formatLabel(item.status)}</Badge>
                    {unread ? <span className="notif-dot" aria-label="Unread" /> : null}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
