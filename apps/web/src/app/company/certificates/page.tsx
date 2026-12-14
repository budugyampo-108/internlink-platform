"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, fmtDate } from "@/lib/client";

type Cert = {
  id: string;
  certificateNo: string;
  duration: string;
  completionDate: string;
  issuedAt: string;
  issuedByName: string;
  remarks: string | null;
  status?: "VALID" | "REVOKED";
  student: { fullName: string; student: { studentIdNo: string | null; program: string; institution: string } | null };
  company: { name: string };
  application: { vacancy: { title: string; department: { name: string } } };
};

export default function CompanyCertificatesPage() {
  const [items, setItems] = useState<Cert[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ certificates: Cert[] }>("/api/certificates");
      setItems(r.certificates);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load certificates");
      setItems([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function setStatus(id: string, status: "VALID" | "REVOKED") {
    const reason = status === "REVOKED" ? (window.prompt("Reason for revoking this certificate (optional):") ?? "") : "";
    if (status === "REVOKED" && reason === null) return;
    try {
      await api("/api/certificates", { method: "PATCH", json: { id, status, reason } });
      await load();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Could not update certificate");
    }
  }

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: ".75rem", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0 }}>Certificate Management</h1>
          <p className="muted small" style={{ margin: ".2rem 0 0" }}>
            Issue and manage internship completion certificates for students attached to your organization. Issued certificates become available in the student&apos;s Certificate section.
          </p>
        </div>
        <Link href="/company/interns" className="btn btn-primary">Go to Accepted Students &amp; Interns</Link>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {items === null && [0,1].map((i) => <div key={i} className="skeleton" style={{ height: 120 }} />)}

      {items?.length === 0 && !error && (
        <div className="empty card">
          <h3>No certificates issued yet</h3>
          <p>Issue a certificate from the Accepted Students &amp; Interns page after an intern has completed their attachment.</p>
          <Link href="/company/interns" className="btn btn-primary">View interns</Link>
        </div>
      )}

      {items?.map((c) => (
        <article key={c.id} className="card stack">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: ".75rem", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ fontSize: "1.15rem", margin: 0 }}>{c.student.fullName}</h2>
              <p className="small muted" style={{ margin: ".2rem 0 0" }}>
                {c.application.vacancy.title} &bull; {c.application.vacancy.department.name}
              </p>
              <p className="hint" style={{ margin: ".15rem 0 0" }}>
                {c.student.student?.studentIdNo || "No student ID"} {c.student.student?.program ? `? ${c.student.student.program}` : ""} {c.student.student?.institution ? `? ${c.student.student.institution}` : ""}
              </p>
            </div>
            <span className={`badge ${c.status === "REVOKED" ? "danger" : "ok"}`}>{c.status === "REVOKED" ? "Revoked" : "Valid"}</span>
          </div>

          <div className="readonly-scores small">
            <div><span>Certificate No.</span><strong className="mono">{c.certificateNo}</strong></div>
            <div><span>Duration</span><strong>{c.duration}</strong></div>
            <div><span>Completion date</span><strong>{new Date(c.completionDate).toDateString()}</strong></div>
            <div><span>Issued by</span><strong>{c.issuedByName}</strong></div>
            <div><span>Issued on</span><strong>{fmtDate(c.issuedAt)}</strong></div>
          </div>
          {c.remarks && <p className="small" style={{ margin: 0 }}><strong>Remarks:</strong> {c.remarks}</p>}

          <div className="row" style={{ gap: ".5rem", flexWrap: "wrap" }}>
            <a className="btn" href={`/api/certificates/${c.id}/pdf`} target="_blank" rel="noreferrer">View / Download PDF</a>
            <a className="btn" href={`/verify/certificate/${encodeURIComponent(c.certificateNo)}`} target="_blank" rel="noreferrer">Public verification link</a>
            {c.status === "REVOKED" ? (
              <button className="btn btn-primary" onClick={() => setStatus(c.id, "VALID")}>Mark as Valid</button>
            ) : (
              <button className="btn" onClick={() => setStatus(c.id, "REVOKED")}>Revoke</button>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
