import { getDb, type DbClient } from '../db.ts';
import { blindIndex, sealContact, sealText } from '../vault/index.ts';
import { redact, type FoundContact } from '@contracts/redact.ts';
import type { AgeBand, Channel, InboundEvent, Route } from '@contracts/edu-crm.ts';

export type InboundResult =
  | { status: 'duplicate'; eventId: null; leadId: null }
  | { status: 'created' | 'matched' | 'possible_match'; eventId: string; leadId: string };

const VALID_CHANNELS = new Set<Exclude<Channel, 'system'>>([
  'call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin',
]);

function defaultRouteForChannel(channel: Exclude<Channel, 'system'>): Route {
  switch (channel) {
    case 'call':
    case 'video':
      return 'browser';
    case 'whatsapp':
      return 'whatsapp_in';
    case 'sms':
      return 'sms';
    case 'email':
      return 'email';
    case 'webchat':
      return 'webchat';
    case 'walkin':
      return 'walkin';
  }
}

function normaliseWords(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[^a-z\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2)
  );
}

/**
 * Simple name comparison for shared-phone detection (families share phones).
 * Returns true if the names clearly differ (no shared significant words).
 */
function namesClearlyDiffer(existingName: string, incomingName: string): boolean {
  const a = normaliseWords(existingName);
  const b = normaliseWords(incomingName);
  if (a.size === 0 || b.size === 0) return false;
  for (const w of a) {
    if (b.has(w)) return false;
  }
  return true;
}

export interface IngestOptions {
  course?: string;
  city?: string | null;
  language?: string;
  ageBand?: AgeBand;
  consent?: 'pending' | 'given' | 'withdrawn';
  consentBy?: 'self' | 'parent' | null;
}

/**
 * Core inbound pipeline (owner connection only):
 * 1. Check duplicate provider_event_id
 * 2. Match student by blind index (create separate lead with possible_match note if name clearly differs)
 * 3. Seal sender contact + any contacts discovered inside the text via redact()
 * 4. Store safe_text (redacted) and raw_ciphertext (sealed with per-lead vault key)
 * 5. Append to timeline_events
 */
export async function ingestInboundEvent(
  event: InboundEvent,
  opts: IngestOptions = {}
): Promise<InboundResult> {
  if (!VALID_CHANNELS.has(event.channel)) {
    throw new Error(`Unsupported channel: ${event.channel}`);
  }
  if (!event.providerEventId || !event.from?.kind || !event.from?.value) {
    throw new Error('Invalid inbound event payload');
  }

  const db = await getDb();
  return db.withTransaction(async (tx) => {
    return ingestInboundEventTx(tx, event, opts);
  });
}

export async function ingestInboundEventTx(
  tx: DbClient,
  event: InboundEvent,
  opts: IngestOptions = {}
): Promise<InboundResult> {
  // 1. Drop duplicates immediately
  const dup = await tx.query<{ id: string }>(
    `SELECT id FROM timeline_events WHERE provider_event_id = $1 LIMIT 1`,
    [event.providerEventId]
  );
  if (dup.rows[0]) {
    return { status: 'duplicate', eventId: null, leadId: null };
  }

  // 2. Match student by blind index of sender contact
  const index = blindIndex(event.from.kind, event.from.value);
  const matchRes = await tx.query<{ lead_id: string; display_name: string }>(
    `SELECT c.lead_id, l.display_name
     FROM contacts c
     JOIN leads l ON l.id = c.lead_id
     WHERE c.blind_index = $1 AND l.erasure_requested_at IS NULL
     ORDER BY l.created_at DESC
     LIMIT 1`,
    [index]
  );

  let leadId: string;
  let status: 'created' | 'matched' | 'possible_match';
  let possibleMatchOf: string | null = null;

  const existing = matchRes.rows[0];
  const incomingName = event.name?.trim();

  if (existing && (!incomingName || !namesClearlyDiffer(existing.display_name, incomingName))) {
    leadId = existing.lead_id;
    status = 'matched';
  } else {
    if (existing) {
      possibleMatchOf = existing.lead_id;
      status = 'possible_match';
    } else {
      status = 'created';
    }

    const displayName = incomingName || 'Unknown Applicant';
    const course = opts.course?.trim() || 'General Inquiry';
    const city = opts.city?.trim() || null;
    const language = opts.language?.trim() || 'English';
    const ageBand: AgeBand = opts.ageBand ?? 'unknown';
    const consent = opts.consent ?? (ageBand === 'adult' ? 'given' : 'pending');
    const consentBy = opts.consentBy ?? (ageBand === 'adult' && consent === 'given' ? 'self' : null);

    // Assign default counsellor by fewest open leads (allocation module joins in Phase 2)
    const ownerRes = await tx.query<{ id: string; team_id: string | null }>(
      `SELECT u.id, u.team_id
       FROM users u
       WHERE u.role = 'counsellor' AND u.active = true
       ORDER BY (
         SELECT count(*) FROM leads l WHERE l.owner_id = u.id AND l.stage NOT IN ('enrolled', 'dropped')
       ) ASC, u.id ASC
       LIMIT 1`
    );
    const owner = ownerRes.rows[0];

    const newLead = await tx.query<{ id: string }>(
      `INSERT INTO leads (
         display_name, course, city, language, source, stage,
         owner_id, team_id, age_band, consent, consent_by, first_response_due
       ) VALUES ($1, $2, $3, $4, $5, 'new', $6, $7, $8, $9, $10, now() + interval '15 minutes')
       RETURNING id`,
      [displayName, course, city, language, event.channel, owner?.id ?? null, owner?.team_id ?? null, ageBand, consent, consentBy]
    );
    leadId = newLead.rows[0].id;
  }

  // 3. Seal sender contact
  await sealContact(tx, leadId, {
    kind: event.from.kind,
    value: event.from.value,
    relation: 'student',
  });

  // 4. Redact free text & seal every discovered contact inside the message
  const rawText = typeof event.text === 'string' ? event.text : '';
  const discovered: { token: string; contact: FoundContact }[] = [];
  const placeholderText = redact(rawText, (c) => {
    const token = `__EDU_FOUND_${discovered.length}__`;
    discovered.push({ token, contact: c });
    return token;
  });

  let safeText = placeholderText;
  for (const item of discovered) {
    const relation = /papa|father|dad|पिता/i.test(rawText)
      ? 'father'
      : /mummy|mother|mom|माँ/i.test(rawText)
        ? 'mother'
        : 'mentioned';
    const contactId = await sealContact(tx, leadId, {
      kind: item.contact.kind,
      value: item.contact.value,
      relation,
    });
    safeText = safeText.replace(item.token, `{{contact:${contactId}}}`);
  }

  const rawCiphertext = await sealText(tx, leadId, rawText);
  const route = defaultRouteForChannel(event.channel);
  const occurredAt = event.occurredAt && !Number.isNaN(Date.parse(event.occurredAt))
    ? new Date(event.occurredAt).toISOString()
    : new Date().toISOString();

  // 5. Append to timeline_events
  const evRes = await tx.query<{ id: string }>(
    `INSERT INTO timeline_events (
       lead_id, channel, direction, safe_text, raw_ciphertext, meta, actor_id, route, cost_inr, provider_event_id, occurred_at
     ) VALUES ($1, $2, 'in', $3, $4, $5::jsonb, NULL, $6, 0, $7, $8::timestamptz)
     ON CONFLICT (provider_event_id) DO NOTHING
     RETURNING id`,
    [
      leadId,
      event.channel,
      safeText,
      rawCiphertext,
      JSON.stringify(event.meta ?? {}),
      route,
      event.providerEventId,
      occurredAt,
    ]
  );

  if (!evRes.rows[0]) {
    return { status: 'duplicate', eventId: null, leadId: null };
  }

  if (possibleMatchOf) {
    await tx.query(
      `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, route, cost_inr)
       VALUES ($1, 'system', 'internal', $2, $3::jsonb, 'internal', 0)`,
      [
        leadId,
        'Possible match: same contact number/email as another applicant with a different name. Please review before merging.',
        JSON.stringify({ possibleMatchOf }),
      ]
    );
  }

  return { status, eventId: evRes.rows[0].id, leadId };
}
