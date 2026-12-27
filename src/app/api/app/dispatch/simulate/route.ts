import crypto from 'node:crypto';
import { guarded } from '@/server/guard/index.ts';
import { isChannel, receiveWebhook } from '@/server/gateway/inbound.ts';
import { badInput, parseContact, parseObject, str } from '@/server/gateway/input.ts';
import { signWebhookBody } from '@/server/gateway/signature.ts';
import type { InboundEvent } from '@contracts/edu-crm.ts';

/** Signs an event the way a provider would and sends it through the same door, in this request's transaction. */
export const POST = guarded({ roles: ['manager'], action: 'simulator.send' }, async (ctx) => {
  const b = parseObject(ctx.bodyText) ?? {};
  const kind = b.kind === 'email' ? 'email' : 'phone';
  const value = parseContact(kind, str(b.value, 200));
  const text = str(b.text, 8000);
  if (!isChannel(b.channel) || !text) return badInput('Choose a channel and write a message.');
  if (!value) return badInput(kind === 'email' ? 'Enter a valid email.' : 'Enter a 10-digit mobile number.');

  const event: InboundEvent = {
    providerEventId: `sim-${crypto.randomUUID()}`, channel: b.channel, from: { kind, value }, name: str(b.name, 80) || undefined, text,
    occurredAt: new Date().toISOString(),
    meta: { simulated: true, durationSec: Number(b.durationSec) || undefined, subject: str(b.subject, 200) || undefined },
  };
  const raw = JSON.stringify(event);
  const result = await ctx.asOwner((tx) => receiveWebhook(tx, event.channel, raw, signWebhookBody(raw)));
  if ('error' in result) return badInput('The gateway refused this event.');
  return { ok: true, status: result.status, providerEventId: event.providerEventId };
});

/** What the simulated phones received. Test data only: in real use nobody here could see these links. */
export const GET = guarded({ roles: ['manager'], action: 'simulator.inbox' }, async (ctx) => {
  if (process.env.DATA_MODE !== 'synthetic') return { links: [] };
  const one = new URL(ctx.url).searchParams.get('lead');
  const { rows } = await ctx.asOwner((tx) => tx.query<{ lead_id: string; name: string; who: string; url: string; at: Date | string }>(
    `SELECT e.lead_id, l.display_name AS name, coalesce(e.meta->>'linkFor', 'student') AS who, e.meta->>'joinUrl' AS url, e.occurred_at AS at
     FROM timeline_events e JOIN leads l ON l.id = e.lead_id
     WHERE e.meta->>'linkFor' IS NOT NULL AND e.meta->>'simulated' = 'true' AND l.erasure_requested_at IS NULL AND ($1::text IS NULL OR l.id::text = $1) ORDER BY e.occurred_at DESC LIMIT 5`, [one]
  ));
  ctx.leadIds.push(...rows.map((r) => r.lead_id));
  return { links: rows.map((r) => ({ name: r.name, who: r.who, url: r.url, at: new Date(r.at).toISOString() })) };
});
