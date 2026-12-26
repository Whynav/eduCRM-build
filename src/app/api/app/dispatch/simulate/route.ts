import crypto from 'node:crypto';
import { DenyError, guarded } from '@/server/guard/index.ts';
import { signWebhookBody, WEBHOOK_SIG_HEADER } from '@/server/gateway/signature.ts';
import { POST as webhookPost } from '@/app/api/webhooks/[channel]/route.ts';
import type { Channel, InboundEvent } from '@contracts/edu-crm.ts';

const VALID_CHANNELS = new Set<Exclude<Channel, 'system'>>([
  'call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin',
]);

export const POST = guarded(
  { roles: ['manager'], action: 'simulator.send' },
  async (ctx) => {
    let body: {
      channel?: Exclude<Channel, 'system'>;
      kind?: 'phone' | 'email';
      value?: string;
      name?: string;
      text?: string;
      durationSec?: number;
      subject?: string;
    };
    try {
      body = JSON.parse(ctx.bodyText);
    } catch {
      throw new DenyError('role_denied');
    }

    const channel = body.channel;
    const kind = body.kind === 'email' ? 'email' : 'phone';
    const value = body.value?.trim() ?? '';
    const text = body.text?.trim() ?? '';

    if (!channel || !VALID_CHANNELS.has(channel) || !value || !text) {
      return { ok: false, error: 'invalid_input', message: 'Channel, contact value, and message text are required.' };
    }

    const event: InboundEvent = {
      providerEventId: `sim_${crypto.randomUUID()}`,
      channel,
      from: { kind, value },
      name: body.name?.trim() || undefined,
      text,
      occurredAt: new Date().toISOString(),
      meta: {
        simulated: true,
        ...(body.durationSec ? { durationSec: Number(body.durationSec) } : {}),
        ...(body.subject ? { subject: body.subject.trim() } : {}),
      },
    };

    const rawBody = JSON.stringify(event);
    const sig = signWebhookBody(rawBody);

    // Posts through the exact same webhook handler a real provider calls.
    const webhookReq = new Request(`http://127.0.0.1/api/webhooks/${channel}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        [WEBHOOK_SIG_HEADER]: sig,
      },
      body: rawBody,
    });
    const res = await webhookPost(webhookReq, { params: Promise.resolve({ channel }) });
    const data = (await res.json()) as { ok?: boolean; status?: string; error?: string };

    if (!res.ok) {
      return { ok: false, error: data.error ?? 'webhook_failed', message: 'Webhook rejected the simulated event.' };
    }
    return {
      ok: true,
      status: data.status ?? 'accepted',
      channel,
      providerEventId: event.providerEventId,
      simulated: true,
    };
  }
);
