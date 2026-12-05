import { evaluationSubmissionSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

/** Stage 6: Student records submission of their completed evaluation report for university records. */
export const POST = route<{ applicationId: string }>(async (req, { params }) => {
  const s = await requireRole(req, 'STUDENT');
  const app = await loadParticipantApplication(params.applicationId, s);
  const body = await readJson(req, evaluationSubmissionSchema);

  const evaluation = await prisma.evaluation.findUnique({
    where: { applicationId: app.id },
  });
  if (!evaluation || evaluation.status !== 'SUBMITTED') {
    throw new HttpError(409, 'HR must complete and submit the evaluation before you can submit it for university records', 'NOT_SUBMITTED');
  }

  const doc = await prisma.document.findFirst({
    where: { id: body.submissionDocId, ownerId: s.userId, kind: 'UNI_EVAL_SUBMISSION' },
    select: { id: true },
  });
  if (!doc) throw new HttpError(400, 'Invalid submission document', 'VALIDATION');

  const submission = await prisma.$transaction(async (tx) => {
    const sub = await tx.evaluationSubmission.upsert({
      where: { evaluationId: evaluation.id },
      update: {
        submissionDocId: body.submissionDocId,
        notes: body.notes,
        submittedAt: new Date(),
      },
      create: {
        evaluationId: evaluation.id,
        studentId: s.userId,
        submissionDocId: body.submissionDocId,
        notes: body.notes,
      },
    });
    await audit(tx, req, s.userId, 'evaluation.uni_record', 'EvaluationSubmission', sub.id, { evaluationId: evaluation.id });
    return sub;
  });

  await createNotification({
    userId: s.userId,
    type: 'UNI_EVAL_RECORDED',
    title: 'Evaluation Submitted to Portal Records',
    body: `Your completed evaluation for ${app.vacancy.company.name} is archived in your portal history. Note: portal upload does not replace physical/official Student Support Office verification if required.`,
    link: '/student/evaluations',
  });

  return ok({ submission }, 201);
});
