import crypto from 'node:crypto';
import { getDb, randomToken, sha256Hex, type DbClient } from '@/server/db.ts';
import { ingest } from '@/server/gateway/inbound.ts';
import { ageBandFrom } from '@/server/gateway/age.ts';
import { badInput, parseContact, parseObject, readBody, reply, slowDown, str, tooMany } from '@/server/gateway/input.ts';

const HEADER = 'x-chat-token';
const findChat = async (tx: Pick<DbClient, 'query'>, token: string) => (await tx.query<{ id: string; lead_id: string }>(
  `UPDATE chat_sessions SET last_seen_at = now() WHERE token_hash = $1 AND created_at > now() - interval '1 day' RETURNING id, lead_id`, [sha256Hex(token)]
)).rows[0];

/** Polled by the open chat page. Shows only replies sent to this chat, never the student's earlier history or name. */
export async function GET(req: Request) {
  if (tooMany(req, 'chat-poll', 120)) return slowDown();
  const db = await getDb();
  const chat = await findChat(db, req.headers.get(HEADER) ?? '');
  if (!chat) return reply({ error: 'not_found', message: 'This chat has ended. Start a new one.' }, 404);
  const rows = (await db.query<{ id: string; safe_text: string; join_url: string | null; at: Date | string }>(
    `SELECT id, safe_text, meta->>'joinUrl' AS join_url, occurred_at AS at FROM timeline_events
     WHERE lead_id = $1 AND channel = 'webchat' AND direction = 'out' AND meta->>'chatId' = $2 ORDER BY occurred_at LIMIT 100`,
    [chat.lead_id, chat.id]
  )).rows;
  return reply({ replies: rows.map((r) => ({ id: r.id, text: r.safe_text, joinUrl: r.join_url, at: new Date(r.at).toISOString() })) });
}

/** First message: name, phone, date of birth, consent, text. Later messages: the token header and text. */
export async function POST(req: Request) {
  if (tooMany(req, 'chat', 30)) return slowDown();
  const b = parseObject(await readBody(req));
  const text = str(b?.text, 2000);
  if (!b || !text) return badInput('Write a message first.');
  const db = await getDb();
  const now = { providerEventId: `chat:${crypto.randomUUID()}`, channel: 'webchat' as const, text, occurredAt: new Date().toISOString() };
  const token = req.headers.get(HEADER);
  try {
    if (token) {
      const ok = await db.withTransaction(async (tx) => {
        const chat = await findChat(tx, token);
        if (!chat) return false;
        await ingest(tx, { ...now, from: { kind: 'phone', value: '' }, meta: { unverified: true } }, {}, chat.lead_id);
        return true;
      });
      return ok ? reply({ ok: true }, 202) : reply({ error: 'not_found', message: 'This chat has ended. Start a new one.' }, 404);
    }
    // Visitors trying the demo give no number of their own, so an unused made-up one stands in. Never with real data.
    const guest = b.guest === true && process.env.DATA_MODE === 'synthetic';
    const name = str(b.name, 80), phone = parseContact('phone', guest ? `6000${crypto.randomInt(100_000, 1_000_000)}` : str(b.phone, 30));
    if (!name) return badInput('Please enter your name.');
    if (!phone) return badInput('Please enter a 10-digit mobile number.');
    if (b.consent !== true) return badInput(guest ? 'Please tick the box first.' : 'Please tick the box so we can reply to you.');
    const fresh = randomToken(24);
    const leadId = await db.withTransaction(async (tx) => {
      const r = await ingest(tx, { ...now, name, from: { kind: 'phone', value: phone }, meta: { unverified: true } }, { ageBand: guest && !b.dob ? 'adult' : ageBandFrom(str(b.dob, 10)), consentGiven: true, language: guest ? str(b.language, 30) : undefined });
      if (r.status !== 'duplicate') await tx.query(`INSERT INTO chat_sessions (token_hash, lead_id) VALUES ($1, $2)`, [sha256Hex(fresh), r.leadId]);
      return r.status === 'duplicate' ? undefined : r.leadId;
    });
    // A guest is always a brand-new invented student, so the id says nothing about anyone else. It only opens for signed-in staff.
    return reply({ ok: true, token: fresh, ...(guest ? { student: leadId } : {}) }, 202);
  } catch (err) {
    console.error('[chat] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error', message: 'Your message was not sent. Please try again.' }, 500);
  }
}
