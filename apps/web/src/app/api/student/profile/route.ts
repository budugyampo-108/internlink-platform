import { studentProfileSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { requireRole } from '@/lib/auth';
import { audit } from '@/lib/audit';

export const GET = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: s.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      student: true,
    },
  });
  return ok({ user });
});

export const PUT = route(async (req) => {
  const s = await requireRole(req, 'STUDENT');
  const { fullName, ...profile } = await readJson(req, studentProfileSchema);

  // Self-heal: older/incomplete accounts may be missing a StudentProfile row.
  // Upsert so saving the profile never fails with "profile not found".
  const existing = await prisma.studentProfile.findUnique({ where: { userId: s.userId } });

  // The profile phone doubles as the private account-recovery phone used for SMS
  // password reset. Reject a number already bound to a different account.
  if (profile.phone) {
    const owner = await prisma.user.findUnique({ where: { phone: profile.phone }, select: { id: true } });
    if (owner && owner.id !== s.userId) {
      throw new HttpError(409, 'That phone number is already used by another account', 'CONFLICT');
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    if (fullName || 'phone' in profile) {
      await tx.user.update({
        where: { id: s.userId },
        data: {
          ...(fullName ? { fullName } : {}),
          ...('phone' in profile ? { phone: profile.phone ?? null } : {}),
        },
      });
    }
    const data = {
      ...profile,
      phone: profile.phone ?? null,
      photoUrl: profile.photoUrl ?? null,
      portfolioUrl: profile.portfolioUrl ?? null,
    };
    const updated = existing
      ? await tx.studentProfile.update({ where: { userId: s.userId }, data })
      : await tx.studentProfile.create({
          data: {
            userId: s.userId,
            institution: profile.institution || 'Pentecost University',
            program: profile.program || '',
            department: profile.department || '',
            level: profile.level ?? 100,
            bio: profile.bio || '',
            skills: profile.skills ?? [],
            preferredIndustry: profile.preferredIndustry || '',
            preferredLocation: profile.preferredLocation || '',
            portfolioUrl: profile.portfolioUrl ?? null,
            phone: profile.phone ?? null,
            photoUrl: profile.photoUrl ?? null,
            locationLabel: profile.locationLabel ?? null,
            homeLat: profile.homeLat ?? null,
            homeLng: profile.homeLng ?? null,
            vacationLat: profile.vacationLat ?? null,
            vacationLng: profile.vacationLng ?? null,
            studentIdNo: profile.studentIdNo ?? null,
          },
        });
    await audit(tx, req, s.userId, existing ? 'student.profile_update' : 'student.profile_create', 'StudentProfile', updated.id);
    return updated;
  });

  return ok({ profile: result });
});
