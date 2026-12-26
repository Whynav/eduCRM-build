import { DenyError, guarded, type GuardedContext } from '@/server/guard/index.ts';
import { badInput, parseObject } from '@/server/gateway/input.ts';
import { endRoom, iceConfig, MAX_ICE, signal } from '@/server/gateway/rooms.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
// Signalling holds no student data and is polled, so only refusals are logged. The call itself is on the timeline.
const options = { roles: ['counsellor', 'team_lead', 'manager'] as const, quiet: true };

/** Only the person who started the call. A team lead can read the timeline, not join the line. */
async function ownRoom(ctx: GuardedContext, id: string) {
  const room = UUID_RE.test(id) && (await ctx.asOwner(async (tx) => (await tx.query<{ id: string; answer: unknown; guest_ice: unknown[]; ended: boolean }>(
    `SELECT id, answer, guest_ice, ended_at IS NOT NULL AS ended FROM call_rooms WHERE id = $1 AND host_id = $2 AND expires_at > now()`, [id, ctx.userId]
  )).rows[0]));
  if (!room) throw new DenyError('not_in_scope');
  return room;
}
type Params = { params: Promise<{ id: string }> };

export async function GET(req: Request, { params }: Params) {
  const { id } = await params;
  const ice = await iceConfig(); // before the transaction, so a slow network call doesn't hold the database
  return guarded({ ...options, roles: [...options.roles], action: 'room.poll' }, async (ctx) => {
    const room = await ownRoom(ctx, id);
    return { answer: room.answer, ice: room.guest_ice, ended: room.ended, ...ice };
  })(req);
}

export async function POST(req: Request, { params }: Params) {
  const { id } = await params;
  return guarded({ ...options, roles: [...options.roles], action: 'room.signal' }, async (ctx) => {
    const room = await ownRoom(ctx, id);
    const b = parseObject(ctx.bodyText) ?? {};
    return ctx.asOwner(async (tx) => {
      if (b.action === 'end') return { ok: true, ...(await endRoom(tx, room.id)) };
      const offer = signal(b.offer, 'offer'), ice = signal(b.ice, 'ice');
      if (offer) await tx.query(`UPDATE call_rooms SET offer = $2::jsonb WHERE id = $1 AND ended_at IS NULL`, [room.id, offer]);
      else if (ice) await tx.query(`UPDATE call_rooms SET host_ice = host_ice || $2::jsonb WHERE id = $1 AND jsonb_array_length(host_ice) < $3`, [room.id, `[${ice}]`, MAX_ICE]);
      else return badInput('Unknown signal.');
      return { ok: true };
    });
  })(req);
}
