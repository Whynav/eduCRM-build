import rates from '@contracts/rates.json' with { type: 'json' };
import type { AgeBand, Consent, Route, RouteOption } from '@contracts/edu-crm.ts';

export interface RouteContext {
  hasPhone: boolean;
  hasEmail: boolean;
  ageBand: AgeBand;
  consent: Consent;
}

const p = rates.perUnitInr;

/**
 * Returns every outbound route option, sorted cheapest allowed first.
 * Every price comes directly from contracts/rates.json.
 */
export function listRouteOptions(ctx: RouteContext): RouteOption[] {
  const consentOk = ctx.ageBand === 'adult' || ctx.consent === 'given';
  const consentWhy = 'Parental consent is required before contacting this applicant.';

  const options: RouteOption[] = [
    {
      route: 'browser',
      label: p.call_browser_min === 0 ? 'Browser call, free' : `Browser call, ₹${p.call_browser_min}/min`,
      costInr: p.call_browser_min,
      unit: 'minute',
      allowed: consentOk,
      why: consentOk ? 'Free WebRTC call in the browser with headset' : consentWhy,
    },
    {
      route: 'webchat',
      label: p.webchat === 0 ? 'Web chat, free' : `Web chat, ₹${p.webchat}/msg`,
      costInr: p.webchat,
      unit: 'message',
      allowed: consentOk,
      why: consentOk ? 'Real-time web chat reply' : consentWhy,
    },
    {
      route: 'email',
      label: `Email, ₹${p.email.toFixed(4)}`,
      costInr: p.email,
      unit: 'message',
      allowed: consentOk && ctx.hasEmail,
      why: !consentOk ? consentWhy : ctx.hasEmail ? 'Low-cost email route (simulated without key)' : 'No email address on file',
    },
    {
      route: 'whatsapp',
      label: `WhatsApp, ₹${p.whatsapp_reply}`,
      costInr: p.whatsapp_reply,
      unit: 'message',
      allowed: consentOk && ctx.hasPhone,
      why: !consentOk ? consentWhy : ctx.hasPhone ? 'WhatsApp Business reply (simulated without key)' : 'No phone number on file',
    },
    {
      route: 'sms',
      label: `SMS, ₹${p.sms}`,
      costInr: p.sms,
      unit: 'message',
      allowed: consentOk && ctx.hasPhone,
      why: !consentOk ? consentWhy : ctx.hasPhone ? 'SMS fallback (simulated)' : 'No phone number on file',
    },
    {
      route: 'whatsapp_out',
      label: `WhatsApp call, ₹${p.call_whatsapp_out_min}/min`,
      costInr: p.call_whatsapp_out_min,
      unit: 'minute',
      allowed: consentOk && ctx.hasPhone,
      why: !consentOk ? consentWhy : ctx.hasPhone ? 'Outbound WhatsApp call (simulated)' : 'No phone number on file',
    },
    {
      route: 'phone',
      label: `Phone call, ₹${p.call_phone_min}/min`,
      costInr: p.call_phone_min,
      unit: 'minute',
      allowed: consentOk && ctx.hasPhone,
      why: !consentOk ? consentWhy : ctx.hasPhone ? 'PSTN phone call (simulated)' : 'No phone number on file',
    },
  ];

  return options.sort((a, b) => {
    if (a.allowed !== b.allowed) return a.allowed ? -1 : 1;
    return a.costInr - b.costInr;
  });
}

/**
 * Chooses the cheapest allowed route for a given channel category (call/video vs message).
 */
export function chooseRoute(
  ctx: RouteContext,
  kind: 'call' | 'video' | 'message',
  preferred?: Route
): RouteOption | null {
  const options = listRouteOptions(ctx);
  if (preferred) {
    const exact = options.find((o) => o.route === preferred && o.allowed);
    if (exact) return exact;
  }
  const allowed = options.filter((o) => o.allowed);
  if (kind === 'call' || kind === 'video') {
    return allowed.find((o) => o.unit === 'minute') ?? null;
  }
  return allowed.find((o) => o.unit === 'message') ?? null;
}

export function routeCostInr(route: Route): number {
  switch (route) {
    case 'browser':
      return p.call_browser_min;
    case 'whatsapp_in':
      return p.call_whatsapp_in_min;
    case 'whatsapp_out':
      return p.call_whatsapp_out_min;
    case 'phone':
      return p.call_phone_min;
    case 'whatsapp':
      return p.whatsapp_reply;
    case 'sms':
      return p.sms;
    case 'email':
      return p.email;
    case 'webchat':
      return p.webchat;
    case 'walkin':
      return p.walkin;
    case 'internal':
      return 0;
  }
}
