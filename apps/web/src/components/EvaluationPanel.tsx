"use client";
/**
 * Official Pentecost University Internship/Attachment Reporting Form (digital).
 * - Preserves the official format/structure for HR to fill digitally.
 * - Section A is pre-filled from student/application data (read-only).
 * - HR completes Section B (15 factors, 1-10) + Section C remarks, then submits.
 * - Submission uses the existing locked evaluation workflow (5 core scores + remarks).
 * - After submission the same form renders read-only (sealed).
 */
import { useCallback, useEffect, useState } from "react";
import type { Role } from "@internlink/shared";
import { api, ApiError, fmtDate } from "@/lib/client";
import { ConfirmDialog } from "./ConfirmDialog";

export type EvalStudentInfo = {
  fullName: string;
  studentIdNo: string | null;
  level: number | null;
  program: string | null;
  companyName: string;
  departmentName: string;
  vacancyTitle: string;
  startDate?: string | null;
  endDate?: string | null;
};

type CompanyBranding = {
  name: string;
  logoUrl: string | null;
  signatureUrl: string | null;
  stampUrl: string | null;
  hrContactName: string | null;
  hrDesignation: string | null;
} | null;

type Evaluation = {
  id: string; status: "REQUESTED" | "SUBMITTED"; locked: boolean; requestedAt: string; formDocId: string;
  scores: Record<string, number> | null; remarks: string | null; recommend: boolean | null; responseDocId: string | null;
  submittedAt: string | null; submittedByName: string | null; contentHash: string | null; integrity: "ok" | "mismatch" | "n/a";
  companyBranding?: CompanyBranding;
};

// Official 15 performance factors (Section B) from INTERNSHIP REPORTING FORM.pdf
const OFFICIAL_FACTORS: { key: string; label: string; explanation: string; core?: "punctuality" | "technical" | "communication" | "teamwork" | "initiative" }[] = [
  { key: "punctuality", label: "Punctuality and attendance", explanation: "Being time conscious, regular at work and gatherings, and at the right time", core: "punctuality" },
  { key: "energy", label: "Energy, determination and work-rate", explanation: "Exerts energy and effort to work hard with determination to meet deadline", core: "initiative" },
  { key: "steadiness", label: "Steadiness under pressure", explanation: "Being able to manage himself/herself under pressure", core: "initiative" },
  { key: "leadership", label: "Leadership and integrity", explanation: "Actively supports leadership, exhibits leadership qualities as a team member and meets performance expectations", core: "teamwork" },
  { key: "communication", label: "Communication skills", explanation: "Expresses self-confidence, clearly and logically in a manner that is appropriate to the receiver's need and expectation, including that of stakeholders", core: "communication" },
  { key: "client_service", label: "Clients Service orientation", explanation: "Contributes to maintaining good relations, and is sensitive to the needs of clients", core: "communication" },
  { key: "extra_duties", label: "Willingness to do extra duties", explanation: "Willingness of student to go the extra mile for the organization", core: "initiative" },
  { key: "interpersonal", label: "Inter-personal skill", explanation: "Is a good team player and helps to build and maintain good working relations with colleagues", core: "teamwork" },
  { key: "commitment_change", label: "Commitment to change", explanation: "Understands and contributes to developments around change and transformational matters", core: "initiative" },
  { key: "team_player", label: "Team player", explanation: "Ability to play his/her role with regards to assignments given, and gives support to other colleagues when needed", core: "teamwork" },
  { key: "developing_others", label: "Developing others", explanation: "Takes active part to develop others through encouragement and training", core: "teamwork" },
  { key: "adaptability", label: "Adaptability, flexibility and mobility", explanation: "Being able to readily adjust to new conditions without difficulty", core: "technical" },
  { key: "appearance", label: "Personal Appearance and image", explanation: "Appearing neat and professional to work to enhance the image of the institution", core: "technical" },
  { key: "management", label: "General management", explanation: "Manages self and tasks, and priorities activities", core: "technical" },
  { key: "overview", label: "Overview performance during period of report", explanation: "Averagely, how the student has conducted himself/herself in relation to duty and relationships", core: "technical" },
];

function toCoreScores(factors: Record<string, number>): Record<string, number> {
  // Map 1-10 official scores to 1-5 core scores required by existing locked API.
  const buckets: Record<string, number[]> = { punctuality: [], technical: [], communication: [], teamwork: [], initiative: [] };
  for (const f of OFFICIAL_FACTORS) {
    const v = factors[f.key];
    if (typeof v === "number" && f.core) buckets[f.core].push(v);
  }
  const out: Record<string, number> = {};
  for (const k of Object.keys(buckets)) {
    const arr = buckets[k];
    const avg10 = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 6;
    out[k] = Math.min(5, Math.max(1, Math.round(avg10 / 2))); // 1-10 -> 1-5
  }
  return out;
}

async function upload(file: File, kind: "EVAL_FORM" | "EVAL_RESPONSE") {
  if (file.size > 4 * 1024 * 1024) throw new Error("File is too large (max 4 MB)");
  const form = new FormData();
  form.set("file", file); form.set("kind", kind);
  return (await api<{ document: { id: string } }>("/api/uploads", { method: "POST", form })).document.id;
}

function splitName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { surname: full, others: "" };
  return { surname: parts[0], others: parts.slice(1).join(" ") };
}

function formatPeriod(start?: string | null, end?: string | null) {
  const fmt = (v?: string | null) => {
    if (!v) return "";
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  };
  return { start: fmt(start), end: fmt(end) };
}

export function EvaluationPanel({ applicationId, role, applicationStatus, onChange, studentInfo }: { applicationId: string; role: Role; applicationStatus: string; onChange?: () => void; studentInfo?: EvalStudentInfo }) {
  const [ev, setEv] = useState<Evaluation | null | undefined>(undefined);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  // Official form state (HR fills)
  const [factors, setFactors] = useState<Record<string, number>>({});
  const [assessorName, setAssessorName] = useState("");
  const [assessorDesignation, setAssessorDesignation] = useState("");
  const [assessorDate, setAssessorDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [problemsFaced, setProblemsFaced] = useState<"YES" | "NO" | "">("");
  const [problemDetails, setProblemDetails] = useState("");
  const [strengths, setStrengths] = useState("");
  const [improvements, setImprovements] = useState("");
  const [generalRemarks, setGeneralRemarks] = useState("");
  const [recommend, setRecommend] = useState<boolean | null>(null);
  const [responseFile, setResponseFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState(false);

  const load = useCallback(async () => {
    try { setEv((await api<{ evaluation: Evaluation | null }>(`/api/evaluations/${applicationId}`)).evaluation); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not load evaluation"); setEv(null); }
  }, [applicationId]);
  useEffect(() => { load(); }, [load, applicationStatus]);

  const { surname, others } = splitName(studentInfo?.fullName || "");
  const period = formatPeriod(studentInfo?.startDate, studentInfo?.endDate);

  const allScored = OFFICIAL_FACTORS.every((f) => typeof factors[f.key] === "number" && factors[f.key] >= 1 && factors[f.key] <= 10);
  const complete = allScored && assessorName.trim().length >= 2 && problemsFaced !== "" && strengths.trim().length >= 3 && improvements.trim().length >= 3 && recommend !== null;

  function composeRemarks() {
    const lines: string[] = [];
    lines.push("GENERAL REMARKS");
    lines.push("");
    lines.push("Question (a): Have you faced any problems working with the person?");
    lines.push(`Answer: ${problemsFaced || "N/A"}`);
    if (problemsFaced === "YES") {
      lines.push("");
      lines.push("Question (b): If YES, please state those problems.");
      lines.push(`Answer: ${problemDetails.trim() || "N/A"}`);
    }
    lines.push("");
    lines.push("Question (c): Strengths of student.");
    lines.push(`Answer: ${strengths.trim()}`);
    lines.push("");
    lines.push("Question (d): Area for improvement.");
    lines.push(`Answer: ${improvements.trim()}`);
    if (generalRemarks.trim()) {
      lines.push("");
      lines.push("Additional remarks:");
      lines.push(`Answer: ${generalRemarks.trim()}`);
    }
    lines.push("");
    lines.push(`(e) Name of Assessor: ${assessorName.trim()}`);
    if (assessorDesignation.trim()) lines.push(`Designation: ${assessorDesignation.trim()}`);
    lines.push(`Date: ${assessorDate}`);
    return lines.join("\n");
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError("");
    try { await fn(); await load(); onChange?.(); }
    catch (e) { setError(e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong"); }
    finally { setBusy(false); setConfirm(false); }
  }

  const startEvaluation = () => run(async () => {
    if (!file) throw new Error("Choose the evaluation form first");
    const formDocId = await upload(file, "EVAL_FORM");
    await api("/api/evaluations", { method: "POST", json: { applicationId, formDocId } });
    setFile(null);
  });

  const submitEvaluation = () => run(async () => {
    if (!complete) throw new Error("Please complete all required sections before submitting.");
    const responseDocId = responseFile ? await upload(responseFile, "EVAL_RESPONSE") : undefined;
    const coreScores = toCoreScores(factors);
    const remarks = composeRemarks();
    await api(`/api/evaluations/${applicationId}`, {
      method: "PATCH",
      json: { scores: coreScores, remarks, recommend, responseDocId, confirm: true },
    });
  });

  if (ev === undefined) return <section className="card" aria-busy="true"><div className="skeleton" style={{ height: 22, width: "50%" }} /><div className="skeleton" style={{ height: 120, marginTop: 12 }} /></section>;

  const locked = ev?.locked;
  // Parse submitted remarks for display (stored as structured text)
  const submittedRemarks = ev?.remarks || "";

  return (
    <section className="card stack" aria-labelledby="eval-h">
      <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: ".5rem" }}>
        <div>
          <h2 id="eval-h" style={{ margin: 0, fontSize: "1.2rem" }}>Internship/Attachment Reporting Form</h2>
          <p className="small muted" style={{ margin: ".15rem 0 0" }}>Official Pentecost University format - digital fill by HR/Supervisor.</p>
        </div>
        {locked ? <span className="badge lock">Submitted &amp; locked</span> : ev ? <span className="badge warn">Awaiting HR</span> : null}
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}

      {!ev && applicationStatus !== "COMPLETED" && applicationStatus !== "ACCEPTED" && (
        <p className="muted">The evaluation opens once the internship is <strong>Accepted</strong> or marked <strong>Completed</strong>.</p>
      )}
      {!ev && (applicationStatus === "COMPLETED" || applicationStatus === "ACCEPTED") && role === "STUDENT" && (
        <div className="stack">
          <p className="muted">Upload the evaluation/reporting form so your HR supervisor can fill it digitally in the official format. (You may upload the official blank form as reference.)</p>
          <div className="field">
            <label htmlFor={`evform-${applicationId}`}>Evaluation form (PDF, DOCX, PNG or JPG — max 4 MB)</label>
            <input id={`evform-${applicationId}`} className="input" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
          <button className="btn btn-primary" disabled={!file || busy} onClick={startEvaluation}>{busy ? "Uploading…" : "Send form to HR"}</button>
        </div>
      )}
      {!ev && (applicationStatus === "COMPLETED" || applicationStatus === "ACCEPTED") && role === "COMPANY" && <p className="muted">Waiting for the student to send their evaluation form.</p>}

      {(ev || false) && (
        <div className="printable-sheet eval-print-sheet" id={`eval-sheet-${applicationId}`} style={{ padding: "1.25rem" }}>
          <div style={{ textAlign: "center", marginBottom: ".75rem" }}>
            <img src="/pu-logo.jpg" alt="Pentecost University logo" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: '50%', border: '1px solid #e5e7eb', margin: '0 auto .45rem', display: 'block' }} />
            <div style={{ fontWeight: 800, fontSize: "1rem", textTransform: "uppercase" }}>Pentecost University</div>
            <div className="small muted">P. O. Box KN 1739, Kaneshie &nbsp;|&nbsp; Tel: 03032417057/8 &nbsp;|&nbsp; www.pentvars.edu.gh</div>
          </div>
          <div style={{ borderBottom: "2px solid #0f172a", marginBottom: "1rem" }} />
          <h3 style={{ textAlign: "center", margin: "0 0 1rem", textDecoration: "underline" }}>INTERNSHIP/ATTACHMENT REPORTING FORM</h3>

          {/* SECTION A */}
          <div style={{ marginBottom: "1rem" }}>
            <p style={{ fontWeight: 800, margin: "0 0 .5rem" }}>SECTION A: <span style={{ fontWeight: 600 }}>STUDENT DETAILS (To be completed by student)</span></p>
            <div className="form-grid">
              <div className="field"><label>Surname</label><input className="input" value={surname} readOnly /></div>
              <div className="field"><label>Other names</label><input className="input" value={others} readOnly /></div>
              <div className="field"><label>Student ID</label><input className="input" value={studentInfo?.studentIdNo || "—"} readOnly /></div>
              <div className="field"><label>Level</label><input className="input" value={studentInfo?.level != null ? String(studentInfo.level) : "—"} readOnly /></div>
              <div className="field"><label>Programme</label><input className="input" value={studentInfo?.program || "—"} readOnly /></div>
              <div className="field"><label>Name of Organization</label><input className="input" value={studentInfo?.companyName || "—"} readOnly /></div>
              <div className="field"><label>Department/Section/Unit assigned to</label><input className="input" value={studentInfo?.departmentName || "—"} readOnly /></div>
              <div className="field"><label>Primary responsibility / role</label><input className="input" value={studentInfo?.vacancyTitle || "—"} readOnly /></div>
              <div className="field"><label>Start Date</label><input className="input" value={period.start || "—"} readOnly /></div>
              <div className="field"><label>End Date</label><input className="input" value={period.end || "—"} readOnly /></div>
            </div>
            <p className="hint" style={{ marginTop: ".35rem" }}>Section A is auto-filled from the student&apos;s profile and placement record.</p>
          </div>

          {/* SECTION B */}
          <div style={{ marginBottom: "1rem" }}>
            <p style={{ fontWeight: 800, margin: "0 0 .35rem" }}>SECTION B: <span style={{ fontWeight: 600 }}>GENERAL PERFORMANCE ASSESSMENT (100)</span></p>
            <p className="small muted" style={{ margin: "0 0 .5rem" }}>To be completed by Supervisor. Please use the following parameters to score the general performance of student.</p>
            <div className="small" style={{ display: "grid", gap: ".15rem", marginBottom: ".75rem", padding: ".6rem .75rem", background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8 }}>
              <div><strong>1-2</strong> Poor — objectives were not met at all.</div>
              <div><strong>3-5</strong> Satisfactory — objectives were slightly met.</div>
              <div><strong>6-8</strong> Very good — objectives were met.</div>
              <div><strong>9-10</strong> Excellent — objectives were exceeded.</div>
            </div>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: ".92rem" }}>
                <thead>
                  <tr>
                    <th style={th}>No.</th>
                    <th style={th}>Performance factor</th>
                    <th style={th}>Explanation</th>
                    <th style={{ ...th, width: 110, textAlign: "center" }}>Score (1-10)</th>
                  </tr>
                </thead>
                <tbody>
                  {OFFICIAL_FACTORS.map((f, i) => (
                    <tr key={f.key}>
                      <td style={td}>{i + 1}</td>
                      <td style={td}><strong>{f.label}</strong></td>
                      <td style={td}>{f.explanation}</td>
                      <td style={{ ...td, textAlign: "center" }}>
                        {locked ? (
                          <strong>{deriveFactorScore(ev?.scores, f) ?? "—"}</strong>
                        ) : role === "COMPANY" ? (
                          <input
                            className="input"
                            type="number"
                            min={1}
                            max={10}
                            step={1}
                            value={factors[f.key] ?? ""}
                            onChange={(e) => {
                              const v = e.target.value === "" ? NaN : Number(e.target.value);
                              setFactors((s) => {
                                const next = { ...s };
                                if (Number.isNaN(v)) delete next[f.key]; else next[f.key] = Math.min(10, Math.max(1, Math.round(v)));
                                return next;
                              });
                            }}
                            aria-label={`${f.label} score`}
                            style={{ width: 84, textAlign: "center" }}
                          />
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!locked && role === "STUDENT" && ev && <p className="hint" style={{ marginTop: ".5rem" }}>HR will score these factors and complete Section C. You can view the sealed result here after submission.</p>}
          </div>

          {/* SECTION C */}
          <div>
            <p style={{ fontWeight: 800, margin: "0 0 .5rem" }}>SECTION C: <span style={{ fontWeight: 600 }}>GENERAL REMARKS</span></p>
            {locked ? (
              <div className="stack" style={{ gap: ".6rem" }}>
                <div><strong>Submitted assessment (sealed):</strong>
                  <pre style={{ whiteSpace: "pre-wrap", margin: ".4rem 0 0", font: "inherit", lineHeight: 1.7, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 8, padding: ".75rem" }}>{submittedRemarks}</pre>
                </div>
                <p><strong>Recommended:</strong> {ev?.recommend ? "Yes" : "No"}</p>
                <div className="lockbar small muted">
                  <span>Submitted by <strong>{ev?.submittedByName ?? "HR/Supervisor"}</strong> on {fmtDate(ev?.submittedAt)}</span>
                  <span className={`badge ${ev?.integrity === "ok" ? "ok" : "danger"}`}>{ev?.integrity === "ok" ? "Integrity verified" : "Integrity check failed"}</span>
                </div>
                <div style={{ marginTop: "1rem", paddingTop: ".75rem", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-end", flexWrap: "wrap" }}>
                  <div style={{ minWidth: 220 }}>
                    {ev?.companyBranding?.signatureUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ev.companyBranding.signatureUrl} alt="HR signature" style={{ maxHeight: 64, maxWidth: 220, objectFit: "contain", display: "block", marginBottom: ".25rem" }} />
                    ) : (
                      <div style={{ height: 56 }} />
                    )}
                    <div style={{ borderTop: "1px solid #64748b", paddingTop: ".3rem", fontWeight: 700 }}>
                      {ev?.submittedByName ?? ev?.companyBranding?.hrContactName ?? "HR / Supervisor"}
                    </div>
                    <div className="small muted">{ev?.companyBranding?.hrDesignation || "Authorized HR / Supervisor"}</div>
                    <div className="small muted">{ev?.companyBranding?.name || studentInfo?.companyName || "Organization"}</div>
                  </div>
                  <div style={{ textAlign: "center" }}>
                    {ev?.companyBranding?.stampUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ev.companyBranding.stampUrl} alt="Organization stamp" style={{ width: 110, height: 110, objectFit: "contain" }} />
                    ) : (
                      <div className="small muted" style={{ width: 110, height: 110, border: "1px dashed #cbd5e1", borderRadius: "50%", display: "grid", placeItems: "center" }}>
                        Stamp
                      </div>
                    )}
                    <div className="small muted" style={{ marginTop: ".25rem" }}>Official stamp</div>
                  </div>
                </div>
                <details className="small muted"><summary>Seal (SHA-256)</summary><span className="mono">{ev?.contentHash}</span></details>
              </div>
            ) : role === "COMPANY" ? (
              <div className="stack" style={{ gap: ".75rem" }}>
                <div className="field">
                  <label><strong>Question (a):</strong> Have you faced any problems working with the person?</label>
                  <div className="row" style={{ gap: ".5rem" }}>
                    {(["YES","NO"] as const).map((v) => (
                      <label key={v} className="btn" style={problemsFaced === v ? { background: "var(--brand-soft)", borderColor: "var(--brand)" } : undefined}>
                        <input type="radio" name={`prob-${applicationId}`} className="sr-only" checked={problemsFaced === v} onChange={() => setProblemsFaced(v)} />{v}
                      </label>
                    ))}
                  </div>
                </div>
                {problemsFaced === "YES" && (
                  <div className="field">
                    <label htmlFor={`probdet-${applicationId}`}><strong>Question (b):</strong> If YES, please state those problems</label>
                    <textarea id={`probdet-${applicationId}`} className="input" rows={3} value={problemDetails} onChange={(e) => setProblemDetails(e.target.value)} />
                  </div>
                )}
                <div className="field">
                  <label htmlFor={`strengths-${applicationId}`}><strong>Question (c):</strong> Strengths of student *</label>
                  <textarea id={`strengths-${applicationId}`} className="input" rows={3} value={strengths} onChange={(e) => setStrengths(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor={`improve-${applicationId}`}><strong>Question (d):</strong> Area for improvement *</label>
                  <textarea id={`improve-${applicationId}`} className="input" rows={3} value={improvements} onChange={(e) => setImprovements(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor={`genrem-${applicationId}`}><strong>Additional remarks</strong> (optional)</label>
                  <textarea id={`genrem-${applicationId}`} className="input" rows={3} value={generalRemarks} onChange={(e) => setGeneralRemarks(e.target.value)} />
                </div>
                <div className="form-grid">
                  <div className="field">
                    <label htmlFor={`assessor-${applicationId}`}><strong>(e) Name of Assessor *</strong></label>
                    <input id={`assessor-${applicationId}`} className="input" value={assessorName} onChange={(e) => setAssessorName(e.target.value)} required />
                  </div>
                  <div className="field">
                    <label htmlFor={`assessordesig-${applicationId}`}>Assessor Designation / Job Title</label>
                    <input id={`assessordesig-${applicationId}`} className="input" value={assessorDesignation} onChange={(e) => setAssessorDesignation(e.target.value)} placeholder="e.g. Supervisor / HR Manager" />
                  </div>
                  <div className="field">
                    <label htmlFor={`assessdate-${applicationId}`}>Date *</label>
                    <input id={`assessdate-${applicationId}`} className="input" type="date" value={assessorDate} onChange={(e) => setAssessorDate(e.target.value)} required />
                  </div>
                </div>
                <div className="field">
                  <label>Would you recommend this student? *</label>
                  <div className="row" style={{ gap: ".5rem" }}>
                    {[{v:true,l:"Yes"},{v:false,l:"No"}].map((o) => (
                      <label key={o.l} className="btn" style={recommend === o.v ? { background: "var(--brand-soft)", borderColor: "var(--brand)" } : undefined}>
                        <input type="radio" name={`rec-${applicationId}`} className="sr-only" checked={recommend === o.v} onChange={() => setRecommend(o.v)} />{o.l}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <label htmlFor={`resp-${applicationId}`}>Signed/stamped completed copy (optional upload)</label>
                  <input id={`resp-${applicationId}`} className="input" type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={(e) => setResponseFile(e.target.files?.[0] ?? null)} />
                </div>
                <div className="row" style={{ gap: ".5rem", flexWrap: "wrap", alignItems: "center" }}>
                  <button className="btn btn-primary" type="button" disabled={!complete || busy} onClick={() => setConfirm(true)}>{busy ? "Submitting…" : "Review & submit (seal)"}</button>
                  {!complete && <span className="hint">Complete all Section B scores and required Section C fields to submit.</span>}
                </div>
                <ConfirmDialog open={confirm} title="Submit final evaluation?" confirmLabel="Submit and lock" busy={busy} danger onConfirm={submitEvaluation} onCancel={() => setConfirm(false)}>
                  Once submitted, this official evaluation is <strong>sealed</strong>. Neither you nor the student can change it afterwards.
                </ConfirmDialog>
              </div>
            ) : (
              <p className="muted">HR has your form (sent {fmtDate(ev?.requestedAt)}). Once they submit it, the completed official report appears here as <strong>read-only</strong>.</p>
            )}
          </div>
        </div>
      )}

      {ev && !ev.locked && role !== "COMPANY" && (
        <p className="hint">Status: waiting for HR to complete and seal the official reporting form.</p>
      )}

      {ev && locked && (
        <div className="row no-print" style={{ gap: ".5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              document.body.classList.add("printing-evaluation");
              const el = document.getElementById(`eval-sheet-${applicationId}`);
              if (el) el.setAttribute("data-print-target", "true");
              window.print();
              setTimeout(() => {
                document.body.classList.remove("printing-evaluation");
                if (el) el.removeAttribute("data-print-target");
              }, 400);
            }}
          >
            Download / Print Official Evaluation (PDF)
          </button>
        </div>
      )}
    </section>
  );
}

function deriveFactorScore(scores: Record<string, number> | null | undefined, factor: (typeof OFFICIAL_FACTORS)[number], remarks?: string | null): number | null {
  if (remarks) {
    const label = factor.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`- ${label}:\\s*(\\d{1,2})/10`);
    const m = remarks.match(re);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= 10) return n;
    }
  }
  if (!scores) return null;
  const core = factor.core ? scores[factor.core] : null;
  if (typeof core !== "number") return null;
  return Math.min(10, Math.max(1, core * 2));
}

const th: React.CSSProperties = { border: "1px solid #cbd5e1", padding: ".5rem .55rem", textAlign: "left", background: "#f8fafc", verticalAlign: "top" };
const td: React.CSSProperties = { border: "1px solid #cbd5e1", padding: ".5rem .55rem", verticalAlign: "top" };

