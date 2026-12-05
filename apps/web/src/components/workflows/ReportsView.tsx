'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Role } from '@internlink/shared';
import { api, fmtDate } from '@/lib/client';
import { uploadDocument } from '@/lib/upload-client';

type Report = {
  id: string;
  weekNumber: number;
  periodStart: string;
  periodEnd: string;
  activities: string;
  skillsAcquired: string;
  challenges: string;
  lessonsLearned: string;
  comments: string;
  status: 'PENDING' | 'APPROVED' | 'CORRECTIONS_REQUESTED';
  hrRemarks: string | null;
  reviewedAt: string | null;
  attachmentDocId: string | null;
  student: { fullName: string; student: { studentIdNo: string | null; program: string } | null };
  application: { id: string; status: string; vacancy: { title: string; company: { name: string } } };
};

type Internship = { id: string; status: string; vacancy: { title: string; company: { name: string } } };

const day = (d: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(d));

const STATUS: Record<Report['status'], { badge: string; label: string }> = {
  PENDING: { badge: 'warn', label: 'Pending review' },
  APPROVED: { badge: 'ok', label: 'Approved' },
  CORRECTIONS_REQUESTED: { badge: 'danger', label: 'Corrections requested' },
};

function ReportReview({ report, onDone }: { report: Report; onDone: () => Promise<void> }) {
  const [remarks, setRemarks] = useState(report.hrRemarks ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function decide(status: 'APPROVED' | 'CORRECTIONS_REQUESTED') {
    setBusy(true);
    setErr('');
    try {
      await api(`/api/weekly-reports/${report.id}`, {
        method: 'PATCH',
        json: { status, hrRemarks: remarks },
      });
      await onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save review');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: '.8rem' }}>
      {err && <div className="alert error">{err}</div>}
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`remarks-${report.id}`}>HR remarks <span className="hint">(required, min 2 characters)</span></label>
        <textarea
          id={`remarks-${report.id}`}
          className="input"
          rows={2}
          maxLength={2000}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Feedback for the student…"
        />
      </div>
      <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
        <button className="btn btn-primary" disabled={busy || remarks.trim().length < 2} onClick={() => decide('APPROVED')}>
          ✓ Approve
        </button>
        <button className="btn" disabled={busy || remarks.trim().length < 2} onClick={() => decide('CORRECTIONS_REQUESTED')}>
          Request corrections
        </button>
      </div>
    </div>
  );
}

export function ReportsView({ role }: { role: Role }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [internships, setInternships] = useState<Internship[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [applicationId, setApplicationId] = useState('');
  const [weekNumber, setWeekNumber] = useState('');
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [activities, setActivities] = useState('');
  const [skillsAcquired, setSkillsAcquired] = useState('');
  const [challenges, setChallenges] = useState('');
  const [lessonsLearned, setLessonsLearned] = useState('');
  const [comments, setComments] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, e] = await Promise.all([
        api<{ reports: Report[] }>('/api/weekly-reports'),
        role === 'STUDENT'
          ? api<{ items: Internship[] }>('/api/evaluations')
          : Promise.resolve({ items: [] as Internship[] }),
      ]);
      setReports(r.reports);
      setInternships(e.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load weekly reports');
      setReports([]);
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const attachmentDocId = file ? await uploadDocument(file, 'WEEKLY_REPORT_ATTACHMENT') : undefined;
      await api('/api/weekly-reports', {
        method: 'POST',
        json: {
          applicationId,
          weekNumber: Number(weekNumber),
          periodStart,
          periodEnd,
          activities,
          skillsAcquired,
          challenges,
          lessonsLearned,
          comments,
          ...(attachmentDocId ? { attachmentDocId } : {}),
        },
      });
      setMsg('Weekly report submitted for HR review.');
      setWeekNumber('');
      setPeriodStart('');
      setPeriodEnd('');
      setActivities('');
      setSkillsAcquired('');
      setChallenges('');
      setLessonsLearned('');
      setComments('');
      setFile(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit report');
    } finally {
      setBusy(false);
    }
  }

  const pending = reports?.filter((r) => r.status === 'PENDING').length ?? 0;

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Weekly Progress Reports</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          {role === 'STUDENT'
            ? 'Record what you did each week during your attachment. HR reviews every report.'
            : `Review intern submissions, approve them or request corrections.${pending ? ` ${pending} awaiting review.` : ''}`}
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert ok">{msg}</div>}

      {role === 'STUDENT' && (
        <section className="card stack">
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Submit a weekly report</h2>
          {internships.length === 0 ? (
            <p className="muted small">
              Weekly reports open once an internship is accepted. <Link href="/student/applications">View your applications</Link>.
            </p>
          ) : (
            <form className="stack" onSubmit={submit}>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="wr-app">Internship</label>
                  <select id="wr-app" className="input" required value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
                    <option value="">Select an internship…</option>
                    {internships.map((i) => (
                      <option key={i.id} value={i.id}>{i.vacancy.company.name} — {i.vacancy.title}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="wr-week">Week number</label>
                  <input id="wr-week" className="input" type="number" min={1} max={52} required value={weekNumber} onChange={(e) => setWeekNumber(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="wr-start">Period start</label>
                  <input id="wr-start" className="input" type="date" required value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="wr-end">Period end</label>
                  <input id="wr-end" className="input" type="date" required value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} />
                </div>
              </div>
              <div className="field">
                <label htmlFor="wr-activities">Activities performed</label>
                <textarea id="wr-activities" className="input" rows={4} required minLength={10} maxLength={4000} value={activities} onChange={(e) => setActivities(e.target.value)} placeholder="Describe the tasks and activities you worked on this week…" />
              </div>
              <div className="field">
                <label htmlFor="wr-skills">Skills acquired</label>
                <textarea id="wr-skills" className="input" rows={2} maxLength={1500} value={skillsAcquired} onChange={(e) => setSkillsAcquired(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="wr-challenges">Challenges</label>
                <textarea id="wr-challenges" className="input" rows={2} maxLength={1500} value={challenges} onChange={(e) => setChallenges(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="wr-lessons">Lessons learned</label>
                <textarea id="wr-lessons" className="input" rows={2} maxLength={1500} value={lessonsLearned} onChange={(e) => setLessonsLearned(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="wr-comments">Additional comments</label>
                <textarea id="wr-comments" className="input" rows={2} maxLength={1500} value={comments} onChange={(e) => setComments(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="wr-file">Attachment (optional, max 4 MB)</label>
                <input id="wr-file" className="input" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit weekly report'}</button>
            </form>
          )}
        </section>
      )}

      {reports === null && [0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 130 }} />)}

      {reports?.length === 0 && !error && (
        <div className="empty card">
          <h3>No weekly reports yet</h3>
          <p>{role === 'STUDENT' ? 'Submit your first report using the form above.' : 'Reports appear here when interns submit them.'}</p>
        </div>
      )}

      {reports?.map((r) => {
        const meta = STATUS[r.status];
        return (
          <article key={r.id} className="card stack">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: '.75rem' }}>
              <div>
                <h2 style={{ fontSize: '1.1rem', margin: 0 }}>
                  Week {r.weekNumber} — {role === 'STUDENT' ? r.application.vacancy.company.name : r.student.fullName}
                </h2>
                <p className="small muted" style={{ margin: '.2rem 0 0' }}>
                  {day(r.periodStart)} – {day(r.periodEnd)} · {r.application.vacancy.title}
                </p>
                {role === 'COMPANY' && r.student.student && (
                  <p className="hint" style={{ margin: '.15rem 0 0' }}>{r.student.student.studentIdNo || 'No ID'} · {r.student.student.program}</p>
                )}
              </div>
              <div className="row" style={{ gap: '.4rem' }}>
                <span className={`badge ${meta.badge}`}>{meta.label}</span>
                <Link className="btn" href={role === 'STUDENT' ? `/student/applications/${r.application.id}` : `/company/applications/${r.application.id}`}>Open</Link>
              </div>
            </div>

            <details>
              <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>View report contents</summary>
              <div className="stack" style={{ marginTop: '.6rem' }}>
                <div><strong className="small">Activities</strong><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.15rem 0 0' }}>{r.activities}</p></div>
                {r.skillsAcquired && <div><strong className="small">Skills acquired</strong><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.15rem 0 0' }}>{r.skillsAcquired}</p></div>}
                {r.challenges && <div><strong className="small">Challenges</strong><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.15rem 0 0' }}>{r.challenges}</p></div>}
                {r.lessonsLearned && <div><strong className="small">Lessons learned</strong><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.15rem 0 0' }}>{r.lessonsLearned}</p></div>}
                {r.comments && <div><strong className="small">Student comments</strong><p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.15rem 0 0' }}>{r.comments}</p></div>}
                {r.attachmentDocId && <a className="btn" href={`/api/documents/${r.attachmentDocId}`} target="_blank" rel="noreferrer">⬇ Download attachment</a>}
              </div>
            </details>

            {r.status !== 'PENDING' && (
              <div className="small" style={{ borderTop: '1px solid var(--line)', paddingTop: '.6rem' }}>
                <strong>HR remarks:</strong> {r.hrRemarks}
                {r.reviewedAt && <span className="hint"> · {fmtDate(r.reviewedAt)}</span>}
              </div>
            )}

            {role === 'COMPANY' && r.status === 'PENDING' && <ReportReview report={r} onDone={load} />}
          </article>
        );
      })}
    </div>
  );
}
