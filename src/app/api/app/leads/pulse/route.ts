import { guarded } from '@/server/guard/index.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Two markers that change when the queue or the open student changes. The desk polls this, then loads through the logged routes. */
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  return guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.pulse', quiet: true }, async (ctx) => {
    const queue = (await ctx.tx.query<{ m: string }>(
      `SELECT md5(coalesce(max(e.occurred_at)::text, '') || count(DISTINCT l.id)::text) AS m FROM leads l LEFT JOIN timeline_events e ON e.lead_id = l.id AND e.occurred_at > now() - interval '1 day'`
    )).rows[0].m;
    const lead = UUID_RE.test(id) ? (await ctx.tx.query<{ m: string }>(
      `SELECT md5(count(*)::text || coalesce(max(occurred_at)::text, '') || coalesce(sum((meta->>'durationSec')::int), 0)::text) AS m FROM timeline_events WHERE lead_id = $1`, [id]
    )).rows[0].m : null;
    return { queue, lead };
  })(req);
}
