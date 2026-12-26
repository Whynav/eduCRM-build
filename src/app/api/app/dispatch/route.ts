import { DenyError, guarded } from '@/server/guard/index.ts';
import { randomToken, sha256Hex } from '@/server/db.ts';
import { openContact } from '@/server/vault/index.ts';
import { chooseRoute, routeCostInr } from '@/server/gateway/routes.ts';
import { getAdapter } from '@/server/gateway/adapter.ts';
import { redact } from '@contracts/redact.ts';
import type { AgeBand, Consent, DispatchRequest, DispatchResult } from '@contracts/edu-crm.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const POST = guarded(
  { roles: ['counsellor', 'team_lead', 'manager'], action: 'gateway.dispatch' },
  async (ctx) => {
    let body: DispatchRequest;
    try {
      body = JSON.parse(ctx.bodyText) as DispatchRequest;
    } catch {
      throw new DenyError('off_platform_contact');
    }

    if (!body?.leadId || !UUID_RE.test(body.leadId) || !body?.contactId || !UUID_RE.test(body.contactId)) {
      throw new DenyError('not_in_scope');
    }

    // 1. Scope check through ctx.tx (RLS enforces role & ownership)
    const leadRes = await ctx.tx.query<{
      id: string;
      age_band: AgeBand;
      consent: Consent;
    }>(
      `SELECT id, age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL LIMIT 1`,
      [body.leadId]
    );
    const lead = leadRes.rows[0];
    if (!lead) {
      throw new DenyError('not_in_scope', [body.leadId]);
    }
    ctx.leadIds.push(lead.id);

    // 2. Consent gate: under-18 or unknown age cannot be contacted without consent
    if (lead.age_band !== 'adult' && lead.consent !== 'given') {
      throw new DenyError('consent_required', [lead.id]);
    }

    // 3. Load masked contact metadata through ctx.tx
    const contactsRes = await ctx.tx.query<{ id: string; kind: 'phone' | 'email'; masked: string }>(
      `SELECT id, kind, masked FROM contacts WHERE lead_id = $1`,
      [lead.id]
    );
    const targetContact = contactsRes.rows.find((c) => c.id === body.contactId);
    if (!targetContact) {
      throw new DenyError('not_in_scope', [lead.id]);
    }

    const hasPhone = contactsRes.rows.some((c) => c.kind === 'phone');
    const hasEmail = contactsRes.rows.some((c) => c.kind === 'email');
    const kind = body.channel === 'call' ? 'call' : body.channel === 'video' ? 'video' : 'message';
    const chosen = chooseRoute(
      { hasPhone, hasEmail, ageBand: lead.age_band, consent: lead.consent },
      kind,
      body.route
    );
    if (!chosen) {
      throw new DenyError('consent_required', [lead.id]);
    }

    // 4. Redact outbound text before storing as safe_text
    const rawText = typeof body.text === 'string' ? body.text : '';
    const safeText =
      kind === 'message'
        ? redact(rawText, () => `{{contact:${targetContact.id}}}`)
        : `${body.channel === 'video' ? 'Video call' : 'Call'} started via ${chosen.route}`;

    // 5. Open contact strictly inside asOwner() for provider dispatch only
    const costInr = routeCostInr(chosen.route);
    let joinUrl: string | undefined;
    let status: DispatchResult['status'] = 'sent';
    let eventId = '';

    await ctx.asOwner(async (ownerTx) => {
      const plaintext = await openContact(ownerTx, targetContact.id);
      const adapter = getAdapter(chosen.route);
      const sendRes = await adapter.send({
        route: chosen.route,
        toPlaintext: plaintext,
        masked: targetContact.masked,
        text: rawText,
      });
      status = sendRes.status;

      const meta: Record<string, unknown> = { simulated: sendRes.simulated };
      if ((body.channel === 'call' || body.channel === 'video') && chosen.route === 'browser') {
        const roomToken = randomToken(18);
        const roomRes = await ownerTx.query<{ id: string }>(
          `INSERT INTO call_rooms (token_hash, lead_id, host_id, kind, expires_at)
           VALUES ($1, $2, $3, $4, now() + interval '2 hours')
           RETURNING id`,
          [sha256Hex(roomToken), lead.id, ctx.userId, body.channel]
        );
        meta.roomId = roomRes.rows[0].id;
        joinUrl = `/join/${roomToken}`;
      }

      const evRes = await ownerTx.query<{ id: string }>(
        `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, meta, actor_id, route, cost_inr)
         VALUES ($1, $2, 'out', $3, $4::jsonb, $5, $6, $7)
         RETURNING id`,
        [lead.id, body.channel, safeText, JSON.stringify(meta), ctx.userId, chosen.route, costInr]
      );
      eventId = evRes.rows[0].id;

      // Record first_response_at if this is the first outbound touch
      await ownerTx.query(
        `UPDATE leads SET first_response_at = COALESCE(first_response_at, now()) WHERE id = $1`,
        [lead.id]
      );
    });

    const result: DispatchResult = {
      eventId,
      status,
      route: chosen.route,
      costInr,
      ...(joinUrl ? { joinUrl } : {}),
    };
    return result;
  }
);
