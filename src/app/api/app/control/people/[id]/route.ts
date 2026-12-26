import { badInput } from '@/server/gateway/input.ts';
import { guarded } from '@/server/guard/index.ts';
import type { PersonReport } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** "What did they see?" Answered from the log itself, which can't be quietly edited. Reading this report is logged too. */
export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const days = Math.min(Math.max(Number(new URL(req.url).searchParams.get('days')) || 7, 1), 365);
  return guarded({ roles: ['manager'], action: 'control.people.report' }, async (ctx): Promise<PersonReport | Response> => {
    if (!UUID_RE.test(id)) return badInput('Choose a person.');
    return ctx.asOwner(async (tx) => {
      const who = (await tx.query<{ name: string }>(`SELECT name FROM users WHERE id = $1`, [id])).rows[0];
      if (!who) return badInput('That person was not found.');
      const since = `$1::uuid AND a.at > now() - ($2 || ' days')::interval`, args = [id, String(days)];
      const opened = (await tx.query<{ id: string; name: string; course: string; times: number; last: Date | string; contacted: boolean }>(
        `SELECT l.id, CASE WHEN l.erasure_requested_at IS NULL THEN l.display_name ELSE 'Erased student' END AS name, l.course, count(*)::int AS times, max(a.at) AS last,
           EXISTS (SELECT 1 FROM timeline_events e WHERE e.lead_id = l.id AND e.actor_id = $1 AND e.direction = 'out') AS contacted
         FROM audit_log a CROSS JOIN LATERAL unnest(a.lead_ids) x JOIN leads l ON l.id = x
         WHERE a.outcome = 'allowed' AND a.detail->>'view' = 'true' AND a.actor_id = ${since} GROUP BY l.id ORDER BY contacted, last DESC LIMIT 500`, args)).rows;
      const sum = (await tx.query<{ listed: number; blocked: number; first: Date | string | null; last: Date | string | null }>(
        `SELECT (SELECT count(DISTINCT x)::int FROM audit_log a, unnest(a.lead_ids) x WHERE a.outcome = 'allowed' AND a.action = 'leads.list' AND a.actor_id = ${since}) AS listed,
           count(*) FILTER (WHERE a.outcome = 'blocked')::int AS blocked, min(a.at) AS first, max(a.at) AS last FROM audit_log a WHERE a.actor_id = ${since}`, args)).rows[0];
      const devices = (await tx.query<{ label: string }>(`SELECT DISTINCT d.label FROM audit_log a JOIN devices d ON d.id = a.device_id WHERE a.actor_id = ${since}`, args)).rows.map((d) => d.label);
      ctx.leadIds.push(...opened.map((o) => o.id));
      ctx.detail = { personId: id, days };
      const iso = (t: Date | string | null) => (t ? new Date(t).toISOString() : null);
      return {
        name: who.name, days, listed: sum.listed, blocked: sum.blocked, first: iso(sum.first), last: iso(sum.last), devices,
        opened: opened.map((o) => ({ name: o.name, course: o.course === 'Not said yet' ? '' : o.course, times: o.times, last: iso(o.last)!, contacted: o.contacted })),
      };
    });
  })(req);
}
