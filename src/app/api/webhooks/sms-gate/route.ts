import { getDb } from '@/server/db.ts';
import { readSms, receiveReal, smsReady, smsSigned } from '@/server/gateway/channels.ts';
import { readBody, reply } from '@/server/gateway/input.ts';

/** Real SMS from the office phone. Texts that are not from students are dropped here: not saved, not logged. */
export async function POST(req: Request) {
  const raw = await readBody(req);
  if (!smsReady() || raw === null || !smsSigned(raw, req.headers)) return reply({ error: 'bad_signature' }, 401);
  try {
    const text = readSms(raw);
    if (text) { const db = await getDb(); await db.withTransaction((tx) => receiveReal(tx, text)); }
    return reply({ ok: true });
  } catch (err) {
    console.error('[sms] failed:', err instanceof Error ? err.message : 'unknown error');
    return reply({ error: 'server_error' }, 500);
  }
}
