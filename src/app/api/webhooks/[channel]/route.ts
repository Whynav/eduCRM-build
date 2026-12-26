import { getDb } from '@/server/db.ts';
import { receiveWebhook } from '@/server/gateway/inbound.ts';
import { readBody, reply } from '@/server/gateway/input.ts';
import { WEBHOOK_SIG_HEADER } from '@/server/gateway/signature.ts';

/** Write-only door for providers. Reachable from outside the office, so it never returns student data. */
export async function POST(req: Request, context: { params: Promise<{ channel: string }> }) {
  const { channel } = await context.params;
  const body = await readBody(req);
  try {
    const db = await getDb();
    const r = await db.withTransaction((tx) => receiveWebhook(tx, channel, body, req.headers.get(WEBHOOK_SIG_HEADER)));
    if ('error' in r) return reply({ error: r.error }, r.code);
    return reply({ ok: true, status: r.status }, r.status === 'duplicate' ? 200 : 202);
  } catch (err) {
    console.error('[webhook] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error' }, 500);
  }
}
