import type { DbClient } from '../db.ts';
import { RATE } from './routes.ts';

/** Ends a call once, whoever hangs up first, and writes its length on the event that started it. */
export async function endRoom(tx: DbClient, roomId: string): Promise<{ durationSec: number } | null> {
  const r = (await tx.query<{ kind: 'call' | 'video'; sec: number; connected: boolean }>(
    `UPDATE call_rooms SET ended_at = now() WHERE id = $1 AND ended_at IS NULL
     RETURNING kind, started_at IS NOT NULL AS connected, coalesce(round(extract(epoch FROM now() - started_at)), 0)::int AS sec`, [roomId]
  )).rows[0];
  if (!r) return null;
  const name = r.kind === 'video' ? 'Video call' : 'Browser call';
  await tx.query(
    `UPDATE timeline_events SET safe_text = $2, cost_inr = $3, meta = meta || jsonb_build_object('durationSec', $4::int) WHERE meta->>'roomId' = $1`,
    [roomId, r.connected ? `${name} ended.` : `${name} was not answered.`, (r.sec / 60) * RATE.browser, r.sec]
  );
  return { durationSec: r.sec };
}

type IceServer = { urls: string | string[]; username?: string; credential?: string };
export type Ice = { iceServers: IceServer[]; relayOnly: boolean };
let cached: { ice: Ice; until: number } | null = null;
/** With TURN keys both sides connect through a relay and never see each other's address. Without them the call is direct, and says so. */
export async function iceConfig(): Promise<Ice> {
  const id = process.env.TURN_KEY_ID, token = process.env.TURN_KEY_API_TOKEN;
  if (id && token) {
    if (cached && cached.until > Date.now()) return cached.ice;
    try {
      const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: 7200 }), signal: AbortSignal.timeout(3000),
      });
      const data = (await res.json()) as { iceServers?: IceServer | IceServer[] };
      if (res.ok && data.iceServers) {
        cached = { ice: { iceServers: [data.iceServers].flat(), relayOnly: true }, until: Date.now() + 1_800_000 };
        return cached.ice;
      }
    } catch { /* fall through */ }
    console.error('[rooms] relay credentials failed; using a direct connection');
  }
  return { iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }], relayOnly: false };
}

/** Only the two WebRTC shapes, and only at a sensible size. */
export function signal(v: unknown, type: 'offer' | 'answer' | 'ice'): string | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const clean = type === 'ice'
    ? typeof o.candidate === 'string' ? { candidate: o.candidate, sdpMid: o.sdpMid ?? null, sdpMLineIndex: o.sdpMLineIndex ?? null } : null
    : o.type === type && typeof o.sdp === 'string' ? { type, sdp: o.sdp } : null;
  const json = clean && JSON.stringify(clean);
  return json && json.length < 20_000 ? json : null;
}
export const MAX_ICE = 60;
