import type { NextRequest } from 'next/server';
import { prisma, withDbRetry } from './db';
import { audit } from './audit';
import { expiryDate, generateOtp, hashSecret, OTP_RESEND_COOLDOWN_SECONDS, OTP_TTL_MINUTES } from './password-reset';

/** True when a code was issued to this account inside the resend cooldown window. */
export async function hasRecentResetCode(userId: string) {
  return Boolean(
    await withDbRetry(() =>
      prisma.passwordResetToken.findFirst({
        where: {
          userId,
          createdAt: { gt: new Date(Date.now() - OTP_RESEND_COOLDOWN_SECONDS * 1000) },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      }),
    ),
  );
}

/**
 * Create a fresh 6-digit code for the account, invalidating any previous unused
 * code or outstanding reset token. Returns the raw code so the caller can deliver
 * it by email or SMS — it is never persisted or returned to the client.
 */
export async function issueResetCode(req: NextRequest, userId: string, channel: 'email' | 'sms') {
  const code = generateOtp();
  const codeHash = hashSecret(`otp:${userId}:${code}`);
  const expiresAt = expiryDate(OTP_TTL_MINUTES);

  await withDbRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId, OR: [{ consumedAt: null }, { resetTokenHash: { not: null } }] },
        data: { consumedAt: new Date(), resetTokenHash: null, resetExpiresAt: null },
      });
      await tx.passwordResetToken.create({ data: { userId, codeHash, expiresAt } });
      await audit(tx, req, userId, 'auth.password_reset.request', 'User', userId, { channel });
    }),
  );

  return code;
}
