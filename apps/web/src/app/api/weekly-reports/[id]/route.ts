import { weeklyReportReviewSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, weeklyReportReviewSchema);

  const existing = await prisma.weeklyReport.findUnique({
    where: { id: params.id },
    include: { application: { include: { vacancy: { include: { company: { select: { id: true, name: true } } } } } } },
  });
  if (!existing || existing.application.vacancy.companyId !== s.companyId) {
    throw new HttpError(404, 'Weekly report not found', 'NOT_FOUND');
  }

  const updated = await prisma.weeklyReport.update({
    where: { id: existing.id },
    data: {
      status: body.status,
      hrRemarks: body.hrRemarks,
      reviewedAt: new Date(),
    },
  });
  await audit(prisma, req, s.userId, 'weekly_report.review', 'WeeklyReport', updated.id, { status: updated.status });

  await createNotification({
    userId: existing.studentId,
    type: 'WEEKLY_REPORT_REVIEWED',
    title: `Week ${existing.weekNumber} Report ${body.status === 'APPROVED' ? 'Approved' : 'Needs Corrections'}`,
    body: `${existing.application.vacancy.company.name} reviewed your Week ${existing.weekNumber} report: "${body.hrRemarks}"`,
    link: '/student/reports',
  });

  return ok({ report: updated });
});
