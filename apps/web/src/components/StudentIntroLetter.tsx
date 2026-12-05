'use client';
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

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const issuedDocId = await uploadDocument(file, 'INTRO_LETTER');
      await api('/api/intro-letters', { method: 'PATCH', json: { id: request.id, issuedDocId } });
      setFile(null);
      await onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Could not save the issued letter');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="row" style={{ gap: '.5rem', alignItems: 'flex-end', flexWrap: 'wrap' }} onSubmit={save}>
      {err && <div className="alert error" style={{ width: '100%' }}>{err}</div>}
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`issued-${request.id}`}>Upload officially issued copy</label>
        <input id={`issued-${request.id}`} className="input" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </div>
      <button className="btn" disabled={!file || busy}>{busy ? 'Saving…' : 'Save issued copy'}</button>
    </form>
  );
}

export function StudentIntroLetter() {
  const [student, setStudent] = useState<Student | null>(null);
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const [targetCompany, setTargetCompany] = useState('');
  const [targetDepartment, setTargetDepartment] = useState('');
  const [targetAddress, setTargetAddress] = useState('');
  const [purpose, setPurpose] = useState('Industrial Attachment / Internship');
  const [duration, setDuration] = useState('8–12 Weeks');

  const load = useCallback(async () => {
    try {
      const res = await api<{ requests: Request[]; student: Student }>('/api/intro-letters');
      setStudent(res.student);
      setRequests(res.requests);
      setSelectedId((id) => (id && res.requests.some((r) => r.id === id) ? id : res.requests[0]?.id ?? ''));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load introductory letters');
      setRequests([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await api<{ request: Request }>('/api/intro-letters', {
        method: 'POST',
        json: { targetCompany, targetDepartment, targetAddress, purpose, duration, status: 'REQUESTED' },
      });
      setMsg('Introductory letter generated. Print it or take it to the Student Support Office for stamping.');
      setSelectedId(res.request.id);
      setTargetCompany('');
      setTargetDepartment('');
      setTargetAddress('');
      await load();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : 'Could not generate letter');
    } finally {
      setBusy(false);
    }
  }

  const selected = requests?.find((r) => r.id === selectedId) ?? requests?.[0] ?? null;

  return (
    <div className="stack">
      <div className="no-print">
        <h1 style={{ margin: 0 }}>Introductory Letter</h1>
        <p className="muted small" style={{ margin: '.2rem 0 0' }}>
          Generate your Pentecost University industrial attachment introductory letter for an organization.
        </p>
      </div>

      <div className="no-print stack">
        {error && <div className="alert error" role="alert">{error}</div>}
        {msg && <div className="alert ok">{msg}</div>}

        <section className="card stack">
          <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Generate a new letter</h2>
          <form className="stack" onSubmit={generate}>
            <div className="grid-2">
              <div className="field">
                <label htmlFor="il-company">Organization name</label>
                <input id="il-company" className="input" required minLength={2} maxLength={150} value={targetCompany} onChange={(e) => setTargetCompany(e.target.value)} placeholder="e.g. Accra Digital Labs" />
              </div>
              <div className="field">
                <label htmlFor="il-dept">Department / unit (optional)</label>
                <input id="il-dept" className="input" maxLength={120} value={targetDepartment} onChange={(e) => setTargetDepartment(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="il-address">Organization address</label>
                <input id="il-address" className="input" maxLength={250} value={targetAddress} onChange={(e) => setTargetAddress(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="il-purpose">Purpose</label>
                <input id="il-purpose" className="input" maxLength={200} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="il-duration">Duration</label>
                <input id="il-duration" className="input" maxLength={80} value={duration} onChange={(e) => setDuration(e.target.value)} />
              </div>
            </div>
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Generating…' : 'Generate introductory letter'}</button>
          </form>
        </section>

        <section className="card stack">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>Letter history</h2>
            {requests && requests.length > 0 && <span className="badge">{requests.length} request(s)</span>}
          </div>
          {requests === null && <div className="skeleton" style={{ height: 80 }} />}
          {requests?.length === 0 && <p className="muted small">No letters generated yet. Use the form above to create your first one.</p>}
          {requests?.map((r) => {
            const meta = STATUS[r.status];
            return (
              <div key={r.id} className="stack" style={{ borderTop: '1px solid var(--line)', paddingTop: '.75rem' }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <strong className="small">{r.targetCompany}</strong>
                    <div className="hint">{r.targetDepartment || 'No department'} · {r.duration} · {fmtDate(r.createdAt)}</div>
                  </div>
                  <div className="row" style={{ gap: '.4rem' }}>
                    <span className={`badge ${meta.badge}`}>{meta.label}</span>
                    <button className="btn" onClick={() => setSelectedId(r.id)}>Preview</button>
                    {r.issuedDocId && (
                      <a className="btn" href={`/api/documents/${r.issuedDocId}`} target="_blank" rel="noreferrer">⬇ Issued copy</a>
                    )}
                  </div>
                </div>
                {r.status !== 'ISSUED' && <IssuedUpload request={r} onDone={load} />}
              </div>
            );
          })}
        </section>
      </div>

      {selected && student && (
        <section className="stack">
          <div className="row no-print" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ fontSize: '1.2rem', margin: 0 }}>Preview</h2>
              <p className="muted small" style={{ margin: '.2rem 0 0' }}>Print this letter and submit it to the Student Support Office for endorsement.</p>
            </div>
            <button className="btn btn-primary" onClick={() => window.print()}>🖨 Print letter</button>
          </div>

          <article className="printable-sheet">
            <header style={{ textAlign: 'center', borderBottom: '3px solid #4338ca', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: 'var(--brand)', color: '#fff', display: 'grid', placeItems: 'center', margin: '0 auto .5rem', fontWeight: 800 }}>PU</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, letterSpacing: '.02em' }}>PENTECOST UNIVERSITY</div>
              <div className="small" style={{ color: '#475569' }}>Student Support Office · Industrial Attachment Unit</div>
              <div className="small" style={{ color: '#475569' }}>Sowutuom, Accra · Ghana</div>
            </header>

            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="small"><strong>Our Ref:</strong> PU/IA/{new Date(selected.createdAt).getFullYear()}/{selected.id.slice(-6).toUpperCase()}</span>
              <span className="small"><strong>Date:</strong> {new Date(selected.createdAt).toLocaleDateString(undefined, { dateStyle: 'long' })}</span>
            </div>

            <div style={{ marginTop: '1.25rem' }} className="small">
              <div>The Human Resource Manager</div>
              <div style={{ fontWeight: 700 }}>{selected.targetCompany}</div>
              {selected.targetDepartment && <div>{selected.targetDepartment}</div>}
              {selected.targetAddress && <div>{selected.targetAddress}</div>}
            </div>

            <p className="small" style={{ marginTop: '1.25rem' }}>Dear Sir/Madam,</p>

            <h2 style={{ fontSize: '1.05rem', textAlign: 'center', textTransform: 'uppercase', letterSpacing: '.05em', margin: '1rem 0' }}>
              Letter of Introduction — {selected.purpose}
            </h2>

            <p className="small" style={{ lineHeight: 1.8, textAlign: 'justify' }}>
              I write to formally introduce <strong>{student.fullName}</strong>, a Level {student.student?.level ?? '—'} student of {student.student?.institution ?? 'Pentecost University'} offering {student.student?.program ?? '—'}
              {student.student?.department ? ` in the ${student.student.department} department` : ''}
              {student.student?.studentIdNo ? ` (Student ID: ${student.student.studentIdNo})` : ''}.
            </p>

            <p className="small" style={{ lineHeight: 1.8, textAlign: 'justify' }}>
              As part of the university’s requirements for the award of a degree, the student is required to undertake an industrial attachment with a reputable organization for a period of <strong>{selected.duration}</strong>.
              We respectfully request that you offer {student.fullName.split(' ')[0]} the opportunity to undertake this attachment with <strong>{selected.targetCompany}</strong> for the purpose of {selected.purpose}.
            </p>

            <p className="small" style={{ lineHeight: 1.8, textAlign: 'justify' }}>
              The student is expected to observe all rules and regulations of your organization and to work under the supervision of an assigned officer. The university will appreciate any support and mentorship extended to the student during the attachment period.
            </p>

            <p className="small" style={{ lineHeight: 1.8, textAlign: 'justify' }}>
              We count on your usual cooperation and thank you in advance for your kind consideration.
            </p>

            <p className="small" style={{ marginTop: '2rem' }}>Yours faithfully,</p>
            <div className="small" style={{ marginTop: '2.5rem' }}>
              <div style={{ borderTop: '1px solid #94a3b8', width: 220, paddingTop: '.35rem', fontWeight: 700 }}>Industrial Attachment Coordinator</div>
              <div>Student Support Office · Pentecost University</div>
            </div>

            <div className="small" style={{ marginTop: '1.5rem', color: '#475569' }}>
              {student.student?.phone && <div>Student contact: {student.student.phone}</div>}
              {student.email && <div>Student email: {student.email}</div>}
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
