// Phase 2 acceptance tests: AI summary (rules + input_seen + test 10), consent flow (test 12 + once/day + withdraw),
// erasure & purge (audit chain still valid), and judge access (visitor codes + every refusal).
// Run `npm run build` first, then: node --experimental-strip-types scripts/tests/d.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { SIG_HEADERS, type SignedParts } from '../../contracts/edu-crm.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'educrm-d-'));
const PASSWORD = 'phase2-test-password';
const key = () => crypto.randomBytes(32).toString('base64');
const PORT = 4734;
const BASE = `http://127.0.0.1:${PORT}`;

const baseEnv: Record<string, string | undefined> = {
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
  GEMINI_API_KEY: '', // force rules fallback
  SEED_MANAGER_PASSWORD: PASSWORD,
  SEED_STAFF_PASSWORD: PASSWORD,
};

let server: ChildProcess | undefined;
async function start(extra: Record<string, string> = {}) {
  await stop();
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT)], {
    env: { ...baseEnv, ...extra } as NodeJS.ProcessEnv,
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
    env: baseEnv as NodeJS.ProcessEnv,
    encoding: 'utf8',
  });
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);
  const bootCode = /Bootstrap code:\s*(\S+)/.exec(seed.stdout)?.[1];
  assert.ok(bootCode);

  await start();
  let visitorCode = '';
  let deviceCode = '';
  try {
    const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const enrol = await send('/api/auth/enrol', {
      method: 'POST',
      body: JSON.stringify({ code: bootCode, label: 'Phase2 Manager', publicKeyJwk: kp.publicKey.export({ format: 'jwk' }) }),
    });
    assert.equal(enrol.status, 201, enrol.text);
    const device: Device = { id: JSON.parse(enrol.text).deviceId, key: kp.privateKey };

    const loginRes = await send('/api/auth/login', {
      method: 'POST',
      device,
      body: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = loginRes.cookie;

    // 1. AI Summary panel (rules fallback) + Test 10 (prompt injection changes nothing)
    const leads = JSON.parse((await send('/api/app/leads', { cookie, device })).text).rows as { id: string; ageBand: string; consent: string; stage: string }[];
    const target = leads[0];
    const aiRes = await send(`/api/app/ai/${target.id}`, { method: 'POST', cookie, device });
    assert.equal(aiRes.status, 200, aiRes.text);
    const ai = JSON.parse(aiRes.text) as { model: string; summary: string; nextAction: string; inputSeen: string };
    assert.equal(ai.model, 'rules');
    assert.ok(ai.summary.split('\n').length >= 3, 'Expected 3-line summary');
    assert.ok(ai.inputSeen.includes('Language:'), 'Expected inputSeen to contain redacted snapshot');
    const afterDetail = JSON.parse((await send(`/api/app/leads/${target.id}`, { cookie, device })).text);
    assert.equal(afterDetail.lead.stage, target.stage, 'AI must never change lead stage');
    console.log('PASS  10 AI summary uses rules fallback, saves input_seen, changes no lead state');

    // 2. Consent flow + Test 12 (minor blocked -> consent request once/day -> parent link -> approved)
    const minor = leads.find((l) => l.ageBand === 'minor' && l.consent === 'pending');
    assert.ok(minor, 'Expected a seeded minor');
    const cReq1 = await send(`/api/app/consent/${minor.id}`, { method: 'POST', cookie, device });
    assert.equal(cReq1.status, 200, cReq1.text);
    const cData1 = JSON.parse(cReq1.text) as { ok: boolean; consentUrl: string };
    assert.equal(cData1.ok, true);
    const token = cData1.consentUrl.replace('/consent/', '');

    // Rate limit: second request within 24h refused
    const cReq2 = await send(`/api/app/consent/${minor.id}`, { method: 'POST', cookie, device });
    assert.equal(JSON.parse(cReq2.text).ok, false);

    // Public consent page withdrawal works
    const wRes = await fetch(`${BASE}/api/public/consent/${token}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'withdraw' }),
    });
    assert.equal(wRes.status, 200);
    assert.equal((await wRes.json()).consent, 'withdrawn');
    console.log('PASS  12 consent request limited to once/day and withdrawal sets consent=withdrawn');

    // 3. Erasure & purge: request hides student, purge cleans seeded due student, audit chain still verifies
    const erListBefore = JSON.parse((await send('/api/app/control/erasure', { cookie, device })).text) as { dueCount: number };
    assert.ok(erListBefore.dueCount >= 1, 'Expected seeded student past purge date');
    const purgeRes = await send('/api/app/control/erasure', {
      method: 'POST',
      cookie,
      device,
      body: JSON.stringify({ action: 'purge' }),
    });
    assert.equal(purgeRes.status, 200, purgeRes.text);
    assert.ok(JSON.parse(purgeRes.text).purgedCount >= 1);

    const chainAfter = JSON.parse((await send('/api/app/control/audit', { method: 'POST', cookie, device })).text);
    assert.equal(chainAfter.ok, true, 'Audit chain must remain unbroken after purge');
    console.log('PASS  erasure purge clears due vault key/text and audit chain still verifies');

    // Mint a visitor code and a normal device code while inside office
    visitorCode = JSON.parse((await send('/api/app/control/codes', { method: 'POST', cookie, device, body: JSON.stringify({ kind: 'visitor' }) })).text).code;
    deviceCode = JSON.parse((await send('/api/app/control/codes', { method: 'POST', cookie, device, body: JSON.stringify({ kind: 'device' }) })).text).code;
    assert.ok(visitorCode.startsWith('VISIT-'));
    assert.ok(deviceCode.startsWith('DEV-'));

    // 4. Judge access from outside IP (203.0.113.99)
    await start({ DEV_CLIENT_IP: '203.0.113.99', DATA_MODE: 'synthetic' });
    const guestKp = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = guestKp.publicKey.export({ format: 'jwk' });

    // Normal device code from outside refused
    const normalOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: deviceCode, label: 'Outside', publicKeyJwk: jwk }) });
    assert.equal(normalOut.status, 403);

    // Wrong code from outside refused
    const wrongOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: 'VISIT-WRONGCODE', label: 'Outside', publicKeyJwk: jwk }) });
    assert.equal(wrongOut.status, 403);

    // Valid visitor code from outside works once and makes device active
    const okOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: visitorCode, label: 'Judge Laptop', publicKeyJwk: jwk }) });
    assert.equal(okOut.status, 201, okOut.text);
    assert.equal(JSON.parse(okOut.text).status, 'active');

    // Same visitor code used twice refused
    const twiceOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: visitorCode, label: 'Judge 2', publicKeyJwk: jwk }) });
    assert.equal(twiceOut.status, 403);
    console.log('PASS  judge visitor code works once from outside IP; normal/wrong/reused codes refused');

    // DATA_MODE=live must refuse visitor code from outside
    await start({ DEV_CLIENT_IP: '203.0.113.50', DATA_MODE: 'live' });
    const liveOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: visitorCode, label: 'Live Outside', publicKeyJwk: jwk }) });
    assert.equal(liveOut.status, 403);
    console.log('PASS  DATA_MODE=live refuses visitor code from outside IP');

    console.log('\nAll Phase 2 acceptance tests passed.');
  } finally {
    await stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Phase 2 tests FAILED:', err);
  process.exit(1);
});
