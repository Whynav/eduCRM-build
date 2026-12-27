import crypto from 'node:crypto';
import type { DbClient } from '../db.ts';

/** The only code that may encrypt, decrypt or index a contact. Callers pass the server's owner connection, never app_user. */
export type ContactKind = 'phone' | 'email';

function envKey(name: 'VAULT_KEY' | 'INDEX_KEY'): Buffer {
  const key = Buffer.from(process.env[name] ?? '', 'base64');
  if (key.length !== 32) throw new Error(`${name} must be 32 bytes, base64`);
  return key;
}
function encrypt(data: Buffer, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(data), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}
function decrypt(box: string, key: Buffer): Buffer {
  const [iv, tag, enc] = box.split('.').map((p) => Buffer.from(p, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]);
}

export function normaliseContact(kind: ContactKind, value: string): string {
  if (kind === 'email') return value.trim().toLowerCase();
  const digits = value.replace(/\D/g, '').replace(/^(?:0091|91|0)(?=\d{10}$)/, '');
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
}
export function blindIndex(kind: ContactKind, value: string): string {
  return crypto.createHmac('sha256', envKey('INDEX_KEY')).update(`${kind}:${normaliseContact(kind, value)}`).digest('hex');
}
export function maskContact(kind: ContactKind, value: string): string {
  const v = normaliseContact(kind, value);
  if (kind === 'phone') return `••••${v.slice(-4)}`;
  const [local, domain] = v.split('@');
  return `${local[0]}•••@${domain}`;
}

async function leadKey(tx: DbClient, leadId: string, create: boolean): Promise<Buffer> {
  if (create) {
    await tx.query(`INSERT INTO vault_keys (lead_id, wrapped_key) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
      leadId, encrypt(crypto.randomBytes(32), envKey('VAULT_KEY')),
    ]);
  }
  const res = await tx.query<{ wrapped_key: string }>(`SELECT wrapped_key FROM vault_keys WHERE lead_id = $1`, [leadId]);
  if (!res.rows[0]) throw new Error('Vault key is gone: this student was erased');
  return decrypt(res.rows[0].wrapped_key, envKey('VAULT_KEY'));
}

/** Stores a contact, or finds it if this student already has it. Returns the id the browser may see. */
export async function sealContact(
  tx: DbClient, leadId: string, c: { kind: ContactKind; value: string; relation?: string }
): Promise<string> {
  const value = normaliseContact(c.kind, c.value), index = blindIndex(c.kind, c.value);
  const key = await leadKey(tx, leadId, true);
  const res = await tx.query<{ id: string }>(
    `INSERT INTO contacts (lead_id, kind, relation, ciphertext, blind_index, masked) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (lead_id, blind_index) DO UPDATE SET masked = excluded.masked,
       relation = CASE WHEN contacts.relation = 'mentioned' THEN excluded.relation ELSE contacts.relation END RETURNING id`,
    [leadId, c.kind, c.relation ?? 'student', encrypt(Buffer.from(value, 'utf8'), key), index, maskContact(c.kind, value)]
  );
  return res.rows[0].id;
}
/** For the gateway's outgoing call only. Never return, log or store the result. */
export async function openContact(tx: DbClient, contactId: string): Promise<string> {
  const res = await tx.query<{ lead_id: string; ciphertext: string }>(`SELECT lead_id, ciphertext FROM contacts WHERE id = $1`, [contactId]);
  if (!res.rows[0]) throw new Error('Contact not found');
  return decrypt(res.rows[0].ciphertext, await leadKey(tx, res.rows[0].lead_id, false)).toString('utf8');
}
export async function sealText(tx: DbClient, leadId: string, text: string): Promise<string> {
  return encrypt(Buffer.from(text, 'utf8'), await leadKey(tx, leadId, true));
}
