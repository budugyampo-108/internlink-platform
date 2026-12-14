"use client";
import { useEffect, useState } from "react";
import { api, fmtDate } from "@/lib/client";

type Certificate = {
  id: string;
  certificateNo: string;
  duration: string;
  completionDate: string;
  issuedAt: string;
  issuedByName: string;
  remarks: string | null;
  status?: "VALID" | "REVOKED";
  company: { name: string; logoUrl: string | null; signatureUrl?: string | null; stampUrl?: string | null; city: string; region: string };
  application: { vacancy: { title: string; department: { name: string } } };
};

export default function StudentCertificatesPage() {
  const [items, setItems] = useState<Certificate[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ certificates: Certificate[] }>("/api/certificates")
      .then((r) => setItems(r.certificates))
      .catch((e) => { setError(e instanceof Error ? e.message : "Could not load certificates"); setItems([]); });
  }, []);

  return (
    <div className="stack">
      <div>
        <h1 style={{ margin: 0 }}>My Certificates</h1>
        <p className="muted small" style={{ margin: ".2rem 0 0" }}>
          View and download internship completion certificates issued by your host organization.
        </p>
      </div>

      {error && <div className="alert error" role="alert">{error}</div>}
      {items === null && [0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 160 }} />)}

      {items?.length === 0 && !error && (
        <div className="empty card">
          <h3>No certificate issued yet</h3>
          <p>When your host organization issues your internship completion certificate, it will appear here for viewing and download.</p>
        </div>
      )}

      {items?.map((c) => (
        <article key={c.id} className="card stack">
          <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: ".75rem", flexWrap: "wrap" }}>
            <div>
              <h2 style={{ fontSize: "1.2rem", margin: 0 }}>{c.company.name}</h2>
              <p className="small muted" style={{ margin: ".2rem 0 0" }}>
                {c.application.vacancy.title} &bull; {c.application.vacancy.department.name}
              </p>
              <div className="small" style={{ marginTop: ".35rem" }}>
                Certificate No. <span className="mono">{c.certificateNo}</span>
              </div>
            </div>
            <div className="row" style={{ gap: ".5rem", alignItems: "center", flexWrap: "wrap" }}>
              <span className={`badge ${c.status === "REVOKED" ? "danger" : "ok"}`}>{c.status === "REVOKED" ? "Revoked" : "Valid"}</span>
              <a className="btn btn-primary" href={`/api/certificates/${c.id}/pdf`} target="_blank" rel="noreferrer">Download PDF</a>
            </div>
          </div>

          <div className="readonly-scores small">
            <div><span>Organization</span><strong>{c.company.name}</strong></div>
            <div><span>Internship title</span><strong>{c.application.vacancy.title}</strong></div>
            <div><span>Duration</span><strong>{c.duration}</strong></div>
            <div><span>Completion date</span><strong>{new Date(c.completionDate).toDateString()}</strong></div>
            <div><span>Issued by</span><strong>{c.issuedByName}</strong></div>
            <div><span>Issue date</span><strong>{fmtDate(c.issuedAt)}</strong></div>
          </div>

          {c.remarks && <p className="small" style={{ margin: 0 }}><strong>Remarks:</strong> {c.remarks}</p>}

          <div className="row" style={{ justifyContent: "space-between", gap: ".75rem", alignItems: "flex-end", flexWrap: "wrap" }}>
            <div className="row" style={{ gap: ".75rem", alignItems: "center" }}>
              {c.company.logoUrl ? <img src={c.company.logoUrl} alt="Organization logo" style={{ height: 44, objectFit: "contain" }} /> : null}
              {c.company.signatureUrl ? <img src={c.company.signatureUrl} alt="Authorized signature" style={{ height: 44, objectFit: "contain" }} /> : <span className="small muted">Signature on file</span>}
              {c.company.stampUrl ? <img src={c.company.stampUrl} alt="Organization stamp" style={{ height: 56, width: 56, objectFit: "contain" }} /> : null}
            </div>
            <div className="small muted" style={{ maxWidth: 340, textAlign: "right" }}>
              The downloaded PDF includes the organization details, authorized signature/stamp, and a QR verification code.
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
