import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SIG_HEADERS, type SignedParts } from '../contracts/edu-crm.ts';

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const BASE_URL = process.env.GATE_TEST_URL || 'http://127.0.0.1:3000';
const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD || '';

function sha256Base64Url(value: string): string {
  return crypto.createHash('sha256').update(value).digest('base64url');
}

function makeKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const publicKeyJwk = publicKey.export({ format: 'jwk' });
  return { publicKeyJwk, privateKey };
}

function signRequest(opts: {
  method: string;
  pathAndQuery: string;
  body?: string;
  deviceId: string;
  privateKey: crypto.KeyObject;
  ts?: string;
  nonce?: string;
}): Record<string, string> {
  const ts = opts.ts ?? String(Date.now());
  const nonce = opts.nonce ?? crypto.randomBytes(16).toString('base64url');
  const bodyHash = sha256Base64Url(opts.body ?? '');
  const parts: SignedParts = [opts.method.toUpperCase(), opts.pathAndQuery, bodyHash, ts, nonce, opts.deviceId];
  const sig = crypto.sign('sha256', Buffer.from(parts.join('\n'), 'utf8'), {
    key: opts.privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return {
    [SIG_HEADERS.device]: opts.deviceId,
    [SIG_HEADERS.ts]: ts,
    [SIG_HEADERS.nonce]: nonce,
    [SIG_HEADERS.sig]: sig.toString('base64url'),
  };
}

function extractCookie(res: Response): string {
  const setCookie = res.headers.get('set-cookie') || '';
  const match = /educrm_session=([^;]+)/.exec(setCookie);
  assert.ok(match, 'Expected educrm_session cookie from login');
  return `educrm_session=${match[1]}`;
}

async function enrolBootstrap(label: string) {
  // Read bootstrap code from a fresh env/arg or seed output via GATE_BOOTSTRAP_CODE
  const code = process.env.GATE_BOOTSTRAP_CODE;
  assert.ok(code, 'Set GATE_BOOTSTRAP_CODE to the bootstrap code printed by npm run seed');
  const keys = makeKeyPair();
  const res = await fetch(`${BASE_URL}/api/auth/enrol`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, label, publicKeyJwk: keys.publicKeyJwk }),
  });
  const data = (await res.json()) as { deviceId: string; status: string; message?: string };
  assert.equal(res.status, 201, `Enrol failed: ${data.message}`);
  assert.equal(data.status, 'active');
  return { deviceId: data.deviceId, ...keys };
}

async function login(email: string, password: string, deviceId: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, deviceId }),
  });
  const data = (await res.json()) as { message?: string };
  assert.equal(res.status, 200, `Login failed for ${email}: ${data.message}`);
  return extractCookie(res);
}

async function run() {
  console.log(`Running gate tests against ${BASE_URL} ...`);
  assert.ok(STAFF_PASSWORD, 'SEED_STAFF_PASSWORD missing in .env.local');

  // Enrol device and sign in as counsellor riya@educrm.local
  const device = await enrolBootstrap('Gate Test Device');
  const riyaCookie = await login('riya@educrm.local', STAFF_PASSWORD, device.deviceId);
  const amanCookie = await login('aman@educrm.local', STAFF_PASSWORD, device.deviceId);

  // Sanity check: valid signed request succeeds
  {
    const headers = {
      cookie: riyaCookie,
      ...signRequest({ method: 'GET', pathAndQuery: '/api/app/me', deviceId: device.deviceId, privateKey: device.privateKey }),
    };
    const res = await fetch(`${BASE_URL}/api/app/me`, { headers });
    assert.equal(res.status, 200, 'Expected valid signed GET /api/app/me to succeed');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    console.log('✓ Valid signed request returns 200 with Cache-Control: no-store');
  }

  // Test 2: Cookies copied to another browser on the office network (no device key / wrong device)
  {
    const resNoKey = await fetch(`${BASE_URL}/api/app/me`, { headers: { cookie: riyaCookie } });
    assert.equal(resNoKey.status, 403, 'Expected copied cookie without device headers to return 403');
    const bodyNoKey = (await resNoKey.json()) as { error: string };
    assert.equal(bodyNoKey.error, 'device_unregistered');

    const otherKeys = makeKeyPair();
    const resBadSig = await fetch(`${BASE_URL}/api/app/me`, {
      headers: {
        cookie: riyaCookie,
        ...signRequest({ method: 'GET', pathAndQuery: '/api/app/me', deviceId: device.deviceId, privateKey: otherKeys.privateKey }),
      },
    });
    assert.equal(resBadSig.status, 403, 'Expected copied cookie with different key to return 403');
    const bodyBadSig = (await resBadSig.json()) as { error: string };
    assert.equal(bodyBadSig.error, 'bad_signature');
    console.log('✓ Test 2 passed: copied cookie without matching device key refused (403)');
  }

  // Test 3: Replayed request, changed body, stale timestamp (> 60s)
  {
    const nonce = crypto.randomBytes(16).toString('base64url');
    const sigHeaders = signRequest({
      method: 'GET',
      pathAndQuery: '/api/app/me',
      deviceId: device.deviceId,
      privateKey: device.privateKey,
      nonce,
    });
    const first = await fetch(`${BASE_URL}/api/app/me`, { headers: { cookie: riyaCookie, ...sigHeaders } });
    assert.equal(first.status, 200);

    const replay = await fetch(`${BASE_URL}/api/app/me`, { headers: { cookie: riyaCookie, ...sigHeaders } });
    assert.equal(replay.status, 403, 'Expected replayed nonce to return 403');
    const replayBody = (await replay.json()) as { error: string };
    assert.equal(replayBody.error, 'replayed_request');

    const staleTs = String(Date.now() - 120_000);
    const staleHeaders = signRequest({
      method: 'GET',
      pathAndQuery: '/api/app/me',
      deviceId: device.deviceId,
      privateKey: device.privateKey,
      ts: staleTs,
    });
    const stale = await fetch(`${BASE_URL}/api/app/me`, { headers: { cookie: riyaCookie, ...staleHeaders } });
    assert.equal(stale.status, 403, 'Expected stale timestamp to return 403');
    const staleBody = (await stale.json()) as { error: string };
    assert.equal(staleBody.error, 'stale_request');

    const signedForOtherPath = signRequest({
      method: 'GET',
      pathAndQuery: '/api/app/me?tampered=1',
      deviceId: device.deviceId,
      privateKey: device.privateKey,
    });
    const tampered = await fetch(`${BASE_URL}/api/app/me`, { headers: { cookie: riyaCookie, ...signedForOtherPath } });
    assert.equal(tampered.status, 403, 'Expected tampered request to return 403');
    console.log('✓ Test 3 passed: replay, stale timestamp, and tampered request refused (403)');
  }

  // Test 4: Forged x-forwarded-for and x-middleware-subrequest
  {
    const res = await fetch(`${BASE_URL}/api/app/me`, {
      headers: {
        cookie: riyaCookie,
        'x-forwarded-for': '127.0.0.1',
        'x-middleware-subrequest': 'middleware:middleware:middleware:middleware:middleware',
      },
    });
    assert.equal(res.status, 403, 'Expected forged headers without valid device signature to return 403');
    console.log('✓ Test 4 passed: forged x-forwarded-for and x-middleware-subrequest refused (403)');
  }

  // Test 5: Counsellor opens another counsellor's lead or sends role=manager
  {
    const amanListHeaders = {
      cookie: amanCookie,
      ...signRequest({ method: 'GET', pathAndQuery: '/api/app/leads', deviceId: device.deviceId, privateKey: device.privateKey }),
    };
    const amanListRes = await fetch(`${BASE_URL}/api/app/leads`, { headers: amanListHeaders });
    assert.equal(amanListRes.status, 200);
    const amanPage = (await amanListRes.json()) as { rows: { id: string }[] };
    assert.ok(amanPage.rows.length > 0, 'Expected Aman to have seeded leads');

    const otherLeadId = amanPage.rows[0].id;
    const crossReadHeaders = {
      cookie: riyaCookie,
      ...signRequest({
        method: 'GET',
        pathAndQuery: `/api/app/leads/${otherLeadId}?role=manager`,
        deviceId: device.deviceId,
        privateKey: device.privateKey,
      }),
    };
    const crossReadRes = await fetch(`${BASE_URL}/api/app/leads/${otherLeadId}?role=manager`, { headers: crossReadHeaders });
    assert.equal(crossReadRes.status, 403, 'Expected cross-counsellor lead read with role=manager to return 403');
    const crossBody = (await crossReadRes.json()) as { error: string };
    assert.equal(crossBody.error, 'not_in_scope');
    console.log('✓ Test 5 passed: cross-counsellor lead read and spoofed role=manager refused (403)');
  }

  // Test 6 (HTTP concurrency): 50 parallel reads all succeed cleanly
  {
    const reqs = Array.from({ length: 50 }, () => {
      const headers = {
        cookie: riyaCookie,
        ...signRequest({ method: 'GET', pathAndQuery: '/api/app/me', deviceId: device.deviceId, privateKey: device.privateKey }),
      };
      return fetch(`${BASE_URL}/api/app/me`, { headers });
    });
    const responses = await Promise.all(reqs);
    const okCount = responses.filter((r) => r.status === 200).length;
    assert.equal(okCount, 50, `Expected 50 parallel reads to return 200, got ${okCount}`);
    console.log('✓ Test 6 passed: 50 parallel reads returned 200');
  }

  console.log('\nAll gate HTTP tests passed!');
}

run().catch((err) => {
  console.error('\nGate tests FAILED:', err);
  process.exit(1);
});
