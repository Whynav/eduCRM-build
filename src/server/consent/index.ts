import crypto from 'node:crypto';

export type ConsentTokenPayload = {
  leadId: string;
  role: 'student' | 'parent';
  exp: number;
};

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function secret(): string {
  const s = process.env.WEBHOOK_SECRET || process.env.AUDIT_KEY;
  if (!s) throw new Error('Consent signing secret not configured');
  return `consent:${s}`;
}

export function createConsentToken(leadId: string, role: 'student' | 'parent'): string {
  const payload: ConsentTokenPayload = {
    leadId,
    role,
    exp: Date.now() + TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyConsentToken(token: string): ConsentTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  let expected: string;
  try {
    expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ConsentTokenPayload;
    if (!parsed.leadId || (parsed.role !== 'student' && parsed.role !== 'parent')) return null;
    if (!Number.isFinite(parsed.exp) || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export const CONSENT_TEMPLATE =
  'Please confirm your age and admissions contact consent here: {{link}}';
