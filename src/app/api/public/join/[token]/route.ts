import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';

type PublicRoomRow = {
  id: string;
  kind: 'call' | 'video';
  offer: unknown;
  host_ice: unknown[];
  started_at: Date | string | null;
  ended_at: Date | string | null;
  expires_at: Date | string;
};

async function findRoomByToken(token: string): Promise<PublicRoomRow | null> {
  if (!token || token.length < 16) return null;
  const db = await getDb();
  const res = await db.query<PublicRoomRow>(
    `SELECT id, kind, offer, host_ice, started_at, ended_at, expires_at
     FROM call_rooms
     WHERE token_hash = $1 AND expires_at > now()
     LIMIT 1`,
    [sha256Hex(token)]
  );
  return res.rows[0] ?? null;
}

// Guest signalling endpoint: returns NO student data (no name, no contact, no leadId).
export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const room = await findRoomByToken(token);
  if (!room) {
    return NextResponse.json({ error: 'not_found', message: 'Call link is invalid or expired.' }, { status: 404 });
  }
  return NextResponse.json(
    {
      kind: room.kind,
      offer: room.offer,
      hostIce: room.host_ice ?? [],
      startedAt: room.started_at ? new Date(room.started_at).toISOString() : null,
      endedAt: room.ended_at ? new Date(room.ended_at).toISOString() : null,
      relayOnly: Boolean(process.env.TURN_URLS),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const room = await findRoomByToken(token);
  if (!room) {
    return NextResponse.json({ error: 'not_found', message: 'Call link is invalid or expired.' }, { status: 404 });
  }

  let body: { answer?: unknown; ice?: unknown; action?: 'end' };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_input' }, { status: 400 });
  }

  const db = await getDb();
  if (body.action === 'end') {
    await db.query(`UPDATE call_rooms SET ended_at = COALESCE(ended_at, now()) WHERE id = $1`, [room.id]);
    return NextResponse.json({ ok: true, ended: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  }
  if (body.answer !== undefined) {
    await db.query(
      `UPDATE call_rooms SET answer = $2::jsonb, started_at = COALESCE(started_at, now()) WHERE id = $1`,
      [room.id, JSON.stringify(body.answer)]
    );
  }
  if (body.ice !== undefined) {
    await db.query(
      `UPDATE call_rooms SET guest_ice = guest_ice || jsonb_build_array($2::jsonb) WHERE id = $1`,
      [room.id, JSON.stringify(body.ice)]
    );
  }
  return NextResponse.json({ ok: true }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
