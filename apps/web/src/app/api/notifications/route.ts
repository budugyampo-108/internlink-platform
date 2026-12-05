import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ok, readJson, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

const patchSchema = z
  .object({
    id: z.string().min(20).max(40).optional(),
    markAllRead: z.boolean().optional(),
  })
  .strict();

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: s.userId },
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
    prisma.notification.count({ where: { userId: s.userId, isRead: false } }),
  ]);

  return ok({ notifications, unreadCount });
});

export const PATCH = route(async (req) => {
  const s = await requireSession(req);
  const body = await readJson(req, patchSchema);

  if (body.markAllRead) {
    await prisma.notification.updateMany({
      where: { userId: s.userId, isRead: false },
      data: { isRead: true },
    });
    return ok({ updated: true });
  }

  if (body.id) {
    await prisma.notification.updateMany({
      where: { id: body.id, userId: s.userId },
      data: { isRead: true },
    });
  }
  return ok({ updated: true });
});
