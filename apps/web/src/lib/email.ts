import nodemailer from 'nodemailer';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

type Mail = { to: string; subject: string; text: string; html: string };

function getTransport() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export async function sendMail(mail: Mail) {
  const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@internship-portal.local';
  const transport = getTransport();
  if (!transport) {
    // Local fallback: write the message to a git-ignored outbox so developers can test
    // reset codes without SMTP. Never enabled in production, never logged to the console.
    if (process.env.NODE_ENV !== 'production' && process.env.MAIL_DEV_OUTBOX !== 'off') {
      const dir = join(process.cwd(), '.mail-outbox');
      await mkdir(dir, { recursive: true });
      const base = `${Date.now()}-${randomBytes(4).toString('hex')}`;
      const body = `To: ${mail.to}\nSubject: ${mail.subject}\n\n${mail.text}\n\n--- HTML ---\n${mail.html}`;
      const file = join(dir, `${base}.txt`);
      await writeFile(file, body, 'utf8');
      console.info('[email] SMTP not configured; wrote message to local outbox', { to: mail.to, file });
      return { delivered: false as const, outbox: file };
    }
    console.info('[email] SMTP not configured; skipped sending email', { to: mail.to, subject: mail.subject });
    return { delivered: false as const };
  }
  await transport.sendMail({ from, ...mail });
  return { delivered: true as const };
}

export function passwordResetEmail(params: { code: string; minutes: number }) {
  const { code, minutes } = params;
  const subject = 'Student Internship Portal password reset code';
  const text = [
    'Student Internship Portal',
    '',
    'We received a request to reset your password.',
    '',
    `Your verification code: ${code}`,
    `This code expires in ${minutes} minutes.`,
    '',
    'If you did not request a password reset, you can ignore this email. Do not share this code with anyone.',
  ].join('\n');
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a;max-width:560px">
      <h2 style="margin:0 0 8px">Student Internship Portal</h2>
      <p>We received a request to reset your password.</p>
      <p style="margin:16px 0 8px">Your verification code:</p>
      <div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:14px 18px;border:1px solid #e2e8f0;border-radius:12px;display:inline-block;background:#f8fafc">${code}</div>
      <p style="margin:16px 0 4px">This code expires in <strong>${minutes} minutes</strong>.</p>
      <p style="color:#475569;font-size:14px">If you did not request a password reset, you can ignore this email. <strong>Do not share this code with anyone.</strong></p>
    </div>`;
  return { subject, text, html };
}
