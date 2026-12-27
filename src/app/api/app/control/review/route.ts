import { randomToken, sha256Hex, type DbClient } from '@/server/db.ts';
import { badInput, parseObject } from '@/server/gateway/input.ts';
import { guarded } from '@/server/guard/index.ts';

type Link = { id: string; max_uses: number; expires_at: Date | string; used: number };

/** Is a reviewer link on, and how many browsers used it. The link itself is stored only as a hash, so it can't be shown again. */
export const GET = guarded({ roles: ['manager'], action: 'control.review.view', quiet: true }, async (ctx) => {
  const { rows } = await ctx.asOwner((tx) => tx.query<Link>(
    `SELECT id, max_uses, expires_at, (SELECT count(*)::int FROM devices d WHERE d.review_link_id = r.id) AS used FROM review_links r WHERE active AND expires_at > now() ORDER BY created_at DESC LIMIT 1`));
  const l = rows[0];
  return { available: process.env.DATA_MODE === 'synthetic', link: l ? { used: l.used, most: l.max_uses, until: new Date(l.expires_at).toISOString() } : null };
});

/** Off means off: links, browsers, networks and sessions, all in one transaction. */
async function switchOff(tx: DbClient) {
  await tx.query(`DELETE FROM sessions WHERE device_id IN (SELECT id FROM devices WHERE review_link_id IS NOT NULL)`);
  await tx.query(`UPDATE devices SET status = 'revoked' WHERE review_link_id IS NOT NULL`);
  await tx.query(`UPDATE office_sites SET active = false WHERE review_link_id IS NOT NULL`);
  await tx.query(`UPDATE review_links SET active = false WHERE active`);
}

export const POST = guarded({ roles: ['manager'], action: 'control.review.update' }, async (ctx) => {
  const action = parseObject(ctx.bodyText)?.action;
  if (process.env.DATA_MODE !== 'synthetic') return badInput('Reviewer links work only with test data.');
  if (action !== 'new' && action !== 'off') return badInput('Choose what to do.');
  ctx.detail = { change: action };
  return ctx.asOwner(async (tx) => {
    await switchOff(tx);
    if (action === 'off') return { ok: true, path: null };
    const code = randomToken(18);
    // Until 11:59 pm India time, two days from now.
    await tx.query(`INSERT INTO review_links (code_hash, created_by, expires_at) VALUES ($1, $2, (date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') + interval '3 days' - interval '1 minute') AT TIME ZONE 'Asia/Kolkata')`, [sha256Hex(code), ctx.userId]);
    return { ok: true, path: `/review/${code}` };
  });
});
