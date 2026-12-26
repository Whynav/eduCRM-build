import { assignLead } from '@/server/allocation/index.ts';
import { badInput, parseObject, str } from '@/server/gateway/input.ts';
import { guarded } from '@/server/guard/index.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Everyone who can sign in, with how many students they opened today and how many of those they contacted. */
export const GET = guarded({ roles: ['manager'], action: 'control.people.list', quiet: true }, async (ctx) => {
  const { rows } = await ctx.asOwner((tx) => tx.query<{ id: string; name: string; role: string; active: boolean; signed_in: boolean; open_students: number; opened: number; contacted: number }>(
    `SELECT u.id, u.name, u.role, u.active,
       EXISTS (SELECT 1 FROM sessions s WHERE s.user_id = u.id AND s.expires_at > now()) AS signed_in,
       (SELECT count(*)::int FROM leads l WHERE l.owner_id = u.id AND l.stage NOT IN ('enrolled','dropped') AND l.erasure_requested_at IS NULL) AS open_students,
       (SELECT count(DISTINCT x)::int FROM audit_log a, unnest(a.lead_ids) x WHERE a.actor_id = u.id AND a.outcome = 'allowed' AND a.detail->>'view' = 'true' AND a.at > now() - interval '24 hours') AS opened,
       (SELECT count(DISTINCT e.lead_id)::int FROM timeline_events e WHERE e.actor_id = u.id AND e.direction = 'out' AND e.occurred_at > now() - interval '24 hours') AS contacted
     FROM users u ORDER BY u.active DESC, array_position(ARRAY['counsellor','team_lead','manager'], u.role), u.name`));
  return { people: rows.map((r) => ({ id: r.id, name: r.name, role: r.role, active: r.active, signedIn: r.signed_in, openStudents: r.open_students, opened: r.opened, contacted: r.contacted, isYou: r.id === ctx.userId })) };
});

/** Someone leaves: locked out on every device and every open student handed over, in one transaction. Or comes back. */
export const POST = guarded({ roles: ['manager'], action: 'control.people.update' }, async (ctx) => {
  const b = parseObject(ctx.bodyText) ?? {}, id = str(b.id, 40);
  if (!UUID_RE.test(id) || (b.action !== 'leave' && b.action !== 'return')) return badInput('Choose a person.');
  if (id === ctx.userId) return badInput('You can’t remove yourself. Ask another manager.');
  return ctx.asOwner(async (tx) => {
    const who = (await tx.query<{ name: string; active: boolean }>(`SELECT name, active FROM users WHERE id = $1 FOR UPDATE`, [id])).rows[0];
    if (!who) return badInput('That person was not found.');
    ctx.detail = { personId: id, change: b.action };
    if (b.action === 'return') {
      await tx.query(`UPDATE users SET active = true, locked_until = NULL WHERE id = $1`, [id]);
      return { ok: true, message: `${who.name} can sign in again. Their earlier students stay with their new counsellors.`, moved: 0, to: [] };
    }
    await tx.query(`UPDATE users SET active = false WHERE id = $1`, [id]);
    await tx.query(`DELETE FROM sessions WHERE user_id = $1`, [id]);
    await tx.query(`UPDATE call_rooms SET ended_at = now() WHERE host_id = $1 AND ended_at IS NULL`, [id]);
    const { rows } = await tx.query<{ id: string }>(
      `SELECT id FROM leads WHERE owner_id = $1 AND stage NOT IN ('enrolled','dropped') AND erasure_requested_at IS NULL ORDER BY created_at`, [id]);
    const to = new Map<string, number>();
    for (const l of rows) {
      const next = await assignLead(tx, l.id);
      if (!next) throw new Error('There is nobody left to take these students');
      to.set(next.ownerName, (to.get(next.ownerName) ?? 0) + 1);
      ctx.leadIds.push(l.id);
    }
    return { ok: true, message: `${who.name} is locked out everywhere. ${rows.length} students handed over.`, moved: rows.length, to: [...to].map(([name, n]) => ({ name, n })) };
  });
});
