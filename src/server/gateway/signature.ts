import crypto from 'node:crypto';

export const WEBHOOK_SIG_HEADER = 'x-edu-webhook-sig';

export function getWebhookSecret(): string {
  const secret = process.env.WEBHOOK_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('WEBHOOK_SECRET must be set (at least 16 characters)');
  }
  return secret;
}

export function signWebhookBody(rawBody: string, secret = getWebhookSecret()): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  let expectedHex: string;
  try {
    expectedHex = signWebhookBody(rawBody);
  } catch {
    return false;
  }
  const clean = signature.trim().toLowerCase();
  if (clean.length !== expectedHex.length || !/^[0-9a-f]+$/.test(clean)) return false;
  return crypto.timingSafeEqual(Buffer.from(clean, 'hex'), Buffer.from(expectedHex, 'hex'));
}
