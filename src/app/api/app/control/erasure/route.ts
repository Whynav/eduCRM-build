import { DenyError, guarded } from '@/server/guard/index.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get('q')?.trim() ?? '';

  return guarded(
    { roles: ['manager'], action: 'control.erasure.list' },
    async (ctx) => {
      const data = await ctx.asOwner(async (ownerTx) => {
        const pendingRes = await ownerTx.query<{
          id: string;
          display_name: string;
          erasure_requested_at: Date | string;
          purge_after: Date | string | null;
          has_key: boolean;
        }>(
          `SELECT l.id, l.display_name, l.erasure_requested_at, l.purge_after,
                  exists (SELECT 1 FROM vault_keys v WHERE v.lead_id = l.id) AS has_key
           FROM leads l
           WHERE l.erasure_requested_at IS NOT NULL
           ORDER BY l.purge_after ASC NULLS LAST
           LIMIT 30`
        );

        const matches = q.length >= 2
          ? (
              await ownerTx.query<{ id: string; display_name: string; course: string; stage: string }>(
                `SELECT id, display_name, course, stage
                 FROM leads
                 WHERE erasure_requested_at IS NULL AND display_name ILIKE $1
                 ORDER BY display_name ASC
                 LIMIT 10`,
                [`%${q}%`]
              )
            ).rows
          : [];

        const dueCount = pendingRes.rows.filter(
          (r) => r.has_key && r.purge_after && new Date(r.purge_after).getTime() <= Date.now()
        ).length;

        return {
          dueCount,
          pending: pendingRes.rows.map((r) => ({
            id: r.id,
            displayName: r.display_name,
            requestedAt: new Date(r.erasure_requested_at).toISOString(),
            purgeAfter: r.purge_after ? new Date(r.purge_after).toISOString() : null,
            purged: !r.has_key,
          })),
          matches: matches.map((m) => ({
            id: m.id,
            displayName: m.display_name,
            course: m.course,
            stage: m.stage,
          })),
        };
      });

      return data;
    }
  )(req);
}

export const POST = guarded(
  { roles: ['manager'], action: 'control.erasure.run' },
  async (ctx) => {
    let body: { action?: 'request' | 'purge'; leadId?: string };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('not_in_scope');
    }

    if (body.action === 'request') {
      if (!body.leadId || !UUID_RE.test(body.leadId)) throw new DenyError('not_in_scope');
      const leadId = body.leadId;
      await ctx.asOwner(async (ownerTx) => {
        await ownerTx.query(
          `UPDATE leads
           SET erasure_requested_at = COALESCE(erasure_requested_at, now()),
               purge_after = COALESCE(purge_after, now() + interval '1 year')
           WHERE id = $1`,
          [leadId]
        );
        await ownerTx.query(`DELETE FROM chat_sessions WHERE lead_id = $1`, [leadId]); // an open chat must not keep writing
      });
      ctx.leadIds.push(leadId);
      ctx.detail = { action: 'request' };
      return { ok: true, action: 'request', leadId };
    }

    if (body.action === 'purge') {
      const purgedIds = await ctx.asOwner(async (ownerTx) => {
        const due = await ownerTx.query<{ id: string }>(
          `SELECT l.id FROM leads l
           WHERE l.erasure_requested_at IS NOT NULL
             AND l.purge_after IS NOT NULL
             AND l.purge_after <= now()
             AND exists (SELECT 1 FROM vault_keys v WHERE v.lead_id = l.id)`
        );
        const ids = due.rows.map((r) => r.id);
        for (const id of ids) {
          await ownerTx.query(`DELETE FROM contacts WHERE lead_id = $1`, [id]);
          await ownerTx.query(`DELETE FROM ai_notes WHERE lead_id = $1`, [id]);
          await ownerTx.query(
            `UPDATE timeline_events SET safe_text = '[erased]', raw_ciphertext = NULL, meta = meta - 'subject' - 'joinUrl' WHERE lead_id = $1`,
            [id]
          );
          await ownerTx.query(`DELETE FROM vault_keys WHERE lead_id = $1`, [id]);
          await ownerTx.query(`UPDATE leads SET display_name = '[erased]' WHERE id = $1`, [id]);
        }
        return ids;
      });
      ctx.leadIds.push(...purgedIds);
      ctx.detail = { action: 'purge', count: purgedIds.length };
      return { ok: true, action: 'purge', purgedCount: purgedIds.length };
    }

    throw new DenyError('not_in_scope');
  }
);
