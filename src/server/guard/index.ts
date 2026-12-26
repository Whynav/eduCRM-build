import { NextResponse } from 'next/server';
import { getDb, sha256Base64Url, sha256Hex, type DbClient } from '../db.ts';
import { appendAudit, recordBlockedAlert } from './audit.ts';
import { resolveClientIp } from './ip.ts';
import { MAX_CLOCK_SKEW_MS, parseCookie, SESSION_COOKIE, verifyDeviceSignature } from './session.ts';
import { SIG_HEADERS, type ApiError, type DenyReason, type Role, type SignedParts } from '@contracts/edu-crm.ts';

export interface GuardedContext {
  userId: string;
  userName: string;
  role: Role;
  teamId: string | null;
  deviceId: string;
  deviceLabel: string;
  ip: string;
  siteLabel: string;
  bodyText: string;
  tx: DbClient;
  leadIds: string[];
  detail: Record<string, unknown>;
}

export interface GuardOptions {
  roles: Role[];
  action: string;
}

const DENY_MESSAGES: Record<DenyReason, { status: number; message: string }> = {
  off_network: { status: 403, message: 'Access refused: you are not on a registered office network.' },
  no_session: { status: 401, message: 'Sign in required. Your session is missing.' },
  session_expired: { status: 401, message: 'Your session expired. Sign in again.' },
  device_unregistered: { status: 403, message: 'This device is not registered. Enrol it on the office network.' },
  device_pending: { status: 403, message: 'This device is awaiting manager approval.' },
  device_revoked: { status: 403, message: 'This device has been revoked. Contact your manager.' },
  device_mismatch: { status: 403, message: 'Session belongs to a different device. Sign in on this device.' },
  bad_signature: { status: 403, message: 'Request signature could not be verified.' },
  stale_request: { status: 403, message: 'Request timestamp is outside the 60-second window.' },
  replayed_request: { status: 403, message: 'Duplicate request nonce rejected.' },
  role_denied: { status: 403, message: 'Your role does not permit this action.' },
  not_in_scope: { status: 403, message: 'This record is outside your assigned scope.' },
  view_quota: { status: 429, message: 'Hourly student view limit reached (30/hour). Manager alerted.' },
  export_blocked: { status: 403, message: 'Exports are disabled in EduCRM.' },
  off_platform_contact: { status: 400, message: 'Personal contact details are blocked in replies.' },
  consent_required: { status: 403, message: 'Parental consent is required before contacting a minor.' },
  locked: { status: 423, message: 'Account is temporarily locked.' },
};

function jsonResponse(body: unknown, status: number): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function deny(
  reason: DenyReason,
  meta: { actorId?: string | null; deviceId?: string | null; ip?: string | null; action: string; leadIds?: string[]; alert?: boolean }
): Promise<NextResponse> {
  const { status, message } = DENY_MESSAGES[reason];
  let auditSeq: number | undefined;
  try {
    const db = await getDb();
    await db.withTransaction(async (tx) => {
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
          reason === 'off_network' || reason === 'device_mismatch' || reason === 'replayed_request' || reason === 'bad_signature'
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
  } catch {
    // Even if audit logging fails during a refusal, never return protected data.
  }
  const payload: ApiError = { error: reason, message, ...(auditSeq ? { auditSeq } : {}) };
  return jsonResponse(payload, status);
}

/**
 * The single security gate wrapping every /api/app/* handler.
 * Follows the exact 7-step order in SPEC.md.
 */
export function guarded(
  options: GuardOptions,
  handler: (ctx: GuardedContext) => Promise<NextResponse | Response | unknown>
) {
  return async (req: Request): Promise<NextResponse> => {
    const db = await getDb();

    // 1. Resolve IP & match active, unexpired office_sites row.
    const ip = resolveClientIp(req);
    if (!ip) {
      return deny('off_network', { action: options.action });
    }
    const siteRes = await db.query<{ id: string; label: string }>(
      `SELECT id, label FROM office_sites
       WHERE active = true
         AND (expires_at IS NULL OR expires_at > now())
         AND $1::inet <<= cidr
       LIMIT 1`,
      [ip]
    );
    const site = siteRes.rows[0];
    if (!site) {
      return deny('off_network', { ip, action: options.action });
    }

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

    // 3. Signing device must be active, unexpired, and the same device as the session.
    const deviceHeader = req.headers.get(SIG_HEADERS.device)?.trim() ?? '';
    const tsHeader = req.headers.get(SIG_HEADERS.ts)?.trim() ?? '';
    const nonceHeader = req.headers.get(SIG_HEADERS.nonce)?.trim() ?? '';
    const sigHeader = req.headers.get(SIG_HEADERS.sig)?.trim() ?? '';

    if (!deviceHeader || !tsHeader || !nonceHeader || !sigHeader) {
      return deny('device_unregistered', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: options.action });
    }
    if (deviceHeader !== sess.device_id) {
      return deny('device_mismatch', { actorId: sess.user_id, deviceId: sess.device_id, ip, action: options.action });
    }

    const devRes = await db.query<{
      id: string;
      label: string;
      public_key_jwk: JsonWebKey;
      status: 'pending' | 'active' | 'revoked';
      expires_at: Date | string | null;
    }>(
      `SELECT id, label, public_key_jwk, status, expires_at FROM devices WHERE id = $1 LIMIT 1`,
      [deviceHeader]
    );
    const device = devRes.rows[0];
    if (!device) {
      return deny('device_unregistered', { actorId: sess.user_id, ip, action: options.action });
    }
    if (device.status === 'pending') {
      return deny('device_pending', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }
    if (device.status === 'revoked' || (device.expires_at && new Date(device.expires_at).getTime() <= Date.now())) {
      return deny('device_revoked', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    // 4. Verify ECDSA P-256 signature over SignedParts, timestamp within 60s, nonce unused.
    const tsMs = Number(tsHeader);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > MAX_CLOCK_SKEW_MS) {
      return deny('stale_request', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    const url = new URL(req.url);
    const pathAndQuery = url.pathname + url.search;
    const bodyText = await req.text();
    const bodySha256 = sha256Base64Url(bodyText);
    const parts: SignedParts = [req.method.toUpperCase(), pathAndQuery, bodySha256, tsHeader, nonceHeader, deviceHeader];

    if (!verifyDeviceSignature(device.public_key_jwk, parts, sigHeader)) {
      return deny('bad_signature', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    // Nonce uniqueness check (insert fails on replay)
    try {
      await db.query(
        `INSERT INTO used_nonces (device_id, nonce) VALUES ($1, $2)`,
        [device.id, nonceHeader]
      );
    } catch {
      return deny('replayed_request', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    // 5. Check role (loaded from DB on every request).
    if (!options.roles.includes(sess.role)) {
      return deny('role_denied', { actorId: sess.user_id, deviceId: device.id, ip, action: options.action });
    }

    // 6. One transaction: set local session vars, SET LOCAL ROLE app_user, run handler, RESET ROLE, append audit row, commit.
    try {
      const result = await db.withTransaction(async (tx) => {
        await tx.query(`SELECT set_config('app.user_id', $1, true)`, [sess.user_id]);
        await tx.query(`SELECT set_config('app.role', $1, true)`, [sess.role]);
        await tx.query(`SELECT set_config('app.team_id', $1, true)`, [sess.team_id ?? '']);
        await tx.exec('SET LOCAL ROLE app_user');

        const ctx: GuardedContext = {
          userId: sess.user_id,
          userName: sess.user_name,
          role: sess.role,
          teamId: sess.team_id,
          deviceId: device.id,
          deviceLabel: device.label,
          ip,
          siteLabel: site.label,
          bodyText,
          tx,
          leadIds: [],
          detail: {},
        };

        const out = await handler(ctx);

        await tx.exec('RESET ROLE');

        // Append audit row in the SAME transaction. No audit row, no data.
        await appendAudit(tx, {
          actorId: sess.user_id,
          deviceId: device.id,
          ip,
          action: options.action,
          outcome: 'allowed',
          leadIds: ctx.leadIds,
          detail: ctx.detail,
        });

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
      console.error('[guarded] transaction failed:', err instanceof Error ? err.message : 'unknown error');
      const payload: ApiError = { error: 'server_error', message: 'Request could not be completed.' };
      return jsonResponse(payload, 500);
    }
  };
}
