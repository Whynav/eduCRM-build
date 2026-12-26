import { NextResponse } from 'next/server';
import { getDb, sha256Hex } from '@/server/db.ts';
import { checkDevice, checkSite, deny } from '@/server/guard/index.ts';
import { appendAudit } from '@/server/guard/audit.ts';
import { parseCookie, SESSION_COOKIE } from '@/server/guard/session.ts';
import { buildAiInput, generateAiSummary, type AiEventInput } from '@/server/ai/index.ts';
import type { AiNote, Role } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Generates an AI summary for one student on demand ("Summarise" button).
 * Repeats guarded()'s checks by hand, in the same order, for one reason: guarded() would hold the database during the AI call.
 * Runs in two short DB transactions so no database connection is held during the Gemini call.
 */
export const maxDuration = 40;

export async function POST(req: Request, context: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await context.params;
  const db = await getDb();

  // 1. Gate checks: office network, session, device, signature, nonce, role
  const site = await checkSite(req, db, 'ai.summarise');
  if (site instanceof NextResponse) return site;
  const { ip } = site;

  const rawSession = parseCookie(req, SESSION_COOKIE);
  if (!rawSession) return deny('no_session', { ip, action: 'ai.summarise', alert: false });

  const sessRes = await db.query<{
    user_id: string;
    device_id: string;
    expires_at: Date | string;
    role: Role;
    team_id: string | null;
    active: boolean;
    locked_until: Date | string | null;
  }>(
    `SELECT s.user_id, s.device_id, s.expires_at, u.role, u.team_id, u.active, u.locked_until
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id_hash = $1 LIMIT 1`,
    [sha256Hex(rawSession)]
  );
  const sess = sessRes.rows[0];
  if (!sess) return deny('no_session', { ip, action: 'ai.summarise', alert: false });
  if (new Date(sess.expires_at).getTime() <= Date.now()) {
    return deny('session_expired', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: 'ai.summarise', alert: false });
  }
  if (!sess.active || (sess.locked_until && new Date(sess.locked_until).getTime() > Date.now())) {
    return deny('locked', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: 'ai.summarise' });
  }

  const bodyText = await req.text();
  const device = await checkDevice(req, db, bodyText, {
    action: 'ai.summarise', ip, actorId: sess.user_id, sessionDeviceId: sess.device_id,
  });
  if (device instanceof NextResponse) return device;

  if (!UUID_RE.test(leadId)) {
    return deny('not_in_scope', { actorId: sess.user_id, deviceId: device.id, ip, action: 'ai.summarise' });
  }

  // 2. Transaction 1: check scope under app_user RLS and read safe_text only
  const snapshot = await db.withTransaction(async (tx) => {
    await tx.query(`SELECT set_config('app.user_id', $1, true)`, [sess.user_id]);
    await tx.query(`SELECT set_config('app.role', $1, true)`, [sess.role]);
    await tx.query(`SELECT set_config('app.team_id', $1, true)`, [sess.team_id ?? '']);
    await tx.exec('SET LOCAL ROLE app_user');

    const leadRes = await tx.query<{ id: string; language: string; display_name: string; age_band: string; consent: string }>(
      `SELECT id, language, display_name, age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
      [leadId]
    );
    const lead = leadRes.rows[0];
    if (!lead) {
      await tx.exec('RESET ROLE');
      return null;
    }

    const eventsRes = await tx.query<{
      direction: 'in' | 'out' | 'internal';
      channel: string;
      safe_text: string;
    }>(
      `SELECT direction, channel, safe_text
       FROM timeline_events
       WHERE lead_id = $1
       ORDER BY occurred_at DESC
       LIMIT 30`,
      [lead.id]
    );
    const contactsRes = await tx.query<{ id: string; kind: 'phone' | 'email'; relation: string }>(
      `SELECT id, kind, relation FROM contacts WHERE lead_id = $1`,
      [lead.id]
    );
    const last = (await tx.query<{ summary: string; next_action: string; draft_reply: string | null; model: string; input_seen: string; created_at: Date | string }>(
      `SELECT summary, next_action, draft_reply, model, input_seen, created_at FROM ai_notes WHERE lead_id = $1 ORDER BY created_at DESC LIMIT 1`, [lead.id])).rows[0];
    const staff = await tx.query<{ name: string }>(`SELECT name FROM users`);
    await tx.exec('RESET ROLE');

    return {
      last,
      names: [...(lead.display_name === 'New student' ? [] : [lead.display_name]), ...staff.rows.map((u) => u.name)],
      language: lead.language,
      stop: lead.consent === 'withdrawn' ? 'Do not contact. They asked us to stop.' : lead.age_band === 'minor' && lead.consent !== 'given' ? 'Ask a parent for permission first.' : null,
      events: eventsRes.rows.reverse().map<AiEventInput>((e) => ({
        direction: e.direction,
        channel: e.channel,
        safeText: e.safe_text,
      })),
      contacts: contactsRes.rows,
    };
  });

  if (!snapshot) {
    return deny('not_in_scope', { actorId: sess.user_id, deviceId: device.id, ip, action: 'ai.summarise', leadIds: [leadId] });
  }

  // Nothing new since the last AI summary: show that one again. It costs nothing.
  const { last } = snapshot;
  if (last && last.model !== 'rules' && !snapshot.stop && last.input_seen === buildAiInput(snapshot.events, snapshot.contacts, snapshot.language, snapshot.names)) {
    await db.withTransaction((tx) => appendAudit(tx, { actorId: sess.user_id, deviceId: device.id, ip, action: 'ai.summarise', outcome: 'allowed', leadIds: [leadId], detail: { model: last.model, reused: true } }));
    const again: AiNote = { summary: last.summary, nextAction: last.next_action, draftReply: last.draft_reply, model: last.model, inputSeen: last.input_seen, createdAt: new Date(last.created_at).toISOString() };
    return NextResponse.json(again, { headers: { 'Cache-Control': 'no-store' } });
  }

  // 3. Network call OUTSIDE any DB transaction (rules fallback)
  const generated = await generateAiSummary(snapshot.events, snapshot.contacts, snapshot.language, snapshot.names);
  // The rules decide who may be contacted, never the AI.
  if (snapshot.stop) Object.assign(generated, { nextAction: snapshot.stop, draftReply: null });

  // 4. Transaction 2: save ai_notes + append audit_log in the same transaction
  const saved = await db.withTransaction(async (tx) => {
    const ins = await tx.query<{ created_at: Date | string }>(
      `INSERT INTO ai_notes (lead_id, summary, next_action, draft_reply, model, input_seen)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING created_at`,
      [leadId, generated.summary, generated.nextAction, generated.draftReply, generated.model, generated.inputSeen]
    );
    await appendAudit(tx, {
      actorId: sess.user_id,
      deviceId: device.id,
      ip,
      action: 'ai.summarise',
      outcome: 'allowed',
      leadIds: [leadId],
      detail: { model: generated.model },
    });
    return ins.rows[0];
  });

  const note: AiNote = {
    summary: generated.summary,
    nextAction: generated.nextAction,
    draftReply: generated.draftReply,
    model: generated.model,
    inputSeen: generated.inputSeen,
    createdAt: new Date(saved.created_at).toISOString(),
  };

  return NextResponse.json(note, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}
