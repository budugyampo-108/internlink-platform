import { prisma } from '@/lib/db';
import { HttpError, ok, route } from '@/lib/http';

/**
 * PUBLIC verification endpoint (no auth). Returns only non-sensitive certificate fields.
 * Used by QR-code verification page.
 */
export const GET = route<{ certificateNo: string }>(async (_req, { params }) => {
  const certificateNo = decodeURIComponent(params.certificateNo || '').trim();
  if (!certificateNo) throw new HttpError(400, 'Certificate number is required', 'VALIDATION');

  const cert = await prisma.certificate.findUnique({
    where: { certificateNo },
    select: {
      id: true,
      certificateNo: true,
      duration: true,
      completionDate: true,
      issuedAt: true,
      issuedByName: true,
      status: true,
      revokedAt: true,
      remarks: false,
      student: { select: { fullName: true } },
      company: { select: { name: true } },
    },
  });

  if (!cert) throw new HttpError(404, 'Certificate not found', 'NOT_FOUND');

  return ok({
    certificate: {
      id: cert.id,
      certificateNo: cert.certificateNo,
      studentName: cert.student.fullName,
      organization: cert.company.name,
      internshipPeriod: cert.duration,
      completionDate: cert.completionDate,
      issueDate: cert.issuedAt,
      status: cert.status, // VALID | REVOKED
      issuedBy: cert.issuedByName,
      official: true,
    },
  });
});
