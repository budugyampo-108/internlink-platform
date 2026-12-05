'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Role } from '@internlink/shared';
import { api, fmtDate } from '@/lib/client';

type Conversation = {
  applicationId: string;
  status: string;
  vacancyTitle: string;
  counterpartName: string;
  counterpartSub: string;
  lastMessage: { body: string; createdAt: string } | null;
  unreadCount: number;
};

export function MessagesInboxView({ role }: { role: Role }) {
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ conversations: Conversation[] }>('/api/messages')
      .then((r) => setConversations(r.conversations))
      .catch((e) => {
        setError(e instanceof Error ? e.message : 'Could not load messages');
        setConversations([]);
      });
  }, []);

  const base = role === 'STUDENT' ? '/student/applications' : '/company/applications';

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Messages</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Direct conversations linked to your internship applications.
        </p>
      </div>

      {error && <div className="alert error">{error}</div>}
      {conversations === null && [0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 86 }} />)}

      {conversations?.length === 0 && !error && (
        <div className="empty card">
          <h3>No conversations yet</h3>
          <p>
            {role === 'STUDENT'
              ? 'Conversations start automatically when you apply for an internship opportunity.'
              : 'Conversations appear here as students apply to your opportunities.'}
          </p>
        </div>
      )}

      {conversations?.map((c) => (
        <Link
          key={c.applicationId}
          href={`${base}/${c.applicationId}`}
          className="card"
          style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
        >
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="row" style={{ gap: '.5rem' }}>
                <strong>{c.counterpartName}</strong>
                {c.unreadCount > 0 && <span className="badge danger">{c.unreadCount} unread</span>}
                <span className="badge">{c.status}</span>
              </div>
              <div className="small muted">{c.counterpartSub}</div>
              <div className="small" style={{ marginTop: '.35rem', color: c.lastMessage ? 'var(--ink)' : 'var(--ink-soft)' }}>
                {c.lastMessage ? c.lastMessage.body.slice(0, 120) : 'No messages yet — click to send a message'}
              </div>
            </div>
            <div className="small muted" style={{ textAlign: 'right' }}>
              {c.lastMessage && <div>{fmtDate(c.lastMessage.createdAt)}</div>}
              <span className="btn btn-primary" style={{ marginTop: '.35rem' }}>Open Chat →</span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}
