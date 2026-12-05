import { prisma } from '@/lib/db';
import { ok, route } from '@/lib/http';
import { requireSession } from '@/lib/auth';

/** Unified messaging inbox across all applications the user participates in. */
export const GET = route(async (req) => {
  const s = await requireSession(req);
  const where = s.role === 'STUDENT' ? { studentId: s.userId } : { vacancy: { companyId: s.companyId! } };

  const apps = await prisma.application.findMany({
    where,
    orderBy: { updatedAt: 'desc' },
    include: {
      vacancy: { select: { title: true, company: { select: { name: true, logoUrl: true } } } },
      student: { select: { fullName: true, student: { select: { program: true, level: true } } } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
  });

  const unreadCounts = await prisma.message.groupBy({
    by: ['applicationId'],
    where: {
      applicationId: { in: apps.map((a) => a.id) },
      senderId: { not: s.userId },
      readAt: null,
    },
    _count: { id: true },
  });
  const unreadMap = new Map(unreadCounts.map((u) => [u.applicationId, u._count.id]));

  const conversations = apps.map((a) => ({
    applicationId: a.id,
    status: a.status,
    vacancyTitle: a.vacancy.title,
    counterpartName: s.role === 'STUDENT' ? a.vacancy.company.name : a.student.fullName,
    counterpartSub:
      s.role === 'STUDENT'
        ? a.vacancy.title
        : `${a.student.student?.program ?? ''} (L${a.student.student?.level ?? ''}) — ${a.vacancy.title}`,
    lastMessage: a.messages[0] ?? null,
    unreadCount: unreadMap.get(a.id) ?? 0,
  }));

  return ok({ conversations });
});
