"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Role } from "@internlink/shared";
import { api } from "@/lib/client";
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
            ? "Send your evaluation form to HR. HR completes the official Pentecost University reporting form digitally (your details are pre-filled). After it is sealed, you can download/print it for your records."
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
              <p className="hint" style={{ margin: 0 }}>Completed evaluation is sealed and cannot be edited.</p>
            )}
            {role === "COMPANY" && row.evaluation?.status === "REQUESTED" && (
              <p className="hint" style={{ margin: 0 }}>Evaluation requested — awaiting your completion.</p>
            )}

          </section>
        );
      })}
    </div>
  );
}
