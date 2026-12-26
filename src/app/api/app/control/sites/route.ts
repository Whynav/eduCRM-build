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
        cidr: r.cidr,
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
      if (!label || !cidr) throw new DenyError('not_in_scope');
      const res = await ctx.asOwner((ownerTx) =>
        ownerTx.query<{ id: string }>(
          `INSERT INTO office_sites (label, cidr, active) VALUES ($1, $2::cidr, true) RETURNING id`,
          [label, cidr]
        )
      );
      ctx.detail = { action: 'add', siteId: res.rows[0].id };
      return { ok: true, id: res.rows[0].id };
    }

    if (body.action === 'toggle' && body.id && typeof body.active === 'boolean') {
      await ctx.asOwner((ownerTx) =>
        ownerTx.query(`UPDATE office_sites SET active = $2 WHERE id = $1`, [body.id, body.active])
      );
      ctx.detail = { action: 'toggle', siteId: body.id, active: body.active };
      return { ok: true, id: body.id, active: body.active };
    }

    throw new DenyError('not_in_scope');
  }
);
