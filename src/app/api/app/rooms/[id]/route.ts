import { DenyError, guarded } from '@/server/guard/index.ts';
import { routeCostInr } from '@/server/gateway/routes.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RoomRow = {
  id: string;
  lead_id: string;
  host_id: string;
  kind: 'call' | 'video';
  offer: unknown;
  answer: unknown;
  host_ice: unknown[];
  guest_ice: unknown[];
  started_at: Date | string | null;
  ended_at: Date | string | null;
  expires_at: Date | string;
};

async function loadRoomForHost(
  ctx: {
    userId: string;
    role: string;
    tx: { query<T extends Record<string, unknown>>(s: string, p?: unknown[]): Promise<{ rows: T[] }> };
    asOwner<T>(fn: (tx: { query<R extends Record<string, unknown>>(s: string, p?: unknown[]): Promise<{ rows: R[] }> }) => Promise<T>): Promise<T>;
    leadIds: string[];
  },
  roomId: string
): Promise<RoomRow> {
  if (!UUID_RE.test(roomId)) {
    throw new DenyError('not_in_scope');
  }
  const room = await ctx.asOwner(async (ownerTx) => {
    const r = await ownerTx.query<RoomRow>(
      `SELECT id, lead_id, host_id, kind, offer, answer, host_ice, guest_ice, started_at, ended_at, expires_at
       FROM call_rooms WHERE id = $1 LIMIT 1`,
      [roomId]
    );
    return r.rows[0] ?? null;
  });
  if (!room) throw new DenyError('not_in_scope');

  // Verify the current staff member can access the room's lead via RLS
  const lead = await ctx.tx.query<{ id: string }>(
    `SELECT id FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
    [room.lead_id]
  );
  if (!lead.rows[0] && room.host_id !== ctx.userId) {
    throw new DenyError('not_in_scope', [room.lead_id]);
  }
  ctx.leadIds.push(room.lead_id);
  return room;
}

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return guarded(
    { roles: ['counsellor', 'team_lead', 'manager'], action: 'room.poll' },
    async (ctx) => {
      const room = await loadRoomForHost(ctx, id);
      return {
        id: room.id,
        kind: room.kind,
        offer: room.offer,
        answer: room.answer,
        guestIce: room.guest_ice ?? [],
        startedAt: room.started_at ? new Date(room.started_at).toISOString() : null,
        endedAt: room.ended_at ? new Date(room.ended_at).toISOString() : null,
      };
    }
  )(req);
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return guarded(
    { roles: ['counsellor', 'team_lead', 'manager'], action: 'room.signal' },
    async (ctx) => {
      const room = await loadRoomForHost(ctx, id);
      let body: { offer?: unknown; ice?: unknown; action?: 'end' };
      try {
        body = JSON.parse(ctx.bodyText);
      } catch {
        throw new DenyError('not_in_scope');
      }

      if (body.action === 'end') {
        const startedMs = room.started_at ? new Date(room.started_at).getTime() : Date.now();
        const durationSec = Math.max(0, Math.round((Date.now() - startedMs) / 1000));
        const costInr = (durationSec / 60) * routeCostInr('browser');

        await ctx.asOwner(async (ownerTx) => {
          await ownerTx.query(
            `UPDATE call_rooms SET ended_at = COALESCE(ended_at, now()) WHERE id = $1`,
            [room.id]
          );
          await ownerTx.query(
            `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, actor_id, route, cost_inr)
             VALUES ($1, $2, 'out', $3, $4::jsonb, $5, 'browser', $6)`,
            [
              room.lead_id,
              room.kind,
              `${room.kind === 'video' ? 'Browser video call' : 'Browser call'} ended (${durationSec}s).`,
              JSON.stringify({ durationSec, roomId: room.id, simulated: false }),
              ctx.userId,
              costInr,
            ]
          );
        });
        return { ok: true, ended: true, durationSec, costInr };
      }

      await ctx.asOwner(async (ownerTx) => {
        if (body.offer !== undefined) {
          await ownerTx.query(
            `UPDATE call_rooms SET offer = $2::jsonb, started_at = COALESCE(started_at, now()) WHERE id = $1`,
            [room.id, JSON.stringify(body.offer)]
          );
        }
        if (body.ice !== undefined) {
          await ownerTx.query(
            `UPDATE call_rooms SET host_ice = host_ice || jsonb_build_array($2::jsonb) WHERE id = $1`,
            [room.id, JSON.stringify(body.ice)]
          );
        }
      });

      return { ok: true };
    }
  )(req);
}
