import crypto from 'node:crypto';
import type { DbClient } from '../db.ts';
import type { AuditRow, ChainCheck, DenyReason } from '@contracts/edu-crm.ts';

const GENESIS_PREV_HASH = '0'.repeat(64);
// Fixed 32-bit advisory lock key for serializing audit_log appends
const AUDIT_LOCK_ID = 73849201;

export interface AuditInput {
  actorId: string | null;
  deviceId: string | null;
  ip: string | null;
  action: string;
  outcome: 'allowed' | 'blocked';
  reason?: DenyReason | null;
  leadIds?: string[];
  detail?: Record<string, unknown>;
}

function getAuditKey(): string {
  const key = process.env.AUDIT_KEY;
  if (!key) {
    throw new Error('AUDIT_KEY is not configured');
  }
  return key;
}

/** JSON with sorted keys: jsonb does not keep key order, so a plain stringify would report false tampering. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableJson(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

export function computeAuditHash(
  auditKey: string,
  row: {
    seq: number | string;
    atIso: string;
    actorId: string | null;
    deviceId: string | null;
    ip: string | null;
    action: string;
    outcome: 'allowed' | 'blocked';
    reason: string | null;
    leadIds: string[];
    detail: Record<string, unknown>;
    prevHash: string;
  }
): string {
  const canonical = stableJson([
    String(row.seq),
    row.atIso,
    row.actorId ?? '',
    row.deviceId ?? '',
    row.ip ?? '',
    row.action,
    row.outcome,
    row.reason ?? '',
    row.leadIds,
    row.detail,
    row.prevHash,
  ]);
  return crypto.createHmac('sha256', auditKey).update(canonical).digest('hex');
}

export async function lockAudit(tx: DbClient): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock($1)', [AUDIT_LOCK_ID]);
}

/**
 * Append a tamper-evident row to audit_log inside the caller's transaction.
 * Takes pg_advisory_xact_lock so parallel writes form one unbroken chain.
 * Caller must be running as the owner role (after RESET ROLE if needed).
 */
export async function appendAudit(tx: DbClient, input: AuditInput): Promise<number> {
  await lockAudit(tx);

  const lastRes = await tx.query<{ seq: string; hash: string }>(
    'SELECT audit_log.seq::text AS seq, audit_log.hash FROM audit_log ORDER BY audit_log.seq DESC LIMIT 1'
  );
  const last = lastRes.rows[0];
  const seq = last ? Number(last.seq) + 1 : 1;
  const prevHash = last ? last.hash : GENESIS_PREV_HASH;
  const atIso = new Date().toISOString();
  const leadIds = input.leadIds ?? [];
  const detail = input.detail ?? {};
  const reason = input.reason ?? null;
  // Postgres rewrites addresses (IPv6 is shortened), so hash the form that will be read back.
  const ip = input.ip ? (await tx.query<{ ip: string }>('SELECT host($1::inet) AS ip', [input.ip])).rows[0].ip : null;

  const hash = computeAuditHash(getAuditKey(), {
    seq,
    atIso,
    actorId: input.actorId,
    deviceId: input.deviceId,
    ip,
    action: input.action,
    outcome: input.outcome,
    reason,
    leadIds,
    detail,
    prevHash,
  });

  await tx.query(
    `INSERT INTO audit_log (seq, at, actor_id, device_id, ip, action, outcome, reason, lead_ids, detail, prev_hash, hash)
     VALUES ($1, $2::timestamptz, $3, $4, $5::inet, $6, $7, $8, $9::uuid[], $10::jsonb, $11, $12)`,
    [
      seq,
      atIso,
      input.actorId,
      input.deviceId,
      ip,
      input.action,
      input.outcome,
      reason,
      leadIds,
      JSON.stringify(detail),
      prevHash,
      hash,
    ]
  );

  return seq;
}

/**
 * Raise or increment a deduplicated alert for repeated identical refusals within 60 seconds.
 */
export async function recordBlockedAlert(
  tx: DbClient,
  opts: { kind: string; severity: 'info' | 'warn' | 'critical'; userId: string | null; message: string; auditSeq: number }
): Promise<void> {
  const existing = await tx.query<{ id: string }>(
    `SELECT id FROM alerts
     WHERE kind = $1 AND resolved_at IS NULL
       AND (($2::uuid IS NULL AND user_id IS NULL) OR user_id = $2::uuid)
       AND created_at > now() - interval '60 seconds'
     ORDER BY created_at DESC LIMIT 1`,
    [opts.kind, opts.userId]
  );
  if (existing.rows[0]) {
    await tx.query(
      `UPDATE alerts SET message = $1, audit_seq = $2, hits = hits + 1 WHERE id = $3`,
      [opts.message, opts.auditSeq, existing.rows[0].id]
    );
    return;
  }
  await tx.query(
    `INSERT INTO alerts (kind, severity, user_id, message, audit_seq)
     VALUES ($1, $2, $3, $4, $5)`,
    [opts.kind, opts.severity, opts.userId, opts.message, opts.auditSeq]
  );
}

/**
 * Verify the entire audit_log chain from seq 1.
 * Returns the first broken row seq if tampered or missing.
 */
export async function verifyAuditChain(tx: DbClient): Promise<ChainCheck> {
  const key = getAuditKey();
  const res = await tx.query<{
    seq: string;
    at: Date | string;
    actor_id: string | null;
    device_id: string | null;
    ip: string | null;
    action: string;
    outcome: 'allowed' | 'blocked';
    reason: string | null;
    lead_ids: string[] | null;
    detail: Record<string, unknown> | null;
    prev_hash: string;
    hash: string;
  }>(
    `SELECT audit_log.seq::text AS seq, at, actor_id, device_id, host(ip) AS ip, action, outcome, reason, lead_ids, detail, prev_hash, hash
     FROM audit_log ORDER BY audit_log.seq ASC`
  );

  let expectedPrev = GENESIS_PREV_HASH;
  let expectedSeq = 1;
  let head = GENESIS_PREV_HASH;

  for (const row of res.rows) {
    const seq = Number(row.seq);
    if (seq !== expectedSeq || row.prev_hash !== expectedPrev) {
      return { ok: false, brokenAtSeq: seq };
    }
    const atIso = row.at instanceof Date ? row.at.toISOString() : new Date(row.at).toISOString();
    const recomputed = computeAuditHash(key, {
      seq,
      atIso,
      actorId: row.actor_id,
      deviceId: row.device_id,
      ip: row.ip,
      action: row.action,
      outcome: row.outcome,
      reason: row.reason,
      leadIds: row.lead_ids ?? [],
      detail: row.detail ?? {},
      prevHash: row.prev_hash,
    });
    if (recomputed !== row.hash) {
      return { ok: false, brokenAtSeq: seq };
    }
    expectedPrev = row.hash;
    head = row.hash;
    expectedSeq = seq + 1;
  }

  return { ok: true, count: res.rows.length, head };
}

export type { AuditRow };
