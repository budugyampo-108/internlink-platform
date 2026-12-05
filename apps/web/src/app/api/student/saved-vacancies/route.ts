import { z } from 'zod';
import { prisma } from '@/lib/db';
import { ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';

const toggleSchema = z.object({ vacancyId: z.string().min(20).max(40) }).strict();

export const GET = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const saved = await prisma.savedVacancy.findMany({
    where: { studentId: s.userId },
    include: {
      vacancy: {
        include: {
          department: { select: { name: true } },
          company: { select: { id: true, name: true, city: true, region: true, industry: true, publicationStatus: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return ok({ saved });
});

export const POST = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const { vacancyId } = await readJson(req, toggleSchema);

  const existing = await prisma.savedVacancy.findUnique({
    where: { studentId_vacancyId: { studentId: s.userId, vacancyId } },
  });

  if (existing) {
    await prisma.savedVacancy.delete({ where: { id: existing.id } });
    return ok({ saved: false });
  }

  await prisma.savedVacancy.create({ data: { studentId: s.userId, vacancyId } });
  return ok({ saved: true }, 201);
});
