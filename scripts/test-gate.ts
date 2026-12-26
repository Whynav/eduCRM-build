// Security tests as real HTTP. Self-contained: seeds throwaway databases and starts its own servers, so your
// own data and bootstrap code are untouched. Run `npm run build` first.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { SIG_HEADERS, type SignedParts } from '../contracts/edu-crm.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'educrm-gate-'));
const PASSWORD = 'gate-test-password';
const key = () => crypto.randomBytes(32).toString('base64');
type Env = Record<string, string | undefined>;
const base: Env = {
  ...process.env, NODE_ENV: 'production', DATA_MODE: 'synthetic', DATABASE_URL: process.env.GATE_DATABASE_URL ?? '', SEED_CONFIRM_WIPE: 'yes',
  VERCEL: '', TRUSTED_PROXY: '', DEV_CLIENT_IP: '127.0.0.1', PGLITE_DATA_DIR: path.join(tmp, 'pg'), VIEW_LIMIT_PER_HOUR: '5',
  VAULT_KEY: key(), INDEX_KEY: key(), AUDIT_KEY: key(), WEBHOOK_SECRET: key(), SEED_MANAGER_PASSWORD: PASSWORD, SEED_STAFF_PASSWORD: PASSWORD,
};
const PORT = 4731, URL_ = `http://127.0.0.1:${PORT}`;
let server: ChildProcess | undefined;

async function start(env: Env = {}) {
  await stop();
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], { env: { ...base, ...env } as NodeJS.ProcessEnv, stdio: ['ignore', 'ignore', 'pipe'] });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${URL_}/login`); return; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  throw new Error('Server did not start. Run npm run build first.');
}
async function stop() {
  if (!server || server.exitCode !== null) return;
  const done = new Promise((r) => server!.once('exit', r));
  server.kill('SIGTERM');
  await done;
}
/** Direct database access, only while no server holds the PGlite files. */
async function withDb<T>(fn: (q: (sql: string, p?: unknown[]) => Promise<Record<string, any>[]>) => Promise<T>): Promise<T> {
  Object.assign(process.env, { DATABASE_URL: base.DATABASE_URL, PGLITE_DATA_DIR: base.PGLITE_DATA_DIR, AUDIT_KEY: base.AUDIT_KEY });
  const { getDb } = await import('../src/server/db.ts');
  const db = await getDb();
  try { return await fn(async (sql, p) => (await db.query(sql, p)).rows); }
  finally { await db.close(); delete (globalThis as any).__eduCrmDb; }
}
async function chain() {
  Object.assign(process.env, { DATABASE_URL: base.DATABASE_URL, PGLITE_DATA_DIR: base.PGLITE_DATA_DIR, AUDIT_KEY: base.AUDIT_KEY });
  const { getDb } = await import('../src/server/db.ts');
  const { verifyAuditChain } = await import('../src/server/guard/audit.ts');
  const db = await getDb();
  try { return await db.withTransaction((tx) => verifyAuditChain(tx)); }
  finally { await db.close(); delete (globalThis as any).__eduCrmDb; }
}

type Device = { id: string; key: crypto.KeyObject };
type Opts = { method?: string; body?: string; sentBody?: string; cookie?: string; device?: Device; ts?: number; nonce?: string; headers?: Record<string, string>; signedPath?: string };
async function send(p: string, o: Opts = {}) {
  const headers: Record<string, string> = { ...o.headers };
  if (o.cookie) headers.cookie = o.cookie;
  if (o.device) {
    const ts = String(o.ts ?? Date.now()), nonce = o.nonce ?? crypto.randomUUID();
    const parts: SignedParts = [o.method ?? 'GET', o.signedPath ?? p, crypto.createHash('sha256').update(o.body ?? '').digest('base64url'), ts, nonce, o.device.id];
    Object.assign(headers, {
      [SIG_HEADERS.device]: o.device.id, [SIG_HEADERS.ts]: ts, [SIG_HEADERS.nonce]: nonce,
      [SIG_HEADERS.sig]: crypto.sign('sha256', Buffer.from(parts.join('\n')), { key: o.device.key, dsaEncoding: 'ieee-p1363' }).toString('base64url'),
    });
  }
  const res = await fetch(URL_ + p, { method: o.method, headers, body: o.sentBody ?? o.body });
  const text = await res.text();
  return { status: res.status, text, json: (() => { try { return JSON.parse(text); } catch { return {}; } })(), res };
}
const newKey = () => crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const login = (device: Device | undefined, email: string, password = PASSWORD, extra: Opts = {}) =>
  send('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }), device, ...extra });
const cookieOf = (r: Awaited<ReturnType<typeof send>>) => (r.res.headers.get('set-cookie') ?? '').split(';')[0];

let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); console.log(`PASS  ${name}`); }
  catch (e) { failed++; console.log(`FAIL  ${name}\n      ${(e as Error).message.split('\n').slice(0, 6).join('\n      ')}`); }
}
const refused = (r: { status: number; json: any; text: string }, reason: string, status = 403) => {
  assert.equal(r.json.error, reason, `expected ${reason}, got ${r.status} ${r.text.slice(0, 120)}`);
  assert.equal(r.status, status);
};

async function main() {
  const seeded = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/seed.ts'], { env: base as NodeJS.ProcessEnv, encoding: 'utf8' });
  const code = /Bootstrap code: (\S+)/.exec(seeded.stdout)?.[1];
  assert.ok(code, `Seed failed: ${seeded.stderr}`);
  const secrets = await withDb((q) => q('SELECT id, owner_id FROM leads WHERE erasure_requested_at IS NOT NULL'));

  await start();
  const kp = newKey();
  const enrol = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code, label: 'Gate test', publicKeyJwk: { ...kp.publicKey.export({ format: 'jwk' }), d: 'must-not-be-stored' } }) });
  assert.equal(enrol.status, 201, enrol.text);
  const pc: Device = { id: enrol.json.deviceId, key: kp.privateKey };
  const thief: Device = { id: pc.id, key: newKey().privateKey };
  const riya = cookieOf(await login(pc, 'riya@educrm.local')), aman = cookieOf(await login(pc, 'aman@educrm.local'));
  const manager = cookieOf(await login(pc, 'manager@educrm.local'));
  assert.ok(riya && aman && manager, 'logins failed');
  const get = (p: string, cookie = riya, more: Opts = {}) => send(p, { cookie, device: pc, ...more });

  await check('0  a proper request works and is not cached', async () => {
    const r = await get('/api/app/me');
    assert.equal(r.status, 200, r.text); assert.equal(r.res.headers.get('cache-control'), 'no-store');
  });
  await check('2a copied cookies without the device key are refused', async () => {
    refused(await send('/api/app/me', { cookie: riya }), 'device_unregistered');
    refused(await get('/api/app/me', riya, { device: thief }), 'bad_signature');
  });
  await check('2b the right password on an unregistered browser is refused', async () => {
    refused(await login(undefined, 'riya@educrm.local'), 'device_unregistered');
    refused(await login(thief, 'riya@educrm.local'), 'bad_signature');
  });
  await check('2c an enrolment code works once, and a second device gets nothing', async () => {
    refused(await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code, label: 'x', publicKeyJwk: newKey().publicKey.export({ format: 'jwk' }) }) }), 'device_unregistered');
  });
  await check('3  replayed, changed and old requests are refused', async () => {
    assert.equal((await get('/api/app/me', riya, { nonce: 'once' })).status, 200);
    refused(await get('/api/app/me', riya, { nonce: 'once' }), 'replayed_request');
    refused(await get('/api/app/me', riya, { ts: Date.now() - 61_000 }), 'stale_request');
    refused(await get('/api/app/leads?x=1', riya, { signedPath: '/api/app/leads' }), 'bad_signature');
    refused(await login(pc, 'riya@educrm.local', PASSWORD, { sentBody: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }) }), 'bad_signature');
  });
  const amanLead = (await get('/api/app/leads', aman)).json.rows[0].id as string;
  await check("5  another counsellor's student is refused, whatever role is claimed", async () => {
    refused(await get(`/api/app/leads/${amanLead}?role=manager`, riya, { headers: { 'x-role': 'manager' } }), 'not_in_scope');
  });
  await check('5b export is refused for everyone, including the manager', async () => {
    refused(await get('/api/app/export', manager), 'export_blocked');
  });
  const mine = (await get('/api/app/leads')).json.rows as { id: string }[];
  await check('7  no full phone, email or encrypted value reaches the browser', async () => {
    const bodies = [(await get('/api/app/leads')).text, ...(await Promise.all(mine.slice(0, 3).map((l) => get(`/api/app/leads/${l.id}`)))).map((r) => r.text)];
    for (const raw of bodies) {
      const b = raw.replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'ID'); // random ids can hold ten digits in a row
      assert.doesNotMatch(b, /[6-9]\d{4}[\s-]?\d{5}|[a-z0-9.]+@example\.test(?<!•@example\.test)|cipher|blind/i);
    }
  });
  await check('8  the quota stops the sixth different student (limit set to 5 here), even in parallel', async () => {
    const all = await Promise.all(mine.map((l) => get(`/api/app/leads/${l.id}`)));
    const opened = all.filter((r) => r.status === 200).length;
    assert.equal(opened, 5, `opened ${opened} different students`);
    all.filter((r) => r.status !== 200).forEach((r) => refused(r, 'view_quota', 429));
    assert.equal((await get(`/api/app/leads/${mine[all.findIndex((r) => r.status === 200)].id}`)).status, 200, 'reopening a seen student must still work');
  });
  await check('   five wrong passwords lock the account', async () => {
    for (let i = 0; i < 4; i++) refused(await login(pc, 'kiran@educrm.local', 'wrong'), 'no_session', 401);
    refused(await login(pc, 'kiran@educrm.local', 'wrong'), 'locked', 423);
    refused(await login(pc, 'kiran@educrm.local'), 'locked', 423);
  });
  await check('6a 50 parallel reads all succeed', async () => {
    const rs = await Promise.all(Array.from({ length: 50 }, () => get('/api/app/leads')));
    assert.equal(rs.filter((r) => r.status === 200).length, 50);
  });
  await stop();
  await check('6b the audit chain is unbroken and named every refusal', async () => {
    const c = await chain();
    assert.ok(c.ok, `broken at ${JSON.stringify(c)}`);
    await withDb(async (q) => {
      const reasons = (await q(`SELECT DISTINCT reason FROM audit_log WHERE outcome = 'blocked'`)).map((r) => r.reason);
      for (const r of ['device_unregistered', 'bad_signature', 'replayed_request', 'stale_request', 'not_in_scope', 'export_blocked', 'view_quota', 'locked']) assert.ok(reasons.includes(r), `no audit row for ${r}`);
      const cross = await q(`SELECT outcome FROM audit_log WHERE $1::uuid = ANY(lead_ids) AND action = 'leads.read'`, [amanLead]);
      assert.deepEqual(cross.map((r) => r.outcome), ['blocked'], 'the refused read must not be logged as allowed');
      assert.equal((await q(`SELECT count(*)::int AS n FROM devices WHERE public_key_jwk ? 'd'`))[0].n, 0, 'a private key part was stored');
      assert.equal(secrets.length, 1);
    });
  });

  await start({ DEV_CLIENT_IP: '203.0.113.9' });
  const forged = { 'x-forwarded-for': '127.0.0.1', 'x-real-ip': '127.0.0.1', 'x-vercel-forwarded-for': '127.0.0.1', 'x-middleware-subrequest': 'src/middleware:src/middleware:src/middleware:src/middleware:src/middleware' };
  await check('1  a valid session and device outside the office is refused', async () => {
    refused(await get('/api/app/me'), 'off_network');
    refused(await login(pc, 'riya@educrm.local'), 'off_network');
    refused(await send('/api/auth/enrol', { method: 'POST', body: '{}' }), 'off_network');
  });
  await check('4  forged address headers do not help', async () => refused(await get('/api/app/me', riya, { headers: forged }), 'off_network'));
  await start({ DATA_MODE: 'live' });
  await check('   DEV_CLIENT_IP is ignored in production with real data', async () => refused(await get('/api/app/me'), 'off_network'));
  await start({ VERCEL: '1' });
  await check('   on Vercel only its own header counts', async () => {
    refused(await get('/api/app/me', riya, { headers: { 'x-forwarded-for': '127.0.0.1' } }), 'off_network');
    assert.equal((await get('/api/app/me', riya, { headers: { 'x-vercel-forwarded-for': '127.0.0.1' } })).status, 200);
  });
  await start({ AUDIT_KEY: '' });
  await check('6c if the audit row cannot be written, no data comes back', async () => {
    const r = await get('/api/app/leads');
    assert.equal(r.status, 500); assert.equal(r.json.rows, undefined);
  });
  await stop();
  await check('6d an edited audit row is named', async () => {
    const seq = await withDb(async (q) => Number((await q(`UPDATE audit_log SET action = 'nothing.happened' WHERE seq = 7 RETURNING seq`))[0].seq));
    assert.deepEqual(await chain(), { ok: false, brokenAtSeq: seq });
  });
  console.log(failed ? `\n${failed} FAILED` : '\nAll gate tests passed.');
}

main().catch((e) => { failed++; console.error(e); }).finally(async () => {
  await stop();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(failed ? 1 : 0);
});
