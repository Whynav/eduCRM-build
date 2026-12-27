import { DenyError, guarded } from '@/server/guard/index.ts';
import { randomToken, sha256Hex, type DbClient } from '@/server/db.ts';
import { openContact } from '@/server/vault/index.ts';
import { chooseRoute, kindOf, RATE } from '@/server/gateway/routes.ts';
import { loadReach } from '@/server/gateway/reach.ts';
import { publicUrl } from '@/server/gateway/adapter.ts';
import { adapterFor } from '@/server/gateway/channels.ts';
import { systemEvent } from '@/server/gateway/inbound.ts';
import { offPlatform } from '@/server/gateway/off-platform.ts';
import { badInput, parseObject, str } from '@/server/gateway/input.ts';
import type { Channel, DispatchResult, Route } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const CHANNELS = ['call', 'video', 'whatsapp', 'sms', 'email', 'webchat'];
/** The event's channel must say how it really travelled. */
const channelOf = (route: Route, asked: Channel): Channel =>
  route === 'browser' ? (asked === 'video' ? 'video' : 'call') : route === 'phone' || route === 'whatsapp_out' ? 'call' : (route as Channel);
/** Simulated calls have no real length, so they are logged and priced as three minutes and marked simulated. */
const SIMULATED_CALL_SEC = 180;

const notSent = (r: Route) => badInput(`${{ whatsapp: 'WhatsApp', email: 'The email service', sms: 'The SMS phone' }[r as string] ?? 'The provider'} did not accept this message. Try again, or use another channel.`);

export const POST = guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'gateway.dispatch' }, async (ctx) => {
  const b = parseObject(ctx.bodyText) ?? {};
  const leadId = str(b.leadId, 40), contactId = str(b.contactId, 40), text = str(b.text, 4000);
  if (!UUID_RE.test(leadId) || !UUID_RE.test(contactId) || !CHANNELS.includes(b.channel as string)) return badInput('Choose a student, a contact and a channel.');
  const asked = b.channel as Channel;
  const kind = kindOf(asked);
  if (kind === 'message' && !text) return badInput('Write a message first.');

  const reach = await loadReach(ctx.tx, ctx.asOwner, leadId, contactId);
  if (!reach?.contact) throw new DenyError('not_in_scope', [leadId]);
  const { lead, contact } = reach;
  if (lead.consent !== 'given') throw new DenyError('consent_required', [lead.id]);
  if (offPlatform(text)) throw new DenyError('off_platform_contact', [lead.id]);

  // A named message channel is a choice. "webchat" with no open chat, for example, is refused, not rerouted.
  const wanted = (str(b.route, 20) || (kind === 'message' ? asked : asked === 'video' ? 'browser' : '')) as Route | '';
  const chosen = chooseRoute(reach.route, kind, wanted || undefined);
  if (!chosen) return badInput('That route is not available for this contact. Pick another.');
  ctx.leadIds.push(lead.id);

  return ctx.asOwner(async (tx): Promise<DispatchResult | Response> => {
    const deliver = async (route: Route, body: string) => (await adapterFor(tx, route, contact.id, ctx.review)).send({
      route, masked: contact.masked, text: body, toPlaintext: route === 'webchat' ? '' : await openContact(tx, contact.id),
    });
    const add = (route: Route, safeText: string, cost: number, meta: Record<string, unknown>) => addEvent(tx, lead.id, ctx.userId, channelOf(route, asked), route, safeText, cost, meta);

    let result: DispatchResult;
    if (chosen.route === 'browser') {
      // The student needs the link, and sending it can cost money. Say so instead of calling it free.
      const link = chooseRoute(reach.route, 'message');
      if (!link) return Promise.reject(new DenyError('consent_required', [lead.id]));
      const token = randomToken(18), joinUrl = `/join/${token}`;
      const room = await tx.query<{ id: string }>(
        `INSERT INTO call_rooms (token_hash, lead_id, host_id, kind, expires_at) VALUES ($1,$2,$3,$4, now() + interval '2 hours') RETURNING id`,
        [sha256Hex(token), lead.id, ctx.userId, asked]
      );
      const sent = await deliver(link.route, `Your admissions counsellor is calling. Tap to join in your browser: ${publicUrl()}${joinUrl}`);
      if (sent.status === 'failed') return notSent(link.route);
      await add(link.route, `Sent a private ${asked === 'video' ? 'video' : 'call'} link.`, link.costInr, {
        simulated: sent.simulated, ...(link.route === 'webchat' ? { chatId: reach.chatId, joinUrl } : {}),
      });
      const eventId = await add('browser', `${asked === 'video' ? 'Video call' : 'Browser call'} waiting for the student.`, 0, { roomId: room.rows[0].id });
      result = { eventId, status: 'queued', route: 'browser', costInr: link.costInr, joinUrl, roomId: room.rows[0].id };
    } else if (kind === 'call') {
      const sent = await deliver(chosen.route, '');
      const cost = (SIMULATED_CALL_SEC / 60) * RATE[chosen.route];
      const eventId = await add(chosen.route, chosen.route === 'phone' ? 'Phone call.' : 'WhatsApp call.', cost, { simulated: sent.simulated, durationSec: SIMULATED_CALL_SEC });
      result = { eventId, status: 'connected', route: chosen.route, costInr: cost };
    } else {
      const sent = await deliver(chosen.route, text);
      if (sent.status === 'failed') return notSent(chosen.route);
      const eventId = await add(chosen.route, text, chosen.costInr, { simulated: sent.simulated, ...(chosen.route === 'webchat' ? { chatId: reach.chatId } : {}) });
      result = { eventId, status: 'sent', route: chosen.route, costInr: chosen.costInr };
    }

    await tx.query(`UPDATE leads SET first_response_at = coalesce(first_response_at, now()) WHERE id = $1`, [lead.id]);
    const moved = await tx.query(`UPDATE leads SET stage = 'contacted' WHERE id = $1 AND stage = 'new' RETURNING id`, [lead.id]);
    if (moved.rows[0]) await systemEvent(tx, lead.id, 'Moved from new to contacted.', {}, ctx.userId);
    return result;
  });
});

async function addEvent(tx: DbClient, leadId: string, actorId: string, channel: Channel, route: Route, safeText: string, cost: number, meta: Record<string, unknown>) {
  const res = await tx.query<{ id: string }>(
    `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, actor_id, route, cost_inr) VALUES ($1,$2,'out',$3,$4::jsonb,$5,$6,$7) RETURNING id`,
    [leadId, channel, safeText, JSON.stringify(meta), actorId, route, cost]
  );
  return res.rows[0].id;
}
