import { getDb, sha256Hex } from '@/server/db.ts';
import { readBody, reply } from '@/server/gateway/input.ts';
import { metaSigned, receiveMeta, whatsappReady } from '@/server/gateway/whatsapp.ts';
import { blindIndex } from '@/server/vault/index.ts';

/** Meta checks this address once, when it is saved in their dashboard. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, want = process.env.WHATSAPP_VERIFY_TOKEN?.trim();
  const ok = want && q.get('hub.mode') === 'subscribe' && sha256Hex(q.get('hub.verify_token') ?? '') === sha256Hex(want);
  return ok ? new Response(q.get('hub.challenge') ?? '', { headers: { 'Content-Type': 'text/plain' } }) : reply({ error: 'bad_signature' }, 403);
}

/** Real WhatsApp messages. Write-only, and refused unless Meta signed them. */
export async function POST(req: Request) {
  const raw = await readBody(req, 256_000);
  if (!whatsappReady() || raw === null || !metaSigned(raw, req.headers.get('x-hub-signature-256'))) return reply({ error: 'bad_signature' }, 401);
  try {
    const db = await getDb();
    await db.withTransaction((tx) => receiveMeta(tx, raw, (phone) => blindIndex('phone', phone)));
    return reply({ ok: true });
  } catch (err) {
    console.error('[whatsapp] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error' }, 500); // Meta tries again; duplicates are ignored
  }
}
