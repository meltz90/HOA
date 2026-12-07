import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Badge, formatLabel, toneFor } from '../components/Badge';
import { formatDateTime } from '../lib/reservations';

interface Announcement {
  id: string;
  title: string;
  summary: string | null;
  body: string;
  category: string;
  audience: string;
  pinned: boolean;
  status: string;
  imageUrl: string | null;
  attachmentUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  publishedBy?: { firstName: string; lastName: string } | null;
}

interface DeliveryLog {
  id: string;
  announcementTitle: string;
  channel: string;
  status: string;
  targeted: number;
  generated: number;
  error: string | null;
  createdAt: string;
}

export function AnnouncementDetail() {
  const { id } = useParams();
  const { can } = useAuth();
  const canManage = can('announcements.manage');

  const [item, setItem] = useState<Announcement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [delivery, setDelivery] = useState<DeliveryLog[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<Announcement>(`/announcements/${id}`)
      .then((response) => {
        if (active) setItem(response);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Unable to load the announcement');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    if (canManage) {
      api<{ items: DeliveryLog[] }>(`/notifications/audit?announcementId=${encodeURIComponent(id ?? '')}`)
        .then((response) => {
          if (active) setDelivery(response.items);
        })
        .catch(() => undefined);
    }

    return () => {
      active = false;
    };
  }, [id, canManage]);

  if (loading) {
    return (
      <div className="loading-box">
        <div className="spinner" />
      </div>
    );
  }

  if (error || !item) {
    return (
      <div>
        <div className="alert alert-error">{error || 'Announcement not found.'}</div>
        <Link to="/announcements" className="btn btn-ghost">
          Back to announcements
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Announcement</h1>
          <p>Published community notice.</p>
        </div>
        <Link to="/announcements" className="btn btn-ghost">
          Back to announcements
        </Link>
      </div>

      <article className="card card-pad announcement-detail">
        <div className="announcement-head">
          <div>
            <Badge tone="info">{item.category}</Badge>
            {item.pinned ? <Badge tone="warning">Pinned</Badge> : null}
            {canManage ? (
              <Badge tone={toneFor(item.status)}>{formatLabel(item.status)}</Badge>
            ) : null}
          </div>
          <h2>{item.title}</h2>
          <div className="muted announcement-meta">
            {item.publishedAt ? `Published ${formatDateTime(item.publishedAt)}` : 'Not published'}
            {item.publishedBy
              ? ` · by ${item.publishedBy.firstName} ${item.publishedBy.lastName}`
              : ''}
            {' · '}Audience: {formatLabel(item.audience)}
          </div>
        </div>

        {item.imageUrl ? (
          <img className="announcement-image" src={item.imageUrl} alt={item.title} />
        ) : null}

        {item.summary ? <p className="announcement-summary">{item.summary}</p> : null}
        <div className="announcement-body pre-line">{item.body}</div>

        {item.attachmentUrl ? (
          <a
            className="btn btn-ghost"
            href={item.attachmentUrl}
            target="_blank"
            rel="noreferrer"
          >
            📎 View attached file
          </a>
        ) : null}
      </article>

      {canManage ? (
        <div className="card card-pad" style={{ marginTop: 16 }}>
          <h3 className="section-title" style={{ marginTop: 0 }}>
            Notification delivery
          </h3>
          {delivery.length === 0 ? (
            <div className="empty">No notifications were generated for this announcement.</div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Channel</th>
                    <th>Status</th>
                    <th>Targeted</th>
                    <th>Generated</th>
                    <th>When</th>
                    <th>Error</th>
                  </tr>
                </thead>
                <tbody>
                  {delivery.map((log) => (
                    <tr key={log.id}>
                      <td>{log.channel}</td>
                      <td>
                        <Badge tone={log.status === 'SENT' ? 'success' : 'danger'}>
                          {log.status}
                        </Badge>
                      </td>
                      <td>{log.targeted}</td>
                      <td>{log.generated}</td>
                      <td>{formatDateTime(log.createdAt)}</td>
                      <td className="muted">{log.error ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
