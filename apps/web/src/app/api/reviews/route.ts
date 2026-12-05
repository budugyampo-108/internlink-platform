import { reviewCreateSchema, reviewHrFeedbackSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification, notifyCompanyMembers } from '@/lib/notifications';
import { z } from 'zod';

const patchSchema = reviewHrFeedbackSchema.extend({ id: z.string().min(20).max(40) }).strict();

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const companyId = req.nextUrl.searchParams.get('companyId') || undefined;

  const where = companyId
    ? { companyId }
    : s.role === 'STUDENT'
      ? { studentId: s.userId }
      : { companyId: s.companyId! };

  const reviews = await prisma.internshipReview.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      company: { select: { name: true, industry: true } },
      student: { select: { fullName: true, student: { select: { program: true } } } },
      application: { select: { vacancy: { select: { title: true } } } },
    },
  });

  return ok({ reviews });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const body = await readJson(req, reviewCreateSchema);
  const app = await loadParticipantApplication(body.applicationId, s);

  if (app.status !== 'ACCEPTED' && app.status !== 'COMPLETED') {
    throw new HttpError(409, 'Only genuine accepted or completed internships can be reviewed', 'NOT_ACCEPTED');
  }

  const review = await prisma.$transaction(async (tx) => {
    const rev = await tx.internshipReview.upsert({
      where: { applicationId: app.id },
      update: {
        learningRating: body.learningRating,
        environmentRating: body.environmentRating,
        supervisionRating: body.supervisionRating,
        developmentRating: body.developmentRating,
        overallRating: body.overallRating,
        comment: body.comment,
      },
      create: {
        applicationId: app.id,
        studentId: s.userId,
        companyId: app.vacancy.companyId,
        learningRating: body.learningRating,
        environmentRating: body.environmentRating,
        supervisionRating: body.supervisionRating,
        developmentRating: body.developmentRating,
        overallRating: body.overallRating,
        comment: body.comment,
      },
    });
    await audit(tx, req, s.userId, 'review.submit', 'InternshipReview', rev.id, { overallRating: rev.overallRating });
    return rev;
  });

  await notifyCompanyMembers(app.vacancy.companyId, {
    type: 'INTERNSHIP_REVIEW',
    title: `New Internship Review (${body.overallRating}/5)`,
    body: `${app.student.fullName} submitted feedback on their internship at ${app.vacancy.company.name}.`,
    link: '/company/interns',
  });

  return ok({ review }, 201);
});

export const PATCH = route(async (req) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, patchSchema);

  const existing = await prisma.internshipReview.findFirst({
    where: { id: body.id, companyId: s.companyId! },
    include: { company: { select: { name: true } } },
  });
  if (!existing) throw new HttpError(404, 'Review not found', 'NOT_FOUND');

  const updated = await prisma.internshipReview.update({
    where: { id: existing.id },
    data: { hrFeedback: body.hrFeedback },
  });

  await createNotification({
    userId: existing.studentId,
    type: 'HR_FEEDBACK_POSTED',
    title: `Organization Feedback from ${existing.company.name}`,
    body: body.hrFeedback.slice(0, 140),
    link: '/student/reviews',
  });

  return ok({ review: updated });
});
