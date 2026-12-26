import { getDb } from '@/server/db.ts';
import { publicUrl } from '@/server/gateway/adapter.ts';
import { receiveReal } from '@/server/gateway/channels.ts';
import { readBody, reply } from '@/server/gateway/input.ts';
import { readTwilio, twilioReady, twilioSigned, twilioSmsReady } from '@/server/gateway/twilio.ts';

/** Real WhatsApp messages and texts through Twilio. Write-only, and refused unless Twilio signed them. */
export async function POST(req: Request) {
  const form = new URLSearchParams((await readBody(req)) ?? '');
  if (!(twilioReady() || twilioSmsReady()) || !twilioSigned(`${publicUrl()}/api/webhooks/twilio`, form, req.headers.get('x-twilio-signature'))) return reply({ error: 'bad_signature' }, 401);
  try {
    const m = readTwilio(form);
    if (m) { const db = await getDb(); await db.withTransaction((tx) => receiveReal(tx, m)); }
    return new Response('', { status: 200, headers: { 'Content-Type': 'text/plain' } }); // empty: Twilio sends nothing back by itself
  } catch (err) {
    console.error('[twilio] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error' }, 500);
  }
}
