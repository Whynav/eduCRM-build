import type { DbClient } from '../db.ts';

export interface AssignmentResult {
  ownerId: string;
  ownerName: string;
  teamId: string | null;
  reason: string;
}

/**
 * Assigns a lead by course match, then language match, then fewest open leads.
 * Never uses behavioural scoring. Runs on the caller's transaction (owner connection).
 */
export async function assignLead(tx: DbClient, leadId: string): Promise<AssignmentResult | null> {
  const leadRes = await tx.query<{
    id: string;
    course: string;
    language: string;
  }>(
    `SELECT id, course, language FROM leads WHERE id = $1 LIMIT 1`,
    [leadId]
  );
  const lead = leadRes.rows[0];
  if (!lead) return null;

  const candidates = await tx.query<{
    id: string;
    name: string;
    team_id: string | null;
    courses: string[];
    languages: string[];
    max_open_leads: number;
    open_count: number;
  }>(
    `SELECT u.id, u.name, u.team_id, u.courses, u.languages, u.max_open_leads,
            (
              SELECT count(*)::int FROM leads l
              WHERE l.owner_id = u.id
                AND l.stage NOT IN ('enrolled', 'dropped')
                AND l.erasure_requested_at IS NULL
            ) AS open_count
     FROM users u
     WHERE u.role = 'counsellor' AND u.active = true
     ORDER BY u.id ASC`
  );

  if (candidates.rows.length === 0) return null;

  const ranked = candidates.rows
    .map((c) => {
      const courseMatch = c.courses.some((x) => x.toLowerCase() === lead.course.toLowerCase());
      const langMatch = c.languages.some((x) => x.toLowerCase() === lead.language.toLowerCase());
      const underCap = c.open_count < c.max_open_leads;
      return { ...c, courseMatch, langMatch, underCap };
    })
    .sort((a, b) => {
      if (a.underCap !== b.underCap) return a.underCap ? -1 : 1;
      if (a.courseMatch !== b.courseMatch) return a.courseMatch ? -1 : 1;
      if (a.langMatch !== b.langMatch) return a.langMatch ? -1 : 1;
      return a.open_count - b.open_count;
    });

  const best = ranked[0];
  const parts: string[] = [];
  if (best.langMatch) parts.push(lead.language);
  if (best.courseMatch) parts.push(lead.course);
  const prefix = parts.length > 0 ? `${parts.join(' + ')}, ` : '';
  const reason = `${prefix}${best.open_count} open`;

  await tx.query(
    `UPDATE leads SET owner_id = $2, team_id = $3 WHERE id = $1`,
    [lead.id, best.id, best.team_id]
  );

  await tx.query(
    `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, route, cost_inr)
     VALUES ($1, 'system', 'internal', $2, $3::jsonb, 'internal', 0)`,
    [
      lead.id,
      `Assigned to ${best.name} (${reason}).`,
      JSON.stringify({ assignmentReason: reason }),
    ]
  );

  return {
    ownerId: best.id,
    ownerName: best.name,
    teamId: best.team_id,
    reason,
  };
}
