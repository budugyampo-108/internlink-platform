import { introLetterRequestSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { createNotification } from '@/lib/notifications';
import { z } from 'zod';

const patchSchema = z
  .object({
    id: z.string().min(20).max(40),
    status: z.enum(['DRAFT', 'REQUESTED', 'ISSUED']).optional(),
    issuedDocId: z.string().min(20).max(40).optional(),
  })
  .strict();

export const GET = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const [requests, student] = await Promise.all([
    prisma.introLetterRequest.findMany({
      where: { studentId: s.userId },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: s.userId },
      select: {
        fullName: true,
        email: true,
        student: { select: { studentIdNo: true, institution: true, program: true, department: true, level: true, phone: true } },
      },
    }),
  ]);
  return ok({ requests, student });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const body = await readJson(req, introLetterRequestSchema);

  if (body.issuedDocId) {
    const doc = await prisma.document.findFirst({
      where: { id: body.issuedDocId, ownerId: s.userId },
      select: { id: true },
    });
    if (!doc) throw new HttpError(400, 'Invalid document reference', 'VALIDATION');
  }

  const request = await prisma.$transaction(async (tx) => {
    const r = await tx.introLetterRequest.create({
      data: {
        studentId: s.userId,
        targetCompany: body.targetCompany,
        targetDepartment: body.targetDepartment,
        targetAddress: body.targetAddress,
        purpose: body.purpose,
        duration: body.duration,
        status: body.status,
        issuedDocId: body.issuedDocId ?? null,
      },
    });
    await audit(tx, req, s.userId, 'intro_letter.create', 'IntroLetterRequest', r.id, { status: r.status });
    return r;
  });

  await createNotification({
    userId: s.userId,
    type: 'INTRO_LETTER_UPDATE',
    title: `Introductory Letter ${request.status === 'ISSUED' ? 'Recorded' : 'Generated'}: ${request.targetCompany}`,
    body:
      request.status === 'ISSUED'
        ? `Your officially issued introductory letter for ${request.targetCompany} is saved in your history.`
        : `Your Pentecost University introductory letter draft for ${request.targetCompany} is ready to print/submit to the Student Support Office.`,
    link: '/student/intro-letter',
  });

  return ok({ request }, 201);
});

export const PATCH = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const body = await readJson(req, patchSchema);

  const existing = await prisma.introLetterRequest.findFirst({
    where: { id: body.id, studentId: s.userId },
  });
  if (!existing) throw new HttpError(404, 'Introductory letter record not found', 'NOT_FOUND');

  if (body.issuedDocId) {
    const doc = await prisma.document.findFirst({
      where: { id: body.issuedDocId, ownerId: s.userId },
      select: { id: true },
    });
    if (!doc) throw new HttpError(400, 'Invalid document reference', 'VALIDATION');
  }

  const updated = await prisma.introLetterRequest.update({
    where: { id: existing.id },
    data: {
      ...(body.status ? { status: body.status } : {}),
      ...(body.issuedDocId ? { issuedDocId: body.issuedDocId, status: 'ISSUED' } : {}),
    },
  });

  return ok({ request: updated });
});
