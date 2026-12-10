'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';

type Application = {
  id: string;
  status: string;
  vacancy: { title: string; company: { name: string } };
  review: { id: string; overallRating: number } | null;
  certificate: { id: string; certificateNo: string; issuedAt: string } | null;
};

type Review = {
  id: string;
  learningRating: number;
  environmentRating: number;
  supervisionRating: number;
  developmentRating: number;
  overallRating: number;
  comment: string;
  hrFeedback: string | null;
  createdAt: string;
  company: { name: string; industry: string };
  application: { vacancy: { title: string } };
};

type Certificate = {
  id: string;
  certificateNo: string;
  duration: string;
  completionDate: string;
  issuedAt: string;
  issuedByName: string;
  remarks: string | null;
  status?: 'VALID' | 'REVOKED';
  student: { fullName: string };
  company: { name: string; logoUrl: string | null; signatureUrl?: string | null; stampUrl?: string | null; city: string; region: string };
  application: { vacancy: { title: string; department: { name: string } } };
};

const RATINGS = [
  { key: 'learningRating', label: 'Learning opportunities' },
  { key: 'environmentRating', label: 'Work environment' },
  { key: 'supervisionRating', label: 'Supervision & mentorship' },
  { key: 'developmentRating', label: 'Professional development' },
  { key: 'overallRating', label: 'Overall experience' },
] as const;

type RatingKey = (typeof RATINGS)[number]['key'];

const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n));

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function printCertificate(c: Certificate) {
  const w = window.open('', '_blank', 'width=1000,height=760');
  if (!w) return;
  const place = [c.company.city, c.company.region].filter(Boolean).join(', ');
  w.document.write(`<!doctype html><html><head><title>${escapeHtml(c.certificateNo)}</title><style>
    body{font-family:Georgia,'Times New Roman',serif;color:#0f172a;padding:48px;background:#fff}
    .frame{border:8px double #4338ca;padding:48px;text-align:center}
    .org{font-size:22px;font-weight:700;letter-spacing:.04em}
    .muted{color:#475569;font-size:13px}
    h1{font-size:30px;letter-spacing:.12em;margin:28px 0 6px;text-transform:uppercase}
    .name{font-size:34px;font-weight:700;margin:26px 0 8px}
    .body{font-size:16px;line-height:1.7;max-width:640px;margin:0 auto}
    .meta{display:flex;justify-content:space-between;margin-top:52px;font-size:13px;color:#475569}
    .sig{border-top:1px solid #94a3b8;padding-top:6px;min-width:220px}
    .no{margin-top:34px;font-size:12px;color:#64748b}
  </style></head><body><div class="frame">
    <div class="org">${escapeHtml(c.company.name)}</div>
    <div class="muted">${escapeHtml(place || 'Ghana')}</div>
    <h1>Certificate of Completion</h1>
    <div class="muted">This is to certify that</div>
    <div class="name">${escapeHtml(c.student.fullName)}</div>
    <div class="body">successfully completed an internship attachment in the <strong>${escapeHtml(c.application.vacancy.department.name)}</strong> department as a <strong>${escapeHtml(c.application.vacancy.title)}</strong> for a period of <strong>${escapeHtml(c.duration)}</strong>, completing on <strong>${escapeHtml(new Date(c.completionDate).toDateString())}</strong>.</div>
    ${c.remarks ? `<p class="body">${escapeHtml(c.remarks)}</p>` : ''}
    <div class="meta"><div class="sig">${escapeHtml(c.issuedByName)}<br/>Authorized Signatory</div><div class="sig">Date issued: ${escapeHtml(new Date(c.issuedAt).toDateString())}</div></div>
    <div class="no">Certificate No. ${escapeHtml(c.certificateNo)}</div>
  </div></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

export function StudentReviews() {
  const [apps, setApps] = useState<Application[] | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [applicationId, setApplicationId] = useState('');
  const [ratings, setRatings] = useState<Record<RatingKey, number>>({
    learningRating: 5,
    environmentRating: 5,
    supervisionRating: 5,
    developmentRating: 5,
    overallRating: 5,
  });
  const [comment, setComment] = useState('');

  const load = useCallback(async () => {
    try {
      const [a, r, c] = await Promise.all([
        api<{ applications: Application[] }>('/api/applications'),
        api<{ reviews: Review[] }>('/api/reviews'),
        api<{ certificates: Certificate[] }>('/api/certificates'),
      ]);
      setApps(a.applications.filter((x) => x.status === 'ACCEPTED' || x.status === 'COMPLETED'));
      setReviews(r.reviews);
      setCertificates(c.certificates);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load reviews');
      setApps([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await api('/api/reviews', { method: 'POST', json: { applicationId, ...ratings, comment } });
      setMsg('Thank you — your internship review has been saved.');
      setComment('');
      await load();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Could not submit review');
    } finally {
      setBusy(false);
    }
  }

  const completed = apps?.filter((a) => a.status === 'COMPLETED').length ?? 0;

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Feedback &amp; Reviews</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Rate your internship experience and view certificates issued by your organization.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {msg && <div className="alert ok">{msg}</div>}

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Rate your internship</h2>
        {apps === null ? (
          <div className="skeleton" style={{ height: 160 }} />
        ) : apps.length === 0 ? (
          <p className="muted small">
            Reviews open once an internship is accepted or completed. <Link href="/student/applications">View applications</Link>.
          </p>
        ) : (
          <form className="stack" onSubmit={submit}>
            <div className="field">
              <label htmlFor="rev-app">Internship</label>
              <select id="rev-app" className="input" required value={applicationId} onChange={(e) => setApplicationId(e.target.value)}>
                <option value="">Select an internship…</option>
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.vacancy.company.name} — {a.vacancy.title}{a.review ? ` (already rated ${a.review.overallRating}/5)` : ''}
                  </option>
                ))}
              </select>
              {completed > 0 && <span className="hint">{completed} completed internship(s) ready for feedback.</span>}
            </div>

            <div className="grid-2">
              {RATINGS.map((r) => (
                <div key={r.key} className="field">
                  <label htmlFor={`rate-${r.key}`}>{r.label}</label>
                  <select
                    id={`rate-${r.key}`}
                    className="input"
                    value={ratings[r.key]}
                    onChange={(e) => setRatings((s) => ({ ...s, [r.key]: Number(e.target.value) }))}
                  >
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} — {stars(n)}</option>)}
                  </select>
                </div>
              ))}
            </div>

            <div className="field">
              <label htmlFor="rev-comment">Your review</label>
              <textarea id="rev-comment" className="input" rows={4} required minLength={5} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="What did you learn? How was supervision and the work environment?" />
            </div>
            <p className="hint" style={{ margin: 0 }}>Submitting again for the same internship updates your existing review.</p>
            <button className="btn btn-primary" disabled={busy || !applicationId}>{busy ? 'Saving…' : 'Submit review'}</button>
          </form>
        )}
      </section>

      <section className="card stack">
        <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Your reviews</h2>
        {reviews.length === 0 ? (
          <p className="muted small">You have not reviewed an internship yet.</p>
        ) : (
          reviews.map((r) => (
            <article key={r.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '.8rem' }}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{r.company.name}</strong>
                  <div className="hint">{r.application.vacancy.title} · {r.company.industry}</div>
                </div>
                <span className="badge warn">{stars(r.overallRating)}</span>
              </div>
              <div className="small muted" style={{ marginTop: '.35rem' }}>
                Learning {r.learningRating}/5 · Environment {r.environmentRating}/5 · Supervision {r.supervisionRating}/5 · Development {r.developmentRating}/5
              </div>
              <p className="small" style={{ whiteSpace: 'pre-wrap', margin: '.4rem 0 0' }}>{r.comment}</p>
              {r.hrFeedback && (
                <div className="alert info" style={{ marginTop: '.5rem' }}>
                  <strong>Organization response:</strong> {r.hrFeedback}
                </div>
              )}
              <div className="hint">{fmtDate(r.createdAt)}</div>
            </article>
          ))
        )}
      </section>

      <section className="stack">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Internship completion certificates</h2>
            <p className="muted small" style={{ margin: '.2rem 0 0' }}>Issued by your organization after completion.</p>
          </div>
        </div>
        {certificates.length === 0 ? (
          <div className="empty card">
            <h3>No certificates yet</h3>
            <p>Your organization can issue a completion certificate from their interns page.</p>
          </div>
        ) : (
          certificates.map((c) => (
            <article key={c.id} className="card stack">
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <strong>{c.company.name}</strong>
                  <div className="hint">{c.application.vacancy.title} · {c.application.vacancy.department.name}</div>
                  <div className="small" style={{ marginTop: '.3rem' }}>
                    Certificate No. <span className="mono">{c.certificateNo}</span>
                  </div>
                </div>
                <button className="btn btn-primary" onClick={() => printCertificate(c)}>🖨 Print certificate</button>
              </div>
              <div className="readonly-scores small">
                <div><span>Duration</span><strong>{c.duration}</strong></div>
                <div><span>Completion date</span><strong>{new Date(c.completionDate).toDateString()}</strong></div>
                <div><span>Issued by</span><strong>{c.issuedByName}</strong></div>
                <div><span>Issued</span><strong>{fmtDate(c.issuedAt)}</strong></div>
              </div>
              {c.remarks && <p className="small" style={{ margin: 0 }}>{c.remarks}</p>}
              <div className="row" style={{ justifyContent: 'space-between', gap: '.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div className="row" style={{ gap: '.75rem', alignItems: 'center' }}>
                  {c.company.signatureUrl ? <img src={c.company.signatureUrl} alt="HR signature" style={{ height: 44, objectFit: 'contain' }} /> : <span className="small muted">Signature on file</span>}
                  {c.company.stampUrl ? <img src={c.company.stampUrl} alt="Company stamp" style={{ height: 56, width: 56, objectFit: 'contain' }} /> : null}
                </div>
                <div className="small muted" style={{ maxWidth: 320, textAlign: 'right' }}>Secure PDF includes a QR code for public verification.</div>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
