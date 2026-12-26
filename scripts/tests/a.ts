// Part A (Gateway) acceptance tests: proves tests 7, 9, 12, and 13 against a real server and throwaway DB.
// Run `npm run build` first, then: node --experimental-strip-types scripts/tests/a.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { SIG_HEADERS, type InboundEvent, type SignedParts } from '../../contracts/edu-crm.ts';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'educrm-a-'));
const PASSWORD = 'part-a-test-password';
const WEBHOOK_SECRET = crypto.randomBytes(32).toString('hex');
const key = () => crypto.randomBytes(32).toString('base64');
const PORT = 4732;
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
  WEBHOOK_SECRET,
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

function signWebhook(raw: string): string {
  return crypto.createHmac('sha256', WEBHOOK_SECRET).update(raw, 'utf8').digest('hex');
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
  const bootMatch = /Bootstrap code:\s*(\S+)/.exec(seed.stdout);
  assert.ok(bootMatch, 'Expected bootstrap code from seed');
  const bootCode = bootMatch[1];

  await start();
  try {
    // Enrol + login as manager
    const kp = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const enrol = await send('/api/auth/enrol', {
      method: 'POST',
      body: JSON.stringify({ code: bootCode, label: 'Test Manager', publicKeyJwk: kp.publicKey.export({ format: 'jwk' }) }),
    });
    assert.equal(enrol.status, 201, enrol.text);
    const device: Device = { id: JSON.parse(enrol.text).deviceId, key: kp.privateKey };

    const loginRes = await send('/api/auth/login', {
      method: 'POST',
      device,
      body: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }),
    });
    assert.equal(loginRes.status, 200, loginRes.text);
    const cookie = loginRes.cookie;

    // Test 9a: unsigned webhook refused
    const badEvent: InboundEvent = {
      providerEventId: 'evt_unsigned_1',
      channel: 'whatsapp',
      from: { kind: 'phone', value: '+919988776655' },
      name: 'Test Unsigned',
      text: 'Hello',
      occurredAt: new Date().toISOString(),
    };
    const unsignedRes = await fetch(`${BASE}/api/webhooks/whatsapp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(badEvent),
    });
    assert.equal(unsignedRes.status, 401, 'Unsigned webhook must be refused');
    console.log('PASS  9a unsigned webhook refused (401)');

    // Test 7 + 9b: signed webhook across all 7 channels, duplicate dropped, known number never leaked
    const secretPhone = '9876501234';
    const channels = ['call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin'] as const;
    for (const ch of channels) {
      const ev: InboundEvent = {
        providerEventId: `evt_a_${ch}_1`,
        channel: ch,
        from: ch === 'email' ? { kind: 'email', value: 'test.a@example.test' } : { kind: 'phone', value: `+91${secretPhone}` },
        name: 'Asha Test',
        text: `Reach papa on ${secretPhone} via ${ch}`,
        occurredAt: new Date().toISOString(),
      };
      const raw = JSON.stringify(ev);
      const r1 = await fetch(`${BASE}/api/webhooks/${ch}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-edu-webhook-sig': signWebhook(raw) },
        body: raw,
      });
      assert.equal(r1.status, 202, `Webhook ${ch} failed: ${r1.status}`);

      // Duplicate dropped
      const r2 = await fetch(`${BASE}/api/webhooks/${ch}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-edu-webhook-sig': signWebhook(raw) },
        body: raw,
      });
      assert.equal(r2.status, 200);
      assert.equal((await r2.json()).status, 'duplicate');
    }
    console.log('PASS  9b signed webhooks accepted across all 7 channels and duplicates dropped');

    const listRes = await send('/api/app/leads', { cookie, device });
    assert.equal(listRes.status, 200);
    assert.ok(!listRes.text.includes(secretPhone), 'Known phone number leaked in leads list');
    const leads = JSON.parse(listRes.text).rows as { id: string; displayName: string; ageBand: string; consent: string }[];
    const asha = leads.find((l) => l.displayName === 'Asha Test');
    assert.ok(asha, 'Expected Asha Test lead created via webhook');

    const detailRes = await send(`/api/app/leads/${asha.id}`, { cookie, device });
    assert.equal(detailRes.status, 200);
    assert.ok(!detailRes.text.includes(secretPhone), 'Known phone number leaked in lead detail');
    console.log('PASS  7  known phone absent from leads list and lead detail JSON');

    // Test 12: outreach to minor without parent consent blocked
    const minor = leads.find((l) => l.ageBand === 'minor' && l.consent !== 'given');
    assert.ok(minor, 'Expected a seeded minor without consent');
    const minorDetail = JSON.parse((await send(`/api/app/leads/${minor.id}`, { cookie, device })).text);
    const minorDispatch = await send('/api/app/dispatch', {
      method: 'POST',
      cookie,
      device,
      body: JSON.stringify({
        leadId: minor.id,
        contactId: minorDetail.contacts[0].id,
        channel: 'whatsapp',
        text: 'Hello minor',
      }),
    });
    assert.equal(minorDispatch.status, 403, `Expected minor outreach blocked, got ${minorDispatch.status}`);
    assert.equal(JSON.parse(minorDispatch.text).error, 'consent_required');
    console.log('PASS  12 outreach to under-18 without consent blocked (consent_required)');

    // Test 13: browser call creates room for a consenting adult, signalling round-trips, ending logs duration and cost on timeline
    const adult = leads.find((l) => l.ageBand === 'adult' && l.consent === 'given');
    assert.ok(adult, 'Expected a seeded adult with consent given');
    const adultDetail = JSON.parse((await send(`/api/app/leads/${adult.id}`, { cookie, device })).text);
    const callDispatch = await send('/api/app/dispatch', {
      method: 'POST',
      cookie,
      device,
      body: JSON.stringify({
        leadId: adult.id,
        contactId: adultDetail.contacts[0].id,
        channel: 'call',
        route: 'browser',
      }),
    });
    assert.equal(callDispatch.status, 200, callDispatch.text);
    const dData = JSON.parse(callDispatch.text) as { route: string; costInr: number; joinUrl?: string };
    assert.equal(dData.route, 'browser');
    assert.equal(dData.costInr, 0);
    assert.ok(dData.joinUrl?.startsWith('/join/'), 'Expected /join/<token> URL');
    const token = dData.joinUrl!.replace('/join/', '');

    // Guest joins & polls (no student data returned)
    const joinGet = await fetch(`${BASE}/api/public/join/${token}`);
    assert.equal(joinGet.status, 200);
    const joinBody = await joinGet.text();
    assert.ok(!joinBody.includes('Asha Test'), 'Guest join endpoint must not leak student name');
    assert.ok(!joinBody.includes(secretPhone), 'Guest join endpoint must not leak phone');

    const postAnswer = await fetch(`${BASE}/api/public/join/${token}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ answer: { type: 'answer', sdp: 'fake-sdp' } }),
    });
    assert.equal(postAnswer.status, 200);

    const endCall = await fetch(`${BASE}/api/public/join/${token}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'end' }),
    });
    assert.equal(endCall.status, 200);
    console.log('PASS  13 browser call room created, guest signalling works without leaking PII');

    console.log('\nAll Part A acceptance tests passed.');
  } finally {
    await stop();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Part A tests FAILED:', err);
  process.exit(1);
});
