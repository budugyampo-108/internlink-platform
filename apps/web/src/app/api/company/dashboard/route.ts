import { computeCompanyCompletion } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { ok, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';

export const GET = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const companyId = s.companyId!;

  const [
    company,
    vacanciesCount,
    applications,
    pendingEvaluations,
    pendingWeeklyReports,
    notifications,
    unreadNotifications,
    recentLogs,
  ] = await Promise.all([
    prisma.company.findUniqueOrThrow({ where: { id: companyId } }),
    prisma.vacancy.count({ where: { companyId } }),
    prisma.application.findMany({
      where: { vacancy: { companyId } },
      select: { id: true, status: true },
    }),
    prisma.evaluation.count({
      where: { status: 'REQUESTED', application: { vacancy: { companyId } } },
    }),
    prisma.weeklyReport.count({
      where: { status: 'PENDING', application: { vacancy: { companyId } } },
    }),
    prisma.notification.findMany({
      where: { userId: s.userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.notification.count({ where: { userId: s.userId, isRead: false } }),
    prisma.auditLog.findMany({
      where: {
        OR: [{ actorId: s.userId }, { entity: 'Company', entityId: companyId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
  ]);

  const counts = {
    totalOpportunities: vacanciesCount,
    totalApplications: applications.length,
    pendingApplications: applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'REVIEWING').length,
    shortlistedStudents: applications.filter((a) => a.status === 'SHORTLISTED').length,
    acceptedStudents: applications.filter((a) => a.status === 'ACCEPTED').length,
    activeInterns: applications.filter((a) => a.status === 'ACCEPTED').length,
    completedInternships: applications.filter((a) => a.status === 'COMPLETED').length,
    pendingEvaluations,
    pendingWeeklyReports,
  };

  const completeness = computeCompanyCompletion(company);

  return ok({
    company: {
      id: company.id,
      name: company.name,
      logoUrl: company.logoUrl,
      industry: company.industry,
      publicationStatus: company.publicationStatus,
      city: company.city,
      region: company.region,
      publishedAt: company.publishedAt,
    },
    completeness,
    counts,
    notifications,
    unreadNotifications,
    recentLogs,
  });
});
