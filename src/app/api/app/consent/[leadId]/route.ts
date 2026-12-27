import { DenyError, guarded } from '@/server/guard/index.ts';
import { loadReach } from '@/server/gateway/reach.ts';
import { badInput } from '@/server/gateway/input.ts';
import { NotSent, sendConsentLink } from '@/server/consent/index.ts';
import type { Route } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const PARENTS = ['parent', 'father', 'mother'];

/** The only message allowed before consent: a fixed template, once a day. The link itself is never returned to staff. */
export async function POST(req: Request, context: { params: Promise<{ leadId: string }> }) {
  const { leadId } = await context.params;
  return guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'consent.request' }, async (ctx) => {
    const reach = UUID_RE.test(leadId) ? await loadReach(ctx.tx, ctx.asOwner, leadId) : null;
    if (!reach) throw new DenyError('not_in_scope', UUID_RE.test(leadId) ? [leadId] : []);
    ctx.leadIds.push(leadId);
    const { consent, ageBand, lastChannel, chatOpen } = reach.route;
    if (consent === 'withdrawn') throw new DenyError('consent_required', [leadId]);
    if (consent === 'given') return { ok: false, message: 'This student has already agreed.' };
    const recent = await ctx.tx.query(
      `SELECT 1 AS x FROM timeline_events WHERE lead_id = $1 AND meta->>'consentRequest' = 'true' AND actor_id IS NOT NULL AND occurred_at > now() - interval '24 hours'`, [leadId]);
    if (recent.rows[0]) return { ok: false, message: 'Already asked today. You can ask again tomorrow.' };

    const relations = (await ctx.tx.query<{ id: string; relation: string }>(`SELECT id, relation FROM contacts WHERE lead_id = $1 AND kind = 'phone'`, [leadId])).rows;
    const parentId = ageBand === 'minor' ? relations.find((c) => PARENTS.includes(c.relation))?.id : undefined;
    const to = parentId ? 'parent' : 'student';
    const contact = reach.contacts.find((c) => c.id === parentId) ?? reach.contacts.find((c) => c.kind === (lastChannel === 'email' ? 'email' : 'phone')) ?? reach.contacts[0];
    const route: Route = to === 'student' && chatOpen ? 'webchat' : contact?.kind === 'email' ? 'email' : to === 'student' && lastChannel === 'sms' ? 'sms' : 'whatsapp';
    if (!contact) return { ok: false, message: 'There is no contact to ask yet.' };
    let costInr = 0;
    try { costInr = await ctx.asOwner((tx) => sendConsentLink(tx, leadId, ctx.userId, to, { route, masked: contact.masked, contactId: contact.id, chatId: route === 'webchat' ? reach.chatId : null, pretend: ctx.review })); } catch (e) { if (e instanceof NotSent) return badInput(e.message); throw e; }
    ctx.detail = { route, to };
    return { ok: true, message: to === 'parent' ? 'Asked the parent for permission.' : 'Asked the student for their age and permission.', costInr };
  })(req);
}
