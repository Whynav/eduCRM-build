import { DenyError, guarded } from '@/server/guard/index.ts';
import { RATE } from '@/server/gateway/routes.ts';
import { CONSENT_TEMPLATE, createConsentToken } from '@/server/consent/index.ts';
import type { Route } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request, context: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await context.params;
  return guarded(
    { roles: ['counsellor', 'team_lead', 'manager'], action: 'consent.request' },
    async (ctx) => {
      if (!UUID_RE.test(leadId)) throw new DenyError('not_in_scope');

      const leadRes = await ctx.tx.query<{ id: string; age_band: string; consent: string }>(
        `SELECT id, age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
        [leadId]
      );
      const lead = leadRes.rows[0];
      if (!lead) throw new DenyError('not_in_scope', [leadId]);
      ctx.leadIds.push(lead.id);

      // Once a day per student limit
      const recent = await ctx.tx.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM timeline_events
         WHERE lead_id = $1 AND coalesce((meta->>'consentRequest')::boolean, false) = true
           AND occurred_at > now() - interval '24 hours'`,
        [lead.id]
      );
      if (recent.rows[0].n > 0) {
        return { ok: false, error: 'rate_limited', message: 'A consent link was already sent in the last 24 hours.' };
      }

      // Pick the last channel the student used
      const lastEv = await ctx.tx.query<{ channel: string }>(
        `SELECT channel FROM timeline_events
         WHERE lead_id = $1 AND direction = 'in'
         ORDER BY occurred_at DESC LIMIT 1`,
        [lead.id]
      );
      const ch = lastEv.rows[0]?.channel;
      const route: Route =
        ch === 'email' ? 'email' : ch === 'sms' ? 'sms' : ch === 'webchat' ? 'webchat' : 'whatsapp';
      const channel = route === 'email' ? 'email' : route === 'sms' ? 'sms' : route === 'webchat' ? 'webchat' : 'whatsapp';
      const costInr = RATE[route];

      const role = lead.age_band === 'minor' ? 'parent' : 'student';
      const token = createConsentToken(lead.id, role);
      const consentUrl = `/consent/${token}`;
      const safeText = CONSENT_TEMPLATE.replace('{{link}}', consentUrl);

      await ctx.asOwner(async (ownerTx) => {
        await ownerTx.query(
          `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, actor_id, route, cost_inr)
           VALUES ($1, $2, 'out', $3, $4::jsonb, $5, $6, $7)`,
          [
            lead.id,
            channel,
            safeText,
            JSON.stringify({ consentRequest: true, simulated: route !== 'webchat' }),
            ctx.userId,
            route,
            costInr,
          ]
        );
      });

      ctx.detail = { route, role, costInr };
      return { ok: true, consentUrl, route, costInr, simulated: route !== 'webchat' };
    }
  )(req);
}
