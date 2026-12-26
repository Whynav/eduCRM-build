import { getDb, sha256Hex } from '@/server/db.ts';
import { badInput, parseObject, readBody, reply, slowDown, tooMany } from '@/server/gateway/input.ts';
import { endRoom, iceConfig, MAX_ICE, signal } from '@/server/gateway/rooms.ts';

type Params = { params: Promise<{ token: string }> };
/** The student's side of a call. Returns no name, contact or id. */
async function findRoom(token: string) {
  const db = await getDb();
  return (await db.query<{ id: string; kind: 'call' | 'video'; offer: unknown; host_ice: unknown[]; ended: boolean }>(
    `SELECT id, kind, offer, host_ice, ended_at IS NOT NULL AS ended FROM call_rooms WHERE token_hash = $1 AND expires_at > now()`, [sha256Hex(token)]
  )).rows[0];
}
const gone = () => reply({ error: 'not_found', message: 'This call link has expired. Ask for a new one.' }, 404);

export async function GET(req: Request, { params }: Params) {
  if (tooMany(req, 'join', 300)) return slowDown();
  const room = await findRoom((await params).token);
  if (!room) return gone();
  return reply({ kind: room.kind, offer: room.offer, ice: room.host_ice, ended: room.ended, ...(await iceConfig()) });
}

export async function POST(req: Request, { params }: Params) {
  if (tooMany(req, 'join', 300)) return slowDown();
  const room = await findRoom((await params).token);
  if (!room) return gone();
  const b = parseObject(await readBody(req)) ?? {};
  const db = await getDb();
  if (b.action === 'end') {
    await db.withTransaction((tx) => endRoom(tx, room.id));
    return reply({ ok: true });
  }
  const answer = signal(b.answer, 'answer'), ice = signal(b.ice, 'ice');
  if (answer) {
    // First answer wins, so a forwarded link can't take over a call in progress.
    const took = await db.query(`UPDATE call_rooms SET answer = $2::jsonb, started_at = now() WHERE id = $1 AND answer IS NULL AND ended_at IS NULL RETURNING id`, [room.id, answer]);
    if (!took.rows[0]) return reply({ error: 'not_found', message: 'Someone has already joined this call.' }, 409);
  } else if (ice) {
    await db.query(`UPDATE call_rooms SET guest_ice = guest_ice || $2::jsonb WHERE id = $1 AND jsonb_array_length(guest_ice) < $3`, [room.id, `[${ice}]`, MAX_ICE]);
  } else return badInput('Unknown signal.');
  return reply({ ok: true });
}
