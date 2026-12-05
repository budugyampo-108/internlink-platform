import { changePasswordSchema } from '@internlink/shared';
import { prisma } from '@/lib/db';
import { HttpError, ok, readJson, route } from '@/lib/http';
import { hashPassword, requireSession, verifyPassword } from '@/lib/auth';
import { audit } from '@/lib/audit';

export const POST = route(async (req) => {
  const s = await requireSession(req);
  const { currentPassword, newPassword } = await readJson(req, changePasswordSchema);

  const user = await prisma.user.findUniqueOrThrow({ where: { id: s.userId } });
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) throw new HttpError(400, 'Current password is incorrect', 'INVALID_CREDENTIALS');

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: s.userId }, data: { passwordHash } });
    await audit(tx, req, s.userId, 'auth.password_change', 'User', s.userId);
  });

  return ok({ updated: true });
});
