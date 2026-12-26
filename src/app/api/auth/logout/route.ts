import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';
import { clearSessionCookieHeader, parseCookie, SESSION_COOKIE } from '@/server/guard/session.ts';

export async function POST(req: Request) {
  const token = parseCookie(req, SESSION_COOKIE);
  if (token) {
    const db = await getDb();
    await db.query(`DELETE FROM sessions WHERE id_hash = $1`, [sha256Hex(token)]);
  }
  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': clearSessionCookieHeader(),
      },
    }
  );
}
