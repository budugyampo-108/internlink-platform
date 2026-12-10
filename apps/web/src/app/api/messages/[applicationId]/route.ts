import { prisma } from '@/lib/db';
import { HttpError, ok, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';
import { loadParticipantApplication } from '@/lib/access';
import { audit } from '@/lib/audit';

/** Delete a single message the current user sent (own messages only). */
export const DELETE = route<{ applicationId: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const app = await loadParticipantApplication(params.applicationId, s);
  const messageId = req.nextUrl.searchParams.get('id');
  if (!messageId) throw new HttpError(400, 'Message id is required', 'VALIDATION');

  const msg = await prisma.message.findUnique({ where: { id: messageId } });
  if (!msg || msg.applicationId !== app.id) throw new HttpError(404, 'Message not found', 'NOT_FOUND');
  if (msg.senderId !== s.userId) throw new HttpError(403, 'You can only delete messages you sent', 'FORBIDDEN');

  await prisma.message.delete({ where: { id: msg.id } });
  await audit(prisma, req, s.userId, 'message.delete', 'Message', msg.id, { applicationId: app.id });
  return ok({ deleted: true, id: msg.id });
});

