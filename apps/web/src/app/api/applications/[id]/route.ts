import { applicationStatusSchema, STATUS_TRANSITIONS } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';
import { createNotification, notifyCompanyMembers } from '@/lib/notifications';

export const GET = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const app = await loadParticipantApplication(params.id, s);
  const full = await prisma.application.findUniqueOrThrow({
    where: { id: app.id },
    include: {
      student: {
        select: {
          email: true,
          fullName: true,
          student: {
            select: {
              studentIdNo: true,
              institution: true,
              program: true,
              department: true,
              level: true,
              phone: true,
              skills: true,
              bio: true,
            },
          },
        },
      },
      certificate: true,
      review: true,
      _count: { select: { weeklyReports: true, attendance: true } },
    },
  });
  return ok({
    application: {
      id: full.id,
      status: full.status,
      coverNote: full.coverNote,
      hrComment: full.hrComment,
      availableFrom: full.availableFrom,
      availableTo: full.availableTo,
      createdAt: full.createdAt,
      updatedAt: full.updatedAt,
      vacancyId: app.vacancyId,
      vacancyTitle: app.vacancy.title,
      companyId: app.vacancy.companyId,
      companyName: app.vacancy.company.name,
      departmentName: app.vacancy.department.name,
      student: full.student,
      documents: {
        introLetter: full.introLetterDocId,
        cv: full.cvDocId,
        studentId: full.studentIdDocId,
        acceptanceLetter: full.acceptanceDocId,
      },
      certificate: full.certificate,
      review: full.review,
      counts: full._count,
    },
    me: { userId: s.userId, role: s.role },
  });
});

/** Status changes, HR comments, and student acceptance letter upload. */
export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const body = await readJson(req, applicationStatusSchema);
  const participantApp = await loadParticipantApplication(params.id, s);

  if (body.acceptanceDocId) {
    if (s.role !== 'STUDENT') throw new HttpError(403, 'Only students can attach an acceptance letter', 'FORBIDDEN');
    const doc = await prisma.document.findFirst({
      where: { id: body.acceptanceDocId, ownerId: s.userId, kind: 'ACCEPTANCE_LETTER' },
      select: { id: true },
    });
    if (!doc) throw new HttpError(400, 'Invalid acceptance letter document', 'VALIDATION');
  }

  if (body.hrComment !== undefined && s.role !== 'COMPANY') {
    throw new HttpError(403, 'Only HR can add organization decision comments', 'FORBIDDEN');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const app = await tx.application.findUniqueOrThrow({ where: { id: params.id }, include: { vacancy: true } });

    const nextStatus = body.status ?? app.status;
    if (body.status && body.status !== app.status) {
      if (!STATUS_TRANSITIONS[app.status][s.role].includes(body.status)) {
        throw new HttpError(409, `Cannot change status from ${app.status} to ${body.status}`, 'INVALID_TRANSITION');
      }

      if (body.status === 'ACCEPTED') {
        const claim = await tx.vacancy.updateMany({
          where: { id: app.vacancyId, status: 'OPEN', slotsFilled: { lt: app.vacancy.slots } },
          data: { slotsFilled: { increment: 1 } },
        });
        if (claim.count === 0) throw new HttpError(409, 'No slots left in this vacancy', 'NO_SLOTS');
      }
      if (app.status === 'ACCEPTED' && body.status === 'WITHDRAWN') {
        await tx.vacancy.updateMany({ where: { id: app.vacancyId, slotsFilled: { gt: 0 } }, data: { slotsFilled: { decrement: 1 } } });
      }
    }

    const r = await tx.application.updateMany({
      where: { id: app.id, status: app.status },
      data: {
        status: nextStatus,
        ...(body.hrComment !== undefined ? { hrComment: body.hrComment } : {}),
        ...(body.acceptanceDocId !== undefined ? { acceptanceDocId: body.acceptanceDocId } : {}),
      },
    });
    if (r.count === 0) throw new HttpError(409, 'Application was changed concurrently — refresh and retry', 'CONFLICT');

    await audit(tx, req, s.userId, 'application.update', 'Application', app.id, {
      from: app.status,
      to: nextStatus,
      by: s.role,
    });
    return { id: app.id, status: nextStatus, prevStatus: app.status };
  });

  // Notifications
  if (s.role === 'COMPANY' && body.status && body.status !== updated.prevStatus) {
    const labelMap: Record<string, string> = {
      REVIEWING: 'Under Review',
      SHORTLISTED: 'Shortlisted',
      ACCEPTED: 'Accepted',
      REJECTED: 'Rejected',
      COMPLETED: 'Internship Marked Completed',
    };
    await createNotification({
      userId: participantApp.studentId,
      type: `APPLICATION_${body.status}`,
      title: `Application ${labelMap[body.status] ?? body.status}: ${participantApp.vacancy.company.name}`,
      body: `Your application for ${participantApp.vacancy.title} at ${participantApp.vacancy.company.name} is now ${labelMap[body.status] ?? body.status}.${body.hrComment ? ` HR Note: "${body.hrComment}"` : ''}`,
      link: `/student/applications/${participantApp.id}`,
    });
  } else if (s.role === 'STUDENT' && body.acceptanceDocId) {
    await notifyCompanyMembers(participantApp.vacancy.companyId, {
      type: 'ACCEPTANCE_LETTER_UPLOADED',
      title: `Acceptance Letter Uploaded`,
      body: `${participantApp.student.fullName} uploaded their signed acceptance letter for ${participantApp.vacancy.title}.`,
      link: `/company/applications/${participantApp.id}`,
    });
  }

  return ok({ application: updated });
});
