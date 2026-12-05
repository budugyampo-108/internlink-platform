/**
 * Verify SMS delivery credentials without going through the reset UI.
 *
 *   npm run sms:test -- +233594371043
 *
 * Requires SMS_PROVIDER + provider credentials in apps/web/.env.
 * Prints only the provider/number — never the API key or any OTP.
 */
import { normalizePhone } from '@internlink/shared';
import { configuredProvider, sendSms } from '../src/lib/sms';

async function main() {
  const raw = process.argv[2];
  if (!raw) {
    console.error('Usage: npm run sms:test -- +233594371043');
    process.exit(1);
  }

  const provider = configuredProvider();
  if (!provider) {
    console.error('SMS_PROVIDER is not set. Add it (africastalking or twilio) and your credentials to apps/web/.env.');
    process.exit(1);
  }

  const to = normalizePhone(raw);
  if (!/^\+[1-9]\d{7,14}$/.test(to)) {
    console.error(`"${raw}" is not a valid phone number. Use a country code, e.g. +233594371043.`);
    process.exit(1);
  }

  console.log(`Sending a test SMS via ${provider} to ${to} …`);
  const result = await sendSms({
    to,
    body: 'InternLink test message: SMS delivery is configured correctly.',
  });
  if (!result.delivered) {
    console.error('The provider did not confirm delivery.');
    process.exit(1);
  }
  console.log('Sent. Check the phone for the test message.');
}

main().catch((err) => {
  console.error('FAILED:', err instanceof Error ? err.message : err);
  process.exit(1);
});
