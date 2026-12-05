import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { ok, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const format = req.nextUrl.searchParams.get('format');

  if (s.role === 'STUDENT') {
    const [apps, reports, attendance, evals] = await Promise.all([
      prisma.application.findMany({
        where: { studentId: s.userId },
        include: { vacancy: { select: { title: true, company: { select: { name: true } } } } },
      }),
      prisma.weeklyReport.findMany({ where: { studentId: s.userId } }),
      prisma.attendanceRecord.findMany({ where: { application: { studentId: s.userId } } }),
      prisma.evaluation.findMany({ where: { application: { studentId: s.userId } } }),
    ]);

    const summary = {
      totalApplications: apps.length,
      accepted: apps.filter((a) => a.status === 'ACCEPTED' || a.status === 'COMPLETED').length,
      rejected: apps.filter((a) => a.status === 'REJECTED').length,
      pending: apps.filter((a) => ['DRAFT', 'SUBMITTED', 'REVIEWING', 'SHORTLISTED'].includes(a.status)).length,
      completed: apps.filter((a) => a.status === 'COMPLETED').length,
      weeklyReportsTotal: reports.length,
      weeklyReportsApproved: reports.filter((r) => r.status === 'APPROVED').length,
      attendancePresent: attendance.filter((a) => a.status === 'PRESENT').length,
      attendanceTotal: attendance.length,
      evaluationsCompleted: evals.filter((e) => e.status === 'SUBMITTED').length,
    };

    if (format === 'csv') {
      const rows = [
        ['Application ID', 'Role', 'Organization', 'Status', 'Applied Date'],
        ...apps.map((a) => [a.id, a.vacancy.title, a.vacancy.company.name, a.status, a.createdAt.toISOString()]),
      ];
      const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="student-internship-report.csv"',
        },
      });
    }

    return ok({ role: 'STUDENT', summary });
  }

  // COMPANY HR Analytics
  const companyId = s.companyId!;
  const [vacancies, apps, reports, attendance, evals] = await Promise.all([
    prisma.vacancy.findMany({ where: { companyId }, include: { department: { select: { name: true } } } }),
    prisma.application.findMany({
      where: { vacancy: { companyId } },
      include: {
        student: { select: { fullName: true, student: { select: { studentIdNo: true, program: true, level: true } } } },
        vacancy: { select: { title: true, department: { select: { name: true } } } },
      },
    }),
    prisma.weeklyReport.findMany({ where: { application: { vacancy: { companyId } } } }),
    prisma.attendanceRecord.findMany({ where: { application: { vacancy: { companyId } } } }),
    prisma.evaluation.findMany({ where: { application: { vacancy: { companyId } } } }),
  ]);

  const summary = {
    totalOpportunities: vacancies.length,
    openOpportunities: vacancies.filter((v) => v.status === 'OPEN').length,
    totalApplications: apps.length,
    pendingApplications: apps.filter((a) => a.status === 'SUBMITTED' || a.status === 'REVIEWING').length,
    shortlistedStudents: apps.filter((a) => a.status === 'SHORTLISTED').length,
    acceptedStudents: apps.filter((a) => a.status === 'ACCEPTED').length,
    activeInterns: apps.filter((a) => a.status === 'ACCEPTED').length,
    completedInternships: apps.filter((a) => a.status === 'COMPLETED').length,
    pendingEvaluations: evals.filter((e) => e.status === 'REQUESTED').length,
    completedEvaluations: evals.filter((e) => e.status === 'SUBMITTED').length,
    weeklyReportsPending: reports.filter((r) => r.status === 'PENDING').length,
    weeklyReportsApproved: reports.filter((r) => r.status === 'APPROVED').length,
    attendanceTotal: attendance.length,
    attendancePresent: attendance.filter((a) => a.status === 'PRESENT').length,
  };

  if (format === 'csv') {
    const rows = [
      ['Applicant Name', 'Student ID', 'Programme', 'Level', 'Vacancy', 'Department', 'Status', 'Submitted At'],
      ...apps.map((a) => [
        a.student.fullName,
        a.student.student?.studentIdNo ?? '',
        a.student.student?.program ?? '',
        a.student.student?.level ?? '',
        a.vacancy.title,
        a.vacancy.department.name,
        a.status,
        a.createdAt.toISOString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="hr-internship-analytics.csv"',
      },
    });
  }

  return ok({ role: 'COMPANY', summary, vacancies, recentApplications: apps.slice(0, 20) });
});
