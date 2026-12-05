import { randomBytes } from 'node:crypto';
import { certificateCreateSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const where = s.role === 'STUDENT' ? { studentId: s.userId } : { companyId: s.companyId! };

  const certificates = await prisma.certificate.findMany({
    where,
    orderBy: { issuedAt: 'desc' },
    include: {
      student: { select: { fullName: true, student: { select: { studentIdNo: true, program: true, institution: true } } } },
      company: { select: { name: true, logoUrl: true, city: true, region: true } },
      application: { select: { vacancy: { select: { title: true, department: { select: { name: true } } } } } },
    },
  });

  return ok({ certificates });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, certificateCreateSchema);
  const app = await loadParticipantApplication(body.applicationId, s);

  if (app.status !== 'ACCEPTED' && app.status !== 'COMPLETED') {
    throw new HttpError(409, 'Certificates can only be issued for accepted or completed interns', 'NOT_ACCEPTED');
  }

  const hrUser = await prisma.user.findUniqueOrThrow({ where: { id: s.userId }, select: { fullName: true } });
  const yr = new Date().getFullYear();
  const suffix = randomBytes(3).toString('hex').toUpperCase();
  const certificateNo = `CERT-ORG-${yr}-${suffix}`;

  const certificate = await prisma.$transaction(async (tx) => {
    const existing = await tx.certificate.findUnique({ where: { applicationId: app.id } });
    if (existing) throw new HttpError(409, 'An organization certificate has already been issued for this intern', 'CONFLICT');

    const cert = await tx.certificate.create({
      data: {
        applicationId: app.id,
        studentId: app.studentId,
        companyId: app.vacancy.companyId,
        certificateNo,
        duration: body.duration,
        completionDate: body.completionDate,
        issuedByName: hrUser.fullName,
        remarks: body.remarks,
      },
    });
    await audit(tx, req, s.userId, 'certificate.issue', 'Certificate', cert.id, { certificateNo });
    return cert;
  });

  await createNotification({
    userId: app.studentId,
    type: 'CERTIFICATE_ISSUED',
    title: `Completion Certificate Issued: ${app.vacancy.company.name}`,
    body: `${app.vacancy.company.name} issued your organization-specific Internship Completion Certificate (${certificate.certificateNo}).`,
    link: '/student/reviews',
  });

  return ok({ certificate }, 201);
});
