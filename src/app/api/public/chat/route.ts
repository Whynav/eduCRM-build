import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { ingestInboundEvent } from '@/server/gateway/inbound.ts';

export async function POST(req: Request) {
  let body: { name?: string; phone?: string; email?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_input', message: 'Invalid JSON.' }, { status: 400 });
  }

  const phone = body.phone?.trim() ?? '';
  const email = body.email?.trim() ?? '';
  const text = body.text?.trim() ?? '';
  if (!text || (!phone && !email)) {
    return NextResponse.json(
      { error: 'invalid_input', message: 'Message text and a phone or email are required.' },
      { status: 400 }
    );
  }

  try {
    await ingestInboundEvent({
      providerEventId: `chat_${crypto.randomUUID()}`,
      channel: 'webchat',
      from: phone ? { kind: 'phone', value: phone } : { kind: 'email', value: email },
      name: body.name?.trim() || undefined,
      text,
      occurredAt: new Date().toISOString(),
      meta: { simulated: false },
    });
  } catch (err) {
    console.error('[public/chat] failed:', err instanceof Error ? err.message : 'unknown error');
    return NextResponse.json({ error: 'server_error', message: 'Message could not be sent.' }, { status: 500 });
  }

  return NextResponse.json(
    { ok: true, message: 'Message sent. Our admissions team will reply soon.' },
    { status: 202, headers: { 'Cache-Control': 'no-store' } }
  );
}
