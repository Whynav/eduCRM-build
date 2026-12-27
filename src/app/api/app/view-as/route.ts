import { guarded } from '@/server/guard/index.ts';
import { badInput, parseObject } from '@/server/gateway/input.ts';

/** A visitor picks whose limits to work under. The gate reads the choice on every request; office staff can't use this. */
export const POST = guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'demo.view_as' }, async (ctx) => {
  const role = parseObject(ctx.bodyText)?.role;
  if (!ctx.review) return badInput('Only visitors to the open demo can switch roles.');
  if (role !== 'manager' && role !== 'team_lead' && role !== 'counsellor') return badInput('Choose a role.');
  return ctx.asOwner(async (tx) => {
    // The busiest counsellor or team, so there is something to see.
    const who = role === 'manager' ? null : (await tx.query<{ id: string }>(
      `SELECT u.id FROM users u WHERE u.role = $1 AND u.active ORDER BY (SELECT count(*) FROM leads l WHERE l.erasure_requested_at IS NULL
         AND CASE WHEN u.role = 'counsellor' THEN l.owner_id = u.id ELSE l.team_id = u.team_id END) DESC, u.name LIMIT 1`, [role])).rows[0]?.id;
    if (who === undefined) return badInput('Nobody has that role right now.');
    await tx.query(`UPDATE devices SET view_as = $2 WHERE id = $1 AND review_link_id IS NOT NULL`, [ctx.deviceId, who]);
    return { ok: true };
  });
});
