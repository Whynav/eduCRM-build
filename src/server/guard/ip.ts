import { isIP } from 'node:net';

/**
 * The address the gate trusts. Headers a visitor can write are never used on their own.
 * - Vercel: x-vercel-forwarded-for, which Vercel overwrites.
 * - Own server: TRUSTED_PROXY=caddy, and Caddy must set X-Real-IP to {remote_host}. The app port must not be public.
 * - Local: DEV_CLIENT_IP. In a production build it works only with synthetic data, because it makes every visitor look local.
 */
export function resolveClientIp(req: Request): string | null {
  if (process.env.VERCEL === '1') return firstIp(req.headers.get('x-vercel-forwarded-for'));
  if (process.env.TRUSTED_PROXY === 'caddy') return firstIp(req.headers.get('x-real-ip'));
  if (process.env.NODE_ENV === 'production' && process.env.DATA_MODE !== 'synthetic') return null;
  return firstIp(process.env.DEV_CLIENT_IP ?? null);
}

function firstIp(raw: string | null): string | null {
  const ip = raw?.split(',')[0]?.trim().replace(/^::ffff:(?=\d+\.)/i, '') ?? '';
  return isIP(ip) ? ip : null;
}
