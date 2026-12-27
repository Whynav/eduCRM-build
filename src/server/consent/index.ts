import crypto from 'node:crypto';
import type { DbClient } from '../db.ts';
import { publicUrl } from '../gateway/adapter.ts';
import { adapterFor, notSent } from '../gateway/channels.ts';
import { openContact } from '../vault/index.ts';
import { RATE } from '../gateway/routes.ts';
import type { Route } from '@contracts/edu-crm.ts';

export type ConsentTokenPayload = {
  leadId: string;
  role: 'student' | 'parent';
  exp: number;
};

/** The provider refused the message. Nothing was saved. */
export class NotSent extends Error {}

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function secret(): string {
  const s = process.env.WEBHOOK_SECRET || process.env.AUDIT_KEY;
  if (!s) throw new Error('Consent signing secret not configured');
  return `consent:${s}`;
}

export function createConsentToken(leadId: string, role: 'student' | 'parent'): string {
  const payload: ConsentTokenPayload = {
    leadId,
    role,
    exp: Date.now() + TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyConsentToken(token: string): ConsentTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  if (!body || !sig) return null;

  let expected: string;
  try {
    expected = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  } catch {
    return null;
  }
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as ConsentTokenPayload;
    if (!parsed.leadId || (parsed.role !== 'student' && parsed.role !== 'parent')) return null;
    if (!Number.isFinite(parsed.exp) || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Sends the link to the student or a parent. Staff never see it: whoever holds the link can give consent,
 * so a counsellor who could open it could approve a child themselves.
 */
export async function sendConsentLink(
  tx: DbClient, leadId: string, actorId: string | null, to: 'student' | 'parent', chosen: { route: Route; chatId?: string | null; masked: string; contactId: string; pretend?: boolean }
): Promise<number> {
  const link = `/consent/${createConsentToken(leadId, to)}`;
  const costInr = RATE[chosen.route];
  const sent = await (await adapterFor(tx, chosen.route, chosen.contactId, chosen.pretend)).send({
    route: chosen.route, toPlaintext: chosen.route === 'webchat' ? '' : await openContact(tx, chosen.contactId), masked: chosen.masked,
    text: `The admissions office needs your permission before it can reply. Please confirm here: ${publicUrl()}${link}`,
  });
  if (sent.status === 'failed') throw new NotSent(notSent(chosen.route));
  await tx.query(
    `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, actor_id, route, cost_inr) VALUES ($1, $2, 'out', $3, $4::jsonb, $5, $2, $6)`,
    [
      leadId, chosen.route, to === 'parent' ? 'Asked a parent for permission to contact this student.' : 'Asked the student for their age and permission.',
      JSON.stringify({ consentRequest: true, linkFor: to, joinUrl: link, simulated: sent.simulated, ...(chosen.chatId ? { chatId: chosen.chatId } : {}) }), actorId, costInr,
    ]
  );
  return costInr;
}
