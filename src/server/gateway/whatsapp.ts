import crypto from 'node:crypto';
import type { DbClient } from '../db.ts';
import type { Route } from '@contracts/edu-crm.ts';
import { getAdapter, type ChannelAdapter } from './adapter.ts';
import { ingest } from './inbound.ts';
import { parseContact, parseObject, str } from './input.ts';

/** Real WhatsApp, through Meta's Cloud API. Without these keys the channel stays simulated and says so. */
const env = (k: string) => process.env[k]?.trim() || '';
export const whatsappReady = () => Boolean(env('WHATSAPP_TOKEN') && env('WHATSAPP_PHONE_ID') && env('WHATSAPP_APP_SECRET'));

const cloud: ChannelAdapter = {
  async send({ toPlaintext, text }) {
    try {
      const res = await fetch(`${env('WHATSAPP_API') || 'https://graph.facebook.com/v23.0'}/${env('WHATSAPP_PHONE_ID')}/messages`, {
        method: 'POST', headers: { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to: toPlaintext.replace('+', ''), type: 'text', text: { body: text.slice(0, 4096), preview_url: false } }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return { status: 'sent', simulated: false };
      const code = ((await res.json().catch(() => null)) as { error?: { code?: number } } | null)?.error?.code;
      console.warn(`[whatsapp] refused: http ${res.status}, code ${code ?? 'none'}`); // never the number or the text
    } catch { console.warn('[whatsapp] no answer'); }
    return { status: 'failed', simulated: false };
  },
};

/**
 * Real only when this very contact wrote to us on real WhatsApp in the last 24 hours. That is WhatsApp's own rule for free replies,
 * and it means an invented student's number can never be messaged by accident.
 */
export async function adapterFor(owner: DbClient, route: Route, contactId: string): Promise<ChannelAdapter> {
  if (route !== 'whatsapp' || !whatsappReady()) return getAdapter(route);
  const wrote = await owner.query(
    `SELECT 1 AS x FROM timeline_events e JOIN contacts c ON c.lead_id = e.lead_id
     WHERE c.id = $1 AND e.meta->>'waFrom' = c.blind_index AND e.occurred_at > now() - interval '24 hours' LIMIT 1`, [contactId]);
  return wrote.rows[0] ? cloud : getAdapter(route);
}

export function metaSigned(raw: string, header: string | null): boolean {
  const secret = env('WHATSAPP_APP_SECRET');
  if (!secret || !header) return false;
  const want = Buffer.from(`sha256=${crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex')}`), got = Buffer.from(header);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

type Msg = { id?: string; from?: string; timestamp?: string; type?: string; text?: { body?: string }; button?: { text?: string } };
/** Meta's payload, turned into our one event shape. Everything after this is the same as any other channel. */
export async function receiveMeta(tx: DbClient, raw: string, index: (phone: string) => string): Promise<number> {
  let n = 0;
  const entries = (parseObject(raw)?.entry ?? []) as { changes?: { value?: { metadata?: { phone_number_id?: string }; contacts?: { wa_id?: string; profile?: { name?: string } }[]; messages?: Msg[] } }[] }[];
  for (const { value } of entries.flatMap((e) => e.changes ?? [])) {
    if (value?.metadata?.phone_number_id !== env('WHATSAPP_PHONE_ID')) continue;
    for (const m of value.messages ?? []) {
      const phone = parseContact('phone', str(m.from, 20)), id = str(m.id, 180);
      if (!phone || !id) continue;
      const text = str(m.text?.body ?? m.button?.text, 8000) || `Sent a ${str(m.type, 20) || 'file'}. Open it in WhatsApp Business.`;
      await ingest(tx, {
        providerEventId: `whatsapp:${id}`, channel: 'whatsapp', from: { kind: 'phone', value: phone },
        name: str(value.contacts?.find((c) => c.wa_id === m.from)?.profile?.name, 80) || undefined, text,
        occurredAt: new Date(Number(m.timestamp) * 1000 || Date.now()).toISOString(), meta: { waFrom: index(phone) },
      });
      n++;
    }
  }
  return n;
}
