import { guarded } from '@/server/guard/index.ts';
import { LEAD_ORDER, LEAD_SELECT, RECENT_ORDER, STAGES, toLeadRow, type LeadSql } from '@/server/leads.ts';
import type { LeadPage, Stage } from '@contracts/edu-crm.ts';

const PAGE = 20;

/** GET ?q=&stage=&due=reply|overdue|today|recent&cursor=. Names only: no contact is searchable or returned, and there is no total. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const q = (p.get('q') ?? '').trim().slice(0, 60);
  const stage = STAGES.includes(p.get('stage') as Stage) ? p.get('stage') : null;
  const due = ['reply', 'overdue', 'today'].includes(p.get('due') ?? '') ? p.get('due') : null;
  const skip = Math.min(Math.max(Number(Buffer.from(p.get('cursor') ?? '', 'base64url').toString()) || 0, 0), 2000);
  return guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.list' }, async (ctx): Promise<LeadPage> => {
    // Digits or @ mean someone is trying to look a student up by contact. Answer as if nobody matched.
    if (/\d|@/.test(q)) return { rows: [], nextCursor: null };
    const { rows } = await ctx.tx.query<LeadSql>(
      `${LEAD_SELECT} WHERE ($1 = '' OR display_name ILIKE '%' || $1 || '%') AND ($2::text IS NULL OR stage = $2) AND ($3::text IS NULL OR needs = $3)
       ${p.get('due') === 'recent' ? RECENT_ORDER : LEAD_ORDER} LIMIT ${PAGE + 1} OFFSET $4`,
      [q.replace(/[\\%_]/g, '\\$&'), stage, due, Math.floor(skip)]
    );
    const page = rows.slice(0, PAGE);
    ctx.leadIds.push(...page.map((r) => r.id));
    return { rows: page.map(toLeadRow), nextCursor: rows.length > PAGE ? Buffer.from(String(skip + PAGE)).toString('base64url') : null };
  })(req);
}
