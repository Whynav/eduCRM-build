import { NextResponse } from 'next/server';
import { getDb, randomToken, sha256Hex, verifyPassword } from '@/server/db.ts';
import { resolveClientIp } from '@/server/guard/ip.ts';
import { appendAudit } from '@/server/guard/audit.ts';
import { SESSION_TTL_HOURS, sessionCookieHeader } from '@/server/guard/session.ts';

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
      appendAudit(tx, { actorId: null, deviceId: null, ip, action: 'auth.login', outcome: 'blocked', reason: 'off_network' })
    );
    return NextResponse.json(
      { error: 'off_network', message: 'Access refused: you are not on a registered office network.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: { email?: string; password?: string; deviceId?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string; deviceId?: string };
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON body.' }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase() ?? '';
  const password = body.password ?? '';
  const deviceId = body.deviceId?.trim() ?? '';

  if (!email || !password || !deviceId) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Email, password, and enrolled device ID are required.' },
      { status: 400 }
    );
  }

  const devRes = await db.query<{ id: string; status: string; expires_at: Date | string | null }>(
    `SELECT id, status, expires_at FROM devices WHERE id = $1 LIMIT 1`,
    [deviceId]
  );
  const device = devRes.rows[0];
  if (!device) {
    return NextResponse.json(
      { error: 'device_unregistered', message: 'This device is not registered. Enrol it first.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (device.status === 'pending') {
    return NextResponse.json(
      { error: 'device_pending', message: 'This device is awaiting manager approval.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (device.status !== 'active' || (device.expires_at && new Date(device.expires_at).getTime() <= Date.now())) {
    return NextResponse.json(
      { error: 'device_revoked', message: 'This device has been revoked.' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const userRes = await db.query<{
    id: string;
    name: string;
    role: string;
    password_hash: string;
    active: boolean;
    locked_until: Date | string | null;
  }>(
    `SELECT id, name, role, password_hash, active, locked_until FROM users WHERE lower(email) = $1 LIMIT 1`,
    [email]
  );
  const user = userRes.rows[0];
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    await db.withTransaction((tx) =>
      appendAudit(tx, { actorId: user?.id ?? null, deviceId, ip, action: 'auth.login', outcome: 'blocked', reason: 'no_session' })
    );
    return NextResponse.json(
      { error: 'no_session', message: 'Invalid email or password.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    return NextResponse.json(
      { error: 'locked', message: 'Account is temporarily locked.' },
      { status: 423, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const sessionToken = randomToken(32);
  const sessionHash = sha256Hex(sessionToken);
  const maxAgeSeconds = SESSION_TTL_HOURS * 3600;

  await db.withTransaction(async (tx) => {
    await tx.query(
      `INSERT INTO sessions (id_hash, user_id, device_id, expires_at)
       VALUES ($1, $2, $3, now() + ($4 || ' seconds')::interval)`,
      [sessionHash, user.id, deviceId, String(maxAgeSeconds)]
    );
    await appendAudit(tx, {
      actorId: user.id,
      deviceId,
      ip,
      action: 'auth.login',
      outcome: 'allowed',
    });
  });

  return NextResponse.json(
    { user: { id: user.id, name: user.name, role: user.role }, deviceId },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': sessionCookieHeader(sessionToken, maxAgeSeconds),
      },
    }
  );
}
