import { prisma } from '@/lib/db';
import { HttpError, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

function esc(s: string) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const GET = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const cert = await prisma.certificate.findUnique({
    where: { id: params.id },
    include: {
      student: { select: { id: true, fullName: true, student: { select: { studentIdNo: true, program: true, institution: true } } } },
      company: { select: { id: true, name: true, logoUrl: true, signatureUrl: true, stampUrl: true, city: true, region: true, hrContactName: true, hrDesignation: true } },
      application: { select: { vacancy: { select: { title: true, department: { select: { name: true } } } } } },
    },
  });
  if (!cert) throw new HttpError(404, 'Certificate not found', 'NOT_FOUND');
  const isOwnerStudent = s.role === 'STUDENT' && cert.studentId === s.userId;
  const isOwnerCompany = s.role === 'COMPANY' && cert.companyId === s.companyId;
  if (!isOwnerStudent && !isOwnerCompany) throw new HttpError(403, 'Forbidden', 'FORBIDDEN');

  const studentName = cert.student.fullName || 'Student';
  const companyName = cert.company.name || 'Organization';
  const role = cert.application.vacancy.title;
  const dept = cert.application.vacancy.department.name;
  const completion = new Date(cert.completionDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const issued = new Date(cert.issuedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const place = [cert.company.city, cert.company.region].filter(Boolean).join(', ') || 'Ghana';
  const verifyUrl = `${new URL(req.url).origin}/verify/certificate/${encodeURIComponent(cert.certificateNo)}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(verifyUrl)}`;
  const logo = cert.company.logoUrl ? `<img src="${esc(cert.company.logoUrl)}" alt="Organization logo" style="width:84px;height:84px;object-fit:contain;border-radius:10px;border:1px solid #e5e7eb;background:#fff;padding:6px" />` : `<div style="width:84px;height:84px;border-radius:10px;border:1px solid #e5e7eb;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:12px">Logo</div>`;
  const signature = cert.company.signatureUrl ? `<img src="${esc(cert.company.signatureUrl)}" alt="Authorized signature" style="max-height:64px;max-width:220px;object-fit:contain;display:block;margin:0 auto 4px" />` : `<div style="height:64px"></div>`;
  const stamp = cert.company.stampUrl ? `<img src="${esc(cert.company.stampUrl)}" alt="Official stamp" style="width:110px;height:110px;object-fit:contain;opacity:.92" />` : `<div style="width:110px;height:110px;border:1px dashed #cbd5e1;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#94a3b8;font-size:11px;margin:0 auto">Official Stamp</div>`;
  const statusColor = cert.status === 'VALID' ? '#065f46' : '#991b1b';
  const statusBg = cert.status === 'VALID' ? '#d1fae5' : '#fee2e2';
  const hrDesignation = cert.company.hrDesignation || 'Authorized HR / Supervisor';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Certificate - ${esc(cert.certificateNo)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin:0; padding:16px; background:#f1f5f9; font-family: Georgia, 'Times New Roman', serif; color:#0f172a; }
    .toolbar { max-width: 1120px; margin: 0 auto 10px; display:flex; gap:.6rem; justify-content:space-between; align-items:center; font-family: system-ui, -apple-system, sans-serif; }
    .btn { background:#4338ca; color:#fff; border:none; padding:.65rem 1rem; border-radius:10px; font-weight:700; cursor:pointer; text-decoration:none; }
    .muted { color:#475569; font-size:13px; }
    .sheet { width: 277mm; max-width: 100%; min-height: 190mm; margin: 0 auto; background:#fff; padding:10mm; border: 8px double #4338ca; box-shadow: 0 10px 30px rgba(15,23,42,.08); position:relative; overflow:hidden; }
    .inner { border:1px solid #c7d2fe; padding:10mm 10mm 8mm; min-height: 168mm; position:relative; display:flex; flex-direction:column; justify-content:space-between; }
    .watermark { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; pointer-events:none; font-size:72px; font-weight:800; color:rgba(67,56,202,0.04); transform:rotate(-24deg); letter-spacing:6px; }
    .header { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:6px; }
    .org { text-align:center; flex:1; }
    .org h1 { margin:0; font-size:24px; letter-spacing:.04em; text-transform:uppercase; }
    .org p { margin:3px 0 0; font-family: system-ui, -apple-system, sans-serif; color:#475569; font-size:12px; }
    .title { text-align:center; margin: 10px 0 4px; }
    .title h2 { margin:0; font-size:30px; letter-spacing:.14em; color:#1e1b4b; }
    .title p { margin:6px 0 0; font-family: system-ui, -apple-system, sans-serif; color:#475569; letter-spacing:.08em; text-transform:uppercase; font-size:11px; }
    .rule { height:1px; background:linear-gradient(90deg, transparent, #818cf8, transparent); margin: 10px auto; max-width: 480px; }
    .certify { text-align:center; font-size:14px; margin: 10px 0 6px; font-family: system-ui, -apple-system, sans-serif; color:#334155; }
    .name { text-align:center; font-size:34px; font-weight:700; margin: 4px 0 8px; color:#111827; line-height:1.15; }
    .body { text-align:center; font-size:15px; line-height:1.7; max-width: 760px; margin: 0 auto; color:#1f2937; }
    .meta { display:grid; grid-template-columns: repeat(3, minmax(0,1fr)); gap:10px; margin: 16px auto 6px; max-width: 760px; width:100%; }
    .meta .box { border:1px solid #e2e8f0; background:#f8fafc; border-radius:10px; padding:8px 10px; font-family: system-ui, -apple-system, sans-serif; }
    .meta .label { font-size:10px; color:#64748b; text-transform:uppercase; letter-spacing:.05em; font-weight:700; }
    .meta .val { margin-top:3px; font-size:13px; color:#0f172a; font-weight:600; }
    .footer { display:flex; justify-content:space-between; align-items:flex-end; gap:16px; margin-top:14px; flex-wrap:nowrap; }
    .sigblock { text-align:center; min-width:220px; font-family: system-ui, -apple-system, sans-serif; }
    .sigline { border-top:1px solid #64748b; margin-top:4px; padding-top:6px; font-weight:700; font-size:13px; }
    .sigsub { font-size:11px; color:#475569; margin-top:2px; }
    .stampblock { text-align:center; min-width:140px; }
    .qrblock { text-align:center; font-family: system-ui, -apple-system, sans-serif; }
    .qrblock img { width:96px; height:96px; border:1px solid #e5e7eb; border-radius:8px; padding:5px; background:#fff; }
    .qrblock .cap { font-size:10px; color:#475569; margin-top:4px; font-weight:700; }
    .bottom { margin-top:10px; display:flex; justify-content:space-between; gap:12px; align-items:flex-end; flex-wrap:wrap; font-family: system-ui, -apple-system, sans-serif; }
    .certno { font-size:11px; color:#475569; }
    .status { display:inline-block; padding:.2rem .55rem; border-radius:999px; font-weight:800; font-size:10px; background:${statusBg}; color:${statusColor}; }
    @media print {
      html, body { background:#fff; padding:0; margin:0; width:100%; height:auto; }
      .toolbar { display:none !important; }
      .sheet { box-shadow:none; margin:0; width:100%; max-width:none; min-height:0; height:auto; padding:8mm; border-width:6px; page-break-inside: avoid; break-inside: avoid; }
      .inner { min-height:0; padding:8mm; }
      .footer, .bottom, .meta { break-inside: avoid; page-break-inside: avoid; }
    }
    @media (max-width: 900px) { .footer { flex-wrap:wrap; justify-content:center; } .meta { grid-template-columns: 1fr; } .name { font-size:28px; } .title h2 { font-size:24px; } .sheet { width:100%; min-height:0; } .inner { min-height:0; } }
  </style>
</head>
<body>
  <div class="toolbar">
    <div>
      <div style="font-weight:800; font-family:system-ui,-apple-system,sans-serif;">Internship Completion Certificate</div>
      <div class="muted">Use your browser's Print / Save as PDF to download this certificate.</div>
    </div>
    <button class="btn" onclick="window.print()">Download / Print PDF</button>
  </div>
  <div class="sheet">
    <div class="inner">
      <div class="watermark">INTERNSHIP</div>
      <div class="header">
        ${logo}
        <div class="org">
          <h1>${esc(companyName)}</h1>
          <p>${esc(place)}</p>
        </div>
        <div style="width:84px"></div>
      </div>

      <div class="title">
        <h2>CERTIFICATE OF COMPLETION</h2>
        <p>Internship / Industrial Attachment</p>
      </div>
      <div class="rule"></div>

      <div class="certify">This is to certify that</div>
      <div class="name">${esc(studentName)}</div>
      <div class="body">
        has successfully completed an internship/industrial attachment as
        <strong>${esc(role)}</strong> in the <strong>${esc(dept)}</strong> department at
        <strong>${esc(companyName)}</strong>. This certificate is awarded in recognition of the student's
        participation, conduct, and completion of the attachment period.
      </div>

      <div class="meta">
        <div class="box"><div class="label">Duration</div><div class="val">${esc(cert.duration)}</div></div>
        <div class="box"><div class="label">Completion Date</div><div class="val">${esc(completion)}</div></div>
        <div class="box"><div class="label">Date Issued</div><div class="val">${esc(issued)}</div></div>
      </div>

      ${cert.remarks ? `<div style="max-width:760px;margin:10px auto 0;font-family:system-ui,-apple-system,sans-serif;font-size:13px;color:#334155;text-align:center;"><strong>Remarks:</strong> ${esc(cert.remarks)}</div>` : ''}

      <div class="footer">
        <div class="sigblock">
          ${signature}
          <div class="sigline">${esc(cert.issuedByName)}</div>
          <div class="sigsub">${esc(hrDesignation)}</div>
          <div class="sigsub">For ${esc(companyName)}</div>
        </div>

        <div class="stampblock">
          ${stamp}
          <div style="font-family:system-ui,-apple-system,sans-serif;font-size:11px;color:#475569;margin-top:6px;font-weight:700;">Official Stamp</div>
        </div>

        <div class="qrblock">
          <img src="${esc(qrSrc)}" alt="Verification QR code" />
          <div class="cap">Scan to verify</div>
        </div>
      </div>

      <div class="bottom">
        <div class="certno">
          <div><strong>Certificate No:</strong> <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace">${esc(cert.certificateNo)}</span></div>
          <div style="margin-top:4px"><strong>Verification:</strong> ${esc(verifyUrl)}</div>
        </div>
        <div><span class="status">${cert.status === 'VALID' ? 'VALID CERTIFICATE' : 'REVOKED'}</span></div>
      </div>
    </div>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
