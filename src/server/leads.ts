import type { AgeBand, Channel, Consent, LeadRow, Stage } from '@contracts/edu-crm.ts';

export const STAGES: Stage[] = ['new', 'contacted', 'counselled', 'visit', 'applied', 'enrolled', 'dropped'];
type Time = Date | string | null;
export type LeadSql = {
  id: string; display_name: string; course: string; city: string | null; language: string; source: string; came_from: string | null; stage: Stage; owner_name: string | null;
  age_band: AgeBand; consent: Consent; first_response_due: Time; next_action_at: Time; needs: LeadRow['needs']; needs_at: Time; last_channel: Channel | null;
};
const iso = (t: Time) => (t ? new Date(t).toISOString() : null);

/** Every lead with its place in the queue. Students waiting for an answer come first, newest message on top, because a fast first reply matters most. */
export const LEAD_SELECT = `
  SELECT * FROM (
    SELECT l.id, l.display_name, l.course, l.city, l.language, l.source, cf.name AS came_from, l.stage, u.name AS owner_name, l.age_band, l.consent,
      l.first_response_due, l.next_action_at, l.created_at, last.channel AS last_channel,
      CASE WHEN l.stage IN ('enrolled','dropped') THEN 'closed'
        WHEN last.direction = 'in' OR (l.stage = 'new' AND l.source <> 'import') THEN 'reply'
        WHEN l.next_action_at IS NULL THEN 'none'
        WHEN l.next_action_at < now() THEN 'overdue'
        WHEN (l.next_action_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date THEN 'today'
        ELSE 'later' END AS needs,
      CASE WHEN last.direction = 'in' OR (l.stage = 'new' AND l.source <> 'import') THEN coalesce(last.occurred_at, l.created_at) ELSE coalesce(l.next_action_at, last.occurred_at) END AS needs_at,
      last.occurred_at AS last_at
    FROM leads l
    LEFT JOIN users u ON u.id = l.owner_id
    LEFT JOIN lead_sources cf ON cf.id = l.came_from
    LEFT JOIN LATERAL (SELECT channel, direction, occurred_at FROM timeline_events e
      WHERE e.lead_id = l.id AND e.direction <> 'internal' ORDER BY occurred_at DESC LIMIT 1) last ON true
    WHERE l.erasure_requested_at IS NULL
  ) q`;
export const LEAD_ORDER = `ORDER BY array_position(ARRAY['reply','overdue','today','later','none','closed'], needs),
  CASE WHEN needs = 'reply' THEN needs_at END DESC NULLS LAST, needs_at NULLS LAST, id`;

/** Whoever was written to or heard from last, on top: where a conversation goes after it is answered. */
export const RECENT_ORDER = `ORDER BY last_at DESC NULLS LAST, id`;

export const toLeadRow = (r: LeadSql): LeadRow => ({
  id: r.id, displayName: r.display_name, course: r.course, city: r.city, language: r.language, source: r.source, cameFrom: r.came_from, stage: r.stage, ownerName: r.owner_name,
  ageBand: r.age_band, consent: r.consent, firstResponseDue: iso(r.first_response_due), nextActionAt: iso(r.next_action_at),
  needs: r.needs, needsAt: iso(r.needs_at), lastChannel: r.last_channel,
});
