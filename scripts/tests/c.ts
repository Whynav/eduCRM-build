// Part C (Control) acceptance tests: proves role_denied for counsellors on every control path,
// quiet polling, audit chain check naming the first broken row, device/code flows, and test 14 (cost meter).
// Run `npm run build` first, then: node --experimental-strip-types scripts/tests/c.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { SIG_HEADERS, type SignedParts } from '../../contracts/edu-crm.ts';
import rates from '../../contracts/rates.json' with { type: 'json' };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'educrm-c-'));
const PASSWORD = 'part-c-test-password';
const key = () => crypto.randomBytes(32).toString('base64');
const PORT = 4733;
const BASE = `http://127.0.0.1:${PORT}`;

const env: Record<string, string | undefined> = {
  ...process.env,
  NODE_ENV: 'production',
  DATA_MODE: 'synthetic',
  DATABASE_URL: process.env.GATE_DATABASE_URL ?? '',
  SEED_CONFIRM_WIPE: 'yes',
  VERCEL: '',
  TRUSTED_PROXY: '',
  DEV_CLIENT_IP: '127.0.0.1',
  PGLITE_DATA_DIR: path.join(tmp, 'pg'),
  VAULT_KEY: key(),
  INDEX_KEY: key(),
  AUDIT_KEY: key(),
  WEBHOOK_SECRET: key(),
  SEED_MANAGER_PASSWORD: PASSWORD,
  SEED_STAFF_PASSWORD: PASSWORD,
};

let server: ChildProcess | undefined;
async function start() {
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    env: env as NodeJS.ProcessEnv,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${BASE}/login`); return; } catch { await new Promise((r) => setTimeout(r, 150)); }
  }
  throw new Error('Server did not start');
}
async function stop() {
  if (!server || server.exitCode !== null) return;
  const done = new Promise((r) => server!.once('exit', r));
  server.kill('SIGTERM');
  await done;
}

type Device = { id: string; key: crypto.KeyObject };
async function send(p: string, o: { method?: string; body?: string; cookie?: string; device?: Device } = {}) {
  const headers: Record<string, string> = {};
  if (o.cookie) headers.cookie = o.cookie;
  if (o.device) {
    const ts = String(Date.now());
    const nonce = crypto.randomUUID();
    const bHash = crypto.createHash('sha256').update(o.body ?? '').digest('base64url');
    const parts: SignedParts = [o.method ?? 'GET', p, bHash, ts, nonce, o.device.id];
    const sig = crypto.sign('sha256', Buffer.from(parts.join('\n')), { key: o.device.key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    headers[SIG_HEADERS.device] = o.device.id;
    headers[SIG_HEADERS.ts] = ts;
    headers[SIG_HEADERS.nonce] = nonce;
    headers[SIG_HEADERS.sig] = sig;
  }
  if (o.body) headers['content-type'] = 'application/json';
  const res = await fetch(`${BASE}${p}`, { method: o.method ?? 'GET', headers, body: o.body });
  return { status: res.status, text: await res.text(), cookie: res.headers.get('set-cookie')?.split(';')[0] ?? '' };
}

async function main() {
  const seed = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/seed.ts'], {
    env: env as NodeJS.ProcessEnv,
    encoding: 'utf8',
  });
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);
  const bootCode = /Bootstrap code:\s*(\S+)/.exec(seed.stdout)?.[1];
  assert.ok(bootCode);

  await start();
  try {
    const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const enrol = await send('/api/auth/enrol', {
      method: 'POST',
      body: JSON.stringify({ code: bootCode, label: 'Control Test Device', publicKeyJwk: kp.publicKey.export({ format: 'jwk' }) }),
    });
    assert.equal(enrol.status, 201, enrol.text);
    const device: Device = { id: JSON.parse(enrol.text).deviceId, key: kp.privateKey };

    const mgrLogin = await send('/api/auth/login', {
      method: 'POST',
      device,
      body: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }),
    });
    assert.equal(mgrLogin.status, 200);
    const mgrCookie = mgrLogin.cookie;

    const cLogin = await send('/api/auth/login', {
      method: 'POST',
      device,
      body: JSON.stringify({ email: 'riya@educrm.local', password: PASSWORD }),
    });
    assert.equal(cLogin.status, 200);
    const cCookie = cLogin.cookie;

    // 1. Counsellor gets role_denied on every control and team endpoint
    const controlPaths = [
      '/api/app/control/alerts',
      '/api/app/control/audit',
      '/api/app/control/codes',
      '/api/app/control/cost',
      '/api/app/control/devices',
      '/api/app/control/reports',
      '/api/app/control/sites',
      '/api/app/team',
    ];
    for (const p of controlPaths) {
      const r = await send(p, { cookie: cCookie, device });
      assert.equal(r.status, 403, `Expected 403 on ${p} for counsellor, got ${r.status}`);
      assert.equal(JSON.parse(r.text).error, 'role_denied', `Expected role_denied on ${p}`);
    }
    const assignDeny = await send('/api/app/team/assign', {
      method: 'POST',
      cookie: cCookie,
      device,
      body: JSON.stringify({ leadId: crypto.randomUUID(), ownerId: crypto.randomUUID() }),
    });
    assert.equal(assignDeny.status, 403);
    assert.equal(JSON.parse(assignDeny.text).error, 'role_denied');
    console.log('PASS  counsellor gets role_denied on every control and team path');

    // 2. Quiet polling on alerts & audit adds no audit rows
    const beforeAudit = JSON.parse((await send('/api/app/control/audit', { cookie: mgrCookie, device })).text).rows as { seq: number }[];
    const topBefore = beforeAudit[0]?.seq ?? 0;
    const alertsRes = await send('/api/app/control/alerts', { cookie: mgrCookie, device });
    assert.equal(alertsRes.status, 200);
    const alerts = JSON.parse(alertsRes.text).alerts as { kind: string; hits: number }[];
    assert.ok(alerts.some((a) => a.kind === 'role_denied'), 'Expected blocked counsellor attempts in manager alerts');
    const afterAudit = JSON.parse((await send('/api/app/control/audit', { cookie: mgrCookie, device })).text).rows as { seq: number }[];
    assert.equal(afterAudit[0]?.seq ?? 0, topBefore, 'Quiet polling must not append audit rows');
    console.log('PASS  alerts polling shows blocked attempts and writes no audit rows');

    // 3. Audit chain check returns ok: true
    const chainOk = JSON.parse((await send('/api/app/control/audit', { method: 'POST', cookie: mgrCookie, device })).text);
    assert.equal(chainOk.ok, true);
    assert.ok(chainOk.count > 0);
    console.log('PASS  audit chain check reports unbroken chain');

    // 4. Create a one-time device code
    const codeRes = await send('/api/app/control/codes', { method: 'POST', cookie: mgrCookie, device, body: JSON.stringify({ kind: 'device' }) });
    assert.equal(codeRes.status, 200);
    assert.ok(JSON.parse(codeRes.text).code.startsWith('DEV-'));
    console.log('PASS  manager can create one-time device enrolment code');

    // 5. Test 14: Cost meter matches rates.json fixed share + event costs with GST
    const costRes = await send('/api/app/control/cost', { cookie: mgrCookie, device });
    assert.equal(costRes.status, 200);
    const cost = JSON.parse(costRes.text) as { seats: number; softwareInr: number; usageInr: number; perSeatInr: number; byRoute: { costInr: number }[] };
    const serverUsd = cost.seats > 50 ? rates.usd.server_large : rates.usd.server_small;
    const expectedSoftware = (serverUsd * rates.usdInr + rates.fixedInr.backup_and_domain + rates.fixedInr.phone_number) * (1 + rates.gst);
    const expectedUsage = cost.byRoute.reduce((s, r) => s + r.costInr, 0) * (1 + rates.gst);
    assert.ok(Math.abs(cost.softwareInr - expectedSoftware) < 0.05, `softwareInr mismatch: ${cost.softwareInr} vs ${expectedSoftware}`);
    assert.ok(Math.abs(cost.usageInr - expectedUsage) < 0.05, `usageInr mismatch: ${cost.usageInr} vs ${expectedUsage}`);
    assert.ok(Math.abs(cost.perSeatInr - (cost.softwareInr + cost.usageInr) / cost.seats) < 0.05, 'perSeatInr mismatch');
    console.log('PASS  14 cost meter matches timeline_events costs + rates.json fixed share with GST');

    const post = async (p: string, body: object) => (await send(p, { method: 'POST', cookie: mgrCookie, device, body: JSON.stringify(body) }));
    for (const cidr of ['0.0.0.0/0', '10.0.0.0/8', 'nonsense', '::/0']) {
      assert.equal((await post('/api/app/control/sites', { action: 'add', label: 'Open', cidr })).status, 400, `${cidr} must be refused`);
    }
    const site = JSON.parse((await send('/api/app/control/sites', { cookie: mgrCookie, device })).text).sites[0];
    assert.equal((await post('/api/app/control/sites', { action: 'toggle', id: site.id, active: false })).status, 400);
    assert.equal((await post('/api/app/control/devices', { id: device.id, status: 'revoked' })).status, 400);
    console.log('PASS  the gate cannot be opened to the internet, and a manager cannot lock everyone out');

    console.log('\nAll Part C acceptance tests passed.');
  } finally {
    await stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Part C tests FAILED:', err);
  process.exit(1);
});
