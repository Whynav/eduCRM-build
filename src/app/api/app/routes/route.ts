import { DenyError, guarded } from '@/server/guard/index.ts';
import { listRouteOptions } from '@/server/gateway/routes.ts';
import type { AgeBand, Consent } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const leadId = new URL(req.url).searchParams.get('leadId') ?? '';

  return guarded(
    { roles: ['counsellor', 'team_lead', 'manager'], action: 'routes.list' },
    async (ctx) => {
      if (!UUID_RE.test(leadId)) {
        throw new DenyError('not_in_scope');
      }

      const leadRes = await ctx.tx.query<{ id: string; age_band: AgeBand; consent: Consent }>(
        `SELECT id, age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
        [leadId]
      );
      const lead = leadRes.rows[0];
      if (!lead) {
        throw new DenyError('not_in_scope', [leadId]);
      }
      ctx.leadIds.push(lead.id);

      const contactsRes = await ctx.tx.query<{ kind: 'phone' | 'email' }>(
        `SELECT kind FROM contacts WHERE lead_id = $1`,
        [lead.id]
      );
      const hasPhone = contactsRes.rows.some((c) => c.kind === 'phone');
      const hasEmail = contactsRes.rows.some((c) => c.kind === 'email');

      return listRouteOptions({
        hasPhone,
        hasEmail,
        ageBand: lead.age_band,
        consent: lead.consent,
      });
    }
  )(req);
}
