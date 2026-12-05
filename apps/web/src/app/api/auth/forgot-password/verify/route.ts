import { verifyResetCodeSchema } from '@internlink/shared';
import { prisma, withDbRetry } from '@/lib/db';
import { HttpError, clientIp, ok, readJson, route } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { audit } from '@/lib/audit';
import { generateResetToken, hashSecret, safeEqualHex, expiryDate, RESET_TOKEN_TTL_MINUTES, OTP_MAX_ATTEMPTS } from '@/lib/password-reset';

export const POST = route(async (req) => {
  await rateLimit('reset-verify-ip', clientIp(req), 20, 900);
  const { email, phone, code } = await readJson(req, verifyResetCodeSchema);
  const identifier = email ?? phone!;
  await rateLimit('reset-verify-id', identifier, 10, 900);

  const user = await withDbRetry(() =>
    prisma.user.findUnique({
      where: email ? { email } : { phone: phone! },
      select: { id: true, isActive: true },
    }),
  );
  // Generic errors where possible to avoid account enumeration.
  if (!user || !user.isActive) {
    throw new HttpError(400, 'The verification code is incorrect or has expired.', 'INVALID_CODE');
  }

  const record = await withDbRetry(() =>
    prisma.passwordResetToken.findFirst({
      where: { userId: user.id, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    }),
  );
  if (!record) {
    throw new HttpError(400, 'The verification code is incorrect or has expired.', 'INVALID_CODE');
  }
  if (record.expiresAt < new Date()) {
    await withDbRetry(() =>
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
    );
    throw new HttpError(400, 'This verification code has expired. Request a new one.', 'CODE_EXPIRED');
  }
  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    await withDbRetry(() =>
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { consumedAt: new Date() } }),
    );
    throw new HttpError(429, 'Too many incorrect attempts. Request a new verification code.', 'TOO_MANY_ATTEMPTS');
  }

  const okCode = safeEqualHex(record.codeHash, hashSecret(`otp:${user.id}:${code}`));
  if (!okCode) {
    const attempts = record.attempts + 1;
    await withDbRetry(() =>
      prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { attempts, ...(attempts >= OTP_MAX_ATTEMPTS ? { consumedAt: new Date() } : {}) },
      }),
    );
    if (attempts >= OTP_MAX_ATTEMPTS) {
      throw new HttpError(429, 'Too many incorrect attempts. Request a new verification code.', 'TOO_MANY_ATTEMPTS');
    }
    throw new HttpError(400, 'The verification code is incorrect. Please try again.', 'INVALID_CODE');
  }

  const resetToken = generateResetToken();
  await withDbRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: {
          consumedAt: new Date(), // OTP is single-use
          resetTokenHash: hashSecret(`reset:${user.id}:${resetToken}`),
          resetExpiresAt: expiryDate(RESET_TOKEN_TTL_MINUTES),
        },
      });
      await audit(tx, req, user.id, 'auth.password_reset.verify', 'User', user.id);
    }),
  );

  return ok({ ok: true, resetToken, expiresInMinutes: RESET_TOKEN_TTL_MINUTES });
});
