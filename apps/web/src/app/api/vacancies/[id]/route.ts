import { vacancyPatchSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole, requireSession } from '@/lib/auth';
import { audit } from '@/lib/audit';

export const GET = route<{ id: string }>(async (req, { params }) => {
  const s = await requireSession(req);
  const v = await prisma.vacancy.findUnique({
    where: { id: params.id },
    include: {
      department: { select: { name: true } },
      company: {
        select: {
          id: true,
          name: true,
          logoUrl: true,
          overview: true,
          industry: true,
          culture: true,
          address: true,
          city: true,
          region: true,
          digitalAddress: true,
          officialEmail: true,
          phone: true,
          hrContactName: true,
          hrDesignation: true,
          companySize: true,
          publicationStatus: true,
          lat: true,
          lng: true,
          linkedin: true,
          twitter: true,
          instagram: true,
          facebook: true,
          website: true,
          photos: { select: { id: true, url: true } },
        },
      },
    },
  });

  if (!v) throw new HttpError(404, 'Vacancy not found', 'NOT_FOUND');
  if (s.role === 'STUDENT' && (v.status !== 'OPEN' || v.company.publicationStatus !== 'PUBLISHED')) {
    throw new HttpError(404, 'Vacancy not found', 'NOT_FOUND');
  }
  if (s.role === 'COMPANY' && v.companyId !== s.companyId && v.company.publicationStatus !== 'PUBLISHED') {
    throw new HttpError(404, 'Vacancy not found', 'NOT_FOUND');
  }

  return ok({ vacancy: v });
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const s = await requireRole(req, 'COMPANY');
  const body = await readJson(req, vacancyPatchSchema);

  const existing = await prisma.vacancy.findFirst({
    where: { id: params.id, companyId: s.companyId! },
    include: { department: true },
  });
  if (!existing) throw new HttpError(404, 'Vacancy not found', 'NOT_FOUND');

  if (body.slots !== undefined && body.slots < existing.slotsFilled) {
    throw new HttpError(409, `Cannot reduce slots below ${existing.slotsFilled} already filled`, 'SLOT_LIMIT');
  }

  const nextStatus = body.status ?? existing.status;
  const nextSlots = body.slots ?? existing.slots;
  if (nextStatus === 'OPEN') {
    const others = await prisma.vacancy.aggregate({
      where: { departmentId: existing.departmentId, status: 'OPEN', id: { not: existing.id } },
      _sum: { slots: true },
    });
    if ((others._sum.slots ?? 0) + nextSlots > existing.department.totalSlots) {
      throw new HttpError(409, `Department limit is ${existing.department.totalSlots} total slots`, 'SLOT_LIMIT');
    }
  }

  const updated = await prisma.vacancy.update({
    where: { id: existing.id },
    data: body,
  });
  await audit(prisma, req, s.userId, 'vacancy.update', 'Vacancy', updated.id, { status: updated.status });

  return ok({ vacancy: updated });
});
