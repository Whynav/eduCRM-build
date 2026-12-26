import crypto from 'node:crypto';
import type { ChannelAdapter } from './adapter.ts';
import { parseContact, str } from './input.ts';

/** WhatsApp and SMS through Twilio's test numbers: no Meta account needed. Meta's own connection is used first when both are set. */
const env = (k: string) => process.env[k]?.trim() || '';
export const twilioReady = () => Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_WHATSAPP_FROM'));

export const twilioSmsReady = () => Boolean(env('TWILIO_ACCOUNT_SID') && env('TWILIO_AUTH_TOKEN') && env('TWILIO_SMS_FROM'));

export const twilio: ChannelAdapter = {
  async send({ route, toPlaintext, text }) {
    try {
      const sid = env('TWILIO_ACCOUNT_SID'), pre = route === 'sms' ? '' : 'whatsapp:';
      const from = env(route === 'sms' ? 'TWILIO_SMS_FROM' : 'TWILIO_WHATSAPP_FROM').replace(/^whatsapp:|\s/g, '');
      const res = await fetch(`${env('TWILIO_API') || 'https://api.twilio.com'}/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST', headers: { Authorization: `Basic ${Buffer.from(`${sid}:${env('TWILIO_AUTH_TOKEN')}`).toString('base64')}` },
        body: new URLSearchParams({ From: pre + from, To: pre + toPlaintext, Body: text.slice(0, 1600) }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return { status: 'sent', simulated: false };
      const code = ((await res.json().catch(() => null)) as { code?: number } | null)?.code;
      console.warn(`[twilio] refused: http ${res.status}, code ${code ?? 'none'}`); // never the number or the text
    } catch { console.warn('[twilio] no answer'); }
    return { status: 'failed', simulated: false };
  },
};

/** Points our Twilio number's incoming texts at this CRM. Safe to press again. */
export async function connectTwilioSms(url: string): Promise<boolean> {
  try {
    const sid = env('TWILIO_ACCOUNT_SID'), base = `${env('TWILIO_API') || 'https://api.twilio.com'}/2010-04-01/Accounts/${encodeURIComponent(sid)}/IncomingPhoneNumbers`;
    const auth = { Authorization: `Basic ${Buffer.from(`${sid}:${env('TWILIO_AUTH_TOKEN')}`).toString('base64')}` };
    const found = await fetch(`${base}.json?${new URLSearchParams({ PhoneNumber: env('TWILIO_SMS_FROM') })}`, { headers: auth, signal: AbortSignal.timeout(8000) });
    const id = ((await found.json().catch(() => null)) as { incoming_phone_numbers?: { sid: string }[] } | null)?.incoming_phone_numbers?.[0]?.sid;
    if (!found.ok || !id) { console.warn(`[twilio] number lookup: http ${found.status}, ${id ? 'found' : 'not found'}`); return false; }
    const set = await fetch(`${base}/${id}.json`, { method: 'POST', headers: auth, body: new URLSearchParams({ SmsUrl: url, SmsMethod: 'POST' }), signal: AbortSignal.timeout(8000) });
    if (!set.ok) console.warn(`[twilio] number setup: http ${set.status}`);
    return set.ok;
  } catch { console.warn('[twilio] no answer'); return false; }
}

/** Twilio signs the full address followed by every field, sorted by name. */
export function twilioSigned(url: string, form: URLSearchParams, header: string | null): boolean {
  const token = env('TWILIO_AUTH_TOKEN');
  if (!token || !header) return false;
  const data = [...form.keys()].sort().reduce((s, k) => s + k + form.get(k), url);
  const want = Buffer.from(crypto.createHmac('sha1', token).update(data, 'utf8').digest('base64')), got = Buffer.from(header);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
export function readTwilio(form: URLSearchParams) {
  const f = (k: string, n: number) => str(form.get(k) ?? '', n), from = f('From', 40), wa = from.startsWith('whatsapp:');
  const value = parseContact('phone', wa ? from.slice(9) : from), id = f('MessageSid', 60), files = Number(form.get('NumMedia')) || 0;
  const text = f('Body', 8000) || (files ? 'Sent a file, kept in Twilio.' : '');
  // "join ..." is Twilio's own sign-up word, not a student's message.
  return value && id && text && !/^join [\w-]+$/i.test(text) ? { id, channel: wa ? ('whatsapp' as const) : ('sms' as const), collegeNumber: true, kind: 'phone' as const, value, name: f('ProfileName', 80) || undefined, text, at: new Date().toISOString() } : null;
}
