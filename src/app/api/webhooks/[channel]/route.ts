import { NextResponse } from 'next/server';
import { ingestInboundEvent } from '@/server/gateway/inbound.ts';
import { verifyWebhookSignature, WEBHOOK_SIG_HEADER } from '@/server/gateway/signature.ts';
import type { Channel, InboundEvent } from '@contracts/edu-crm.ts';

const VALID_CHANNELS = new Set<Exclude<Channel, 'system'>>([
  'call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin',
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ channel: string }> }
) {
  const { channel } = await context.params;
  if (!VALID_CHANNELS.has(channel as Exclude<Channel, 'system'>)) {
    return NextResponse.json({ error: 'invalid_channel' }, { status: 400 });
  }

  const rawBody = await req.text();
  const sig = req.headers.get(WEBHOOK_SIG_HEADER);
  if (!verifyWebhookSignature(rawBody, sig)) {
    return NextResponse.json({ error: 'bad_signature' }, { status: 401 });
  }

  let payload: InboundEvent;
  try {
    payload = JSON.parse(rawBody) as InboundEvent;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  if (
    !payload ||
    typeof payload.providerEventId !== 'string' ||
    !payload.from ||
    (payload.from.kind !== 'phone' && payload.from.kind !== 'email') ||
    typeof payload.from.value !== 'string' ||
    typeof payload.text !== 'string'
  ) {
    return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });
  }

  try {
    const result = await ingestInboundEvent({
      ...payload,
      channel: channel as Exclude<Channel, 'system'>,
    });
    // Write-only: never return student data (leadId/name/contact) from webhooks.
    return NextResponse.json(
      { ok: true, status: result.status === 'duplicate' ? 'duplicate' : 'accepted' },
      { status: result.status === 'duplicate' ? 200 : 202, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[webhook] ingest failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error' }, { status: 500 });
  }
}
