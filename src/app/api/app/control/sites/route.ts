import { isIP } from 'node:net';
import { badInput } from '@/server/gateway/input.ts';
import { DenyError, guarded } from '@/server/guard/index.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.sites.list' },
  async (ctx) => {
    const res = await ctx.asOwner((ownerTx) =>
      ownerTx.query<{
        id: string;
        label: string;
        cidr: string;
        expires_at: Date | string | null;
        active: boolean;
        is_current: boolean;
      }>(
        `SELECT id, label, cidr::text AS cidr, expires_at, active,
                ($1::inet <<= cidr) AS is_current
         FROM office_sites
         ORDER BY active DESC, label ASC`,
        [ctx.ip]
      )
    );

    return {
      currentIp: ctx.ip,
      sites: res.rows.map((r) => ({
        id: r.id,
        label: r.label,
        cidr: ctx.review ? 'Address hidden from reviewers' : r.cidr,
        expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
        active: r.active,
        isCurrent: r.is_current,
      })),
    };
  }
);

export const POST = guarded(
  { roles: ['manager'], action: 'control.sites.update' },
  async (ctx) => {
    let body: { action?: 'add' | 'toggle'; id?: string; label?: string; cidr?: string; active?: boolean };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('not_in_scope');
    }

    if (body.action === 'add') {
      const label = body.label?.trim() ?? '';
      const cidr = body.cidr?.trim() ?? '';
      const [address, bits] = cidr.split('/');
      const v = isIP(address), prefix = bits === undefined ? (v === 6 ? 128 : 32) : Number(bits);
      // A wide range would let in half the internet, so only office-sized networks are accepted.
      if (!label || !v || !Number.isInteger(prefix) || prefix > (v === 6 ? 128 : 32) || prefix < (v === 6 ? 48 : 24)) {
        return badInput('Enter a name and an office address such as 203.0.113.7 or 203.0.113.0/24.');
      }
      const res = await ctx.asOwner((ownerTx) =>
        ownerTx.query<{ id: string }>(
          `INSERT INTO office_sites (label, cidr, active) VALUES ($1, $2::cidr, true) RETURNING id`,
          [label.slice(0, 60), `${address}/${prefix}`]
        )
      );
      ctx.detail = { action: 'add', siteId: res.rows[0].id };
      return { ok: true, id: res.rows[0].id };
    }

    if (body.action === 'toggle' && body.id && typeof body.active === 'boolean') {
      const locked = await ctx.asOwner(async (ownerTx) => {
        const others = await ownerTx.query(
          `SELECT 1 AS x FROM office_sites WHERE id <> $1 AND active AND expires_at IS NULL AND $2::inet <<= cidr`, [body.id, ctx.ip]);
        if (!body.active && !others.rows[0]) {
          const mine = await ownerTx.query(`SELECT 1 AS x FROM office_sites WHERE id = $1 AND $2::inet <<= cidr`, [body.id, ctx.ip]);
          if (mine.rows[0]) return true;
        }
        await ownerTx.query(`UPDATE office_sites SET active = $2 WHERE id = $1`, [body.id, body.active]);
        return false;
      });
      if (locked) return badInput('You are on this network now. Turning it off would lock everyone out.');
      ctx.detail = { action: 'toggle', siteId: body.id, active: body.active };
      return { ok: true, id: body.id, active: body.active };
    }

    throw new DenyError('not_in_scope');
  }
);
