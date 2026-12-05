import { prisma } from '@/lib/db';
import { ok, route, HttpError } from '@/lib/http';
import { requireSession } from '@/lib/auth';

export const GET = route(async (req) => {
  const s = await requireSession(req);
  const user = await prisma.user.findUnique({
    where: { id: s.userId },
    select: {
      id: true,
      email: true,
      role: true,
      fullName: true,
      createdAt: true,
      student: {
        select: {
          studentIdNo: true,
          institution: true,
          program: true,
          department: true,
          level: true,
          bio: true,
          skills: true,
          preferredIndustry: true,
          preferredLocation: true,
          portfolioUrl: true,
          phone: true,
          photoUrl: true,
          locationLabel: true,
        },
      },
      companyMember: {
        select: {
          jobTitle: true,
          company: {
            select: {
              id: true,
              name: true,
              logoUrl: true,
              industry: true,
              publicationStatus: true,
              city: true,
              region: true,
            },
          },
        },
      },
    },
  });
  if (!user) throw new HttpError(401, 'Please sign in', 'UNAUTHENTICATED');
  return ok({ user });
});
