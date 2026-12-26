import { DenyError, guarded } from '@/server/guard/index.ts';
import type { Alert } from '@contracts/edu-crm.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.alerts.list', quiet: true },
  async (ctx) => {
    const res = await ctx.asOwner((ownerTx) =>
      ownerTx.query<{
        id: string;
        kind: string;
        severity: 'info' | 'warn' | 'critical';
        user_name: string | null;
        message: string;
        hits: number;
        audit_seq: string | null;
        created_at: Date | string;
        resolved_at: Date | string | null;
      }>(
        `SELECT a.id, a.kind, a.severity, u.name AS user_name, a.message, a.hits,
                a.audit_seq::text AS audit_seq, a.created_at, a.resolved_at
         FROM alerts a
         LEFT JOIN users u ON u.id = a.user_id
         WHERE a.resolved_at IS NULL
         ORDER BY a.created_at DESC
         LIMIT 50`
      )
    );

    const alerts: Alert[] = res.rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      severity: r.severity,
      userName: r.user_name,
      message: r.message,
      hits: Number(r.hits ?? 1),
      auditSeq: r.audit_seq ? Number(r.audit_seq) : null,
      createdAt: new Date(r.created_at).toISOString(),
    }));
    return { alerts };
  }
);

export const POST = guarded(
  { roles: ['manager'], action: 'control.alerts.resolve' },
  async (ctx) => {
    let body: { id?: string };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('not_in_scope');
    }
    if (!body.id) throw new DenyError('not_in_scope');

    await ctx.asOwner((ownerTx) =>
      ownerTx.query(
        `UPDATE alerts SET resolved_at = COALESCE(resolved_at, now()) WHERE id = $1`,
        [body.id]
      )
    );
    return { ok: true };
  }
);
