import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

type Sms = { to: string; body: string };
type Provider = 'twilio' | 'africastalking' | '';

const REQUEST_TIMEOUT_MS = 15_000;

export function configuredProvider(): Provider {
  const p = (process.env.SMS_PROVIDER || '').trim().toLowerCase();
  if (p === 'twilio') return 'twilio';
  if (p === 'africastalking' || p === 'africa-talk' || p === 'africa\u2019s-talking' || p === 'at') return 'africastalking';
  return '';
}

export function isSmsConfigured() {
  return configuredProvider() !== '';
}

async function sendTwilio(sms: Sms) {
  const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const token = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const from = (process.env.TWILIO_FROM || '').trim();
  if (!sid || !token || !from) {
    throw new Error('Twilio SMS is not configured (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM)');
  }
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ To: sms.to, From: from, Body: sms.body }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    // Do not include the provider response body: it could echo the message (which
    // contains the OTP) and end up in server logs.
    throw new Error(`Twilio SMS failed (HTTP ${res.status})`);
  }
}

async function sendAfricasTalking(sms: Sms) {
  const username = (process.env.AFRICASTALKING_USERNAME || '').trim();
  const apiKey = (process.env.AFRICASTALKING_API_KEY || '').trim();
  if (!username || !apiKey) {
    throw new Error('Africa’s Talking SMS is not configured (AFRICASTALKING_USERNAME / AFRICASTALKING_API_KEY)');
  }
  const sandboxRaw = (process.env.AFRICASTALKING_SANDBOX || '').trim().toLowerCase();
  const sandbox = sandboxRaw === 'true' || sandboxRaw === '1' || sandboxRaw === 'yes';
  const host = sandbox ? 'https://api.sandbox.africastalking.com' : 'https://api.africastalking.com';

  const form = new URLSearchParams({ username, to: sms.to, message: sms.body });
  // Sandbox does not support sender IDs; only send one in production.
  const senderId = (process.env.AFRICASTALKING_SENDER_ID || '').trim();
  if (senderId && !sandbox) form.set('from', senderId);

  const res = await fetch(`${host}/version1/messaging`, {
    method: 'POST',
    headers: { apiKey, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  const raw = await res.text().catch(() => '');
  if (!res.ok) {
    // Do not include the provider response body: it could echo the message (which
    // contains the OTP) and end up in server logs.
    throw new Error(`Africa’s Talking SMS failed (HTTP ${res.status})`);
  }

  // Africa's Talking can return HTTP 2xx while individual recipients fail
  // (invalid number, blacklist, insufficient balance, …). Inspect per-recipient status.
  let data: {
    SMSMessageData?: { Message?: string; Recipients?: { status?: string; statusCode?: number; number?: string }[] };
  } | null = null;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('Africa’s Talking SMS failed: unexpected response from the provider');
  }

  const recipients = data?.SMSMessageData?.Recipients ?? [];
  if (recipients.length === 0) {
    throw new Error(
      `Africa’s Talking SMS failed: no recipients accepted (${data?.SMSMessageData?.Message || 'unknown reason'})`,
    );
  }
  const failed = recipients.find((r) => String(r.status || '').toLowerCase() !== 'success');
  if (failed) {
    throw new Error(
      `Africa’s Talking SMS failed for ${failed.number || 'recipient'}: ${failed.status || 'unknown'} (code ${failed.statusCode ?? '?'})`,
    );
  }
}

/**
 * Send an SMS through the configured provider. When no provider is configured:
 * - development: write the message to a git-ignored `.sms-outbox/` directory so the
 *   flow is testable without credentials (same idea as the email outbox);
 * - production: log a non-sensitive notice and report `delivered: false` so callers
 *   can fall back to another channel. The message body (which contains the OTP) is
 *   never written to the console.
 */
export async function sendSms(sms: Sms): Promise<{ delivered: boolean; outbox?: string }> {
  const provider = configuredProvider();
  if (provider === 'twilio') {
    await sendTwilio(sms);
    return { delivered: true };
  }
  if (provider === 'africastalking') {
    await sendAfricasTalking(sms);
    return { delivered: true };
  }

  if (process.env.NODE_ENV !== 'production' && process.env.SMS_DEV_OUTBOX !== 'off') {
    const dir = join(process.cwd(), '.sms-outbox');
    await mkdir(dir, { recursive: true });
    const base = `${Date.now()}-${randomBytes(4).toString('hex')}`;
    const file = join(dir, `${base}.txt`);
    await writeFile(file, `To: ${sms.to}\n\n${sms.body}\n`, 'utf8');
    console.info('[sms] provider not configured; wrote message to local outbox', { to: sms.to, file });
    return { delivered: false, outbox: file };
  }

  console.info('[sms] provider not configured; skipped sending SMS', { to: sms.to });
  return { delivered: false };
}

export function passwordResetSms({ code, minutes }: { code: string; minutes: number }) {
  return {
    body: `InternLink verification code: ${code}. It expires in ${minutes} minutes. Never share this code with anyone.`,
  };
}
