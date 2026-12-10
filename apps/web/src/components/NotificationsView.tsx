'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: string;
};

export function NotificationsView() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<{ notifications: Notification[]; unreadCount: number }>('/api/notifications');
      setItems(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notifications');
      setItems([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function markRead(id?: string) {
    await api('/api/notifications', {
      method: 'PATCH',
      json: id ? { id } : { markAllRead: true },
    });
    await load();
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 style={{ margin: 0 }}>Notifications</h1>
          <p className="muted small" style={{ margin: '.2rem 0 0' }}>
            {unreadCount} unread notification(s)
          </p>
        </div>
        {unreadCount > 0 && (
          <button className="btn" onClick={() => markRead()}>✓ Mark all as read</button>
        )}
      </div>

      {error && <div className="alert error">{error}</div>}
      {items === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 80 }} />)}

      {items?.length === 0 && !error && (
        <div className="empty card">
          <h3>All caught up!</h3>
          <p>You have no notifications right now.</p>
        </div>
      )}

      {items?.map((n) => (
        <article
          key={n.id}
          className="card"
          style={{
            borderLeft: n.isRead ? '3px solid var(--line)' : '4px solid var(--brand)',
            background: n.isRead ? 'var(--surface)' : '#f8faff',
          }}
        >
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <strong>{n.title}</strong>
              {!n.isRead && <span className="badge ok" style={{ marginLeft: '.5rem' }}>New</span>}
              <p className="small muted" style={{ margin: '.3rem 0' }}>{n.body}</p>
              <span className="hint">{fmtDate(n.createdAt)}</span>
            </div>
            <div className="row" style={{ gap: '.4rem' }}>
              {n.link && (
                <Link href={n.link} className="btn btn-primary" onClick={() => !n.isRead && markRead(n.id)}>
                  Open ?
                </Link>
              )}
              {!n.isRead && (
                <button className="btn btn-ghost" onClick={() => markRead(n.id)}>Mark read</button>
              )}
              <button
                className="btn btn-ghost"
                style={{ color: 'var(--danger, #b91c1c)' }}
                onClick={async () => {
                  if (!confirm('Delete this notification?')) return;
                  await api(`/api/notifications/${n.id}`, { method: 'DELETE' });
                  await load();
                }}
              >Delete</button>            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
