'use client';
import { useCallback, useEffect, useState } from 'react';
import { STATUS_TRANSITIONS, type ApplicationStatus, type Role } from '@internlink/shared';
import { api } from '@/lib/client';
import { ChatPanel } from './ChatPanel';
import { EvaluationPanel } from './EvaluationPanel';
import { ConfirmDialog } from './ConfirmDialog';

type Detail = {
  application: {
    id: string;
    status: ApplicationStatus;
    coverNote: string | null;
    hrComment: string | null;
    vacancyTitle: string;
    companyName: string;
    departmentName: string;
    student: {
      email: string;
      fullName: string;
      student: {
        studentIdNo: string | null;
        institution: string;
        program: string;
        department: string;
        level: number;
        phone: string | null;
        skills: string[];
        bio: string;
      } | null;
    };
    documents: {
      introLetter: string;
      cv: string | null;
      studentId: string | null;
      acceptanceLetter: string | null;
    };
  };
  me: { userId: string; role: Role };
};

const LABEL: Record<ApplicationStatus, string> = {
  DRAFT: 'Submit draft application',
  SUBMITTED: 'Submitted',
  REVIEWING: 'Mark Under Review',
  SHORTLISTED: 'Shortlist',
  ACCEPTED: 'Accept Student',
  REJECTED: 'Reject',
  WITHDRAWN: 'Withdraw application',
  COMPLETED: 'Mark Internship Completed',
};

const BADGE: Record<ApplicationStatus, string> = {
  DRAFT: 'warn',
  SUBMITTED: '',
  REVIEWING: '',
  SHORTLISTED: 'ok',
  ACCEPTED: 'ok',
  REJECTED: 'danger',
  WITHDRAWN: 'danger',
  COMPLETED: 'lock',
};

const NEEDS_CONFIRM = new Set<ApplicationStatus>(['ACCEPTED', 'REJECTED', 'WITHDRAWN', 'COMPLETED']);

export function ApplicationWorkspace({ applicationId, role }: { applicationId: string; role: Role }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [pending, setPending] = useState<ApplicationStatus | null>(null);
  const [hrComment, setHrComment] = useState('');
  const [acceptanceFile, setAcceptanceFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<Detail>(`/api/applications/${applicationId}`);
      setD(res);
      setHrComment(res.application.hrComment ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load application');
    }
  }, [applicationId]);

  useEffect(() => {
    load();
  }, [load]);

  async function change(status: ApplicationStatus) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        json: { status, ...(role === 'COMPANY' && hrComment.trim() ? { hrComment: hrComment.trim() } : {}) },
      });
      setSuccess(`Application updated to ${status.toLowerCase()}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed');
    } finally {
      setBusy(false);
      setPending(null);
    }
  }

  async function saveComment() {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        json: { hrComment: hrComment.trim() },
      });
      setSuccess('HR decision note saved.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save note');
    } finally {
      setBusy(false);
    }
  }

  async function uploadAcceptanceLetter() {
    if (!acceptanceFile) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      if (acceptanceFile.size > 4 * 1024 * 1024) throw new Error('File is larger than 4 MB');
      const form = new FormData();
      form.set('file', acceptanceFile);
      form.set('kind', 'ACCEPTANCE_LETTER');
      const up = await api<{ document: { id: string } }>('/api/uploads', { method: 'POST', form });
      await api(`/api/applications/${applicationId}`, {
        method: 'PATCH',
        json: { acceptanceDocId: up.document.id },
      });
      setAcceptanceFile(null);
      setSuccess('Organization acceptance letter uploaded successfully.');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  if (error && !d) return <div className="alert error" role="alert">{error}</div>;
  if (!d) {
    return (
      <div aria-busy="true" className="stack">
        <div className="skeleton" style={{ height: 60 }} />
        <div className="skeleton" style={{ height: 400 }} />
      </div>
    );
  }

  const a = d.application;
  const actions = STATUS_TRANSITIONS[a.status][role];
  const counterpart = role === 'STUDENT' ? `${a.companyName} HR` : a.student.fullName;

  return (
    <div className="stack">
      <section className="card stack" aria-labelledby="app-h">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div>
            <h1 id="app-h" style={{ fontSize: '1.5rem' }}>{a.vacancyTitle}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {a.companyName} Â· {a.departmentName}
              {role === 'COMPANY' && ` Â· Applicant: ${a.student.fullName}`}
            </p>
          </div>
          <span className={`badge ${BADGE[a.status]}`}>{a.status.charAt(0) + a.status.slice(1).toLowerCase()}</span>
        </div>

        {role === 'COMPANY' && (
          <div className="small stack" style={{ gap: '.5rem' }}>
            {a.student.student && (
              <p style={{ margin: 0 }}>
                <strong>Academic Details:</strong> {a.student.student.program} Â· Level {a.student.student.level} Â· {a.student.student.institution}
                {a.student.student.studentIdNo && ` Â· ID: ${a.student.student.studentIdNo}`}
                {a.student.student.phone && ` Â· Tel: ${a.student.student.phone}`}
              </p>
            )}
            {a.coverNote && <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>â€œ{a.coverNote}â€</p>}
            <div className="row">
              <a className="btn" href={`/api/documents/${a.documents.introLetter}`} target="_blank" rel="noreferrer">â¬‡ Introductory letter</a>
              {a.documents.cv && <a className="btn" href={`/api/documents/${a.documents.cv}`} target="_blank" rel="noreferrer">â¬‡ CV</a>}
              {a.documents.studentId && <a className="btn" href={`/api/documents/${a.documents.studentId}`} target="_blank" rel="noreferrer">â¬‡ Student ID</a>}
              {a.documents.acceptanceLetter && <a className="btn" href={`/api/documents/${a.documents.acceptanceLetter}`} target="_blank" rel="noreferrer">â¬‡ Acceptance Letter</a>}
            </div>
          </div>
        )}

        {role === 'STUDENT' && (
          <div className="small stack" style={{ gap: '.5rem' }}>
            {a.hrComment && (
              <div className="alert info">
                <strong>Organization Decision / Comment:</strong> {a.hrComment}
              </div>
            )}
            <div className="row">
              <a className="btn" href={`/api/documents/${a.documents.introLetter}`} target="_blank" rel="noreferrer">â¬‡ My Introductory Letter</a>
              {a.documents.acceptanceLetter && (
                <a className="btn" href={`/api/documents/${a.documents.acceptanceLetter}`} target="_blank" rel="noreferrer">â¬‡ My Acceptance Letter</a>
              )}
            </div>

            {(a.status === 'ACCEPTED' || a.status === 'COMPLETED') && (
              <div className="card" style={{ background: '#f8fafc', padding: '.9rem' }}>
                <strong style={{ display: 'block', marginBottom: '.35rem' }}>Upload Organization Acceptance Letter</strong>
                <div className="row">
                  <input
                    type="file"
                    className="input"
                    style={{ flex: 1 }}
                    accept=".pdf,.docx,.png,.jpg,.jpeg"
                    onChange={(e) => setAcceptanceFile(e.target.files?.[0] ?? null)}
                  />
                  <button type="button" className="btn btn-primary" disabled={!acceptanceFile || busy} onClick={uploadAcceptanceLetter}>
                    {busy ? 'Uploadingâ€¦' : a.documents.acceptanceLetter ? 'Replace Acceptance Letter' : 'Upload Acceptance Letter'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {role === 'COMPANY' && (
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="hr-comment">HR Comment / Decision Note (visible to student)</label>
            <div className="row">
              <input
                id="hr-comment"
                className="input"
                style={{ flex: 1 }}
                placeholder="Add interview details, onboarding instructions, or decision remarks..."
                value={hrComment}
                onChange={(e) => setHrComment(e.target.value)}
              />
              <button type="button" className="btn" disabled={busy} onClick={saveComment}>Save Note</button>
            </div>
          </div>
        )}

        {success && <div className="alert ok" role="alert">{success}</div>}
        {error && <div className="alert error" role="alert">{error}</div>}

        {actions.length > 0 && (
          <div className="row">
            {actions.map((s) => (
              <button
                key={s}
                className={`btn ${s === 'REJECTED' || s === 'WITHDRAWN' ? '' : 'btn-primary'}`}
                disabled={busy}
                onClick={() => (NEEDS_CONFIRM.has(s) ? setPending(s) : change(s))}
              >
                {LABEL[s]}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="grid-2">
        <ChatPanel applicationId={applicationId} counterpart={counterpart} />
        <EvaluationPanel
          applicationId={applicationId}
          role={role}
          applicationStatus={a.status}
          studentInfo={{
            fullName: a.student.fullName,
            studentIdNo: a.student.student?.studentIdNo ?? null,
            level: a.student.student?.level ?? null,
            program: a.student.student?.program ?? null,
            companyName: a.companyName,
            departmentName: a.departmentName,
            vacancyTitle: a.vacancyTitle,
            startDate: (a as any).startDate ?? null,
            endDate: (a as any).endDate ?? null,
          }}
        />
      </div>

      <ConfirmDialog
        open={pending !== null}
        title={pending ? `${LABEL[pending]}?` : ''}
        confirmLabel="Yes, continue"
        danger={pending === 'REJECTED' || pending === 'WITHDRAWN'}
        busy={busy}
        onConfirm={() => pending && change(pending)}
        onCancel={() => setPending(null)}
      >
        {pending === 'ACCEPTED' && 'This reserves one internship slot in the vacancy and notifies the student.'}
        {pending === 'COMPLETED' && 'This marks the attachment as completed so the student can proceed with final evaluation.'}
        {pending === 'REJECTED' && 'This closes the application and notifies the student.'}
        {pending === 'WITHDRAWN' && 'Are you sure you want to withdraw this application?'}
      </ConfirmDialog>
    </div>
  );
}

