'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';

type Completeness = {
  percentage: number;
  completedCount: number;
  totalCount: number;
  missingFields: { key: string; label: string }[];
  isComplete: boolean;
};

type Company = {
  id: string;
  name: string;
  publicationStatus: string;
  verificationStatus: string;
  publishedAt: string | null;
  industry: string;
  city: string;
  region: string;
  address: string | null;
  officialEmail: string | null;
  phone: string | null;
};

type Data = { company: Company; completeness: Completeness };

const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Draft',
  INCOMPLETE: 'Incomplete',
  READY_FOR_REVIEW: 'Ready for review',
  PUBLISHED: 'Published',
  UNPUBLISHED: 'Unpublished',
};

const STATUS_BADGE: Record<string, string> = {
  DRAFT: 'warn',
  INCOMPLETE: 'danger',
  READY_FOR_REVIEW: 'warn',
  PUBLISHED: 'ok',
  UNPUBLISHED: '',
};

export function PublishReview() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [accurate, setAccurate] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api<Data>('/api/company'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load organization profile');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(action: 'SUBMIT_FOR_REVIEW' | 'PUBLISH' | 'UNPUBLISH') {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/api/company/publish', {
        method: 'POST',
        json: { action, termsAccepted: terms, confirmedAccurate: accurate },
      });
      setMsg(
        action === 'PUBLISH'
          ? 'Your organization is published and now visible to students.'
          : action === 'UNPUBLISH'
            ? 'Your organization has been unpublished and is hidden from students.'
            : 'Submitted for review. You can publish as soon as your profile is complete.',
      );
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update publication status');
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return error ? <div className="alert error" role="alert">{error}</div> : <div className="skeleton" style={{ height: 320 }} />;
  }

  const { company, completeness } = data;
  const published = company.publicationStatus === 'PUBLISHED';

  return (
    <div className="stack" style={{ maxWidth: 900 }}>
      <div>
        <h1 style={{ margin: 0 }}>Profile Review &amp; Publish</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Self-review your organization details, then publish to the Student Organization Directory.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert ok">{msg}</div>}

      <section className="card stack">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '.75rem' }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', margin: 0 }}>{company.name}</h2>
            <p className="small muted" style={{ margin: '.2rem 0 0' }}>
              {company.industry} · {[company.city, company.region].filter(Boolean).join(', ') || 'Location not set'}
            </p>
          </div>
          <div className="row" style={{ gap: '.4rem' }}>
            <span className={`badge ${STATUS_BADGE[company.publicationStatus] ?? ''}`}>{STATUS_LABEL[company.publicationStatus] ?? company.publicationStatus}</span>
            {company.verificationStatus === 'VERIFIED' && <span className="badge ok">✓ Verified</span>}
          </div>
        </div>

        <div>
          <div className="row small" style={{ justifyContent: 'space-between' }}>
            <strong>Profile completeness</strong>
            <span className="muted">{completeness.percentage}% ({completeness.completedCount}/{completeness.totalCount})</span>
          </div>
          <div className="progress-bar" style={{ marginTop: '.35rem' }} role="progressbar" aria-valuenow={completeness.percentage} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${completeness.percentage}%` }} />
          </div>
        </div>

        {completeness.isComplete ? (
          <div className="alert ok">✓ All required fields are complete. You can publish.</div>
        ) : (
          <div className="alert warn">
            <strong>Complete these required fields before publishing:</strong>
            <ul style={{ margin: '.4rem 0 0', paddingLeft: '1.2rem' }}>
              {completeness.missingFields.map((f) => <li key={f.key}>{f.label}</li>)}
            </ul>
            <div style={{ marginTop: '.6rem' }}>
              <Link href="/company/profile" className="btn">Edit organization profile →</Link>
            </div>
          </div>
        )}

        <div className="readonly-scores small">
          <div><span>Address</span><strong>{company.address || '—'}</strong></div>
          <div><span>Official email</span><strong>{company.officialEmail || '—'}</strong></div>
          <div><span>Official phone</span><strong>{company.phone || '—'}</strong></div>
        </div>
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{published ? 'Published' : 'Publish your organization'}</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Publishing makes your organization, opportunities and location visible to students. You can unpublish at any time.
        </p>

        {!published && (
          <>
            <label className="row" style={{ alignItems: 'flex-start', gap: '.55rem' }}>
              <input type="checkbox" checked={accurate} onChange={(e) => setAccurate(e.target.checked)} style={{ marginTop: '.25rem' }} />
              <span className="small">I confirm that all organization details, contact information and location are accurate.</span>
            </label>
            <label className="row" style={{ alignItems: 'flex-start', gap: '.55rem' }}>
              <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} style={{ marginTop: '.25rem' }} />
              <span className="small">I accept the platform terms for publishing organization information to students.</span>
            </label>
          </>
        )}

        <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
          {!published && (
            <button
              className="btn btn-primary"
              disabled={busy || !completeness.isComplete || !terms || !accurate}
              onClick={() => act('PUBLISH')}
            >
              {busy ? 'Saving…' : '🚀 Publish organization'}
            </button>
          )}
          {!published && (
            <button className="btn" disabled={busy || !completeness.isComplete} onClick={() => act('SUBMIT_FOR_REVIEW')}>
              Submit for review
            </button>
          )}
          {published && (
            <button className="btn btn-danger" disabled={busy} onClick={() => act('UNPUBLISH')}>
              Unpublish organization
            </button>
          )}
          <Link href="/company/profile" className="btn">Edit profile</Link>
        </div>
      </section>
    </div>
  );
}
