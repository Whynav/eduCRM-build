import type { DbClient } from '../db.ts';
import { blindIndex, sealContact, sealText } from '../vault/index.ts';
import { findContacts, HIDDEN, plain, redact, type FoundContact } from '@contracts/redact.ts';
import type { AgeBand, Channel, Consent, InboundEvent, Route } from '@contracts/edu-crm.ts';
import { assignLead } from '../allocation/index.ts';
import { replyDue, tenAm } from '@contracts/hours.ts';
import { parseContact, parseObject, str } from './input.ts';
import { verifyWebhookSignature } from './signature.ts';

export const CHANNELS = ['call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin'] as const satisfies readonly Exclude<Channel, 'system'>[];
type InChannel = (typeof CHANNELS)[number];
export const isChannel = (v: unknown): v is InChannel => CHANNELS.includes(v as InChannel);

/** A student who rings us does it on WhatsApp, which is free. Messages arrive on the channel's own route. */
const ROUTE: Record<InChannel, Route> = {
  call: 'whatsapp_in', whatsapp: 'whatsapp', sms: 'sms', email: 'email', webchat: 'webchat', video: 'browser', walkin: 'walkin',
};

export type Received = { status: 'accepted' | 'duplicate' } | { error: 'bad_signature' | 'invalid_payload'; code: 401 | 400 };

/**
 * The one door for provider events, real or simulated: signature, shape, then ingest.
 * Takes the caller's transaction, because the local database allows only one at a time.
 */
export async function receiveWebhook(tx: DbClient, channel: string, rawBody: string | null, signature: string | null): Promise<Received> {
  if (rawBody === null || !verifyWebhookSignature(rawBody, signature)) return { error: 'bad_signature', code: 401 };
  const b = parseObject(rawBody);
  const from = (b?.from ?? {}) as Record<string, unknown>;
  const kind = from.kind === 'email' ? 'email' : from.kind === 'phone' ? 'phone' : null;
  const value = kind && parseContact(kind, str(from.value, 200));
  const id = str(b?.providerEventId, 200);
  // The channel is inside the signed body, so a signed SMS can't be replayed as a walk-in.
  if (!b || !isChannel(channel) || b.channel !== channel || !id || !kind || !value || typeof b.text !== 'string') {
    return { error: 'invalid_payload', code: 400 };
  }
  const meta = (b.meta ?? {}) as Record<string, unknown>;
  const done = await ingest(tx, {
    providerEventId: `${channel}:${id}`, channel, from: { kind, value }, name: str(b.name, 80) || undefined, text: str(b.text, 8000),
    occurredAt: str(b.occurredAt, 40),
    meta: {
      ...(Number(meta.durationSec) > 0 ? { durationSec: Math.min(Math.round(Number(meta.durationSec)), 86_400) } : {}),
      ...(str(meta.subject, 200) ? { subject: str(meta.subject, 200) } : {}),
      ...(meta.simulated === true ? { simulated: true } : {}),
    },
  });
  return { status: done.status === 'duplicate' ? 'duplicate' : 'accepted' };
}

export interface ApplicantDetails {
  course?: string; city?: string; language?: string; ageBand?: AgeBand; consentGiven?: boolean;
  /** Other contacts the student gave for themselves. */
  also?: { kind: 'phone' | 'email'; value: string }[];
  /** The code in the link they followed. Only a new student gets one, so the first link that brought them keeps the credit. */
  cameFrom?: string;
}
export type Ingested = { status: 'duplicate' } | { status: 'created' | 'matched' | 'possible_match'; eventId: string; leadId: string };

const words = (name: string) => new Set(name.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 1));
/** True unless both names are known and share no word. Families share phones, so a clear difference means another student. */
function couldBeSame(a: string, b: string): boolean {
  const x = words(a), y = words(b);
  return !x.size || !y.size || a === UNKNOWN || b === UNKNOWN || [...x].some((w) => y.has(w));
}
const UNKNOWN = 'New student';

function relationIn(text: string): string {
  if (/(?:\b(?:papa|father|dad|daddy|pitaji)\b)|पिता|पापा/iu.test(text)) return 'father';
  if (/(?:\b(?:mummy|mother|mom|mum|maa)\b)|माँ|मम्मी/iu.test(text)) return 'mother';
  // “My number is…”, in the languages we read. “My uncle’s number” stays someone else’s.
  if (/(?:\b(?:my|mera|meri)\s+(?:number|no\.?|phone|mobile|whats\s?app|email|e-mail)\b)|मेरा\s+(?:नंबर|नम्बर|फोन|मोबाइल)|माझा\s+नंबर|আমার\s+(?:নম্বর|নাম্বার)|મારો\s+નંબર|என்\s+(?:எண்|நம்பர்)|నా\s+నంబర్|ನನ್ನ\s+ನಂಬರ್|ਮੇਰਾ\s+ਨੰਬਰ/iu.test(text)) return 'student';
  return 'mentioned';
}

/**
 * Match or create the student, seal every contact, redact, append to the one timeline. Owner connection only.
 * `openLeadId` is for an open web chat, where the student is already known.
 */
export async function ingest(tx: DbClient, event: InboundEvent, details: ApplicantDetails = {}, openLeadId?: string): Promise<Ingested> {
  const dup = await tx.query(`SELECT 1 AS x FROM timeline_events WHERE provider_event_id = $1`, [event.providerEventId]);
  if (dup.rows[0]) return { status: 'duplicate' };

  const who = openLeadId ? { leadId: openLeadId, status: 'matched' as const } : await findOrCreate(tx, event, details);
  const { leadId } = who;

  // A student could type our own placeholder, so break it before we add real ones.
  const text = event.text.replace(/\{\{\s*contact:/gi, '(');
  const found: FoundContact[] = [];
  redact(text, (c) => { found.push(c); return ''; });
  const ids = new Map<string, string>();
  const relation = relationIn(text);
  for (const c of found) if (!ids.has(c.value)) ids.set(c.value, await sealContact(tx, leadId, { ...c, relation }));
  const safeText = redact(text, (c) => `{{contact:${ids.get(c.value)}}}`);

  // Stop means stop, on any channel, without a link or a form.
  const stop = event.channel !== 'call' && event.channel !== 'video' && STOP.test(event.text.trim());

  // Subjects are sealed here, in the one place every channel passes through.
  const meta = { ...event.meta, ...(event.meta?.subject ? { subject: redact(event.meta.subject, () => '••••') } : {}) };
  const at = Date.parse(event.occurredAt), now = Date.now();
  const res = await tx.query<{ id: string }>(
    `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, raw_ciphertext, meta, route, provider_event_id, occurred_at)
     VALUES ($1, $2, 'in', $3, $4, $5::jsonb, $6, $7, $8) RETURNING id`,
    [
      leadId, event.channel, safeText, await sealText(tx, leadId, event.text), JSON.stringify(meta), ROUTE[event.channel],
      event.providerEventId, new Date(Number.isFinite(at) ? Math.min(at, now) : now).toISOString(),
    ]
  );
  await sealSplitNumber(tx, leadId, res.rows[0].id, relation);
  // Someone from an imported list has written to us: now a first reply is due.
  await tx.query(`UPDATE leads SET first_response_due = $2 WHERE id = $1 AND first_response_due IS NULL AND first_response_at IS NULL`, [leadId, replyDue().toISOString()]);
  if (stop) {
    await tx.query(`UPDATE leads SET consent = 'withdrawn', consent_by = NULL, next_action_at = NULL WHERE id = $1`, [leadId]);
    await systemEvent(tx, leadId, 'Asked us to stop. No one can contact this student now.');
  }
  if ('sameContactAs' in who && who.sameContactAs) {
    await systemEvent(tx, leadId, 'Possible match: another student uses the same contact under a different name. Often a brother or sister on the same phone. Ask which one you are speaking to.', { possibleMatchOf: who.sameContactAs });
  }
  return { status: who.status, eventId: res.rows[0].id, leadId };
}

const STOP = /^(?:please\s+)?(?:stop|unsubscribe|opt\s?-?out|remove me|do(?:n['’]?t| not) (?:contact|call|message|text) me(?: again)?|band karo|mat karo|message mat karo|call mat karo|बंद करो|मत करो|रोको)[\s.!]*$/iu;

/** "98765" in one message and "43210" in the next is still a number. Looks back over the last few minutes and seals both halves. */
async function sealSplitNumber(tx: DbClient, leadId: string, eventId: string, relation: string): Promise<void> {
  const { rows } = await tx.query<{ id: string; safe_text: string }>(
    `SELECT id, safe_text FROM timeline_events WHERE lead_id = $1 AND direction = 'in' AND occurred_at > now() - interval '10 minutes' ORDER BY occurred_at DESC, (id = $2) DESC LIMIT 5`, [leadId, eventId]);
  const parts = rows.reverse();
  if (parts.length < 2 || !/[\p{L}\p{Nd}]/u.test(parts.at(-1)!.safe_text)) return;
  let whole = '';
  const at = parts.map((p) => { const start = whole.length; whole += `${plain(p.safe_text)}\n`; return { id: p.id, start, end: whole.length - 1 }; });
  const last = at.at(-1)!;
  for (const s of findContacts(whole).reverse()) {
    if (s.contact?.kind !== 'phone' || s.start >= last.start || s.end <= last.start) continue; // only a number that crosses into the new message
    const token = `{{contact:${await sealContact(tx, leadId, { ...s.contact, relation })}}}`;
    for (const p of at) {
      if (s.end <= p.start || s.start >= p.end) continue;
      const text = whole.slice(p.start, Math.max(p.start, s.start)) + (p.id === last.id ? token : '••••') + whole.slice(Math.min(p.end, s.end), p.end);
      await tx.query(`UPDATE timeline_events SET safe_text = $2 WHERE id = $1`, [p.id, text]);
    }
    return;
  }
}

const unnumbered = (t?: string) => (t ? redact(t, () => ' ').replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim() || undefined : undefined);

async function findOrCreate(tx: DbClient, event: InboundEvent, details: ApplicantDetails) {
  const index = blindIndex(event.from.kind, event.from.value);
  // Two first messages at the same moment must not create the same student twice.
  await tx.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 7))`, [index]);
  const known = (await tx.query<{ id: string; display_name: string }>(
    `SELECT l.id, l.display_name FROM contacts c JOIN leads l ON l.id = c.lead_id
     WHERE c.blind_index = $1 AND l.erasure_requested_at IS NULL ORDER BY l.created_at DESC`,
    [index]
  )).rows;
  // A name, city or course is shown to staff too, so a number hidden there is taken out as well.
  const name = unnumbered(event.name) ?? '';
  details = { ...details, city: unnumbered(details.city), course: unnumbered(details.course) };
  const match = known.find((l) => !name || couldBeSame(l.display_name, name));
  const leadId = match?.id ?? (await createLead(tx, name || UNKNOWN, event.channel, details));
  if (match) await fillGaps(tx, match.id, name, details);
  await sealContact(tx, leadId, { ...event.from, relation: 'student' });
  for (const c of details.also ?? []) await sealContact(tx, leadId, { ...c, relation: 'student' });
  const status = match ? ('matched' as const) : known[0] ? ('possible_match' as const) : ('created' as const);
  return { leadId, status, sameContactAs: match ? undefined : known[0]?.id };
}

export type ImportRow = { name: string; phone: string | null; email: string | null; parentPhone: string | null; course: string; city: string; language: string; note: string };
/** Calls each counsellor gets a day from an imported list, so 500 old names don't all turn overdue at once. */
const IMPORTS_A_DAY = 20;

/** One row of a manager's spreadsheet. Sealed, matched and shared out like any other student. Consent is not assumed: it stays pending. */
export async function importLead(tx: DbClient, row: ImportRow): Promise<{ leadId: string; isNew: boolean; ownerName: string | null }> {
  const from = row.phone ? { kind: 'phone' as const, value: row.phone } : { kind: 'email' as const, value: row.email! };
  const who = await findOrCreate(tx, { providerEventId: '', channel: 'import', name: row.name, from, text: '', occurredAt: '' } as unknown as InboundEvent, {
    course: row.course, city: row.city, language: row.language, also: row.phone && row.email ? [{ kind: 'email', value: row.email }] : [],
  });
  const { leadId } = who, isNew = who.status !== 'matched';
  if (row.parentPhone && row.parentPhone !== row.phone) await sealContact(tx, leadId, { kind: 'phone', value: row.parentPhone, relation: 'parent' });
  let note = '';
  if (row.note) {
    const found: FoundContact[] = [], clean = row.note.replace(/\{\{\s*contact:/gi, '(');
    redact(clean, (c) => { found.push(c); return ''; });
    const ids = new Map<string, string>();
    for (const c of found) if (!ids.has(c.value)) ids.set(c.value, await sealContact(tx, leadId, { ...c, relation: relationIn(clean) }));
    note = ` Note: ${redact(clean, (c) => `{{contact:${ids.get(c.value)}}}`)}`;
  }
  if (isNew || note) await systemEvent(tx, leadId, `${isNew ? 'Added from' : 'Also in'} a spreadsheet.${note}`);
  const owner = (await tx.query<{ owner_id: string | null; name: string | null }>(`SELECT l.owner_id, u.name FROM leads l LEFT JOIN users u ON u.id = l.owner_id WHERE l.id = $1`, [leadId])).rows[0];
  if (isNew) {
    const waiting = (await tx.query<{ n: number }>(`SELECT count(*)::int AS n FROM leads WHERE owner_id = $1 AND source = 'import' AND stage = 'new' AND next_action_at > now()`, [owner.owner_id])).rows[0].n;
    await tx.query(`UPDATE leads SET first_response_due = NULL, next_action_at = $2 WHERE id = $1`, [leadId, tenAm(1 + Math.floor(waiting / IMPORTS_A_DAY)).toISOString()]);
  }
  return { leadId, isNew, ownerName: owner.name };
}

export async function systemEvent(tx: DbClient, leadId: string, text: string, meta: Record<string, unknown> = {}, actorId: string | null = null) {
  await tx.query(
    `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, route, actor_id) VALUES ($1, 'system', 'internal', $2, $3::jsonb, 'internal', $4)`,
    [leadId, text, JSON.stringify(meta), actorId]
  );
}

/** Consent counts only when the person ticked the box and is an adult. A child needs a parent, which is a separate step. */
function consentFor(d: ApplicantDetails): { consent: Consent; by: 'self' | null } {
  return d.ageBand === 'adult' && d.consentGiven ? { consent: 'given', by: 'self' } : { consent: 'pending', by: null };
}

async function createLead(tx: DbClient, name: string, source: Channel, d: ApplicantDetails): Promise<string> {
  const c = consentFor(d);
  const res = await tx.query<{ id: string }>(
    `INSERT INTO leads (display_name, course, city, language, source, age_band, consent, consent_by, first_response_due, came_from)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, (SELECT id FROM lead_sources WHERE code = $10)) RETURNING id`,
    [name, d.course || 'Not said yet', d.city || null, d.language || 'English', source, d.ageBand ?? 'unknown', c.consent, c.by, replyDue().toISOString(), d.cameFrom ?? null]
  );
  await assignLead(tx, res.rows[0].id);
  return res.rows[0].id;
}

/** A form can fill what we didn't know. It can mark a student as under 18, but never turn an under-18 into an adult. */
async function fillGaps(tx: DbClient, leadId: string, name: string, d: ApplicantDetails) {
  if (name) await tx.query(`UPDATE leads SET display_name = $2 WHERE id = $1 AND display_name = $3`, [leadId, name, UNKNOWN]);
  if (d.course) await tx.query(`UPDATE leads SET course = $2 WHERE id = $1 AND course = 'Not said yet'`, [leadId, d.course]);
  if (d.ageBand === 'minor') {
    await tx.query(`UPDATE leads SET age_band = 'minor', consent = 'pending', consent_by = NULL WHERE id = $1 AND age_band <> 'minor'`, [leadId]);
  } else if (d.ageBand === 'adult') {
    const c = consentFor(d);
    await tx.query(
      `UPDATE leads SET age_band = 'adult', consent = CASE WHEN consent = 'pending' THEN $2 ELSE consent END,
         consent_by = CASE WHEN consent = 'pending' THEN $3 ELSE consent_by END WHERE id = $1 AND age_band <> 'minor'`,
      [leadId, c.consent, c.by]
    );
  }
}
