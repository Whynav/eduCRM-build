import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';
import { resolveClientIp } from '@/server/guard/ip.ts';
import { appendAudit } from '@/server/guard/audit.ts';

export async function POST(req: Request) {
  const db = await getDb();
  const ip = resolveClientIp(req);
  if (!ip) {
    return NextResponse.json(
      { error: 'off_network', message: 'Access refused: you are not on a registered office network.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const siteRes = await db.query<{ id: string }>(
    `SELECT id FROM office_sites
     WHERE active = true AND (expires_at IS NULL OR expires_at > now()) AND $1::inet <<= cidr
     LIMIT 1`,
    [ip]
  );
  if (!siteRes.rows[0]) {
    await db.withTransaction((tx) =>
      appendAudit(tx, { actorId: null, deviceId: null, ip, action: 'device.enrol', outcome: 'blocked', reason: 'off_network' })
    );
    return NextResponse.json(
      { error: 'off_network', message: 'Access refused: you are not on a registered office network.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  try {
    body = (await req.json()) as { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const code = body.code?.trim() ?? '';
  const label = body.label?.trim() ?? '';
  const jwk = body.publicKeyJwk;

  if (!code || !label || !jwk || jwk.kty !== 'EC' || jwk.crv !== 'P-256') {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Provide enrolment code, device label, and an EC P-256 public key.' },
      { status: 400 }
    );
  }

  const codeHash = sha256Hex(code);
  try {
    const result = await db.withTransaction(async (tx) => {
      const codeRes = await tx.query<{ kind: 'bootstrap' | 'device' | 'visitor' }>(
        `UPDATE enrol_codes
         SET used_at = now()
         WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING kind`,
        [codeHash]
      );
      const codeRow = codeRes.rows[0];
      if (!codeRow) {
        await appendAudit(tx, { actorId: null, deviceId: null, ip, action: 'device.enrol', outcome: 'blocked', reason: 'device_unregistered' });
        return null;
      }

      const status = codeRow.kind === 'bootstrap' ? 'active' : 'pending';
      const devRes = await tx.query<{ id: string }>(
        `INSERT INTO devices (label, public_key_jwk, status)
         VALUES ($1, $2::jsonb, $3)
         RETURNING id`,
        [label, JSON.stringify(jwk), status]
      );
      const deviceId = devRes.rows[0].id;

      await appendAudit(tx, {
        actorId: null,
        deviceId,
        ip,
        action: 'device.enrol',
        outcome: 'allowed',
        detail: { kind: codeRow.kind, status },
      });

      return { deviceId, status };
    });

    if (!result) {
      return NextResponse.json(
        { error: 'device_unregistered', message: 'Enrolment code is invalid, expired, or already used.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[enrol] failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error', message: 'Could not enrol device.' }, { status: 500 });
  }
}
