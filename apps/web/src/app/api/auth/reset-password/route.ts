import { resetPasswordSchema } from '@internlink/shared';
import { prisma, withDbRetry } from '@/lib/db';
import { HttpError, clientIp, ok, readJson, route } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { audit } from '@/lib/audit';
import { hashPassword } from '@/lib/auth';
import { hashSecret, safeEqualHex } from '@/lib/password-reset';
import { sendMail } from '@/lib/email';

export const POST = route(async (req) => {
  await rateLimit('reset-complete-ip', clientIp(req), 10, 900);
  const { email, phone, resetToken, newPassword } = await readJson(req, resetPasswordSchema);
  const identifier = email ?? phone!;
  await rateLimit('reset-complete-id', identifier, 10, 900);

  const user = await withDbRetry(() =>
    prisma.user.findUnique({
      where: email ? { email } : { phone: phone! },
      select: { id: true, isActive: true, email: true },
    }),
  );
  if (!user || !user.isActive) {
    throw new HttpError(400, 'This password reset link or code is invalid or has expired. Please start again.', 'INVALID_RESET');
  }

  const record = await withDbRetry(() =>
    prisma.passwordResetToken.findFirst({
      where: { userId: user.id, resetTokenHash: { not: null }, resetExpiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    }),
  );
  if (!record || !record.resetTokenHash || !record.resetExpiresAt) {
    throw new HttpError(400, 'This password reset link or code is invalid or has expired. Please start again.', 'INVALID_RESET');
  }
  if (record.resetExpiresAt < new Date()) {
    await withDbRetry(() =>
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { resetTokenHash: null, resetExpiresAt: null } }),
    );
    throw new HttpError(400, 'This password reset session has expired. Please start again.', 'RESET_EXPIRED');
  }

  const okToken = safeEqualHex(record.resetTokenHash, hashSecret(`reset:${user.id}:${resetToken}`));
  if (!okToken) {
    throw new HttpError(400, 'This password reset link or code is invalid or has expired. Please start again.', 'INVALID_RESET');
  }

  const passwordHash = await hashPassword(newPassword);
  await withDbRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, failedLogins: 0, lockedUntil: null },
      });
      // Invalidate all reset tokens and revoke refresh sessions after a password change.
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, OR: [{ consumedAt: null }, { resetTokenHash: { not: null } }] },
        data: { consumedAt: new Date(), resetTokenHash: null, resetExpiresAt: null },
      });
      await tx.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await audit(tx, req, user.id, 'auth.password_reset.complete', 'User', user.id);
    }),
  );

  // Confirmation email (non-sensitive). Failure must not block the completed reset.
  try {
    await sendMail({
      to: user.email,
      subject: 'Your Student Internship Portal password was changed',
      text: 'Your Student Internship Portal password was changed successfully. If this was not you, contact support immediately.',
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a"><h2 style="margin:0 0 8px">Student Internship Portal</h2><p>Your password was changed successfully.</p><p style="color:#475569;font-size:14px">If this was not you, contact support immediately.</p></div>`,
    });
  } catch (e) {
    console.error('[auth] password reset confirmation email failed', e);
  }

  return ok({ ok: true, message: 'Your password has been reset. You can now sign in with your new password.' });
});
