import crypto from 'node:crypto';
import { guarded } from '@/server/guard/index.ts';
import { sha256Hex } from '@/server/db.ts';
import { badInput } from '@/server/gateway/input.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.codes.list' },
  async (ctx) => {
    const res = await ctx.asOwner((ownerTx) =>
      ownerTx.query<{
        kind: 'bootstrap' | 'device' | 'visitor';
        issued_by_name: string | null;
        expires_at: Date | string;
        used_at: Date | string | null;
      }>(
        `SELECT e.kind, u.name AS issued_by_name, e.expires_at, e.used_at
         FROM enrol_codes e
         LEFT JOIN users u ON u.id = e.issued_by
         ORDER BY e.expires_at DESC
         LIMIT 20`
      )
    );

    return {
      codes: res.rows.map((r) => ({
        kind: r.kind,
        issuedByName: r.issued_by_name,
        expiresAt: new Date(r.expires_at).toISOString(),
        usedAt: r.used_at ? new Date(r.used_at).toISOString() : null,
      })),
    };
  }
);

export const POST = guarded(
  { roles: ['manager'], action: 'control.codes.create' },
  async (ctx) => {
    let body: { kind?: 'device' | 'visitor' } = {};
    try {
      body = ctx.bodyText ? JSON.parse(ctx.bodyText) : {};
    } catch {
      body = {};
    }
    if (body.kind === 'visitor' && process.env.DATA_MODE !== 'synthetic') return badInput('Visitor codes work only with test data.');
    const kind = body.kind === 'visitor' ? 'visitor' : 'device';
    const prefix = kind === 'visitor' ? 'VISIT' : 'DEV';
    const code = `${prefix}-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const hours = kind === 'visitor' ? 24 : 1;

    await ctx.asOwner((ownerTx) =>
      ownerTx.query(
        `INSERT INTO enrol_codes (code_hash, kind, issued_by, expires_at)
         VALUES ($1, $2, $3, now() + ($4 || ' hours')::interval)`,
        [sha256Hex(code), kind, ctx.userId, String(hours)]
      )
    );

    ctx.detail = { kind, expiresInHours: hours };
    return { ok: true, code, kind, expiresInHours: hours };
  }
);
