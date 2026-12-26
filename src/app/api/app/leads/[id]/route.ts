import { NextResponse } from 'next/server';
import { DenyError, guarded } from '@/server/guard/index.ts';
import { sealContact } from '@/server/vault/index.ts';
import { systemEvent } from '@/server/gateway/inbound.ts';
import { badInput, parseObject, str } from '@/server/gateway/input.ts';
import { LEAD_SELECT, STAGES, toLeadRow, type LeadSql } from '@/server/leads.ts';
import { redact, type FoundContact } from '@contracts/redact.ts';
import type { AiNote, Channel, Direction, LeadDetail, Route, SealedContact, Stage, TimelineEvent } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Invalid lead ID.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return guarded(
    { roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.read', view: true },
    async (ctx) => {
      const leadRes = await ctx.tx.query<LeadSql>(`${LEAD_SELECT} WHERE id = $1`, [id]);

      const row = leadRes.rows[0];
      if (!row) {
        throw new DenyError('not_in_scope', [id.toLowerCase()]);
      }

      const viewsLeftThisHour = ctx.countView(row.id);

      const contactsRes = await ctx.tx.query<{
        id: string;
        kind: 'phone' | 'email';
        relation: string;
        masked: string;
      }>(
        `SELECT id, kind, relation, masked
         FROM contacts
         WHERE lead_id = $1
         ORDER BY created_at ASC`,
        [row.id]
      );

      const eventsRes = await ctx.tx.query<{
        id: string;
        channel: Channel;
        direction: Direction;
        safe_text: string;
        route: Route;
        cost_inr: string | number;
        actor_name: string | null;
        occurred_at: Date | string;
        meta: TimelineEvent['meta'] | null;
      }>(
        `SELECT e.id, e.channel, e.direction, e.safe_text, e.route, e.cost_inr,
                u.name AS actor_name, e.occurred_at, e.meta
         FROM timeline_events e
         LEFT JOIN users u ON u.id = e.actor_id
         WHERE e.lead_id = $1
         ORDER BY e.occurred_at DESC LIMIT 200`,
        [row.id]
      );

      const aiRes = await ctx.tx.query<{
        summary: string;
        next_action: string;
        draft_reply: string | null;
        model: string;
        input_seen: string;
        created_at: Date | string;
      }>(
        `SELECT summary, next_action, draft_reply, model, input_seen, created_at
         FROM ai_notes
         WHERE lead_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [row.id]
      );

      const lead = toLeadRow(row);

      const contacts: SealedContact[] = contactsRes.rows.map((c) => ({
        id: c.id,
        kind: c.kind,
        relation: c.relation,
        masked: c.masked,
      }));

      const timeline: TimelineEvent[] = eventsRes.rows.reverse().map((e) => ({
        id: e.id,
        channel: e.channel,
        direction: e.direction,
        safeText: e.safe_text,
        route: e.route,
        costInr: Number(e.cost_inr),
        actorName: e.actor_name,
        occurredAt: new Date(e.occurred_at).toISOString(),
        // Only the contract's fields: internal ids and join links stay on the server.
        meta: {
          ...(e.meta?.durationSec !== undefined ? { durationSec: e.meta.durationSec } : {}),
          ...(e.meta?.subject ? { subject: e.meta.subject } : {}),
          ...(e.meta?.simulated ? { simulated: true } : {}),
          ...(e.meta?.note ? { note: true } : {}),
          ...(e.meta?.unverified ? { unverified: true } : {}),
        },
      }));

      const aiRow = aiRes.rows[0];
      const ai: AiNote | null = aiRow
        ? {
            summary: aiRow.summary,
            nextAction: aiRow.next_action,
            draftReply: aiRow.draft_reply,
            model: aiRow.model,
            inputSeen: aiRow.input_seen,
            createdAt: new Date(aiRow.created_at).toISOString(),
          }
        : null;

      const detail: LeadDetail = {
        lead,
        contacts,
        timeline,
        ai,
        viewsLeftThisHour,
      };
      return detail;
    }
  )(req);
}

const NAMES: Record<Stage, string> = {
  new: 'New', contacted: 'Contacted', counselled: 'Counselled', visit: 'Visit', applied: 'Applied', enrolled: 'Enrolled', dropped: 'Dropped',
};

/** One save for stage, follow-up and note, so the after-call panel is a single click. */
export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.update' }, async (ctx) => {
    const b = parseObject(ctx.bodyText) ?? {};
    const lead = UUID_RE.test(id) ? (await ctx.tx.query<{ id: string; stage: Stage }>(`SELECT id, stage FROM leads WHERE id = $1`, [id])).rows[0] : undefined;
    if (!lead) throw new DenyError('not_in_scope', UUID_RE.test(id) ? [id] : []);
    ctx.leadIds.push(lead.id);

    const note = str(b.note, 4000);
    const when = b.nextActionAt === null ? null : str(b.nextActionAt, 40);
    if (b.stage !== undefined && !STAGES.includes(b.stage as Stage)) return badInput('Unknown stage.');
    if (when && !(Date.parse(when) > Date.now() - 60_000)) return badInput('Choose a time in the future.');

    if (note) {
      const text = note.replace(/\{\{\s*contact:/gi, '(');
      const found: FoundContact[] = [];
      redact(text, (c) => { found.push(c); return ''; });
      await ctx.asOwner(async (tx) => {
        const ids = new Map<string, string>();
        for (const c of found) ids.set(c.value, await sealContact(tx, lead.id, { ...c, relation: 'mentioned' }));
        await systemEvent(tx, lead.id, redact(text, (c) => `{{contact:${ids.get(c.value)}}}`), { note: true }, ctx.userId);
      });
    }
    if (b.stage !== undefined && b.stage !== lead.stage) {
      const stage = b.stage as Stage;
      await ctx.tx.query(`UPDATE leads SET stage = $2 WHERE id = $1`, [lead.id, stage]);
      await ctx.asOwner((tx) => systemEvent(tx, lead.id, `Moved from ${NAMES[lead.stage]} to ${NAMES[stage]}.`, {}, ctx.userId));
    }
    if (b.nextActionAt !== undefined) await ctx.tx.query(`UPDATE leads SET next_action_at = $2::timestamptz WHERE id = $1`, [lead.id, when || null]);
    return { ok: true, previousStage: lead.stage };
  })(req);
}
