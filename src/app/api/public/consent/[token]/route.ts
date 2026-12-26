import { NextResponse } from 'next/server';
import { getDb } from '@/server/db.ts';
import { sealContact } from '@/server/vault/index.ts';
import { ageBandFrom } from '@/server/gateway/age.ts';
import { createConsentToken, verifyConsentToken } from '@/server/consent/index.ts';

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const payload = verifyConsentToken(token);
  if (!payload) {
    return NextResponse.json(
      { error: 'not_found', message: 'This consent link is invalid or expired.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  const db = await getDb();
  const res = await db.query<{ age_band: string; consent: string }>(
    `SELECT age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
    [payload.leadId]
  );
  if (!res.rows[0]) {
    return NextResponse.json(
      { error: 'not_found', message: 'This consent link is no longer valid.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    {
      role: payload.role,
      ageBand: res.rows[0].age_band,
      consent: res.rows[0].consent,
      identityCheck: 'simulated',
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const payload = verifyConsentToken(token);
  if (!payload) {
    return NextResponse.json(
      { error: 'not_found', message: 'This consent link is invalid or expired.' },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: {
    action?: 'withdraw' | 'submit';
    dob?: string;
    agree?: boolean;
    parentName?: string;
    parentPhone?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON.' }, { status: 400 });
  }

  const db = await getDb();

  if (body.action === 'withdraw') {
    await db.withTransaction(async (tx) => {
      await tx.query(`UPDATE leads SET consent = 'withdrawn' WHERE id = $1`, [payload.leadId]);
      await tx.query(
        `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, route, cost_inr)
         VALUES ($1, 'system', 'internal', 'Consent withdrawn via public consent page.', 'internal', 0)`,
        [payload.leadId]
      );
    });
    return NextResponse.json(
      { ok: true, consent: 'withdrawn', message: 'We have stopped contacting you.' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (payload.role === 'parent') {
    if (!body.agree) {
      return NextResponse.json({ error: 'invalid_input', message: 'Please tick the box to confirm parental consent.' }, { status: 400 });
    }
    await db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE leads SET consent = 'given', consent_by = 'parent' WHERE id = $1`,
        [payload.leadId]
      );
      await tx.query(
        `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, route, cost_inr)
         VALUES ($1, 'system', 'internal', 'Parental consent recorded (identity check simulated).', $2::jsonb, 'internal', 0)`,
        [payload.leadId, JSON.stringify({ simulated: true })]
      );
    });
    return NextResponse.json(
      { ok: true, consent: 'given', consentBy: 'parent', message: 'Thank you. Parental consent has been saved.' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Student submission
  const dob = String(body.dob ?? '').trim();
  const band = ageBandFrom(dob);
  if (band === 'unknown') {
    return NextResponse.json({ error: 'invalid_input', message: 'Please enter a valid date of birth.' }, { status: 400 });
  }

  if (band === 'adult') {
    if (!body.agree) {
      return NextResponse.json({ error: 'invalid_input', message: 'Please tick the box to confirm consent.' }, { status: 400 });
    }
    await db.withTransaction(async (tx) => {
      await tx.query(
        `UPDATE leads SET age_band = 'adult', consent = 'given', consent_by = 'self' WHERE id = $1`,
        [payload.leadId]
      );
      await tx.query(
        `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, route, cost_inr)
         VALUES ($1, 'system', 'internal', 'Age confirmed (18+) and consent given by student.', 'internal', 0)`,
        [payload.leadId]
      );
    });
    return NextResponse.json(
      { ok: true, ageBand: 'adult', consent: 'given', message: 'Thank you. Your consent has been saved.' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Minor: require parent name and phone, seal parent phone, return parent link (simulated)
  const parentName = String(body.parentName ?? '').trim();
  const parentPhone = String(body.parentPhone ?? '').trim();
  if (!parentName || parentPhone.replace(/\D/g, '').length < 10) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Because you are under 18, please share a parent or guardian name and phone number.' },
      { status: 400 }
    );
  }

  await db.withTransaction(async (tx) => {
    await tx.query(`UPDATE leads SET age_band = 'minor', consent = 'pending' WHERE id = $1`, [payload.leadId]);
    await sealContact(tx, payload.leadId, { kind: 'phone', value: parentPhone, relation: 'parent' });
    await tx.query(
      `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, route, cost_inr)
       VALUES ($1, 'system', 'internal', 'Under 18 reported. Parent contact sealed; awaiting parent approval (simulated).', $2::jsonb, 'internal', 0)`,
      [payload.leadId, JSON.stringify({ simulated: true })]
    );
  });

  const parentToken = createConsentToken(payload.leadId, 'parent');
  return NextResponse.json(
    {
      ok: true,
      ageBand: 'minor',
      consent: 'pending',
      parentUrl: `/consent/${parentToken}`,
      message: 'Because you are under 18, a parent or guardian must confirm consent using the link below (identity check is simulated).',
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
