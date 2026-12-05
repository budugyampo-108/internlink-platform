import { weeklyReportCreateSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { notifyCompanyMembers } from '@/lib/notifications';

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const applicationId = req.nextUrl.searchParams.get('applicationId') || undefined;

  const where =
    s.role === 'STUDENT'
      ? { studentId: s.userId, ...(applicationId ? { applicationId } : {}) }
      : { application: { vacancy: { companyId: s.companyId! } }, ...(applicationId ? { applicationId } : {}) };

  const reports = await prisma.weeklyReport.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { weekNumber: 'desc' }],
    include: {
      student: { select: { fullName: true, student: { select: { studentIdNo: true, program: true } } } },
      application: {
        select: {
          id: true,
          status: true,
          vacancy: { select: { title: true, company: { select: { name: true } } } },
        },
      },
    },
  });

  return ok({ reports });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const body = await readJson(req, weeklyReportCreateSchema);
  const app = await loadParticipantApplication(body.applicationId, s);

  if (app.status !== 'ACCEPTED' && app.status !== 'COMPLETED') {
    throw new HttpError(409, 'Weekly progress reports can only be submitted for accepted or completed internships', 'NOT_ACCEPTED');
  }

  if (body.attachmentDocId) {
    const doc = await prisma.document.findFirst({
      where: { id: body.attachmentDocId, ownerId: s.userId, kind: 'WEEKLY_REPORT_ATTACHMENT' },
      select: { id: true },
    });
    if (!doc) throw new HttpError(400, 'Invalid attachment document', 'VALIDATION');
  }

  const report = await prisma.$transaction(async (tx) => {
    const r = await tx.weeklyReport.upsert({
      where: { applicationId_weekNumber: { applicationId: app.id, weekNumber: body.weekNumber } },
      update: {
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        activities: body.activities,
        skillsAcquired: body.skillsAcquired,
        challenges: body.challenges,
        lessonsLearned: body.lessonsLearned,
        comments: body.comments,
        attachmentDocId: body.attachmentDocId ?? null,
        status: 'PENDING',
      },
      create: {
        applicationId: app.id,
        studentId: s.userId,
        weekNumber: body.weekNumber,
        periodStart: body.periodStart,
        periodEnd: body.periodEnd,
        activities: body.activities,
        skillsAcquired: body.skillsAcquired,
        challenges: body.challenges,
        lessonsLearned: body.lessonsLearned,
        comments: body.comments,
        attachmentDocId: body.attachmentDocId ?? null,
      },
    });
    await audit(tx, req, s.userId, 'weekly_report.submit', 'WeeklyReport', r.id, { weekNumber: r.weekNumber });
    return r;
  });

  await notifyCompanyMembers(app.vacancy.companyId, {
    type: 'WEEKLY_REPORT_SUBMITTED',
    title: `Week ${report.weekNumber} Report: ${app.student.fullName}`,
    body: `${app.student.fullName} submitted Week ${report.weekNumber} progress report for ${app.vacancy.title}.`,
    link: '/company/reports',
  });

  return ok({ report }, 201);
});
