'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type Intern = {
  id: string;
  status: string;
  updatedAt: string;
  vacancy: { title: string; department: { name: string } };
  student: {
    fullName: string;
    email: string;
    student: {
      studentIdNo: string | null;
      institution: string;
      program: string;
      department: string;
      level: number;
      phone: string | null;
    } | null;
  };
  evaluation: { status: string; universitySubmission: { id: string } | null } | null;
  certificate: { id: string; certificateNo: string; issuedAt: string; status?: 'VALID' | 'REVOKED' } | null;
  review: { id: string; overallRating: number } | null;
};

function FeedbackForm({ reviewId, current, onDone }: { reviewId: string; current: string | null; onDone: () => Promise<void> }) {
  const [value, setValue] = useState(current ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('/api/reviews', { method: 'PATCH', json: { id: reviewId, hrFeedback: value } });
      await onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not save feedback');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={save}>
      {err && <div className="alert error">{err}</div>}
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`fb-${reviewId}`}>Public response to the student’s review</label>
        <textarea id={`fb-${reviewId}`} className="input" rows={2} maxLength={2000} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Thank the student or share how you will improve…" />
      </div>
      <button className="btn btn-primary" disabled={busy || value.trim().length < 2}>{busy ? 'Saving…' : 'Save feedback'}</button>
    </form>
  );
}

function CertificateForm({ applicationId, onDone }: { applicationId: string; onDone: () => Promise<void> }) {
  const [duration, setDuration] = useState('12 Weeks');
  const [completionDate, setCompletionDate] = useState(new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function issue(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await api('/api/certificates', {
        method: 'POST',
        json: { applicationId, duration, completionDate, remarks },
      });
      await onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not issue certificate');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={issue}>
      {err && <div className="alert error">{err}</div>}
      <div className="grid-2">
        <div className="field">
          <label htmlFor={`dur-${applicationId}`}>Internship duration</label>
          <input id={`dur-${applicationId}`} className="input" required minLength={2} maxLength={80} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor={`date-${applicationId}`}>Completion date</label>
          <input id={`date-${applicationId}`} className="input" type="date" required value={completionDate} onChange={(e) => setCompletionDate(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`rem-${applicationId}`}>Remarks (optional)</label>
        <textarea id={`rem-${applicationId}`} className="input" rows={2} maxLength={1000} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
      </div>
      <p className="hint" style={{ margin: 0 }}>Certificate will include organization name/logo, HR name, signature and stamp from Organization Profile. Confirm details before issuing.</p>
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Issuing...' : 'Issue completion certificate'}</button>
    </form>
  );
}

export function CompanyInterns() {
  const [rows, setRows] = useState<Intern[] | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string | null>>({});
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [apps, revs] = await Promise.all([
        api<{ applications: Intern[] }>('/api/applications'),
        api<{ reviews: { id: string; hrFeedback: string | null }[] }>('/api/reviews'),
      ]);
      setRows(apps.applications.filter((a) => a.status === 'ACCEPTED' || a.status === 'COMPLETED'));
      setFeedback(Object.fromEntries(revs.reviews.map((r) => [r.id, r.hrFeedback])));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load interns');
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const active = rows?.filter((r) => r.status === 'ACCEPTED').length ?? 0;
  const completed = rows?.filter((r) => r.status === 'COMPLETED').length ?? 0;

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Accepted Students &amp; Interns</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Monitor active interns, respond to their reviews and issue completion certificates.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="stats-grid">
        <div className="stat-card"><div className="stat-label">Active interns</div><div className="stat-val" style={{ color: 'var(--ok)' }}>{active}</div></div>
        <div className="stat-card"><div className="stat-label">Completed</div><div className="stat-val">{completed}</div></div>
      </section>

      {rows === null && [0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 170 }} />)}

      {rows?.length === 0 && !error && (
        <div className="empty card">
          <h3>No accepted interns yet</h3>
          <p>Shortlist and accept applicants to start tracking internships.</p>
          <Link href="/company/applications" className="btn btn-primary">Manage applications</Link>
        </div>
      )}

      {rows?.map((r) => (
        <article key={r.id} className="card stack">
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', margin: 0 }}>{r.student.fullName}</h2>
              <p className="small muted" style={{ margin: '.2rem 0 0' }}>
                {r.vacancy.title} · {r.vacancy.department.name}
              </p>
              {r.student.student && (
                <p className="hint" style={{ margin: '.15rem 0 0' }}>
                  {r.student.student.studentIdNo || 'No student ID'} · {r.student.student.program} · Level {r.student.student.level}
                  {r.student.student.phone ? ` · ${r.student.student.phone}` : ''}
                </p>
              )}
            </div>
            <div className="row" style={{ gap: '.4rem' }}>
              <span className={`badge ${r.status === 'ACCEPTED' ? 'ok' : 'lock'}`}>{r.status === 'ACCEPTED' ? 'Active intern' : 'Completed'}</span>
              <span className={`badge ${r.evaluation?.status === 'SUBMITTED' ? 'lock' : r.evaluation ? 'warn' : ''}`}>
                {r.evaluation?.status === 'SUBMITTED' ? '🔒 Evaluated' : r.evaluation ? 'Evaluation pending' : 'No evaluation'}
              </span>
              <Link className="btn" href={`/company/applications/${r.id}`}>Open workspace</Link>
            </div>
          </div>

          <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
            <Link className="btn" href="/company/evaluations">Evaluation report</Link>
            <Link className="btn" href="/company/reports">Weekly reports</Link>
            <Link className="btn" href="/company/attendance">Attendance</Link>
            {r.review && <span className="badge warn">Student review: {r.review.overallRating}/5</span>}
            {r.certificate && <span className="badge ok">Certificate {r.certificate.certificateNo}</span>}
          </div>

          {r.review && (
            <details>
              <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Respond to student review</summary>
              <div style={{ marginTop: '.6rem' }}>
                <FeedbackForm reviewId={r.review.id} current={feedback[r.review.id] ?? null} onDone={load} />
              </div>
            </details>
          )}

                    {!r.certificate ? (
            <details>
              <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Issue completion certificate</summary>
              <div style={{ marginTop: '.6rem' }}>
                <CertificateForm applicationId={r.id} onDone={load} />
              </div>
            </details>
          ) : (
            <div className={`alert ${r.certificate.status === 'REVOKED' ? 'warn' : 'ok'}`}>
              <div className="row" style={{ justifyContent: 'space-between', gap: '.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  {r.certificate.status === 'REVOKED' ? 'Certificate revoked' : 'Completion certificate issued'} on {fmtDate(r.certificate.issuedAt)} ? No. <span className="mono">{r.certificate.certificateNo}</span>.
                  <div className="small muted" style={{ marginTop: '.2rem' }}>
                    Status: <strong>{r.certificate.status === 'REVOKED' ? 'Revoked' : 'Valid'}</strong> ? <a href={`/verify/certificate/${encodeURIComponent(r.certificate.certificateNo)}`} target="_blank" rel="noreferrer">Public verification page / QR link</a>
                  </div>
                </div>
                <button
                  className={`btn ${r.certificate.status === 'REVOKED' ? 'btn-primary' : ''}`}
                  type="button"
                  onClick={async () => {
                    const next = r.certificate?.status === 'REVOKED' ? 'VALID' : 'REVOKED';
                    const reasonInput = next === 'REVOKED' ? window.prompt('Reason for revoking this certificate (optional):') : '';
                    if (next === 'REVOKED' && reasonInput === null) return;
                    const reason = reasonInput ?? '';
                    try {
                      await api('/api/certificates', { method: 'PATCH', json: { id: r.certificate!.id, status: next, reason } });
                      await load();
                    } catch (e) {
                      alert(e instanceof Error ? e.message : 'Could not update certificate status');
                    }
                  }}
                >
                  {r.certificate.status === 'REVOKED' ? 'Mark as Valid' : 'Revoke certificate'}
                </button>
              </div>
            </div>
          )}        </article>
      ))}
    </div>
  );
}
