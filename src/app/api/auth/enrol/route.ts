import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';
import { checkSite, deny } from '@/server/guard/index.ts';
import { resolveClientIp } from '@/server/guard/ip.ts';
import { appendAudit } from '@/server/guard/audit.ts';

export async function POST(req: Request) {
  const db = await getDb();

  const ip = resolveClientIp(req);
  if (!ip) {
    return deny('off_network', { action: 'device.enrol' });
  }

  const isSynthetic = process.env.DATA_MODE === 'synthetic';
  const siteCheck = await db.query<{ label: string }>(
    `SELECT label FROM office_sites
     WHERE active = true AND (expires_at IS NULL OR expires_at > now()) AND $1::inet <<= cidr
     LIMIT 1`,
    [ip]
  );
  const onOfficeNetwork = Boolean(siteCheck.rows[0]);

  if (!onOfficeNetwork && !isSynthetic) {
    return deny('off_network', { ip, action: 'device.enrol' });
  }

  let body: { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  try {
    body = (await req.json()) as { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  } catch {
    if (!onOfficeNetwork) return deny('off_network', { ip, action: 'device.enrol' });
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const code = String(body.code ?? '').trim();
  const label = String(body.label ?? '').trim().slice(0, 60);
  const { x, y } = body.publicKeyJwk ?? {};
  const jwk = { kty: 'EC', crv: 'P-256', x, y };
  let validKey = false;
  try {
    crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    validKey = true;
  } catch { /* refused below */ }
  if (!code || !label || !validKey) {
    if (!onOfficeNetwork) return deny('off_network', { ip, action: 'device.enrol' });
    return NextResponse.json(
      { error: 'invalid_input', message: 'Enter the code from your manager and a name for this computer.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const codeHash = sha256Hex(code);

  if (!onOfficeNetwork) {
    // Only an unused, unexpired visitor code in synthetic mode may enrol from outside the office.
    if (!isSynthetic || !ip) {
      return deny('off_network', { ip, action: 'device.enrol' });
    }
    const visitorResult = await db.withTransaction(async (tx) => {
      const codeRes = await tx.query<{ kind: string }>(
        `UPDATE enrol_codes
         SET used_at = now()
         WHERE code_hash = $1 AND kind = 'visitor' AND used_at IS NULL AND expires_at > now()
         RETURNING kind`,
        [codeHash]
      );
      if (!codeRes.rows[0]) return null;

      await tx.query(
        `INSERT INTO office_sites (label, cidr, expires_at, active)
         VALUES ($1, ($2::inet), now() + interval '24 hours', true)`,
        [`Visitor: ${label}`, `${ip}/${isIP(ip) === 6 ? 128 : 32}`]
      );
      const devRes = await tx.query<{ id: string }>(
        `INSERT INTO devices (label, public_key_jwk, status, expires_at)
         VALUES ($1, $2::jsonb, 'active', now() + interval '24 hours')
         RETURNING id`,
        [label, JSON.stringify(jwk)]
      );
      const deviceId = devRes.rows[0].id;
      await appendAudit(tx, {
        actorId: null,
        deviceId,
        ip,
        action: 'device.enrol',
        outcome: 'allowed',
        detail: { kind: 'visitor', status: 'active', expiresInHours: 24 },
      });
      return { deviceId, status: 'active' as const };
    });

    if (!visitorResult) {
      return deny('off_network', {
        ip,
        action: 'device.enrol',
        message: 'This device is not on the office network. Connect to the office Wi-Fi and try again. Judges: use the visitor code you were given.',
      });
    }
    return NextResponse.json(visitorResult, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  }

  // Standard office-network enrolment path (unchanged security guarantees)
  const site = await checkSite(req, db, 'device.enrol');
  if (site instanceof NextResponse) return site;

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
      if (!codeRow) return null;

      if (codeRow.kind === 'visitor' && !isSynthetic) return null;

      const status = codeRow.kind === 'bootstrap' || codeRow.kind === 'visitor' ? 'active' : 'pending';
      const devRes = await tx.query<{ id: string }>(
        `INSERT INTO devices (label, public_key_jwk, status, expires_at)
         VALUES ($1, $2::jsonb, $3, CASE WHEN $4 = 'visitor' THEN now() + interval '24 hours' ELSE NULL END)
         RETURNING id`,
        [label, JSON.stringify(jwk), status, codeRow.kind]
      );
      const deviceId = devRes.rows[0].id;

      await appendAudit(tx, {
        actorId: null,
        deviceId,
        ip: site.ip,
        action: 'device.enrol',
        outcome: 'allowed',
        detail: { kind: codeRow.kind, status },
      });

      return { deviceId, status };
    });

    if (!result) {
      return deny('device_unregistered', {
        ip: site.ip,
        action: 'device.enrol',
        message: 'That code is wrong, expired or already used. Ask your manager for a new one.',
      });
    }

    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[enrol] failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error', message: 'Could not enrol device.' }, { status: 500 });
  }
}
