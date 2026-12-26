import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ingestInboundEvent } from '@/server/gateway/inbound.ts';
import type { AgeBand } from '@contracts/edu-crm.ts';

function computeAgeBand(dob?: string): AgeBand {
  if (!dob) return 'unknown';
  const parsed = Date.parse(dob);
  if (Number.isNaN(parsed)) return 'unknown';
  const birth = new Date(parsed);
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  if (age < 0 || age > 120) return 'unknown';
  return age < 18 ? 'minor' : 'adult';
}

const UNIFORM_REPLY = {
  ok: true,
  message: 'Thank you. Your inquiry has been received and our admissions desk will reach out shortly.',
};

export async function POST(req: Request) {
  let body: {
    name?: string;
    phone?: string;
    email?: string;
    course?: string;
    city?: string;
    language?: string;
    dob?: string;
    message?: string;
    source?: 'inquiry' | 'walkin';
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON.' }, { status: 400 });
  }

  const name = body.name?.trim() ?? '';
  const phone = body.phone?.trim() ?? '';
  const email = body.email?.trim() ?? '';
  if (!name || (!phone && !email)) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Name and a phone number or email are required.' },
      { status: 400 }
    );
  }

  const ageBand = computeAgeBand(body.dob);
  const channel = body.source === 'walkin' ? 'walkin' : 'webchat';
  const textParts = [
    body.message?.trim() || `${channel === 'walkin' ? 'Walk-in' : 'Application'} inquiry for ${body.course?.trim() || 'General Inquiry'}.`,
  ];
  if (phone && email) {
    textParts.push(`Alternate contact: ${email}`);
  }

  try {
    await ingestInboundEvent(
      {
        providerEventId: `pub_${crypto.randomUUID()}`,
        channel,
        from: phone ? { kind: 'phone', value: phone } : { kind: 'email', value: email },
        name,
        text: textParts.join(' '),
        occurredAt: new Date().toISOString(),
        meta: { simulated: false },
      },
      {
        course: body.course,
        city: body.city,
        language: body.language,
        ageBand,
        consent: ageBand === 'adult' ? 'given' : 'pending',
        consentBy: ageBand === 'adult' ? 'self' : null,
      }
    );
  } catch (err) {
    console.error('[public/inquiry] failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error', message: 'Unable to submit right now.' }, { status: 500 });
  }

  // Always return the exact same reply so this endpoint cannot reveal who has already applied.
  return NextResponse.json(UNIFORM_REPLY, { status: 202, headers: { 'Cache-Control': 'no-store' } });
}
