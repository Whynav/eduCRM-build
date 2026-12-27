import crypto from 'node:crypto';
import { getDb } from '@/server/db.ts';
import { ingest } from '@/server/gateway/inbound.ts';
import { ageBandFrom } from '@/server/gateway/age.ts';
import { badInput, parseContact, parseObject, readBody, reply, slowDown, str, tooMany } from '@/server/gateway/input.ts';

/** Inquiry form and front-desk check-in. The reply is always the same, so it can't reveal who has already applied. */
export async function POST(req: Request) {
  if (tooMany(req, 'inquiry', 20)) return slowDown();
  const b = parseObject(await readBody(req));
  if (!b) return badInput('Please fill in the form.');
  const name = str(b.name, 80), rawPhone = str(b.phone, 30), rawEmail = str(b.email, 200), walkin = b.source === 'walkin';
  const phone = rawPhone && parseContact('phone', rawPhone), email = rawEmail && parseContact('email', rawEmail);
  if (!name) return badInput('Please enter your name.');
  if (rawPhone && !phone) return badInput('Please enter a 10-digit mobile number.');
  if (rawEmail && !email) return badInput('Please check the email address.');
  if (!phone && !email) return badInput('Please enter a phone number or email.');
  if (b.consent !== true) return badInput('Please tick the box so we can store your details.');
  const course = str(b.course, 60);

  try {
    const db = await getDb();
    await db.withTransaction((tx) => ingest(tx, {
      providerEventId: `form:${crypto.randomUUID()}`, channel: walkin ? 'walkin' : 'webchat', name,
      from: phone ? { kind: 'phone', value: phone } : { kind: 'email', value: email as string },
      text: str(b.message, 2000) || `${walkin ? 'Visited the office' : 'Sent the inquiry form'}. Interested in ${course || 'our courses'}.`,
      occurredAt: new Date().toISOString(), meta: { unverified: true },
    }, {
      course, city: str(b.city, 60), language: str(b.language, 30), ageBand: ageBandFrom(str(b.dob, 10)), consentGiven: true, cameFrom: str(b.from, 40) || undefined,
      also: phone && email ? [{ kind: 'email', value: email }] : [],
    }));
  } catch (err) {
    console.error('[inquiry] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error', message: 'We could not save this. Please try again.' }, 500);
  }
  return reply({ ok: true, message: 'Thank you. An admissions counsellor will contact you soon.' }, 202);
}
