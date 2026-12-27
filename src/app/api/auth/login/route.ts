import { NextResponse } from 'next/server';
import { getDb, hashPassword, randomToken, sha256Hex, verifyPassword } from '@/server/db.ts';
import { appendAudit } from '@/server/guard/audit.ts';
import { checkDevice, checkSite, deny } from '@/server/guard/index.ts';
import { SESSION_TTL_HOURS, sessionCookieHeader } from '@/server/guard/session.ts';

const ACTION = 'auth.login';
const MAX_FAILURES = 5;
const noStore = { 'Cache-Control': 'no-store' };
const decoy = hashPassword('no such user'); // unknown emails take as long to check as real ones

/** Same first gates as every staff request: office network, then a signature from a registered device. */
export async function POST(req: Request) {
  const db = await getDb();
  const site = await checkSite(req, db, ACTION);
  if (site instanceof NextResponse) return site;
  const { ip } = site;
  const bodyText = await req.text();
  const device = await checkDevice(req, db, bodyText, { action: ACTION, ip });
  if (device instanceof NextResponse) return device;
  if (device.review) return deny('review_only', { deviceId: device.id, ip, action: ACTION, message: 'Visitors don’t need a password. Open the desk from the front page.' });

  let email = '', password = '';
  try {
    const body = JSON.parse(bodyText) as { email?: unknown; password?: unknown };
    email = String(body.email ?? '').trim().toLowerCase();
    password = String(body.password ?? '');
  } catch { /* handled below */ }
  if (!email || !password || password.length > 200) {
    return NextResponse.json({ error: 'invalid_input', message: 'Enter your email and password.' }, { status: 400, headers: noStore });
  }

  const res = await db.query<{ id: string; name: string; role: string; password_hash: string; active: boolean; locked: boolean }>(
    `SELECT id, name, role, password_hash, active, coalesce(locked_until > now(), false) AS locked FROM users WHERE lower(email) = $1`,
    [email]
  );
  const user = res.rows[0];
  const who = { actorId: user?.id, deviceId: device.id, ip, action: ACTION };
  if (user?.locked) return deny('locked', { ...who, message: 'Too many wrong passwords. Try again in 15 minutes, or ask your manager.' });

  const valid = verifyPassword(password, user?.password_hash ?? decoy);
  if (!user || !user.active || !valid) {
    const refusal = await deny('no_session', { ...who, alert: false, message: 'Wrong email or password.' });
    if (user) {
      const locked = await db.query(
        `UPDATE users SET locked_until = now() + interval '15 minutes' WHERE id = $1 AND $2 <= (
           SELECT count(*) FROM audit_log WHERE actor_id = $1 AND action = $3 AND outcome = 'blocked' AND reason = 'no_session'
             AND at > greatest(now() - interval '15 minutes', coalesce(
               (SELECT max(at) FROM audit_log WHERE actor_id = $1 AND action = $3 AND outcome = 'allowed'), '-infinity')))
         RETURNING id`,
        [user.id, MAX_FAILURES, ACTION]
      );
      if (locked.rows[0]) return deny('locked', { ...who, critical: true, message: 'Too many wrong passwords. Try again in 15 minutes, or ask your manager.' });
    }
    return refusal;
  }

  const token = randomToken(32);
  const maxAge = SESSION_TTL_HOURS * 3600;
  await db.withTransaction(async (tx) => {
    await tx.query(`DELETE FROM sessions WHERE expires_at < now()`);
    await tx.query(
      `INSERT INTO sessions (id_hash, user_id, device_id, expires_at) VALUES ($1, $2, $3, now() + $4::int * interval '1 second')`,
      [sha256Hex(token), user.id, device.id, maxAge]
    );
    await appendAudit(tx, { ...who, outcome: 'allowed' });
  });
  return NextResponse.json(
    { user: { id: user.id, name: user.name, role: user.role } },
    { headers: { ...noStore, 'Set-Cookie': sessionCookieHeader(token, maxAge) } }
  );
}
