import { NextResponse } from 'next/server';
import { resolveClientIp } from '../guard/ip.ts';

/** Public routes and webhooks accept text from anyone, so everything is length-limited and typed before use. */
export const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export async function readBody(req: Request, maxBytes = 32_000): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) return null;
  const text = await req.text();
  return text.length > maxBytes ? null : text;
}
export function parseObject(text: string | null): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(text ?? '');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}
export const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
export const badInput = (message: string) => reply({ error: 'invalid_input', message }, 400);

const hits = new Map<string, { n: number; until: number }>();
/** Per address and per server process. Enough to stop a script on one server; use a shared store if there are several. */
export function tooMany(req: Request, bucket: string, perMinute: number): boolean {
  const key = `${bucket}:${resolveClientIp(req) ?? 'unknown'}`, now = Date.now();
  if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
  const h = hits.get(key);
  if (!h || h.until < now) { hits.set(key, { n: 1, until: now + 60_000 }); return false; }
  return ++h.n > perMinute;
}
export const slowDown = () => reply({ error: 'locked', message: 'Too many messages. Please wait a minute.' }, 429);

/** A valid Indian mobile or an email. Anything else is refused before it reaches the vault. */
export function parseContact(kind: 'phone' | 'email', raw: string): string | null {
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw) ? raw.toLowerCase() : null;
  const digits = raw.replace(/\D/g, '').replace(/^(?:0091|91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}
