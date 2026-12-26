import { badInput } from '@/server/gateway/input.ts';
import { DenyError, guarded } from '@/server/guard/index.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.devices.list' },
  async (ctx) => {
    const res = await ctx.asOwner((ownerTx) =>
      ownerTx.query<{
        id: string;
        label: string;
        status: 'pending' | 'active' | 'revoked';
        approved_by_name: string | null;
        expires_at: Date | string | null;
        created_at: Date | string;
      }>(
        `SELECT d.id, d.label, d.status, u.name AS approved_by_name, d.expires_at, d.created_at
         FROM devices d
         LEFT JOIN users u ON u.id = d.approved_by
         ORDER BY CASE d.status WHEN 'pending' THEN 0 WHEN 'active' THEN 1 ELSE 2 END, d.created_at DESC`
      )
    );

    return {
      devices: res.rows.map((r) => ({
        id: r.id,
        label: r.label,
        status: r.status,
        approvedByName: r.approved_by_name,
        isCurrent: r.id === ctx.deviceId,
        expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  }
);

export const POST = guarded(
  { roles: ['manager'], action: 'control.devices.update' },
  async (ctx) => {
    let body: { id?: string; status?: 'active' | 'revoked' };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('not_in_scope');
    }
    if (!body.id || (body.status !== 'active' && body.status !== 'revoked')) {
      throw new DenyError('not_in_scope');
    }

    if (body.id === ctx.deviceId && body.status === 'revoked') return badInput('This is the device you are using. Remove it from another one.');
    await ctx.asOwner(async (ownerTx) => {
      if (body.status === 'active') {
        await ownerTx.query(
          `UPDATE devices SET status = 'active', approved_by = $2 WHERE id = $1`,
          [body.id, ctx.userId]
        );
      } else {
        await ownerTx.query(
          `UPDATE devices SET status = 'revoked' WHERE id = $1`,
          [body.id]
        );
        await ownerTx.query(`DELETE FROM sessions WHERE device_id = $1`, [body.id]);
      }
    });

    ctx.detail = { targetDeviceId: body.id, newStatus: body.status };
    return { ok: true, id: body.id, status: body.status };
  }
);
