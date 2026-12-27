import { NextResponse } from 'next/server';
import type { DbPool } from '../db.ts';
import { getDb, sha256Base64Url, sha256Hex, type DbClient } from '../db.ts';
import { appendAudit, lockAudit, recordBlockedAlert } from './audit.ts';
import { resolveClientIp } from './ip.ts';
import { MAX_CLOCK_SKEW_MS, parseCookie, SESSION_COOKIE, verifyDeviceSignature } from './session.ts';
import { SIG_HEADERS, signedPath, type ApiError, type DenyReason, type Role, type SignedParts } from '@contracts/edu-crm.ts';

export interface GuardedContext {
  userId: string;
  userName: string;
  role: Role;
  teamId: string | null;
  deviceId: string;
  deviceLabel: string;
  /** The address asked for, with its query. */
  url: string;
  /** A visitor while the demo is open. Nothing they send leaves the system. */
  review: boolean;
  /** The staff member whose limits this visitor chose to work under. Null for everyone else. */
  viewAs: { id: string; name: string } | null;
  ip: string;
  siteLabel: string;
  bodyText: string;
  tx: DbClient;
  /** Every student whose data is in the response goes here, so the audit row names them. */
  leadIds: string[];
  detail: Record<string, unknown>;
  /** Call when a student is opened. Counts different students per hour, refuses over the limit, returns how many are left. */
  countView: (leadId: string) => number;
  /**
   * Runs a write app_user is not allowed to make (vault, devices, alerts), in the same transaction.
   * Row scope does not apply inside, so first prove the user may touch the record by reading it through `tx`.
   */
  asOwner: <T>(fn: (tx: DbClient) => Promise<T>) => Promise<T>;
}

export interface GuardOptions {
  roles: Role[];
  action: string;
  /** True for routes that open one student. Loads and enforces the hourly view quota. */
  view?: boolean;
  /** For screens that poll: successful calls add no audit row. Refusals still do. Not allowed on a response with student data. */
  quiet?: boolean;
}

/** Throw inside a guarded handler to refuse. Rolls the transaction back and writes a `blocked` audit row. */
export class DenyError extends Error {
  reason: DenyReason;
  leadIds: string[];
  constructor(reason: DenyReason, leadIds: string[] = []) {
    super(reason);
    this.reason = reason;
    this.leadIds = leadIds;
  }
}

export const VIEW_LIMIT = Number(process.env.VIEW_LIMIT_PER_HOUR) || 30;
/** Opened this many in an hour while working with fewer than one in five: worth a look. */
const LOOKING = 12;
const VIEW_WARN = Math.floor((VIEW_LIMIT * 2) / 3);
/** After this many refusals from one address in a minute, count them on the alert instead of adding audit rows. */
const REFUSAL_ROWS_PER_MINUTE = 60;

/** Everything a visitor to the open demo may change. Any other write is refused, including ones added later and forgotten here. */
const VISITOR_MAY = new Set(['gateway.dispatch', 'simulator.send', 'leads.update', 'consent.request', 'ai.summarise', 'room.signal', 'control.audit.verify', 'demo.view_as']);

const DENY_MESSAGES: Record<DenyReason, { status: number; message: string }> = {
  off_network: { status: 403, message: 'Access refused: you are not on a registered office network.' },
  no_session: { status: 401, message: 'Sign in required. Your session is missing.' },
  session_expired: { status: 401, message: 'Your session expired. Sign in again.' },
  device_unregistered: { status: 403, message: 'This device is not registered. Register it on the office network.' },
  device_pending: { status: 403, message: 'This device is awaiting manager approval.' },
  device_revoked: { status: 403, message: 'This device has been revoked. Contact your manager.' },
  device_mismatch: { status: 403, message: 'Session belongs to a different device. Sign in on this device.' },
  bad_signature: { status: 403, message: 'Request signature could not be verified.' },
  stale_request: { status: 403, message: 'Request timestamp is outside the 60-second window.' },
  replayed_request: { status: 403, message: 'Duplicate request nonce rejected.' },
  role_denied: { status: 403, message: 'This page is for someone else’s role, so the server sent nothing.' },
  not_in_scope: { status: 403, message: 'This record is outside your assigned scope.' },
  view_quota: { status: 429, message: 'Hourly student view limit reached (30/hour). Manager alerted.' },
  export_blocked: { status: 403, message: 'Exports are disabled in EduCRM.' },
  off_platform_contact: { status: 400, message: 'Personal contact details are blocked in replies.' },
  consent_required: { status: 403, message: 'Parental consent is required before contacting a minor.' },
  review_only: { status: 403, message: 'Switched off for visitors, so the next person sees the same demo.' },
  locked: { status: 423, message: 'Account is temporarily locked.' },
};

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function deny(
  reason: DenyReason,
  meta: { actorId?: string | null; deviceId?: string | null; ip?: string | null; action: string; leadIds?: string[]; alert?: boolean; message?: string; critical?: boolean }
): Promise<NextResponse> {
  const { status } = DENY_MESSAGES[reason];
  const message = meta.message ?? DENY_MESSAGES[reason].message;
  let auditSeq: number | undefined;
  try {
    const db = await getDb();
    await db.withTransaction(async (tx) => {
      if (meta.ip) {
        const recent = await tx.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM audit_log WHERE outcome = 'blocked' AND ip = $1::inet AND at > now() - interval '1 minute'`,
          [meta.ip]
        );
        if (recent.rows[0].n >= REFUSAL_ROWS_PER_MINUTE) {
          await tx.query(
            `UPDATE alerts SET hits = hits + 1 WHERE id = (SELECT id FROM alerts WHERE kind = $1 AND resolved_at IS NULL ORDER BY created_at DESC LIMIT 1)`,
            [reason]
          );
          return;
        }
      }
      auditSeq = await appendAudit(tx, {
        actorId: meta.actorId ?? null,
        deviceId: meta.deviceId ?? null,
        ip: meta.ip ?? null,
        action: meta.action,
        outcome: 'blocked',
        reason,
        leadIds: meta.leadIds ?? [],
      });
      if (meta.alert !== false) {
        const severity =
          meta.critical || reason === 'view_quota' || reason === 'export_blocked' || reason === 'off_network' || reason === 'device_mismatch' || reason === 'replayed_request' || reason === 'bad_signature'
            ? 'critical'
            : 'warn';
        await recordBlockedAlert(tx, {
          kind: reason,
          severity,
          userId: meta.actorId ?? null,
          message: `${reason}: ${meta.action}`,
          auditSeq,
        });
      }
    });
  } catch (err) {
    // Even if audit logging fails during a refusal, never return protected data.
    console.error('[deny] audit failed:', err instanceof Error ? err.message : 'unknown error');
  }
  const payload: ApiError = { error: reason, message, ...(auditSeq ? { auditSeq } : {}) };
  return jsonResponse(payload, status);
}

/** Step 1: the office network. Returns the refusal, or the address and site. */
export async function checkSite(req: Request, db: DbPool, action: string, ignoreOpenDemo = false): Promise<NextResponse | { ip: string; siteLabel: string }> {
  const ip = resolveClientIp(req);
  if (!ip) return deny('off_network', { action });
  const res = await db.query<{ label: string }>(
    `SELECT label FROM office_sites
     WHERE active = true AND (expires_at IS NULL OR expires_at > now()) AND $1::inet <<= cidr AND (review_link_id IS NULL OR NOT $2)
     LIMIT 1`,
    [ip, ignoreOpenDemo]
  );
  if (res.rows[0]) return { ip, siteLabel: res.rows[0].label };
  if (!ignoreOpenDemo && (await roamingVisitor(req, db))) return { ip, siteLabel: 'Visitor network' };
  return deny('off_network', { ip, action });
}

/**
 * While the demo is open, a visitor's phone or VPN may change address between two clicks. Their network was never the point: the open demo takes any.
 * So a request that names a visitor's active browser may carry on, and must then prove it with that browser's key and session like any other.
 * An office computer never passes here, and nobody does once the demo is locked.
 */
async function roamingVisitor(req: Request, db: DbPool): Promise<boolean> {
  const id = req.headers.get(SIG_HEADERS.device)?.trim() ?? '';
  if (process.env.DATA_MODE !== 'synthetic' || !UUID_RE.test(id)) return false;
  return Boolean((await db.query(`SELECT 1 AS x FROM devices d JOIN review_links r ON r.id = d.review_link_id WHERE d.id = $1 AND d.status = 'active' AND r.active AND r.expires_at > now()`, [id])).rows[0]);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Stand = { id: string; name: string; role: Role; teamId: string | null };

/** Steps 3 and 4: a registered device signed this exact request, just now, once. Login uses it too. */
export async function checkDevice(
  req: Request,
  db: DbPool,
  bodyText: string,
  meta: { action: string; ip: string; actorId?: string; sessionDeviceId?: string }
): Promise<NextResponse | { id: string; label: string; review: boolean; viewAs: Stand | null }> {
  const deviceId = req.headers.get(SIG_HEADERS.device)?.trim() ?? '';
  const ts = req.headers.get(SIG_HEADERS.ts)?.trim() ?? '';
  const nonce = req.headers.get(SIG_HEADERS.nonce)?.trim() ?? '';
  const sig = req.headers.get(SIG_HEADERS.sig)?.trim() ?? '';
  const who = { actorId: meta.actorId, ip: meta.ip, action: meta.action };

  if (!UUID_RE.test(deviceId) || !ts || !nonce || nonce.length > 64 || !sig) {
    return deny('device_unregistered', { ...who, deviceId: meta.sessionDeviceId, critical: true });
  }
  if (meta.sessionDeviceId && deviceId !== meta.sessionDeviceId) {
    return deny('device_mismatch', { ...who, deviceId: meta.sessionDeviceId });
  }
  const res = await db.query<{
    id: string;
    label: string;
    public_key_jwk: JsonWebKey;
    status: 'pending' | 'active' | 'revoked';
    expires_at: Date | string | null;
    review_link_id: string | null;
    as_id: string | null; as_name: string; as_role: Role; as_team: string | null;
  }>(`SELECT d.id, d.label, d.public_key_jwk, d.status, d.expires_at, d.review_link_id, v.id AS as_id, v.name AS as_name, v.role AS as_role, v.team_id AS as_team
      FROM devices d LEFT JOIN users v ON v.id = d.view_as AND v.active AND v.role <> 'manager' AND d.review_link_id IS NOT NULL WHERE d.id = $1 LIMIT 1`, [deviceId]);
  const device = res.rows[0];
  if (!device) return deny('device_unregistered', { ...who, critical: true });
  const seen = { ...who, deviceId: device.id };
  if (device.status === 'pending') return deny('device_pending', seen);
  if (device.review_link_id && process.env.DATA_MODE !== 'synthetic') return deny('device_revoked', seen); // never near real students
  if (device.status !== 'active' || (device.expires_at && new Date(device.expires_at).getTime() <= Date.now())) {
    return deny('device_revoked', seen);
  }

  const tsMs = Number(ts);
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_CLOCK_SKEW_MS) return deny('stale_request', seen);
  const url = new URL(req.url);
  const parts: SignedParts = [req.method.toUpperCase(), signedPath(url), sha256Base64Url(bodyText), ts, nonce, deviceId];
  if (!verifyDeviceSignature(device.public_key_jwk, parts, sig)) return deny('bad_signature', seen);

  const fresh = await db.query(
    `INSERT INTO used_nonces (device_id, nonce) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING nonce`,
    [device.id, nonce]
  );
  if (!fresh.rows[0]) return deny('replayed_request', seen);
  // Older nonces can no longer pass the 60-second check, so they are safe to drop.
  if (Math.random() < 0.02) await db.query(`DELETE FROM used_nonces WHERE seen_at < now() - interval '10 minutes'`);
  return { id: device.id, label: device.label, review: device.review_link_id !== null,
    viewAs: device.review_link_id && device.as_id ? { id: device.as_id, name: device.as_name, role: device.as_role, teamId: device.as_team } : null };
}

/**
 * The single security gate wrapping every /api/app/* handler.
 * Follows the exact 7-step order in docs/notes/SPEC.md.
 * To refuse inside a handler, throw DenyError: a returned error would be logged as allowed.
 */
export function guarded(
  options: GuardOptions,
  handler: (ctx: GuardedContext) => Promise<NextResponse | Response | unknown>
) {
  return async (req: Request): Promise<NextResponse> => {
    const db = await getDb();

    // 1. Office network.
    const site = await checkSite(req, db, options.action);
    if (site instanceof NextResponse) return site;
    const { ip } = site;

    // 2. Load session by hashed cookie; load user & role from DB.
    const rawSession = parseCookie(req, SESSION_COOKIE);
    if (!rawSession) {
      return deny('no_session', { ip, action: options.action, alert: false });
    }
    const sessionHash = sha256Hex(rawSession);
    const sessRes = await db.query<{
      user_id: string;
      device_id: string;
      expires_at: Date | string;
      user_name: string;
      role: Role;
      team_id: string | null;
      active: boolean;
      locked_until: Date | string | null;
    }>(
      `SELECT s.user_id, s.device_id, s.expires_at,
              u.name AS user_name, u.role, u.team_id, u.active, u.locked_until
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = $1
       LIMIT 1`,
      [sessionHash]
    );
    const sess = sessRes.rows[0];
    if (!sess) {
      return deny('no_session', { ip, action: options.action, alert: false });
    }
    if (new Date(sess.expires_at).getTime() <= Date.now()) {
      return deny('session_expired', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: options.action, alert: false });
    }
    if (!sess.active || (sess.locked_until && new Date(sess.locked_until).getTime() > Date.now())) {
      return deny('locked', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: options.action });
    }

    // 3 and 4. Same device as the session, valid signature, fresh, not replayed.
    const bodyText = await req.text();
    const device = await checkDevice(req, db, bodyText, {
      action: options.action, ip, actorId: sess.user_id, sessionDeviceId: sess.device_id,
    });
    if (device instanceof NextResponse) return device;

    // 5. Check role (loaded from DB on every request). A visitor may choose to work as a counsellor or team lead: same person in the log, that person's limits.
    const as = device.viewAs, role = as?.role ?? sess.role, teamId = as ? as.teamId : sess.team_id;
    if (!options.roles.includes(role)) {
      return deny('role_denied', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    if (device.review && req.method !== 'GET' && !VISITOR_MAY.has(options.action)) {
      return deny('review_only', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action, alert: false });
    }

    // 6. One transaction: set local session vars, SET LOCAL ROLE app_user, run handler, RESET ROLE, append audit row, commit.
    try {
      const result = await db.withTransaction(async (tx) => {
        await tx.query(`SELECT set_config('app.user_id', $1, true)`, [as?.id ?? sess.user_id]);
        await tx.query(`SELECT set_config('app.role', $1, true)`, [role]);
        await tx.query(`SELECT set_config('app.team_id', $1, true)`, [teamId ?? '']);

        const seen = new Set<string>();
        if (options.view) {
          await lockAudit(tx); // so two requests at once cannot both take the last view
          const past = await tx.query<{ id: string }>(
            `SELECT DISTINCT unnest(lead_ids)::text AS id FROM audit_log
             WHERE actor_id = $1 AND outcome = 'allowed' AND detail->>'view' = 'true' AND at > now() - interval '1 hour'`,
            [sess.user_id]
          );
          past.rows.forEach((r) => seen.add(r.id));
        }
        const before = seen.size;
        await tx.exec('SET LOCAL ROLE app_user');

        const ctx: GuardedContext = {
          userId: sess.user_id,
          userName: sess.user_name,
          role,
          teamId,
          deviceId: device.id,
          deviceLabel: device.label,
          url: req.url,
          review: device.review,
          viewAs: as && { id: as.id, name: as.name },
          ip,
          siteLabel: site.siteLabel,
          bodyText,
          tx,
          leadIds: [],
          detail: {},
          countView(leadId) {
            if (!options.view) throw new Error('countView needs { view: true }');
            if (!seen.has(leadId) && seen.size >= VIEW_LIMIT) throw new DenyError('view_quota', [leadId]);
            seen.add(leadId);
            ctx.leadIds.push(leadId);
            ctx.detail.view = true;
            return VIEW_LIMIT - seen.size;
          },
          async asOwner(fn) {
            await tx.exec('RESET ROLE');
            const value = await fn(tx);
            await tx.exec('SET LOCAL ROLE app_user');
            return value;
          },
        };

        const out = await handler(ctx);
        if (out instanceof Response && out.status >= 400) ctx.detail.status = out.status;

        await tx.exec('RESET ROLE');

        if (options.quiet) {
          if (ctx.leadIds.length) throw new Error('A quiet route must not return student data');
          return out;
        }

        // Append audit row in the SAME transaction. No audit row, no data.
        const auditSeq = await appendAudit(tx, {
          actorId: sess.user_id,
          deviceId: device.id,
          ip,
          action: options.action,
          outcome: 'allowed',
          leadIds: ctx.leadIds,
          detail: as ? { ...ctx.detail, as: role } : ctx.detail,
        });
        if (before < VIEW_WARN && seen.size >= VIEW_WARN) {
          await recordBlockedAlert(tx, {
            kind: 'view_quota_warning', severity: 'warn', userId: sess.user_id, auditSeq,
            message: `${sess.user_name} opened ${seen.size} different students in an hour`,
          });
        }

        // Someone who opens many students and contacts almost none stays under the limit for days. This catches the pattern, not just the count.
        if (role === 'counsellor' && before < LOOKING && seen.size >= LOOKING) {
          const worked = await tx.query<{ n: number }>(`SELECT count(DISTINCT lead_id)::int AS n FROM timeline_events WHERE actor_id = $1 AND occurred_at > now() - interval '1 hour'`, [sess.user_id]);
          if (worked.rows[0].n * 5 < seen.size) await recordBlockedAlert(tx, {
            kind: 'looking_not_working', severity: 'warn', userId: sess.user_id, auditSeq,
            message: `${sess.user_name} opened ${seen.size} students in an hour and worked with ${worked.rows[0].n}`,
          });
        }

        return out;
      });

      // 7. Return with Cache-Control: no-store
      if (result instanceof NextResponse) {
        result.headers.set('Cache-Control', 'no-store');
        return result;
      }
      if (result instanceof Response) {
        const res = new NextResponse(result.body, {
          status: result.status,
          headers: result.headers,
        });
        res.headers.set('Cache-Control', 'no-store');
        return res;
      }
      return jsonResponse(result, 200);
    } catch (err) {
      if (err instanceof DenyError) {
        return deny(err.reason, { actorId: sess.user_id, deviceId: device.id, ip, action: options.action, leadIds: err.leadIds });
      }
      console.error('[guarded] transaction failed:', err instanceof Error ? err.message : 'unknown error');
      const payload: ApiError = { error: 'server_error', message: 'Request could not be completed.' };
      return jsonResponse(payload, 500);
    }
  };
}
