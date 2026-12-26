import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';
import { checkSite, deny } from '@/server/guard/index.ts';
import { appendAudit } from '@/server/guard/audit.ts';

export async function POST(req: Request) {
  const db = await getDb();
  const site = await checkSite(req, db, 'device.enrol');
  if (site instanceof NextResponse) return site;
  const { ip } = site;

  let body: { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  try {
    body = (await req.json()) as { code?: string; label?: string; publicKeyJwk?: JsonWebKey };
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const code = String(body.code ?? '').trim();
  const label = String(body.label ?? '').trim().slice(0, 60);
  // Keep only the public parts, and make sure they are a real key.
  const { x, y } = body.publicKeyJwk ?? {};
  const jwk = { kty: 'EC', crv: 'P-256', x, y };
  let validKey = false;
  try {
    crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    validKey = true;
  } catch { /* refused below */ }
  if (!code || !label || !validKey) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Enter the code from your manager and a name for this computer.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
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
      return deny('device_unregistered', { ip, action: 'device.enrol', message: 'That code is wrong, expired or already used. Ask your manager for a new one.' });
    }

    return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    console.error('[enrol] failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error', message: 'Could not enrol device.' }, { status: 500 });
  }
}
