import { messageSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { rateLimit } from '@/lib/rate-limit';
import { createNotification, notifyCompanyMembers } from '@/lib/notifications';

export const GET = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  await rateLimit('chat-poll', s.userId, 120, 60);
  await loadParticipantApplication(params.id, s);

  const now = new Date();
  const markRead = req.nextUrl.searchParams.get('markRead') === '1';
  await prisma.message.updateMany({
    where: { applicationId: params.id, senderId: { not: s.userId }, deliveredAt: null },
    data: { deliveredAt: now },
  });
  if (markRead) {
    await prisma.message.updateMany({
      where: { applicationId: params.id, senderId: { not: s.userId }, readAt: null },
      data: { readAt: now },
    });
  }

  const recent = await prisma.message.findMany({
    where: { applicationId: params.id },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, senderId: true, body: true, createdAt: true, deliveredAt: true, readAt: true },
  });
  return ok({ messages: recent.reverse(), me: s.userId });
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  await rateLimit('chat-send', s.userId, 30, 60);
  const { body } = await readJson(req, messageSchema);
  const app = await loadParticipantApplication(params.id, s);

  if (app.status === 'REJECTED' || app.status === 'WITHDRAWN') {
    throw new HttpError(409, 'This conversation is closed', 'CONVERSATION_CLOSED');
  }
  const message = await prisma.message.create({
    data: { applicationId: app.id, senderId: s.userId, body },
    select: { id: true, senderId: true, body: true, createdAt: true, deliveredAt: true, readAt: true },
  });

  if (s.role === 'STUDENT') {
    await notifyCompanyMembers(app.vacancy.companyId, {
      type: 'NEW_MESSAGE',
      title: `New message from ${app.student.fullName}`,
      body: body.slice(0, 120),
      link: `/company/applications/${app.id}`,
    });
  } else {
    await createNotification({
      userId: app.studentId,
      type: 'NEW_MESSAGE',
      title: `New message from ${app.vacancy.company.name} HR`,
      body: body.slice(0, 120),
      link: `/student/applications/${app.id}`,
    });
  }

  return ok({ message }, 201);
});

/** Delete a message the current user sent. */
export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const app = await loadParticipantApplication(params.id, s);
  const messageId = req.nextUrl.searchParams.get('id');
  if (!messageId) throw new HttpError(400, 'Message id is required', 'VALIDATION');
  const msg = await prisma.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.applicationId !== app.id) throw new HttpError(404, 'Message not found', 'NOT_FOUND');
  if (msg.senderId !== s.userId) throw new HttpError(403, 'You can only delete messages you sent', 'FORBIDDEN');
  await prisma.message.delete({ where: { id: msg.id } });
  return ok({ deleted: true, id: msg.id });
});

