import { guarded } from '@/server/guard/index.ts';
import { publicUrl } from '@/server/gateway/adapter.ts';
import { connectSms, emailReady, smsReady } from '@/server/gateway/channels.ts';
import { badInput } from '@/server/gateway/input.ts';
import { connectTwilioSms, twilioReady, twilioSmsReady } from '@/server/gateway/twilio.ts';
import { whatsappReady } from '@/server/gateway/whatsapp.ts';

/** What is truly connected right now, and when each channel last brought in a real message. No student data. */
export const GET = guarded({ roles: ['manager'], action: 'control.channels.list', quiet: true }, async (ctx) => {
  const { rows } = await ctx.asOwner((tx) => tx.query<{ channel: string; at: Date | string }>(
    `SELECT channel, max(occurred_at) AS at FROM timeline_events WHERE direction = 'in' AND meta->>'realFrom' IS NOT NULL GROUP BY channel`));
  const last = (c: string) => { const r = rows.find((x) => x.channel === c); return r ? new Date(r.at).toISOString() : null; };
  const has = (...k: string[]) => k.filter((n) => !process.env[n]?.trim());
  return { channels: [
    { id: 'whatsapp', name: 'WhatsApp', real: whatsappReady() || twilioReady(), last: last('whatsapp'), missing: has('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM') },
    { id: 'email', name: 'Email', real: emailReady(), last: last('email'), missing: has('RESEND_API_KEY', 'RESEND_WEBHOOK_SECRET', 'RESEND_INBOX') },
    { id: 'sms', name: 'SMS', real: smsReady() || twilioSmsReady(), connect: smsReady() || twilioSmsReady(), last: last('sms'), missing: has('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_SMS_FROM') },
    { id: 'relay', name: 'Call relay', real: !has('TURN_KEY_ID', 'TURN_KEY_API_TOKEN').length, last: null, missing: has('TURN_KEY_ID', 'TURN_KEY_API_TOKEN') },
    { id: 'ai', name: 'AI', real: !has('GEMINI_API_KEY').length, last: null, missing: has('GEMINI_API_KEY') },
  ] };
});

/** Points the college's SMS number at this CRM. */
export const POST = guarded({ roles: ['manager'], action: 'control.channels.connect' }, async () => {
  if (!smsReady()) {
    if (!twilioSmsReady()) return badInput('Add the SMS settings first.');
    return (await connectTwilioSms(`${publicUrl()}/api/webhooks/twilio`)) ? { ok: true } : badInput('Twilio did not accept this. Check the account ID, token and number.');
  }
  const ok = await connectSms(`${publicUrl()}/api/webhooks/sms-gate`);
  return ok ? { ok: true } : badInput('The phone app did not accept this. Check its user name and password.');
});
