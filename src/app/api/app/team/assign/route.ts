import { DenyError, guarded } from '@/server/guard/index.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POST = guarded(
  { roles: ['team_lead', 'manager'], action: 'team.assign' },
  async (ctx) => {
    let body: { leadId?: string; ownerId?: string };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('not_in_scope');
    }

    if (!body.leadId || !UUID_RE.test(body.leadId) || !body.ownerId || !UUID_RE.test(body.ownerId)) {
      throw new DenyError('not_in_scope');
    }

    // Scope check through ctx.tx (RLS enforces team boundary for team_lead)
    const leadRes = await ctx.tx.query<{ id: string }>(
      `SELECT id FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
      [body.leadId]
    );
    if (!leadRes.rows[0]) {
      throw new DenyError('not_in_scope', [body.leadId]);
    }
    ctx.leadIds.push(body.leadId);

    const ownerRes = await ctx.tx.query<{ id: string; name: string; team_id: string | null }>(
      `SELECT id, name, team_id FROM users WHERE id = $1 AND role = 'counsellor' AND active = true LIMIT 1`,
      [body.ownerId]
    );
    const owner = ownerRes.rows[0];
    if (!owner) throw new DenyError('not_in_scope', [body.leadId]);
    if (ctx.role === 'team_lead' && owner.team_id !== ctx.teamId) {
      throw new DenyError('not_in_scope', [body.leadId]);
    }

    await ctx.tx.query(
      `UPDATE leads SET owner_id = $2, team_id = $3 WHERE id = $1`,
      [body.leadId, owner.id, owner.team_id]
    );
    await ctx.tx.query(
      `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, actor_id, route, cost_inr)
       VALUES ($1, 'system', 'internal', $2, $3, 'internal', 0)`,
      [body.leadId, `Reassigned to ${owner.name}.`, ctx.userId]
    );

    ctx.detail = { ownerId: owner.id };
    return { ok: true, leadId: body.leadId, ownerId: owner.id, ownerName: owner.name };
  }
);
