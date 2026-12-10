"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Role } from "@internlink/shared";
import { api } from "@/lib/client";
import { uploadDocument } from "@/lib/upload-client";
import { EvaluationPanel, type EvalStudentInfo } from "@/components/EvaluationPanel";

type EvalSummary = {
  status: "REQUESTED" | "SUBMITTED";
  universitySubmission: { id: string } | null;
} | null;

type Row = {
  id: string;
  status: string;
  startDate?: string | null;
  endDate?: string | null;
  vacancy: { title: string; company: { id: string; name: string }; department: { name: string } };
  student: { fullName: string; student: { studentIdNo: string | null; program: string; level: number } | null };
  evaluation: EvalSummary;
};

function UniversitySubmission({ applicationId, submitted }: { applicationId: string; submitted: boolean }) {
  const [isSubmitted, setIsSubmitted] = useState(submitted);
  const [file, setFile] = useState<File | null>(null);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  if (isSubmitted) {
    return <div className="alert ok">This evaluation has been submitted to your university records.</div>;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const submissionDocId = await uploadDocument(file, "UNI_EVAL_SUBMISSION");
      await api(`/api/evaluations/${applicationId}/submission`, {
        method: "POST",
        json: { submissionDocId, notes },
      });
      setIsSubmitted(true);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Could not submit evaluation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit} style={{ borderTop: "1px solid var(--line)", paddingTop: ".9rem" }}>
      <div>
        <strong>Submit to university records</strong>
        <p className="small muted" style={{ margin: ".2rem 0 0" }}>
          Upload the completed, sealed evaluation copy required by your institution.
        </p>
      </div>
      {err && <div className="alert error">{err}</div>}
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`uni-${applicationId}`}>Evaluation copy (PDF, DOCX, PNG or JPG — max 4 MB)</label>
        <input
          id={`uni-${applicationId}`}
          className="input"
          type="file"
          accept=".pdf,.docx,.png,.jpg,.jpeg"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <div className="field" style={{ marginBottom: 0 }}>
        <label htmlFor={`uni-notes-${applicationId}`}>Notes for the records office (optional)</label>
        <input
          id={`uni-notes-${applicationId}`}
          className="input"
          value={notes}
          maxLength={1000}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <div>
        <button className="btn btn-primary" disabled={!file || busy}>{busy ? "Uploading…" : "Submit to university"}</button>
      </div>
    </form>
  );
}

export function EvaluationsView({ role }: { role: Role }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api<{ items: Row[] }>("/api/evaluations");
      setRows(res.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load evaluations");
      setRows([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>Evaluation Reports</h1>
        <p className="muted small" style={{ margin: ".2rem 0 0" }}>
          {role === "STUDENT"
            ? "Send your evaluation form to HR. HR completes the official Pentecost University reporting form digitally (your details are pre-filled). After it is sealed, download/submit it to university records."
            : "Complete the official Pentecost University Internship/Attachment Reporting Form digitally for each intern. Student details are pre-filled; you score and sign off Section B & C."}
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {rows === null && [0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 180 }} />)}

      {rows?.length === 0 && !error && (
        <div className="empty card">
          <h3>No evaluations yet</h3>
          <p>
            {role === "STUDENT"
              ? "Evaluations become available once an internship is accepted or completed."
              : "Accepted or completed interns will appear here for evaluation."}
          </p>
          <Link className="btn btn-primary" href={role === "STUDENT" ? "/student/applications" : "/company/applications"}>
            View applications
          </Link>
        </div>
      )}

      {rows?.map((row) => {
        const studentInfo: EvalStudentInfo = {
          fullName: row.student.fullName,
          studentIdNo: row.student.student?.studentIdNo ?? null,
          level: row.student.student?.level ?? null,
          program: row.student.student?.program ?? null,
          companyName: row.vacancy.company.name,
          departmentName: row.vacancy.department.name,
          vacancyTitle: row.vacancy.title,
          startDate: row.startDate ?? null,
          endDate: row.endDate ?? null,
        };
        return (
          <section key={row.id} className="card stack">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: ".75rem", flexWrap: "wrap" }}>
              <div>
                <h2 style={{ fontSize: "1.15rem", margin: 0 }}>
                  {role === "STUDENT" ? row.vacancy.company.name : row.student.fullName}
                </h2>
                <p className="small muted" style={{ margin: ".2rem 0 0" }}>
                  {row.vacancy.title} · {row.vacancy.department.name}
                </p>
                {role === "COMPANY" && row.student.student && (
                  <p className="hint" style={{ margin: ".15rem 0 0" }}>
                    {row.student.student.studentIdNo || "No student ID"} · {row.student.student.program} · Level {row.student.student.level}
                  </p>
                )}
              </div>
              <div className="row" style={{ gap: ".4rem", flexWrap: "wrap" }}>
                <span className="badge">{row.status.charAt(0) + row.status.slice(1).toLowerCase()}</span>
                <Link className="btn" href={role === "STUDENT" ? `/student/applications/${row.id}` : `/company/applications/${row.id}`}>
                  Open application
                </Link>
              </div>
            </div>

            <EvaluationPanel
              applicationId={row.id}
              role={role}
              applicationStatus={row.status}
              onChange={load}
              studentInfo={studentInfo}
            />

            {role === "STUDENT" && row.evaluation?.status === "SUBMITTED" && (
              <UniversitySubmission applicationId={row.id} submitted={Boolean(row.evaluation.universitySubmission)} />
            )}

            {role === "STUDENT" && row.evaluation?.status === "SUBMITTED" && (
              <p className="hint" style={{ margin: 0 }}>Completed evaluation is sealed and cannot be edited.</p>
            )}
            {role === "COMPANY" && row.evaluation?.status === "REQUESTED" && (
              <p className="hint" style={{ margin: 0 }}>Evaluation requested — awaiting your completion.</p>
            )}
            {role === "COMPANY" && row.evaluation?.universitySubmission && (
              <p className="small muted" style={{ margin: 0 }}>Student submitted the sealed evaluation to their university records.</p>
            )}
          </section>
        );
      })}
    </div>
  );
}
