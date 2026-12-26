import { guarded } from '@/server/guard/index.ts';
import type { Stage } from '@contracts/edu-crm.ts';

const STAGE_ORDER: Stage[] = ['new', 'contacted', 'counselled', 'visit', 'applied', 'enrolled', 'dropped'];

export const GET = guarded(
  { roles: ['manager'], action: 'control.reports.view' },
  async (ctx) => {
    const data = await ctx.asOwner(async (ownerTx) => {
      const funnelRes = await ownerTx.query<{ stage: Stage; count: number }>(
        `SELECT stage, count(*)::int AS count
         FROM leads
         WHERE erasure_requested_at IS NULL
         GROUP BY stage`
      );
      const countByStage = new Map(funnelRes.rows.map((r) => [r.stage, r.count]));
      const funnel = STAGE_ORDER.map((stage) => ({
        stage,
        count: countByStage.get(stage) ?? 0,
      }));

      const teamRes = await ownerTx.query<{
        id: string;
        name: string;
        team_name: string | null;
        open_leads: number;
        enrolled: number;
        overdue: number;
      }>(
        `SELECT u.id, u.name, t.name AS team_name,
                count(l.id) FILTER (WHERE l.stage NOT IN ('enrolled', 'dropped'))::int AS open_leads,
                count(l.id) FILTER (WHERE l.stage = 'enrolled')::int AS enrolled,
                count(l.id) FILTER (
                  WHERE l.stage NOT IN ('enrolled', 'dropped')
                    AND (
                      (l.first_response_at IS NULL AND l.first_response_due < now())
                      OR (l.next_action_at IS NOT NULL AND l.next_action_at < now())
                    )
                )::int AS overdue
         FROM users u
         LEFT JOIN teams t ON t.id = u.team_id
         LEFT JOIN leads l ON l.owner_id = u.id AND l.erasure_requested_at IS NULL
         WHERE u.role = 'counsellor' AND u.active = true
         GROUP BY u.id, u.name, t.name
         ORDER BY open_leads DESC, u.name ASC`
      );

      return { funnel, counsellors: teamRes.rows };
    });

    return data;
  }
);
