import { scoreVacancyRecommendation } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { ok, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';

export const GET = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const now = new Date();

  const [
    user,
    applications,
    openVacancies,
    publishedOrgsCount,
    introLettersCount,
    weeklyReportsCount,
    attendanceRecords,
    notifications,
    unreadNotifications,
    savedIds,
  ] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: s.userId },
      select: { id: true, fullName: true, email: true, student: true },
    }),
    prisma.application.findMany({
      where: { studentId: s.userId },
      include: {
        vacancy: { select: { title: true, company: { select: { name: true } } } },
        evaluation: { select: { id: true, status: true, universitySubmission: { select: { id: true } } } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.vacancy.findMany({
      where: {
        status: 'OPEN',
        slotsFilled: { lt: prisma.vacancy.fields.slots },
        OR: [{ deadline: null }, { deadline: { gte: now } }],
        company: { publicationStatus: 'PUBLISHED' },
      },
      include: {
        department: { select: { name: true } },
        company: { select: { id: true, name: true, logoUrl: true, industry: true, city: true, region: true } },
      },
      take: 40,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.company.count({ where: { publicationStatus: 'PUBLISHED' } }),
    prisma.introLetterRequest.count({ where: { studentId: s.userId } }),
    prisma.weeklyReport.count({ where: { studentId: s.userId } }),
    prisma.attendanceRecord.findMany({
      where: { application: { studentId: s.userId } },
      select: { status: true },
    }),
    prisma.notification.findMany({
      where: { userId: s.userId },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
    prisma.notification.count({ where: { userId: s.userId, isRead: false } }),
    prisma.savedVacancy.findMany({
      where: { studentId: s.userId },
      select: { vacancyId: true },
    }),
  ]);

  const counts = {
    totalApplications: applications.length,
    acceptedApplications: applications.filter((a) => a.status === 'ACCEPTED' || a.status === 'COMPLETED').length,
    pendingApplications: applications.filter((a) => ['DRAFT', 'SUBMITTED', 'REVIEWING', 'SHORTLISTED'].includes(a.status)).length,
    rejectedApplications: applications.filter((a) => a.status === 'REJECTED').length,
    completedInternships: applications.filter((a) => a.status === 'COMPLETED').length,
    availableOpportunities: openVacancies.length,
    publishedOrganizations: publishedOrgsCount,
    weeklyReportsCount,
    savedCount: savedIds.length,
  };

  // Pending documents summary
  const pendingDocuments: { title: string; detail: string; link: string }[] = [];
  if (introLettersCount === 0) {
    pendingDocuments.push({
      title: 'Introductory Letter',
      detail: 'Generate or request your Pentecost University introductory letter before applying.',
      link: '/student/intro-letter',
    });
  }
  for (const app of applications) {
    if (app.status === 'ACCEPTED' && !app.acceptanceDocId) {
      pendingDocuments.push({
        title: `Acceptance Letter — ${app.vacancy.company.name}`,
        detail: 'Upload your signed organization acceptance letter.',
        link: `/student/applications/${app.id}`,
      });
    }
    if (app.status === 'COMPLETED' && !app.evaluation) {
      pendingDocuments.push({
        title: `Evaluation Form — ${app.vacancy.company.name}`,
        detail: 'Send your evaluation form to HR for grading.',
        link: '/student/evaluations',
      });
    }
    if (app.evaluation?.status === 'SUBMITTED' && !app.evaluation.universitySubmission) {
      pendingDocuments.push({
        title: `Submit Completed Evaluation — ${app.vacancy.company.name}`,
        detail: 'Download HR’s sealed evaluation and upload it to university records.',
        link: '/student/evaluations',
      });
    }
  }

  // Upcoming deadlines
  const upcomingDeadlines = openVacancies
    .filter((v) => v.deadline !== null)
    .sort((a, b) => a.deadline!.getTime() - b.deadline!.getTime())
    .slice(0, 5)
    .map((v) => ({
      id: v.id,
      title: v.title,
      companyName: v.company.name,
      deadline: v.deadline,
    }));

  // Rule-based recommendations
  const profile = user.student;
  const recommendedOpportunities = openVacancies
    .map((v) => {
      const rec = scoreVacancyRecommendation(profile ?? {}, {
        title: v.title,
        requiredSkills: v.requiredSkills,
        eligiblePrograms: v.eligiblePrograms,
        locationText: v.locationText,
        companyIndustry: v.company.industry,
        companyCity: v.company.city,
        companyRegion: v.company.region,
        departmentName: v.department.name,
      });
      return {
        id: v.id,
        title: v.title,
        companyId: v.company.id,
        companyName: v.company.name,
        companyIndustry: v.company.industry,
        companyCity: v.company.city,
        companyRegion: v.company.region,
        departmentName: v.department.name,
        slotsLeft: v.slots - v.slotsFilled,
        deadline: v.deadline,
        matchScore: rec.score,
        matchReasons: rec.reasons,
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 5);

  // Recommended organizations (distinct published orgs)
  const recommendedOrgs = await prisma.company.findMany({
    where: { publicationStatus: 'PUBLISHED' },
    select: {
      id: true,
      name: true,
      logoUrl: true,
      industry: true,
      city: true,
      region: true,
      _count: { select: { vacancies: { where: { status: 'OPEN' } } } },
    },
    take: 6,
    orderBy: { publishedAt: 'desc' },
  });

  const attendanceSummary = {
    total: attendanceRecords.length,
    present: attendanceRecords.filter((r) => r.status === 'PRESENT').length,
    late: attendanceRecords.filter((r) => r.status === 'LATE').length,
    absent: attendanceRecords.filter((r) => r.status === 'ABSENT').length,
    excused: attendanceRecords.filter((r) => r.status === 'EXCUSED').length,
  };

  return ok({
    user,
    counts,
    attendanceSummary,
    pendingDocuments,
    upcomingDeadlines,
    notifications,
    unreadNotifications,
    recommendedOpportunities,
    recommendedOrgs,
  });
});
