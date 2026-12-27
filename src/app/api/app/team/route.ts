import { guarded } from '@/server/guard/index.ts';
import type { Alert, Stage } from '@contracts/edu-crm.ts';

export const GET = guarded(
  { roles: ['team_lead', 'manager'], action: 'team.view' },
  async (ctx) => {
    const teamFilter = ctx.role === 'team_lead' ? ctx.teamId : null;

    const counsellorsRes = await ctx.tx.query<{
      id: string;
      name: string;
      team_id: string | null;
      open_leads: number;
      overdue: number;
    }>(
      `SELECT u.id, u.name, u.team_id,
              count(l.id) FILTER (WHERE l.stage NOT IN ('enrolled', 'dropped'))::int AS open_leads,
              count(l.id) FILTER (
                WHERE l.stage NOT IN ('enrolled', 'dropped')
                  AND (
                    (l.first_response_at IS NULL AND l.first_response_due < now())
                    OR (l.next_action_at IS NOT NULL AND l.next_action_at < now())
                  )
              )::int AS overdue
       FROM users u
       LEFT JOIN leads l ON l.owner_id = u.id AND l.erasure_requested_at IS NULL
       WHERE u.role = 'counsellor' AND u.active = true
         AND ($1::uuid IS NULL OR u.team_id = $1::uuid)
       GROUP BY u.id, u.name, u.team_id
       ORDER BY overdue DESC, open_leads DESC, u.name ASC`,
      [teamFilter]
    );

    const overdueRes = await ctx.tx.query<{
      id: string;
      display_name: string;
      course: string;
      language: string;
      stage: Stage;
      owner_id: string | null;
      owner_name: string | null;
      due_at: Date | string | null;
    }>(
      `SELECT l.id, l.display_name, l.course, l.language, l.stage, l.owner_id, u.name AS owner_name,
              CASE
                WHEN l.first_response_at IS NULL AND l.first_response_due < now() THEN l.first_response_due
                ELSE l.next_action_at
              END AS due_at
       FROM leads l
       LEFT JOIN users u ON u.id = l.owner_id
       WHERE l.erasure_requested_at IS NULL
         AND l.stage NOT IN ('enrolled', 'dropped')
         AND (
           (l.first_response_at IS NULL AND l.first_response_due < now())
           OR (l.next_action_at IS NOT NULL AND l.next_action_at < now())
         )
       ORDER BY due_at ASC NULLS LAST
       LIMIT 30`
    );

    const alertsRes = await ctx.tx.query<{
      id: string;
      kind: string;
      severity: 'info' | 'warn' | 'critical';
      user_name: string | null;
      message: string;
      hits: number;
      audit_seq: string | null;
      created_at: Date | string;
    }>(
      `SELECT a.id, a.kind, a.severity, u.name AS user_name, a.message, a.hits,
              a.audit_seq::text AS audit_seq, a.created_at
       FROM alerts a
       LEFT JOIN users u ON u.id = a.user_id
       WHERE a.resolved_at IS NULL
       ORDER BY a.created_at DESC
       LIMIT 20`
    );

    // The pipeline: a true count per stage, and the few names that fit. Row security already limits a team lead to their team.
    const pipelineRes = await ctx.tx.query<{ id: string; display_name: string; course: string; stage: Stage; late: boolean; total: number }>(
      `SELECT id, display_name, course, stage, late, total FROM (
         SELECT id, display_name, course, stage, late, count(*) OVER (PARTITION BY stage)::int AS total,
                row_number() OVER (PARTITION BY stage ORDER BY late DESC, created_at DESC) AS n
         FROM (SELECT id, display_name, course, stage, created_at,
                 stage NOT IN ('enrolled', 'dropped') AND ((first_response_at IS NULL AND first_response_due < now()) OR coalesce(next_action_at < now(), false)) AS late
               FROM leads WHERE erasure_requested_at IS NULL) x
       ) y WHERE n <= 5 ORDER BY stage, n`
    );

    // Everyone whose name was shown goes in the log, once each.
    ctx.leadIds.push(...new Set([...overdueRes.rows, ...pipelineRes.rows].map((r) => r.id)));

    const alerts: Alert[] = alertsRes.rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      severity: r.severity,
      userName: r.user_name,
      message: r.message,
      hits: Number(r.hits ?? 1),
      auditSeq: r.audit_seq ? Number(r.audit_seq) : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return {
      counsellors: counsellorsRes.rows.map((c) => ({
        id: c.id,
        name: c.name,
        teamId: c.team_id,
        openLeads: c.open_leads,
        overdue: c.overdue,
      })),
      overdue: overdueRes.rows.map((o) => ({
        id: o.id,
        displayName: o.display_name,
        course: o.course,
        language: o.language,
        stage: o.stage,
        ownerId: o.owner_id,
        ownerName: o.owner_name,
        dueAt: o.due_at ? new Date(o.due_at).toISOString() : null,
      })),
      alerts,
      pipeline: pipelineRes.rows.map((r) => ({ id: r.id, name: r.display_name, course: r.course === 'Not said yet' ? '' : r.course, stage: r.stage, late: r.late, total: r.total })),
    };
  }
);
