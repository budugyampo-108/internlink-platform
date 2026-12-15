import { createHash } from 'node:crypto';
import {
  canonicalEvaluationPayload,
  evaluationSubmitSchema,
  studentEvaluationRequestSchema,
} from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/* ───────────────────────── READ (both participants; read-only for everyone) ───────────────────────── */
export const GET = route<{ applicationId: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const app = await loadParticipantApplication(params.applicationId, s);

  const e = await prisma.evaluation.findUnique({
    where: { applicationId: app.id },
  });
  if (!e) return ok({ evaluation: null, applicationStatus: app.status });

  let submittedByName: string | null = null;
  if (e.submittedById) {
    submittedByName = (await prisma.user.findUnique({ where: { id: e.submittedById }, select: { fullName: true } }))?.fullName ?? null;
  }

  let integrity: 'ok' | 'mismatch' | 'n/a' = 'n/a';
  if (e.status === 'SUBMITTED' && e.scores && e.remarks !== null && e.submittedAt && e.submittedById && e.contentHash) {
    const expected = sha256(
      canonicalEvaluationPayload({
        applicationId: e.applicationId,
        submittedById: e.submittedById,
        submittedAtIso: e.submittedAt.toISOString(),
        scores: e.scores as Record<string, number>,
        remarks: e.remarks,
        recommend: Boolean(e.recommend),
        responseDocId: e.responseDocId,
      }),
    );
    integrity = expected === e.contentHash ? 'ok' : 'mismatch';
  }

  const company = await prisma.company.findUnique({
    where: { id: app.vacancy.companyId },
    select: { name: true, logoUrl: true, signatureUrl: true, stampUrl: true, hrContactName: true, hrDesignation: true },
  });

  return ok({
    applicationStatus: app.status,
    evaluation: {
      id: e.id,
      status: e.status,
      locked: e.status === 'SUBMITTED',
      requestedAt: e.requestedAt,
      formDocId: e.formDocId,
      scores: e.scores,
      remarks: e.remarks,
      recommend: e.recommend,
      responseDocId: e.responseDocId,
      submittedAt: e.submittedAt,
      submittedByName,
      contentHash: e.contentHash,
      integrity,
      companyBranding: company,
    },
  });
});

/* ───────────────────────── WRITE ───────────────────────── */
export const PATCH = route<{ applicationId: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const app = await loadParticipantApplication(params.applicationId, s);

  if (s.role === 'STUDENT') {
    const { formDocId } = await readJson(req, studentEvaluationRequestSchema);
    const doc = await prisma.document.findFirst({ where: { id: formDocId, ownerId: s.userId, kind: 'EVAL_FORM' } });
    if (!doc) throw new HttpError(400, 'Invalid evaluation form file', 'VALIDATION');

    const r = await prisma.evaluation.updateMany({
      where: { applicationId: app.id, status: 'REQUESTED' },
      data: { formDocId },
    });
    if (r.count === 0) throw new HttpError(409, 'This evaluation can no longer be changed', 'EVALUATION_LOCKED');
    await audit(prisma, req, s.userId, 'evaluation.replace_form', 'Evaluation', app.id);
    return ok({ updated: true });
  }

  const body = await readJson(req, evaluationSubmitSchema);

  if (body.responseDocId) {
    const d = await prisma.document.findFirst({ where: { id: body.responseDocId, ownerId: s.userId, kind: 'EVAL_RESPONSE' } });
    if (!d) throw new HttpError(400, 'Invalid response file', 'VALIDATION');
  }

  const submittedAt = new Date();
  const contentHash = sha256(
    canonicalEvaluationPayload({
      applicationId: app.id,
      submittedById: s.userId,
      submittedAtIso: submittedAt.toISOString(),
      scores: body.scores,
      remarks: body.remarks,
      recommend: body.recommend,
      responseDocId: body.responseDocId,
    }),
  );

  const submitted = await prisma.$transaction(async (tx) => {
    const r = await tx.evaluation.updateMany({
      where: { applicationId: app.id, status: 'REQUESTED' },
      data: {
        status: 'SUBMITTED',
        scores: body.scores,
        remarks: body.remarks,
        recommend: body.recommend,
        responseDocId: body.responseDocId ?? null,
        submittedById: s.userId,
        submittedAt,
        contentHash,
      },
    });
    if (r.count === 0) {
      const exists = await tx.evaluation.findUnique({ where: { applicationId: app.id }, select: { status: true } });
      if (!exists) throw new HttpError(409, 'The student has not requested an evaluation yet', 'NOT_REQUESTED');
      throw new HttpError(409, 'This evaluation has already been submitted and is locked', 'EVALUATION_LOCKED');
    }
    await audit(tx, req, s.userId, 'evaluation.submit', 'Evaluation', app.id, { contentHash, recommend: body.recommend });
    return { submittedAt, contentHash };
  });

  await createNotification({
    userId: app.studentId,
    type: 'EVALUATION_SUBMITTED',
    title: `Evaluation Completed: ${app.vacancy.company.name}`,
    body: `${app.vacancy.company.name} HR has completed and sealed your evaluation report. Preview, download it, and submit your copy to university records.`,
    link: '/student/evaluations',
  });

  return ok({ submitted: true, ...submitted });
});
