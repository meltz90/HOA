import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { Badge, formatLabel, toneFor } from './Badge';

type NotificationType = 'billing' | 'reservation' | 'request' | 'complaint' | 'announcement';

interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  detail: string;
  status: string;
  link: string;
  createdAt: string;
  notificationId?: string;
  isRead?: boolean;
}

interface NotificationResponse {
  items: NotificationItem[];
  generatedAt: string;
}

const READ_KEY = 'hoa_notifications_read';
const POLL_MS = 60_000;

const TYPE_ICON: Record<NotificationType, string> = {
  billing: '🧾',
  reservation: '📅',
  request: '🛠️',
  complaint: '⚠️',
  announcement: '📢',
};

const TYPE_LABEL: Record<NotificationType, string> = {
  billing: 'Billing',
  reservation: 'Reservation',
  request: 'Request',
  complaint: 'Complaint',
  announcement: 'Announcement',
};

function loadReadIds(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(READ_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function saveReadIds(ids: string[]) {
  localStorage.setItem(READ_KEY, JSON.stringify(ids));
}

function timeAgo(value: string): string {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  const minutes = Math.floor((Date.now() - time) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString();
}

export function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>(loadReadIds);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const result = await api<NotificationResponse>('/notifications');
      setItems(result.items);
      setReadIds((current) => {
        const valid = new Set(
          result.items.filter((item) => !item.notificationId).map((item) => item.id),
        );
        const next = current.filter((id) => valid.has(id));
        if (next.length !== current.length) saveReadIds(next);
        return next;
      });
    } catch {
      // A failed poll should not disturb the page; keep the last known items.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const isUnread = (item: NotificationItem) =>
    item.notificationId ? !item.isRead : !readIds.includes(item.id);

  const unread = items.filter(isUnread);
  const badge = unread.length;
  const unreadTypes = new Set(unread.map((item) => item.type));

  const markAllRead = async () => {
    const computedIds = items.filter((item) => !item.notificationId).map((item) => item.id);
    const next = [...new Set([...readIds, ...computedIds])];
    saveReadIds(next);
    setReadIds(next);

    if (items.some((item) => item.notificationId && !item.isRead)) {
      try {
        await api('/notifications/read-all', { method: 'POST' });
        setItems((current) =>
          current.map((item) =>
            item.notificationId ? { ...item, isRead: true, status: 'READ' } : item,
          ),
        );
      } catch {
        // keep local state; the next poll will refresh it
      }
    }
  };

  const openItem = async (item: NotificationItem) => {
    if (item.notificationId) {
      if (!item.isRead) {
        try {
          await api(`/notifications/${item.notificationId}/read`, { method: 'POST' });
          setItems((current) =>
            current.map((row) =>
              row.id === item.id ? { ...row, isRead: true, status: 'READ' } : row,
            ),
          );
        } catch {
          // navigation still works if marking read failed
        }
      }
    } else if (!readIds.includes(item.id)) {
      const next = [...readIds, item.id];
      saveReadIds(next);
      setReadIds(next);
    }
    setOpen(false);
    navigate(item.link);
  };

  return (
    <div className="notif">
      <button
        type="button"
        className={`notif-bell ${open ? 'is-open' : ''}`}
        aria-label={badge > 0 ? `Notifications (${badge} unread)` : 'Notifications'}
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          if (!open) load();
        }}
      >
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true">
          <path
            d="M12 3a6 6 0 0 0-6 6v3.2l-1.4 2.8a1 1 0 0 0 .9 1.5h13a1 1 0 0 0 .9-1.5L18 12.2V9a6 6 0 0 0-6-6Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 19a2.5 2.5 0 0 0 5 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          />
        </svg>
        {badge > 0 ? <span className="notif-badge">{badge > 99 ? '99+' : badge}</span> : null}
      </button>

      {open ? (
        <>
          <div className="notif-backdrop" onClick={() => setOpen(false)} />
          <div className="notif-panel" role="dialog" aria-label="Notifications">
            <div className="notif-head">
              <div>
                <strong>Notifications</strong>
                <span>{badge > 0 ? `${badge} unread` : 'All caught up'}</span>
              </div>
              {badge > 0 ? (
                <button type="button" className="notif-mark" onClick={markAllRead}>
                  Mark all read
                </button>
              ) : null}
            </div>

            {items.length > 0 ? (
              <div className="notif-types">
                {(
                  [
                    'announcement',
                    'billing',
                    'reservation',
                    'request',
                    'complaint',
                  ] as NotificationType[]
                ).map((type) => {
                    const count = unread.filter((item) => item.type === type).length;
                    if (count === 0 && !items.some((item) => item.type === type)) return null;
                    return (
                      <span
                        key={type}
                        className={`notif-type ${unreadTypes.has(type) ? 'is-unread' : ''}`}
                      >
                        <span aria-hidden="true">{TYPE_ICON[type]}</span>
                        {TYPE_LABEL[type]}
                        <b>{count}</b>
                      </span>
                    );
                  })}
              </div>
            ) : null}

            <div className="notif-body">
              {loading && items.length === 0 ? (
                <div className="notif-empty">Loading notifications…</div>
              ) : items.length === 0 ? (
                <div className="notif-empty">
                  <span aria-hidden="true">✅</span>
                  You're all caught up.
                </div>
              ) : (
                items.map((item) => {
                  const unreadItem = isUnread(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`notif-item ${unreadItem ? 'is-unread' : ''}`}
                      onClick={() => void openItem(item)}
                    >
                      <span className={`notif-icon notif-icon-${item.type}`} aria-hidden="true">
                        {TYPE_ICON[item.type]}
                      </span>
                      <span className="notif-text">
                        <span className="notif-title">{item.title}</span>
                        <span className="notif-detail">{item.detail}</span>
                      </span>
                      <span className="notif-meta">
                        <span className="notif-time">{timeAgo(item.createdAt)}</span>
                        <Badge tone={toneFor(item.status)}>{formatLabel(item.status)}</Badge>
                      </span>
                      {unreadItem ? <span className="notif-dot" aria-label="Unread" /> : null}
                    </button>
                  );
                })
              )}
            </div>

            <div className="notif-foot">
              <span>Updates automatically · new items appear here</span>
              <button
                type="button"
                className="notif-mark"
                onClick={() => {
                  setOpen(false);
                  navigate('/notifications');
                }}
              >
                View all notifications
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
