/**
 * Resolves the client IP strictly according to SPEC.md:
 * - On Vercel (process.env.VERCEL === '1'), use x-vercel-forwarded-for (first IP).
 * - Elsewhere use only the server env DEV_CLIENT_IP.
 * - Never trust x-forwarded-for or client-supplied headers.
 * - If missing, return null (caller denies as off_network).
 */
export function resolveClientIp(req: Request): string | null {
  if (process.env.VERCEL === '1') {
    const raw = req.headers.get('x-vercel-forwarded-for');
    if (!raw) return null;
    const first = raw.split(',')[0]?.trim();
    return first || null;
  }

  const devIp = process.env.DEV_CLIENT_IP?.trim();
  if (devIp) return devIp;

  return null;
}
