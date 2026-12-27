import crypto from 'node:crypto';
import { isIP } from 'node:net';
import { NextResponse } from 'next/server';
import { getDb, hashPassword, randomToken, sha256Hex } from '@/server/db.ts';
import { badInput, parseObject, str } from '@/server/gateway/input.ts';
import { appendAudit } from '@/server/guard/audit.ts';
import { deny } from '@/server/guard/index.ts';
import { resolveClientIp } from '@/server/guard/ip.ts';
import { SESSION_TTL_HOURS, sessionCookieHeader } from '@/server/guard/session.ts';

const ACTION = 'review.enter';

/**
 * A reviewer's link. It registers this browser and network for a few days and signs in as a reviewer, whose changes the gate limits.
 * Nothing in the gate is skipped: after this, every request still needs the network, the key, a fresh signature and the session.
 */
export async function POST(req: Request) {
  const ip = resolveClientIp(req), b = parseObject((await req.text()).slice(0, 4000)) ?? {};
  const off = () => deny('off_network', { ip, action: ACTION, message: 'This reviewer link is switched off, finished or full. Ask the EduCRM team for a new one.' });
  const code = str(b.code, 80), { x, y } = (b.publicKeyJwk ?? {}) as { x?: unknown; y?: unknown };
  if (process.env.DATA_MODE !== 'synthetic' || !ip || !code) return off();
  const jwk = { kty: 'EC', crv: 'P-256', x: str(x, 60), y: str(y, 60) };
  try { crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' }); } catch { return badInput('This browser could not make a key. Try a recent Chrome, Edge or Safari.'); }

  const db = await getDb(), token = randomToken(32);
  const result = await db.withTransaction(async (tx) => {
    const link = (await tx.query<{ id: string; max_uses: number; expires_at: Date | string }>(
      `SELECT id, max_uses, expires_at FROM review_links WHERE code_hash = $1 AND active AND expires_at > now() FOR UPDATE`, [sha256Hex(code)])).rows[0];
    if (!link) return 'off' as const;
    const known = (await tx.query<{ id: string; status: string; review_link_id: string | null; review_user_id: string | null }>(
      `SELECT id, status, review_link_id, review_user_id FROM devices WHERE public_key_jwk->>'x' = $1 AND public_key_jwk->>'y' = $2 ORDER BY created_at DESC LIMIT 1`, [jwk.x, jwk.y])).rows[0];
    if (known && !known.review_link_id && known.status !== 'revoked') return 'office' as const;

    let deviceId = known?.review_link_id === link.id && known.status === 'active' ? known.id : '', userId = deviceId ? known!.review_user_id! : '';
    if (!deviceId) {
      const used = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM devices WHERE review_link_id = $1`, [link.id])).rows[0].n;
      if (used >= link.max_uses) return 'off' as const;
      userId = (await tx.query<{ id: string }>(
        `INSERT INTO users (name, email, password_hash, role) VALUES ('Reviewer', $1, $2, 'manager') RETURNING id`, [`${crypto.randomUUID()}@review.invalid`, hashPassword(randomToken(32))])).rows[0].id;
      deviceId = (await tx.query<{ id: string }>(
        `INSERT INTO devices (label, public_key_jwk, status, expires_at, review_link_id, review_user_id) VALUES ($1, $2::jsonb, 'active', $3, $4, $5) RETURNING id`,
        [`Reviewer ${used + 1}`, JSON.stringify(jwk), new Date(link.expires_at).toISOString(), link.id, userId])).rows[0].id;
    }
    // Opening the link again from another network adds that network, so moving from home to office works.
    const there = await tx.query(`SELECT 1 AS x FROM office_sites WHERE active AND (expires_at IS NULL OR expires_at > now()) AND $1::inet <<= cidr`, [ip]);
    if (!there.rows[0]) await tx.query(`INSERT INTO office_sites (label, cidr, expires_at, review_link_id) VALUES ('Reviewer network', $1::inet, $2, $3)`,
      [`${ip}/${isIP(ip) === 6 ? 128 : 32}`, new Date(link.expires_at).toISOString(), link.id]);
    await tx.query(`INSERT INTO sessions (id_hash, user_id, device_id, expires_at) VALUES ($1, $2, $3, least(now() + interval '${SESSION_TTL_HOURS} hours', $4::timestamptz))`,
      [sha256Hex(token), userId, deviceId, new Date(link.expires_at).toISOString()]);
    await appendAudit(tx, { actorId: userId, deviceId, ip, action: ACTION, outcome: 'allowed', detail: { review: true } });
    return { deviceId };
  });
  if (result === 'off') return off();
  if (result === 'office') return badInput('This browser is already registered as an office computer. Open the link in another browser or a private window.');
  return NextResponse.json(result, { status: 201, headers: { 'Cache-Control': 'no-store', 'Set-Cookie': sessionCookieHeader(token, SESSION_TTL_HOURS * 3600) } });
}
