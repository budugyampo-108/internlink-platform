import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const OTP_TTL_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const RESET_TOKEN_TTL_MINUTES = 15;

export function generateOtp() {
  // cryptographically secure 6-digit code
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function generateResetToken() {
  return randomBytes(32).toString('base64url');
}

export function hashSecret(value: string) {
  const pepper = process.env.PASSWORD_RESET_PEPPER || process.env.JWT_ACCESS_SECRET || '';
  return createHash('sha256').update(`${pepper}:${value}`).digest('hex');
}

export function safeEqualHex(a: string, b: string) {
  const aa = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  if (aa.length !== bb.length || aa.length === 0) return false;
  return timingSafeEqual(aa, bb);
}

export function expiryDate(minutes: number) {
  return new Date(Date.now() + minutes * 60_000);
}
