// Shared contract. Read-only during parallel work: change it only in a single-agent session.
export type Role = 'counsellor' | 'team_lead' | 'manager';
export type Channel = 'call' | 'whatsapp' | 'sms' | 'email' | 'webchat' | 'video' | 'walkin' | 'system';
export type Direction = 'in' | 'out' | 'internal';
export type Stage = 'new' | 'contacted' | 'counselled' | 'visit' | 'applied' | 'enrolled' | 'dropped';
export type AgeBand = 'adult' | 'minor' | 'unknown';
export type Consent = 'pending' | 'given' | 'withdrawn';

/** Sent on every /api/app/* request by src/client/api.ts. */
export const SIG_HEADERS = { device: 'x-edu-device', ts: 'x-edu-ts', nonce: 'x-edu-nonce', sig: 'x-edu-sig' } as const;
/** Signed string, joined with "\n": METHOD, path + query, base64url SHA-256 of body, ts in ms, nonce, device id. */
/** Both sides sign this form of the address, because frameworks rewrite spaces and accents in a query. */
export const signedPath = (url: URL): string => { const q = url.searchParams.toString(); return url.pathname + (q ? `?${q}` : ''); };
export type SignedParts = [method: string, pathAndQuery: string, bodySha256: string, ts: string, nonce: string, deviceId: string];

export type DenyReason =
  | 'off_network' | 'no_session' | 'session_expired' | 'device_unregistered' | 'device_pending' | 'device_revoked'
  | 'device_mismatch' | 'bad_signature' | 'stale_request' | 'replayed_request' | 'role_denied' | 'not_in_scope'
  | 'view_quota' | 'export_blocked' | 'off_platform_contact' | 'consent_required' | 'locked' | 'review_only';
export type ApiError = { error: DenyReason | 'invalid_input' | 'not_found' | 'server_error'; message: string; auditSeq?: number };

/** The only shape in which a contact may reach a browser. */
export type SealedContact = { id: string; kind: 'phone' | 'email'; relation: string; masked: string };

export type LeadRow = {                       // lists: no contact fields at all
  id: string; displayName: string; course: string; city: string | null; language: string; source: string; cameFrom: string | null; stage: Stage;
  ownerName: string | null; ageBand: AgeBand; consent: Consent; firstResponseDue: string | null; nextActionAt: string | null;
  /** Why this student is where they are in the queue, and since or until when. */
  needs: 'reply' | 'overdue' | 'today' | 'later' | 'none' | 'closed'; needsAt: string | null; lastChannel: Channel | null;
};
export type LeadPatch = { stage?: Stage; nextActionAt?: string | null; note?: string };
export type LeadPage = { rows: LeadRow[]; nextCursor: string | null };          // max 20 rows, never a total
export type TimelineEvent = {
  id: string; channel: Channel; direction: Direction; safeText: string;          // may hold {{contact:<id>}}
  route: Route; costInr: number; actorName: string | null; occurredAt: string; meta: { durationSec?: number; subject?: string; simulated?: boolean; unverified?: boolean; note?: boolean };   // unverified: typed into a public form, not proven by a provider
};
/** How a message or call actually travelled. Prices live in contracts/rates.json. */
export type Route = 'internal' | 'browser' | 'whatsapp_in' | 'whatsapp_out' | 'phone' | 'whatsapp' | 'sms' | 'email' | 'webchat' | 'walkin';
export type RouteOption = { route: Route; label: string; costInr: number; unit: 'minute' | 'message'; allowed: boolean; why: string };
export type CostMeter = { month: string; seats: number; softwareInr: number; usageInr: number; perSeatInr: number; perSeatAt50Inr: number; byRoute: { route: Route; count: number; costInr: number }[] };
export type AiNote = { summary: string; nextAction: string; draftReply: string | null; model: string; inputSeen: string; createdAt: string };
export type LeadDetail = { lead: LeadRow; contacts: SealedContact[]; timeline: TimelineEvent[]; ai: AiNote | null; viewsLeftThisHour: number };

export type DispatchRequest = { leadId: string; contactId: string; channel: Exclude<Channel, 'system' | 'walkin'>; text?: string; route?: Route };
export type DispatchResult = { eventId: string; status: 'queued' | 'connected' | 'sent'; route: Route; costInr: number; joinUrl?: string; roomId?: string };

/** Every channel, real or simulated, becomes this before anything else happens. Signed with HMAC-SHA256 over the raw body. */
export type InboundEvent = {
  providerEventId: string; channel: Exclude<Channel, 'system'>; from: { kind: 'phone' | 'email'; value: string };
  name?: string; text: string; occurredAt: string; meta?: TimelineEvent['meta'] & { realFrom?: string };
};

export type AuditRow = {
  seq: number; at: string; actorName: string | null; deviceLabel: string | null; ip: string | null; action: string;
  outcome: 'allowed' | 'blocked'; reason: DenyReason | null; leadIds: string[]; hash: string;
};
export type ChainCheck = { ok: true; count: number; head: string } | { ok: false; brokenAtSeq: number };
export type Alert = { id: string; kind: string; severity: 'info' | 'warn' | 'critical'; userName: string | null; message: string; hits: number; auditSeq: number | null; createdAt: string };
export type PerimeterStatus = { network: boolean; device: boolean; session: boolean; siteLabel: string | null; deviceLabel: string | null };

/** What one member of staff saw, for a manager who has to answer that question fast. */
export type PersonReport = {
  name: string; days: number; listed: number; blocked: number; first: string | null; last: string | null; devices: string[];
  opened: { name: string; course: string; times: number; last: string; contacted: boolean }[];
};
