import { forgotPasswordRequestSchema } from '@internlink/shared';
import { prisma, withDbRetry } from '@/lib/db';
import { clientIp, ok, readJson, route } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { OTP_RESEND_COOLDOWN_SECONDS, OTP_TTL_MINUTES } from '@/lib/password-reset';
import { hasRecentResetCode, issueResetCode } from '@/lib/password-reset-request';
import { passwordResetEmail, sendMail } from '@/lib/email';
import { passwordResetSms, sendSms } from '@/lib/sms';

const GENERIC = {
  ok: true,
  message: 'If an account matches that email address, a verification code has been sent.',
};

export const POST = route(async (req) => {
  await rateLimit('forgot-ip', clientIp(req), 10, 900);
  const { email } = await readJson(req, forgotPasswordRequestSchema);
  await rateLimit('forgot-email', email, 5, 900);

  const user = await withDbRetry(() =>
    prisma.user.findUnique({ where: { email }, select: { id: true, isActive: true, phone: true } }),
  );

  // Always return the same response to avoid account enumeration.
  if (!user || !user.isActive) {
    return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  }

  if (await hasRecentResetCode(user.id)) {
    return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  }

  const code = await issueResetCode(req, user.id, 'email');

  let delivered = false;
  try {
    const res = await sendMail({ to: email, ...passwordResetEmail({ code, minutes: OTP_TTL_MINUTES }) });
    delivered = res.delivered;
  } catch (e) {
    console.error('[auth] password reset email failed', e);
  }

  // If email delivery is unavailable, try the recovery phone on file. The OTP is never logged.
  if (!delivered && user.phone) {
    try {
      await sendSms({ to: user.phone, ...passwordResetSms({ code, minutes: OTP_TTL_MINUTES }) });
    } catch (e) {
      console.error('[auth] password reset SMS fallback failed', e);
    }
  }

  return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
});
