import { guarded } from '@/server/guard/index.ts';
import { verifyAuditChain } from '@/server/guard/audit.ts';
import type { AuditRow, DenyReason } from '@contracts/edu-crm.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.audit.list', quiet: true },
  async (ctx) => {
    const res = await ctx.asOwner((ownerTx) =>
      ownerTx.query<{
        seq: string;
        at: Date | string;
        actor_name: string | null;
        device_label: string | null;
        ip: string | null;
        action: string;
        outcome: 'allowed' | 'blocked';
        reason: DenyReason | null;
        lead_ids: string[] | null;
        hash: string;
      }>(
        `SELECT a.seq::text AS seq, a.at, u.name AS actor_name, d.label AS device_label,
                host(a.ip) AS ip, a.action, a.outcome, a.reason, a.lead_ids, a.hash
         FROM audit_log a
         LEFT JOIN users u ON u.id = a.actor_id
         LEFT JOIN devices d ON d.id = a.device_id
         ORDER BY a.seq DESC
         LIMIT 200`
      )
    );

    const rows: AuditRow[] = res.rows.map((r) => ({
      seq: Number(r.seq),
      at: new Date(r.at).toISOString(),
      actorName: r.actor_name,
      deviceLabel: r.device_label,
      ip: ctx.review ? null : r.ip,
      action: r.action,
      outcome: r.outcome,
      reason: r.reason,
      leadIds: r.lead_ids ?? [],
      hash: r.hash,
    }));
    return { rows };
  }
);

export const POST = guarded(
  { roles: ['manager'], action: 'control.audit.verify' },
  async (ctx) => {
    const check = await ctx.asOwner((ownerTx) => verifyAuditChain(ownerTx));
    ctx.detail = check.ok ? { ok: true, count: check.count } : { ok: false, brokenAtSeq: check.brokenAtSeq };
    return check;
  }
);
