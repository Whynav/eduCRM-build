import { isIP } from 'node:net';
import { randomToken, sha256Hex, type DbClient } from '@/server/db.ts';
import { badInput, parseObject } from '@/server/gateway/input.ts';
import { guarded } from '@/server/guard/index.ts';

/** Is the demo open, and how many browsers are in. */
export const GET = guarded({ roles: ['manager'], action: 'control.review.view', quiet: true }, async (ctx) => {
  const { rows } = await ctx.asOwner((tx) => tx.query<{ used: number }>(
    `SELECT (SELECT count(*)::int FROM devices d WHERE d.review_link_id = r.id) AS used FROM review_links r WHERE active AND expires_at > now() ORDER BY created_at DESC LIMIT 1`));
  return { available: process.env.DATA_MODE === 'synthetic', open: Boolean(rows[0]), visitors: rows[0]?.used ?? 0 };
});

/** Every visitor's browser and network stops working in one transaction. Sessions stay, so their next request is refused as a removed device and logged with a name. */
async function lock(tx: DbClient): Promise<number> {
  const out = await tx.query(`UPDATE devices SET status = 'revoked' WHERE review_link_id IS NOT NULL AND status <> 'revoked' RETURNING id`);
  await tx.query(`UPDATE office_sites SET active = false WHERE review_link_id IS NOT NULL AND active`);
  await tx.query(`UPDATE review_links SET active = false WHERE active`);
  return out.rows.length;
}

export const POST = guarded({ roles: ['manager'], action: 'control.review.update' }, async (ctx) => {
  const action = parseObject(ctx.bodyText)?.action;
  if (process.env.DATA_MODE !== 'synthetic') return badInput('The demo can open only with test data.');
  if (action !== 'open' && action !== 'lock') return badInput('Choose open or locked.');
  ctx.detail = { change: action };
  return ctx.asOwner(async (tx) => {
    const out = await lock(tx);
    // Whoever turns the key must not lock themselves out: the network they are on now becomes the office network.
    const covered = await tx.query(`SELECT 1 AS x FROM office_sites WHERE active AND (expires_at IS NULL OR expires_at > now()) AND $1::inet <<= cidr`, [ctx.ip]);
    if (!covered.rows[0]) {
      const here = `${ctx.ip}/${isIP(ctx.ip) === 6 ? 128 : 32}`;
      const moved = await tx.query(`UPDATE office_sites SET cidr = $1::cidr, active = true WHERE label = 'Main Office' RETURNING id`, [here]);
      if (!moved.rows[0]) await tx.query(`INSERT INTO office_sites (label, cidr) VALUES ('Main Office', $1::cidr)`, [here]);
      ctx.detail.officeMoved = true;
    }
    // It closes by itself after a week, in case nobody remembers.
    if (action === 'open') await tx.query(`INSERT INTO review_links (code_hash, created_by, max_uses, expires_at) VALUES ($1, $2, 500, now() + interval '7 days')`, [sha256Hex(randomToken(32)), ctx.userId]);
    return { ok: true, out };
  });
});
