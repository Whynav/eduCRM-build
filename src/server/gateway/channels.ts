import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { DbClient } from '../db.ts';
import type { Channel, Route } from '@contracts/edu-crm.ts';
import { blindIndex } from '../vault/index.ts';
import { getAdapter, type ChannelAdapter, type SendResult } from './adapter.ts';
import { ingest } from './inbound.ts';
import { parseContact, parseObject, str } from './input.ts';
import { twilio, twilioReady, twilioSmsReady } from './twilio.ts';
import { cloud, whatsappReady } from './whatsapp.ts';

/** Real email and SMS. Same rule as WhatsApp: with the keys a channel is real, without them it is simulated and says so. */
const env = (k: string) => process.env[k]?.trim() || '';
export const emailReady = () => Boolean(env('RESEND_API_KEY') && env('RESEND_WEBHOOK_SECRET'));
export const smsReady = () => Boolean(env('SMS_GATE_USER') && env('SMS_GATE_PASSWORD') && env('SMS_GATE_SIGNING_KEY'));
const RESEND = () => env('RESEND_API') || 'https://api.resend.com';
const SMS = () => env('SMS_GATE_API') || 'https://api.sms-gate.app/3rdparty/v1';
const basic = () => `Basic ${Buffer.from(`${env('SMS_GATE_USER')}:${env('SMS_GATE_PASSWORD')}`).toString('base64')}`;

async function post(name: string, url: string, auth: string, body: object): Promise<SendResult> {
  try {
    const res = await fetch(url, { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    if (res.ok) return { status: 'sent', simulated: false };
    console.warn(`[${name}] refused: http ${res.status}`); // never the address or the text
  } catch { console.warn(`[${name}] no answer`); }
  return { status: 'failed', simulated: false };
}
/** Resend without our own domain can write only to its account's owner. A mailbox, such as Gmail with an app password, can write to anyone. Answers still come back to the CRM. */
const mailbox = () => Boolean(env('SMTP_USER') && env('SMTP_PASSWORD'));
const smtp: ChannelAdapter = {
  async send({ toPlaintext, text }) {
    try {
      const host = env('SMTP_HOST') || 'smtp.gmail.com', port = Number(env('SMTP_PORT')) || 465, here = host === '127.0.0.1';
      const mail = nodemailer.createTransport({ host, port, secure: port === 465, requireTLS: !here, ignoreTLS: here, auth: { user: env('SMTP_USER'), pass: env('SMTP_PASSWORD').replace(/\s/g, '') }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000 });
      await mail.sendMail({ from: { name: 'Admissions', address: env('SMTP_USER') }, to: toPlaintext, ...(env('RESEND_INBOX') ? { replyTo: env('RESEND_INBOX') } : {}), subject: 'Your admission query', text });
      return { status: 'sent', simulated: false };
    } catch (e) { console.warn(`[email] mailbox refused: ${(e as { code?: string }).code ?? 'unknown'}`); } // never the address or the text
    return { status: 'failed', simulated: false };
  },
};
/** Why a message did not go, in words staff can act on. */
export function notSent(route: Route): string {
  if (route === 'email' && !mailbox() && !env('RESEND_FROM')) return 'Not sent. This free email account can only reply to its owner’s address. Use another channel, or connect a mailbox.';
  return `Not sent. ${{ whatsapp: 'WhatsApp', email: 'The email service', sms: 'The SMS service' }[route as string] ?? 'The provider'} did not accept it. Try again, or use another channel.`;
}
const email: ChannelAdapter = {
  send: ({ toPlaintext, text }) => post('email', `${RESEND()}/emails`, `Bearer ${env('RESEND_API_KEY')}`, {
    from: env('RESEND_FROM') || 'Admissions <onboarding@resend.dev>', to: [toPlaintext], ...(env('RESEND_INBOX') ? { reply_to: env('RESEND_INBOX') } : {}), subject: 'Your admission query', text,
  }),
};
/** Sends from the SIM of an Android phone in the office, through the open-source SMS Gateway app. */
const sms: ChannelAdapter = {
  send: ({ toPlaintext, text }) => post('sms', `${SMS()}/message`, basic(), { textMessage: { text: text.slice(0, 900) }, phoneNumbers: [toPlaintext] }),
};

/**
 * Real only when this very contact wrote to us on the same channel. For WhatsApp that must be within 24 hours, its own rule for replies.
 * A text may also go to a number that wrote to us on WhatsApp: it is the same proven number.
 * It also means an invented student's number or address can never be messaged by accident.
 */
export async function adapterFor(owner: DbClient, route: Route, contactId: string, pretend = false): Promise<ChannelAdapter> {
  if (pretend) return getAdapter(route);
  const real = route === 'whatsapp' && whatsappReady() ? cloud : route === 'whatsapp' && twilioReady() ? twilio : route === 'email' && emailReady() ? (mailbox() ? smtp : email) : route === 'sms' && smsReady() ? sms : route === 'sms' && twilioSmsReady() ? twilio : null;
  if (!real) return getAdapter(route);
  const wrote = await owner.query(
    `SELECT 1 AS x FROM timeline_events e JOIN contacts c ON c.lead_id = e.lead_id
     WHERE c.id = $1 AND (e.channel = $2 OR $2 = 'sms') AND e.meta->>'realFrom' = c.blind_index AND e.occurred_at > now() - ($3 || ' hours')::interval LIMIT 1`,
    [contactId, route, route === 'whatsapp' ? '24' : '720']);
  return wrote.rows[0] ? real : getAdapter(route);
}

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** Resend signs "id.time.body" with the secret after "whsec_". Old events are refused, so a copied one can't be replayed. */
export function resendSigned(raw: string, h: Headers): boolean {
  const id = h.get('svix-id'), ts = h.get('svix-timestamp'), sigs = h.get('svix-signature'), secret = env('RESEND_WEBHOOK_SECRET').replace(/^whsec_/, '');
  if (!id || !ts || !sigs || !secret || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const want = crypto.createHmac('sha256', Buffer.from(secret, 'base64')).update(`${id}.${ts}.${raw}`).digest('base64');
  return sigs.split(' ').some((s) => same(s.replace(/^v1,/, ''), want));
}
/** The app signs body + time with the key shown in its settings. */
export function smsSigned(raw: string, h: Headers): boolean {
  const ts = h.get('x-timestamp') ?? '', key = env('SMS_GATE_SIGNING_KEY');
  return Boolean(key && ts) && same((h.get('x-signature') ?? '').toLowerCase(), crypto.createHmac('sha256', key).update(raw + ts).digest('hex'));
}

/** Only what the student wrote this time, without the quoted conversation under it. */
export function newPart(text: string): string {
  const lines = text.replace(/\r/g, '').split('\n');
  const cut = lines.findIndex((l, i) => /^>/.test(l) || /^-{2,}\s*(original|forwarded) message/i.test(l) || /^on .{5,120}wrote:$/i.test(`${l} ${lines[i + 1] ?? ''}`.trim()) || /^on .{5,200}wrote:$/i.test(l.trim()));
  return (cut > 0 ? lines.slice(0, cut) : lines).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
export type RealEvent = { id: string; channel: 'email' | 'sms' | 'whatsapp'; kind: 'email' | 'phone'; value: string; name?: string; text: string; at: string; subject?: string; unverified?: boolean; /** The number belongs to the college only, so every text to it is for the college. */ collegeNumber?: boolean };

/** The webhook has no body text, so it is fetched here, before any database work starts. */
export async function readEmail(raw: string): Promise<RealEvent | null> {
  const b = parseObject(raw), id = str((b?.data as Record<string, unknown> | undefined)?.email_id, 100);
  if (b?.type !== 'email.received' || !/^[\w-]+$/.test(id)) return null;
  const res = await fetch(`${RESEND()}/emails/receiving/${id}`, { headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}` }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`could not read the email: http ${res.status}`);
  const m = (await res.json()) as { from?: string; subject?: string; text?: string | null; html?: string | null; created_at?: string; attachments?: unknown[]; authentication?: { dmarc?: string; dkim?: string } | null };
  const from = /^\s*(?:"?([^"<]*)"?\s*)?<([^>]+)>\s*$/.exec(m.from ?? ''), value = parseContact('email', (from?.[2] ?? m.from ?? '').trim());
  if (!value) return null;
  const body = newPart(m.text || (m.html ?? '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>|<\/(p|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  const files = m.attachments?.length ?? 0;
  return {
    id, channel: 'email', kind: 'email', value, name: str(from?.[1], 80) || undefined, subject: str(m.subject, 200) || undefined, at: m.created_at ?? '',
    text: `${body || str(m.subject, 200) || 'Empty email'}${files ? `\n(${files} file${files > 1 ? 's' : ''} attached, kept in the mailbox)` : ''}`.slice(0, 8000),
    // Anyone can write a false sender on an email. If the checks fail, the message is marked, not trusted.
    unverified: m.authentication?.dmarc === 'fail' || m.authentication?.dkim === 'fail' || undefined,
  };
}
export function readSms(raw: string): RealEvent | null {
  const b = parseObject(raw), p = (b?.payload ?? {}) as Record<string, unknown>, value = parseContact('phone', str(p.sender ?? p.phoneNumber, 30)), id = str(b?.id, 100);
  return b?.event === 'sms:received' && value && id && str(p.message, 1) ? { id, channel: 'sms', kind: 'phone', value, text: str(p.message, 4000), at: str(p.receivedAt, 40) } : null;
}

export async function receiveReal(tx: DbClient, e: RealEvent): Promise<'saved' | 'ignored'> {
  const index = blindIndex(e.kind, e.value);
  let text = e.text;
  if (e.channel === 'sms' && !e.collegeNumber) {
    // The phone also gets bank codes and personal texts. Keep a text only from a known student, or one that starts with the college's keyword.
    const word = env('SMS_KEYWORD') || 'EDU', starts = new RegExp(`^\\s*${word.replace(/\W/g, '')}\\b[\\s:,-]*`, 'i');
    const known = await tx.query(`SELECT 1 AS x FROM contacts WHERE blind_index = $1 LIMIT 1`, [index]);
    if (!starts.test(text) && !known.rows[0]) return 'ignored';
    text = text.replace(starts, '').trim() || 'Asked for admission details.';
  }
  await ingest(tx, {
    providerEventId: `${e.channel}:${e.id}`, channel: e.channel satisfies Channel, from: { kind: e.kind, value: e.value }, name: e.name, text, occurredAt: e.at,
    // A failed sender check also means we don't reply to that address for real.
    meta: { ...(e.unverified ? { unverified: true } : { realFrom: index }), ...(e.subject ? { subject: e.subject } : {}) },
  });
  return 'saved';
}

/** Tells the phone app where to send new texts. Safe to press again: our id is fixed. */
export async function connectSms(url: string): Promise<boolean> {
  return (await post('sms', `${SMS()}/webhooks`, basic(), { id: 'educrm', url, event: 'sms:received' })).status === 'sent';
}
