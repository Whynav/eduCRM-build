import { guarded } from '@/server/guard/index.ts';
import type { AgeBand, Consent, LeadPage, LeadRow, Stage } from '@contracts/edu-crm.ts';

const PAGE_SIZE = 20;

export const GET = guarded(
  { roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.list' },
  async (ctx) => {
    const res = await ctx.tx.query<{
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
       WHERE l.erasure_requested_at IS NULL
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT $1`,
      [PAGE_SIZE + 1]
    );

    const hasMore = res.rows.length > PAGE_SIZE;
    const slice = res.rows.slice(0, PAGE_SIZE);
    ctx.leadIds.push(...slice.map((r) => r.id));
    const rows: LeadRow[] = slice.map((r) => ({
      id: r.id,
      displayName: r.display_name,
      course: r.course,
      city: r.city,
      language: r.language,
      source: r.source,
      stage: r.stage,
      ownerName: r.owner_name,
      ageBand: r.age_band,
      consent: r.consent,
      firstResponseDue: r.first_response_due ? new Date(r.first_response_due).toISOString() : null,
      nextActionAt: r.next_action_at ? new Date(r.next_action_at).toISOString() : null,
    }));

    const page: LeadPage = {
      rows,
      nextCursor: hasMore ? slice[slice.length - 1].id : null,
    };
    return page;
  }
);
