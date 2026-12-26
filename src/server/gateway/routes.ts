import rates from '@contracts/rates.json' with { type: 'json' };
import type { AgeBand, Channel, Consent, Route, RouteOption } from '@contracts/edu-crm.ts';

const p = rates.perUnitInr;
export const RATE: Record<Route, number> = {
  internal: 0, browser: p.call_browser_min, whatsapp_in: p.call_whatsapp_in_min, whatsapp_out: p.call_whatsapp_out_min, phone: p.call_phone_min,
  whatsapp: p.whatsapp_reply, sms: p.sms, email: p.email, webchat: p.webchat, walkin: p.walkin,
};

export interface RouteContext {
  hasPhone: boolean; hasEmail: boolean; ageBand: AgeBand; consent: Consent;
  /** The student has our chat page open now. Without this a chat reply would go nowhere. */
  chatOpen: boolean;
  /** Where the student last wrote to us. */
  lastChannel: Channel | null;
}
export type Kind = 'call' | 'message';
export const kindOf = (c: Channel): Kind => (c === 'call' || c === 'video' ? 'call' : 'message');

const money = (n: number) => (n === 0 ? 'free' : n < 0.01 ? 'under 1 paisa' : `₹${n.toFixed(2)}`);

/** Calls: cheapest allowed first. Messages: the channel the student last used, then cheapest, because people answer where they wrote. */
export function listRouteOptions(ctx: RouteContext): RouteOption[] {
  const blocked = ctx.consent === 'given' ? null
    : ctx.consent === 'withdrawn' ? 'This student withdrew consent.'
    : ctx.ageBand === 'adult' ? 'This student has not agreed to be contacted yet.'
    : ctx.ageBand === 'minor' ? 'Under 18: a parent must agree first.'
    : 'Age not confirmed: ask the student to fill the form first.';
  const make = (route: Route, name: string, unit: RouteOption['unit'], missing: string | null, why: string): RouteOption => ({
    route, unit, costInr: RATE[route], label: `${name}, ${money(RATE[route])}${unit === 'minute' && RATE[route] ? ' a minute' : ''}`,
    allowed: !blocked && !missing, why: blocked ?? missing ?? why,
  });
  const noPhone = ctx.hasPhone ? null : 'No phone number for this contact.';
  const noEmail = ctx.hasEmail ? null : 'No email for this contact.';
  const options = [
    make('browser', 'Browser call', 'minute', null, 'Free talk time. The link goes by message, at that message’s price.'),
    make('whatsapp_out', 'WhatsApp call', 'minute', noPhone, 'Rings the student on WhatsApp.'),
    make('phone', 'Phone call', 'minute', noPhone, 'Rings the student on a normal line.'),
    make('webchat', 'Web chat', 'message', ctx.chatOpen ? null : 'The student is not on the chat page now.', 'The student has the chat open.'),
    make('email', 'Email', 'message', noEmail, 'Sent from the college address.'),
    make('whatsapp', 'WhatsApp', 'message', noPhone, 'Sent from the college number.'),
    make('sms', 'SMS', 'message', noPhone, 'Use when WhatsApp is not an option.'),
  ];
  const last = (o: RouteOption) => o.unit === 'message' && o.route === ctx.lastChannel;
  options.forEach((o) => { if (o.allowed && last(o)) o.why = 'The student last wrote here.'; });
  return options.sort((a, b) => Number(b.allowed) - Number(a.allowed) || Number(last(b)) - Number(last(a)) || a.costInr - b.costInr);
}

export function chooseRoute(ctx: RouteContext, kind: Kind, preferred?: Route): RouteOption | null {
  const usable = listRouteOptions(ctx).filter((o) => o.allowed && o.unit === (kind === 'call' ? 'minute' : 'message'));
  // A route the counsellor picked is used or refused. It is never swapped silently.
  return (preferred ? usable.find((o) => o.route === preferred) : usable[0]) ?? null;
}
