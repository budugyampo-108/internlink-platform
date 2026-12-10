import { z } from 'zod';
import { studentEvaluationRequestSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { notifyCompanyMembers } from '@/lib/notifications';

const createSchema = studentEvaluationRequestSchema.extend({ applicationId: z.string().min(20).max(40) }).strict();

/** List all applications/evaluations relevant to the current Student or Company HR. */
export const GET = route(async (req) => {
  const s = await requireSession(req);
  const where =
    s.role === 'STUDENT'
      ? { studentId: s.userId, status: { in: ['ACCEPTED' as const, 'COMPLETED' as const] } }
      : { vacancy: { companyId: s.companyId! }, status: { in: ['ACCEPTED' as const, 'COMPLETED' as const] } };

  const applications = await prisma.application.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      vacancy: { select: { title: true, company: { select: { id: true, name: true } }, department: { select: { name: true } } } },
      student: { select: { fullName: true, student: { select: { studentIdNo: true, program: true, level: true } } } },
      evaluation: { include: { universitySubmission: true } },
    },
  });

  return ok({ items: applications });
});

/**
 * STUDENT initiates the post-attachment evaluation by attaching the form HR should open/fill.
 */
export const POST = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const { applicationId, formDocId } = await readJson(req, createSchema);
  const app = await loadParticipantApplication(applicationId, s);

  if (app.status !== 'COMPLETED' && app.status !== 'ACCEPTED') {
    throw new HttpError(409, 'Evaluation opens once your attachment is accepted or marked completed', 'NOT_COMPLETED');
  }
  const doc = await prisma.document.findFirst({ where: { id: formDocId, ownerId: s.userId, kind: 'EVAL_FORM' } });
  if (!doc) throw new HttpError(400, 'Invalid evaluation form file', 'VALIDATION');

  const evaluation = await prisma.$transaction(async (tx) => {
    const e = await tx.evaluation.create({
      data: { applicationId, formDocId, requestedById: s.userId, status: 'REQUESTED' },
    });
    await audit(tx, req, s.userId, 'evaluation.request', 'Evaluation', e.id, { applicationId });
    return e;
  });

  await notifyCompanyMembers(app.vacancy.companyId, {
    type: 'EVALUATION_REQUESTED',
    title: `Evaluation Form Submitted: ${app.student.fullName}`,
    body: `${app.student.fullName} submitted their evaluation report form for ${app.vacancy.title}. Please complete and seal the official reporting form.`,
    link: `/company/evaluations`,
  });

  return ok({ evaluation: { id: evaluation.id, status: evaluation.status } }, 201);
});
