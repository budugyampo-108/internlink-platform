import { prisma } from '@/lib/db';
import { HttpError, ok, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

/** Delete a single notification owned by the current user. */
export const DELETE = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const existing = await prisma.notification.findFirst({ where: { id: params.id, userId: s.userId } });
  if (!existing) throw new HttpError(404, 'Notification not found', 'NOT_FOUND');
  await prisma.notification.delete({ where: { id: existing.id } });
  return ok({ deleted: true });
});
