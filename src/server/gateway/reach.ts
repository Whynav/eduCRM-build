import type { DbClient } from '../db.ts';
import type { AgeBand, Channel, Consent } from '@contracts/edu-crm.ts';
import type { RouteContext } from './routes.ts';

type Contact = { id: string; kind: 'phone' | 'email'; masked: string };
/** Loads what decides how a student can be reached, through the caller's own row scope. Null means not theirs. */
export async function loadReach(tx: DbClient, asOwner: <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>, leadId: string, contactId?: string) {
  const lead = (await tx.query<{ id: string; stage: string; age_band: AgeBand; consent: Consent }>(
    `SELECT id, stage, age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL`, [leadId]
  )).rows[0];
  if (!lead) return null;
  const contacts = (await tx.query<Contact>(`SELECT id, kind, masked FROM contacts WHERE lead_id = $1 ORDER BY created_at`, [leadId])).rows;
  const contact = contactId ? contacts.find((c) => c.id === contactId) : undefined;
  if (contactId && !contact) return null;
  const last = (await tx.query<{ channel: Channel }>(
    `SELECT channel FROM timeline_events WHERE lead_id = $1 AND direction = 'in' AND channel IN ('whatsapp','sms','email','webchat')
     ORDER BY occurred_at DESC LIMIT 1`, [leadId]
  )).rows[0];
  const chat = await asOwner(async (o) => (await o.query<{ id: string }>(
    `SELECT id FROM chat_sessions WHERE lead_id = $1 AND last_seen_at > now() - interval '30 seconds' ORDER BY last_seen_at DESC LIMIT 1`, [leadId]
  )).rows[0]);
  const pool = contact ? [contact] : contacts;
  const route: RouteContext = {
    hasPhone: pool.some((c) => c.kind === 'phone'), hasEmail: pool.some((c) => c.kind === 'email'),
    ageBand: lead.age_band, consent: lead.consent, chatOpen: Boolean(chat), lastChannel: last?.channel ?? null,
  };
  return { lead, contacts, contact, chatId: chat?.id ?? null, route };
}
