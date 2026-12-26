import { NextResponse } from 'next/server';
import { DenyError, guarded } from '@/server/guard/index.ts';
import type {
  AgeBand,
  AiNote,
  Channel,
  Consent,
  Direction,
  LeadDetail,
  LeadRow,
  Route,
  SealedContact,
  Stage,
  TimelineEvent,
} from '@contracts/edu-crm.ts';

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
      const leadRes = await ctx.tx.query<{
        id: string;
        display_name: string;
        course: string;
        city: string | null;
        language: string;
        source: string;
        stage: Stage;
        owner_name: string | null;
        age_band: AgeBand;
        consent: Consent;
        first_response_due: Date | string | null;
        next_action_at: Date | string | null;
      }>(
        `SELECT l.id, l.display_name, l.course, l.city, l.language, l.source, l.stage,
                u.name AS owner_name, l.age_band, l.consent, l.first_response_due, l.next_action_at
         FROM leads l
         LEFT JOIN users u ON u.id = l.owner_id
         WHERE l.id = $1 AND l.erasure_requested_at IS NULL
         LIMIT 1`,
        [id]
      );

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
         ORDER BY e.occurred_at DESC`,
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

      const lead: LeadRow = {
        id: row.id,
        displayName: row.display_name,
        course: row.course,
        city: row.city,
        language: row.language,
        source: row.source,
        stage: row.stage,
        ownerName: row.owner_name,
        ageBand: row.age_band,
        consent: row.consent,
        firstResponseDue: row.first_response_due ? new Date(row.first_response_due).toISOString() : null,
        nextActionAt: row.next_action_at ? new Date(row.next_action_at).toISOString() : null,
      };

      const contacts: SealedContact[] = contactsRes.rows.map((c) => ({
        id: c.id,
        kind: c.kind,
        relation: c.relation,
        masked: c.masked,
      }));

      const timeline: TimelineEvent[] = eventsRes.rows.map((e) => ({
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
