import { forgotPasswordPhoneRequestSchema } from '@internlink/shared';
import { prisma, withDbRetry } from '@/lib/db';
import { clientIp, ok, readJson, route } from '@/lib/http';
import { rateLimit } from '@/lib/rate-limit';
import { OTP_RESEND_COOLDOWN_SECONDS, OTP_TTL_MINUTES } from '@/lib/password-reset';
import { hasRecentResetCode, issueResetCode } from '@/lib/password-reset-request';
import { passwordResetSms, sendSms } from '@/lib/sms';

const GENERIC = {
  ok: true,
  message: 'If an account matches that phone number, a verification code has been sent by SMS.',
};

export const POST = route(async (req) => {
  await rateLimit('forgot-phone-ip', clientIp(req), 10, 900);
  const { phone } = await readJson(req, forgotPasswordPhoneRequestSchema);
  await rateLimit('forgot-phone', phone, 5, 900);

  // Only accounts that have this number registered as their recovery phone can use SMS.
  const user = await withDbRetry(() =>
    prisma.user.findUnique({ where: { phone }, select: { id: true, isActive: true } }),
  );

  // Always return the same response to avoid account enumeration.
  if (!user || !user.isActive) {
    return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  }

  if (await hasRecentResetCode(user.id)) {
    return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
  }

  const code = await issueResetCode(req, user.id, 'sms');

  try {
    await sendSms({ to: phone, ...passwordResetSms({ code, minutes: OTP_TTL_MINUTES }) });
  } catch (e) {
    console.error('[auth] password reset SMS failed', e);
  }

  return ok({ ...GENERIC, cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS });
});
