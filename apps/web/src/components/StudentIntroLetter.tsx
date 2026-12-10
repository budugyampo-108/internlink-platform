"use client";
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, fmtDate } from '@/lib/client';
import { uploadDocument } from '@/lib/upload-client';

type Student = {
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

type Request = {
  id: string;
  targetCompany: string;
  targetDepartment: string;
  targetAddress: string;
  purpose: string;
  duration: string;
  status: 'DRAFT' | 'REQUESTED' | 'ISSUED';
  issuedDocId: string | null;
  createdAt: string;
};

const STATUS: Record<Request['status'], { badge: string; label: string }> = {
  DRAFT: { badge: 'warn', label: 'Draft' },
  REQUESTED: { badge: '', label: 'Requested' },
  ISSUED: { badge: 'ok', label: 'Issued' },
};

function IssuedUpload({ request, onDone }: { request: Request; onDone: () => Promise<void> }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (request.status === 'ISSUED') return <span className="small muted">Official copy on file</span>;
  return (
    <form
      className="row no-print"
      style={{ gap: '.4rem', alignItems: 'flex-end', flexWrap: 'wrap' }}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!file) return;
        setBusy(true);
        setErr('');
        try {
          const issuedDocId = await uploadDocument(file, 'INTRO_LETTER');
          await api('/api/intro-letters', { method: 'PATCH', json: { id: request.id, issuedDocId } });
          setFile(null);
          await onDone();
        } catch (error) {
          setErr(error instanceof Error ? error.message : 'Upload failed');
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="small" style={{ display: 'grid', gap: '.2rem' }}>
        <span className="muted">Upload signed/official copy</span>
        <input className="input" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <button className="btn" disabled={!file || busy}>{busy ? 'Uploading…' : 'Save official copy'}</button>
      {err && <span className="small" style={{ color: 'var(--danger)' }}>{err}</span>}
    </form>
  );
}

const empty = { targetCompany: '', targetDepartment: '', targetAddress: '', purpose: 'industrial attachment / internship training', duration: '8 weeks' };

function fmtLetterDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fmtDate(iso);
  return d.toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function refCode(request: Request) {
  const d = new Date(request.createdAt);
  const yr = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  const short = request.id.slice(-6).toUpperCase();
  return `DOS/${String(d.getMonth() + 1).padStart(2, '0')}/${String(yr).slice(-2)}/${short}`;
}

export function StudentIntroLetter() {
  const [student, setStudent] = useState<Student | null>(null);
  const [requests, setRequests] = useState<Request[]>([]);
  const [selected, setSelected] = useState<Request | null>(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api<{ requests: Request[]; student: Student }>('/api/intro-letters');
      setStudent(res.student);
      setRequests(res.requests);
      setSelected((prev) => res.requests.find((r) => r.id === prev?.id) ?? res.requests[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load introductory letter data');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await api<{ request: Request }>('/api/intro-letters', { method: 'POST', json: { ...form, status: 'DRAFT' } });
      setRequests((prev) => [res.request, ...prev]);
      setSelected(res.request);
      setForm(empty);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate letter');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Introductory Letter</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Generate a Pentecost University introductory letter in the official format, print it, and attach it to your application.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}

      <section className="card no-print">
        <h2 style={{ marginTop: 0 }}>Generate a new letter</h2>
        <form className="stack" onSubmit={generate}>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="targetCompany">Receiving company / organisation *</label>
              <input id="targetCompany" className="input" required maxLength={120} value={form.targetCompany} onChange={(e) => setForm({ ...form, targetCompany: e.target.value })} placeholder="e.g. MTN Ghana" />
            </div>
            <div className="field">
              <label htmlFor="targetDepartment">Department / office</label>
              <input id="targetDepartment" className="input" maxLength={120} value={form.targetDepartment} onChange={(e) => setForm({ ...form, targetDepartment: e.target.value })} placeholder="e.g. Human Resource Department" />
            </div>
          </div>
          <div className="field">
            <label htmlFor="targetAddress">Company address / location</label>
            <input id="targetAddress" className="input" maxLength={200} value={form.targetAddress} onChange={(e) => setForm({ ...form, targetAddress: e.target.value })} placeholder="e.g. Accra, Ghana" />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="duration">Attachment period</label>
              <input id="duration" className="input" maxLength={80} value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="e.g. June to August" />
            </div>
            <div className="field">
              <label htmlFor="purpose">Purpose</label>
              <input id="purpose" className="input" maxLength={200} value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} />
            </div>
          </div>
          <div>
            <button className="btn btn-primary" disabled={busy || !form.targetCompany.trim()}>{busy ? 'Generating…' : 'Generate letter'}</button>
          </div>
        </form>
      </section>

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="card no-print">
          <h2 style={{ marginTop: 0 }}>Your letters</h2>
          {requests.length === 0 ? (
            <p className="muted">No introductory letters yet. Generate one for the company you are applying to.</p>
          ) : (
            <div className="stack" style={{ gap: '.6rem' }}>
              {requests.map((r) => (
                <button
                  key={r.id}
                  className="list-row"
                  onClick={() => setSelected(r)}
                  style={{ textAlign: 'left', width: '100%', background: selected?.id === r.id ? 'var(--brand-soft, #eff6ff)' : undefined, borderColor: selected?.id === r.id ? 'var(--brand)' : undefined }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{r.targetCompany}</div>
                    <div className="small muted">{r.targetDepartment || 'General'} · {fmtDate(r.createdAt)}</div>
                  </div>
                  <span className={`badge ${STATUS[r.status].badge}`}>{STATUS[r.status].label}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="card no-print">
          <h2 style={{ marginTop: 0 }}>Next step</h2>
          <p className="muted small" style={{ lineHeight: 1.8 }}>
            Download/print this letter, then submit it to the Dean of Students / Student Support Office for official endorsement (signature and stamp).
            After endorsement, upload the signed copy here so your record is complete and you can attach it to applications.
          </p>
          {selected && (
            <div className="stack" style={{ marginTop: '.75rem' }}>
              <div className="row" style={{ gap: '.5rem', flexWrap: 'wrap' }}>
                <button className="btn btn-primary" onClick={() => { document.body.classList.add('printing-intro-letter'); window.print(); setTimeout(() => document.body.classList.remove('printing-intro-letter'), 400); }}>Download / Save as PDF</button>
                {selected.issuedDocId && <a className="btn" href={`/api/documents/${selected.issuedDocId}`} target="_blank" rel="noreferrer">Open official copy</a>}
              </div>
              <IssuedUpload key={selected.id} request={selected} onDone={load} />
            </div>
          )}
        </section>
      </div>

      {selected && student && (
        <section className="stack">
          <article className="printable-sheet print-sheet" id="intro-letter-print" aria-label="Introductory letter preview">
            {/* Official header (matches Pentecost University DOS format) */}
            <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
              <img src="/pu-logo.jpg" alt="Pentecost University logo" style={{ width: 74, height: 74, objectFit: 'cover', borderRadius: '50%', border: '1px solid #dbe3f0', margin: '0 auto .4rem', display: 'block' }} />
              <div style={{ fontWeight: 800, fontSize: '1.15rem', letterSpacing: '.02em', textTransform: 'uppercase' }}>Pentecost University</div>
              <div className="small muted">P. O. Box KN 1739, Kaneshie, Accra</div>
              <div className="small muted">Tel: +233 (0)30 241 7057 / 8 &nbsp;|&nbsp; www.pentvars.edu.gh</div>
            </div>
            <div style={{ borderBottom: '2px solid #0f172a', marginBottom: '1.1rem' }} />

            <div className="row" style={{ justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start', marginBottom: '1.2rem', flexWrap: 'wrap' }}>
              <div className="small"><strong>REF:</strong> {refCode(selected)}</div>
              <div className="small">{fmtLetterDate(selected.createdAt)}.</div>
            </div>

            <div className="small" style={{ marginBottom: '1rem', lineHeight: 1.8 }}>
              <div>The Human Resource Manager</div>
              <div>{selected.targetCompany}</div>
              {selected.targetDepartment && <div>{selected.targetDepartment}</div>}
              {selected.targetAddress && <div>{selected.targetAddress}</div>}
            </div>

            <p className="small" style={{ margin: '0 0 .8rem' }}>Dear Sir/Madam,</p>
            <p className="small" style={{ margin: '0 0 .9rem', fontWeight: 800, textDecoration: 'underline', textAlign: 'center' }}>TO WHOM IT MAY CONCERN</p>
            <p className="small" style={{ margin: '0 0 1rem', fontWeight: 800, textDecoration: 'underline', textTransform: 'uppercase', textAlign: 'center' }}>
              Industrial Placement/Internship
            </p>

            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              Industrial attachment/placement is a prerequisite for undergraduate students of Pentecost University. Every
              student is expected to undertake an industrial attachment to help them gain practical experience in the field
              of study. The programme is to prepare them for full-time employment immediately after graduation. The
              internship is expected to be conducted during vacation periods.
            </p>
            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              I hereby introduce to your company <strong>{student.fullName}</strong>
              {student.student?.studentIdNo ? <> with the student ID number <strong>{student.student.studentIdNo}</strong></> : null}
              {student.student?.program ? <> pursuing <strong>{student.student.program}</strong></> : null}
              {student.student?.institution && student.student.institution !== 'Pentecost University' ? <> at {student.student.institution}</> : null}.
            </p>
            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              {student.fullName.includes(' ') ? `Mr./Ms. ${student.fullName.split(' ').slice(-1)[0]}` : student.fullName} is expected to do an internship with a reputable organization
              {selected.duration ? <> between <strong>{selected.duration}</strong></> : null}.
            </p>
            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              I would be grateful if you could offer {student.fullName.includes(' ') ? 'him/her' : 'the student'} the opportunity to work with your organization to enable {student.fullName.includes(' ') ? 'him/her' : 'the student'} gain
              practical experience{selected.purpose ? <> for the purpose of {selected.purpose}</> : null}.
              {student.student?.phone ? <> He/She could be contacted on this number {student.student.phone}.</> : null}
            </p>
            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              Please provide a report on {student.fullName.includes(' ') ? 'him/her' : 'the student'} at the end of the attachment period.
            </p>
            <p className="small" style={{ lineHeight: 1.9, textAlign: 'justify' }}>
              Thank you.  
            </p>

            <p className="small" style={{ marginTop: '2rem' }}>Yours faithfully,</p>
            <div style={{ height: 56 }} aria-hidden="true" />
            <div className="small" style={{ lineHeight: 1.7 }}>
              <div style={{ fontWeight: 800 }}>REV. JACOB ASARE</div>
              <div style={{ fontWeight: 700 }}>(DEAN OF STUDENTS)</div>
            </div>

            <div className="small" style={{ marginTop: '1.8rem', color: '#475569', lineHeight: 1.7 }}>
              <div><em>Cc: DOS' Office&nbsp;&nbsp;(For students&apos; file)</em></div>
              {(student.student?.phone || student.email) && (
                <div style={{ marginTop: '.5rem' }}>
                  {student.student?.phone && <div>Student contact: {student.student.phone}</div>}
                  {student.email && <div>Student email: {student.email}</div>}
                </div>
              )}
            </div>
          </article>

          <div className="no-print">
            <Link href="/student/applications" className="btn">Next: attach this letter to an application →</Link>
          </div>
        </section>
      )}
    </div>
  );
}


