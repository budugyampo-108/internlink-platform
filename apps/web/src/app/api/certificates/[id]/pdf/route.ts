import { prisma } from '@/lib/db';
import { HttpError, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';
import { qrMatrix } from '@/lib/qr';

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function text(x: number, y: number, size: number, s: string, bold = false) {
  const font = bold ? '/F2' : '/F1';
  return `BT ${font} ${size} Tf ${x} ${y} Td (${esc(s)}) Tj ET`;
}

function line(x1: number, y1: number, x2: number, y2: number) {
  return `${x1} ${y1} m ${x2} ${y2} l S`;
}

function qrDrawing(url: string, x: number, y: number, size: number) {
  const m = qrMatrix(url);
  const n = m.length;
  const quiet = 4;
  const total = n + quiet * 2;
  const cell = size / total;
  const rects: string[] = [];
  // white background/quiet zone
  rects.push(`${x} ${y} ${size} ${size} re f`);
  rects.push('0 0 0 rg');
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (!m[r][c]) continue;
      const px = x + (c + quiet) * cell;
      // PDF y grows up; QR row 0 is top
      const py = y + size - (r + quiet + 1) * cell;
      rects.push(`${px.toFixed(2)} ${py.toFixed(2)} ${Math.max(cell, 0.8).toFixed(2)} ${Math.max(cell, 0.8).toFixed(2)} re f`);
    }
  }
  return rects.join('\n');
}

function buildPdf(lines: string[]) {
  const content = lines.join('\n');
  const final: string[] = [];
  final.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); //1
  final.push(`<< /Type /Pages /Kids [4 0 R] /Count 1 >>`); //2
  final.push('<< /Type /Catalog /Pages 2 0 R >>'); //3
  final.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 1 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`); //4
  final.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'); //5
  final.push(`<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}\nendstream`); //6
  let pdf = '%PDF-1.4\n%\xFF\xFF\xFF\xFF\n';
  const offsets: number[] = [0];
  for (let i = 0; i < final.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${final[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${final.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  pdf += `trailer\n<< /Size ${final.length + 1} /Root 3 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

export const GET = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const cert = await prisma.certificate.findUnique({
    where: { id: params.id },
    include: {
      student: { select: { id: true, fullName: true, student: { select: { studentIdNo: true, program: true, institution: true } } } },
      company: { select: { id: true, name: true, logoUrl: true, signatureUrl: true, stampUrl: true, city: true, region: true } },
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
  const completion = new Date(cert.completionDate).toDateString();
  const issued = new Date(cert.issuedAt).toDateString();
  const place = [cert.company.city, cert.company.region].filter(Boolean).join(', ') || 'Ghana';
  const verifyUrl = `${new URL(req.url).origin}/verify/certificate/${encodeURIComponent(cert.certificateNo)}`;

  const L: string[] = [];
  // border
  L.push('2 w'); L.push(line(36, 36, 559, 36)); L.push(line(559, 36, 559, 806)); L.push(line(559, 806, 36, 806)); L.push(line(36, 806, 36, 36));
  L.push('0.5 w'); L.push(line(48, 48, 547, 48)); L.push(line(547, 48, 547, 794)); L.push(line(547, 794, 48, 794)); L.push(line(48, 794, 48, 48));
  L.push(text(297 - (companyName.length * 4), 740, 18, companyName.toUpperCase(), true));
  L.push(text(220, 718, 10, place, false));
  L.push(text(170, 680, 24, 'CERTIFICATE OF COMPLETION', true));
  L.push(text(205, 658, 11, 'Internship / Industrial Attachment', false));
  L.push(line(150, 645, 445, 645));
  L.push(text(250, 610, 11, 'This is to certify that', false));
  L.push(text(297 - (studentName.length * 5), 575, 22, studentName, true));
  L.push(line(140, 562, 455, 562));
  const line1 = `has successfully completed an internship/attachment as`;
  L.push(text(297 - (line1.length * 2.7), 535, 11, line1, false));
  L.push(text(297 - (role.length * 3.2), 510, 14, role, true));
  L.push(text(297 - ((`Department: ${dept}`).length * 2.6), 488, 10, `Department: ${dept}`, false));
  L.push(text(297 - ((`at ${companyName}`).length * 2.8), 468, 11, `at ${companyName}`, false));
  L.push(text(120, 420, 10, `Duration: ${cert.duration}`, false));
  L.push(text(120, 400, 10, `Completion Date: ${completion}`, false));
  L.push(text(120, 380, 10, `Certificate No: ${cert.certificateNo}`, false));
  L.push(text(120, 360, 10, `Issued: ${issued}`, false));
  L.push(text(120, 340, 10, `Status: ${cert.status === 'VALID' ? 'Valid' : 'Revoked'}`, false));
  if (cert.remarks) {
    const rem = cert.remarks.slice(0, 90);
    L.push(text(120, 320, 10, `Remarks: ${rem}`, false));
  }
  L.push(line(120, 180, 280, 180));
  L.push(text(120, 165, 10, cert.issuedByName, true));
  L.push(text(120, 150, 9, 'Authorized HR / Supervisor', false));
  L.push(line(350, 180, 500, 180));
  L.push(text(350, 165, 10, 'Official Stamp / Signature', true));
  L.push(text(350, 150, 9, companyName, false));

  // QR verification block
  L.push(qrDrawing(verifyUrl, 430, 260, 110));
  L.push(text(430, 245, 8, 'Scan to verify', true));
  L.push(text(360, 232, 7, 'Verification confirms this certificate record exists in InternLink.', false));

  L.push(text(90, 90, 8, 'This certificate was issued through InternLink. Scan the QR code or verify using the certificate number.', false));
  L.push(text(120, 75, 8, `Status at download: ${cert.status}. Downloaded by an authenticated user.`, false));

  const pdf = buildPdf(L);
  const filename = `certificate-${cert.certificateNo}.pdf`;
  return new Response(pdf, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
});
