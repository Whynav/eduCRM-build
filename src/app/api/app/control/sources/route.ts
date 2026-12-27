import { guarded } from '@/server/guard/index.ts';
import { badInput, parseObject, str } from '@/server/gateway/input.ts';
import { redact } from '@contracts/redact.ts';

/** Every ad, poster or fair with its own link, and how far its students got. Counts only, no names. */
export const GET = guarded({ roles: ['manager'], action: 'control.sources.list' }, async (ctx) => {
  const { rows } = await ctx.asOwner((tx) => tx.query<{ code: string | null; name: string | null; inquiries: number; counselled: number; enrolled: number }>(
    `SELECT s.code, s.name, count(l.id)::int AS inquiries,
            count(l.id) FILTER (WHERE l.stage IN ('counselled', 'visit', 'applied', 'enrolled'))::int AS counselled,
            count(l.id) FILTER (WHERE l.stage = 'enrolled')::int AS enrolled
     FROM lead_sources s FULL JOIN (SELECT * FROM leads WHERE erasure_requested_at IS NULL) l ON l.came_from = s.id
     GROUP BY s.id, s.code, s.name ORDER BY s.id IS NULL, inquiries DESC, s.name`));
  return { sources: rows };
});

export const POST = guarded({ roles: ['manager'], action: 'control.sources.add' }, async (ctx) => {
  const name = str(parseObject(ctx.bodyText)?.name, 40).replace(/\s+/g, ' ');
  if (name.length < 2) return badInput('Give it a name, such as School fair, Indore.');
  if (redact(name, () => '') !== name) return badInput('Leave phone numbers and emails out of the name.');
  const code = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || `link-${Date.now().toString(36)}`;
  const made = await ctx.asOwner((tx) => tx.query(`INSERT INTO lead_sources (code, name) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING id`, [code, name]));
  return made.rows[0] ? { ok: true, code } : badInput('There is already a link with that name.');
});
