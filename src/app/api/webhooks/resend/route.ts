import { getDb } from '@/server/db.ts';
import { emailReady, readEmail, receiveReal, resendSigned } from '@/server/gateway/channels.ts';
import { readBody, reply } from '@/server/gateway/input.ts';

/** Real email. Write-only, and refused unless Resend signed it. */
export async function POST(req: Request) {
  const raw = await readBody(req, 256_000);
  if (!emailReady() || raw === null || !resendSigned(raw, req.headers)) return reply({ error: 'bad_signature' }, 401);
  try {
    const mail = await readEmail(raw);
    if (mail) { const db = await getDb(); await db.withTransaction((tx) => receiveReal(tx, mail)); }
    return reply({ ok: true });
  } catch (err) {
    console.error('[email] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error' }, 500); // Resend tries again; duplicates are ignored
  }
}
