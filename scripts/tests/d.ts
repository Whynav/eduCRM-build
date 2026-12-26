// Phase 2 acceptance tests: AI summary (rules + input_seen + test 10), consent flow (test 12 + once/day + withdraw),
// erasure & purge (audit chain still valid), and judge access (visitor codes + every refusal).
// Run `npm run build` first, then: node --experimental-strip-types scripts/tests/d.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { SIG_HEADERS, signedPath, type SignedParts } from '../../contracts/edu-crm.ts';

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
  VIEW_LIMIT_PER_HOUR: '500',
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
    const parts: SignedParts = [o.method ?? 'GET', signedPath(new URL(p, BASE)), bHash, ts, nonce, o.device.id];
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

    // 2. Consent: links reach only the student or parent
    const call = async (p: string, body?: object) => JSON.parse((await send(p, { method: body ? 'POST' : 'GET', cookie, device, body: body && JSON.stringify(body) })).text);
    const pub = async (p: string, body: object, headers: Record<string, string> = {}) => {
      const r = await fetch(BASE + p, { method: 'POST', headers, body: JSON.stringify(body) });
      return { status: r.status, json: await r.json() };
    };
    const inbox = async (who: string, name: string) => (await call('/api/app/dispatch/simulate')).links.find((l: any) => l.who === who && l.name === name)?.url as string;
    await call('/api/app/dispatch/simulate', { channel: 'whatsapp', kind: 'phone', value: '9811177701', name: 'Tara Test', text: 'Hi, BBA?' });
    const tara = (await call('/api/app/leads?q=Tara')).rows[0].id;
    const asked = await call(`/api/app/consent/${tara}`, {});
    assert.equal(asked.ok, true);
    assert.ok(!JSON.stringify([asked, await call(`/api/app/leads/${tara}`)]).includes('/consent/'), 'staff must never see a consent link');
    assert.equal((await call(`/api/app/consent/${tara}`, {})).ok, false, 'once a day');
    const link = await inbox('student', 'Tara Test');
    const child = `${new Date().getFullYear() - 16}-05-05`;
    const kid = await pub(`/api/public${link}`, { action: 'submit', dob: child, parentPhone: '9811177702' });
    assert.equal(kid.status, 200); assert.ok(!JSON.stringify(kid.json).includes('/consent/'), 'a child must not receive the parent link');
    await pub(`/api/public${link}`, { action: 'submit', dob: '1990-01-01', agree: true });
    assert.equal((await call(`/api/app/leads/${tara}`)).lead.consent, 'pending', 'a child cannot retry as an adult');
    const parentLink = await inbox('parent', 'Tara Test');
    assert.equal((await pub(`/api/public${parentLink}`, { action: 'submit', agree: true })).status, 200);
    assert.equal((await call(`/api/app/leads/${tara}`)).lead.consent, 'given');
    await pub(`/api/public${link}`, { action: 'withdraw' });
    assert.equal((await call(`/api/app/leads/${tara}`)).lead.consent, 'withdrawn');
    assert.equal((await call(`/api/app/consent/${tara}`, {})).error, 'consent_required', 'no asking again after a no');
    console.log('PASS  12 only the student or parent gets the link; a child cannot approve or age up; stop means stop');

    // In a web chat the link arrives in the chat itself
    const chat = await pub('/api/public/chat', { name: 'Chat Test', phone: '9811177703', consent: true, text: 'Hello' });
    const token = { 'x-chat-token': chat.json.token };
    await fetch(`${BASE}/api/public/chat`, { headers: token });
    const chatLead = (await call('/api/app/leads?q=Chat')).rows[0].id;
    await call(`/api/app/consent/${chatLead}`, {});
    const got = await (await fetch(`${BASE}/api/public/chat`, { headers: token })).json();
    assert.ok(got.replies[0].joinUrl.startsWith('/consent/'));
    console.log('PASS  a permission link reaches an open web chat');

    // Real WhatsApp against a stand-in for Meta: signed in, answered out, never to a number that didn't write
    const sentTo: { to: string; text: { body: string } }[] = [];
    let refuse = false;
    const meta = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { if (!refuse) sentTo.push(JSON.parse(b)); r.statusCode = refuse ? 400 : 200; r.end('{}'); }); });
    await new Promise<void>((ok) => meta.listen(0, ok));
    await start({ WHATSAPP_API: `http://127.0.0.1:${(meta.address() as { port: number }).port}`, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: '55', WHATSAPP_APP_SECRET: 'app-secret', WHATSAPP_VERIFY_TOKEN: 'verify-me' });
    const hook = (path: string) => fetch(`${BASE}/api/webhooks/meta${path}`);
    assert.equal(await (await hook('?hub.mode=subscribe&hub.verify_token=verify-me&hub.challenge=77')).text(), '77');
    assert.equal((await hook('?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=77')).status, 403);
    const wa = (id: string, body: string) => JSON.stringify({ entry: [{ changes: [{ value: { metadata: { phone_number_id: '55' }, contacts: [{ wa_id: '919811177709', profile: { name: 'Wamika Test' } }], messages: [{ id, from: '919811177709', timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body } }] } }] }] });
    const deliver = async (raw: string, key = 'app-secret') => (await fetch(`${BASE}/api/webhooks/meta`, { method: 'POST', headers: { 'x-hub-signature-256': `sha256=${crypto.createHmac('sha256', key).update(raw).digest('hex')}` }, body: raw })).status;
    const first = wa('wamid.1', 'Hi, papa ka number 9811177708 hai');
    assert.equal(await deliver(first, 'wrong'), 401);
    assert.equal(await deliver(first), 200); assert.equal(await deliver(first), 200);
    const wam = (await call('/api/app/leads?q=Wamika')).rows; assert.equal(wam.length, 1);
    let open = await call(`/api/app/leads/${wam[0].id}`);
    assert.equal(open.timeline.filter((e: any) => e.channel === 'whatsapp').length, 1, 'Meta retries must not repeat a message');
    assert.ok(!/98111777/.test(JSON.stringify(open)), 'numbers stay sealed');
    await call(`/api/app/consent/${wam[0].id}`, {});
    assert.equal(sentTo[0]?.to, '919811177709'); const waLink = /\/consent\/\S+/.exec(sentTo[0].text.body)![0];
    await pub(`/api/public${waLink}`, { action: 'submit', dob: '2000-01-01', agree: true });
    open = await call(`/api/app/leads/${wam[0].id}`);
    const self = open.contacts.find((c: any) => c.relation === 'student'), papa = open.contacts.find((c: any) => c.relation === 'father');
    const say = (contactId: string, text: string) => call('/api/app/dispatch', { leadId: wam[0].id, contactId, channel: 'whatsapp', text });
    assert.equal((await say(self.id, 'BBA fees are on the site.')).status, 'sent'); assert.equal(sentTo.length, 2);
    await say(papa.id, 'Hello sir.'); assert.equal(sentTo.length, 2, 'a number that never wrote to us is not messaged');
    refuse = true; assert.equal((await say(self.id, 'Second try')).error, 'invalid_input');
    assert.ok(!JSON.stringify(await call(`/api/app/leads/${wam[0].id}`)).includes('Second try'), 'a refused message is not shown as sent');
    meta.close();
    console.log('PASS  real WhatsApp: only signed messages in, only to people who wrote, failures are never shown as sent');

    // Names stay out of what the AI sees
    const all = (await call('/api/app/leads')).rows as { id: string; displayName: string }[];
    for (const l of all.slice(0, 8)) {
      const seen = (await call(`/api/app/ai/${l.id}`, {})).inputSeen as string;
      for (const n of l.displayName.split(' ')) assert.ok(!new RegExp(`\\b${n}\\b`, 'i').test(seen), `${n} reached the AI: ${seen}`);
      assert.doesNotMatch(seen, /contact:|\/consent\/|\d{10}/);
    }
    console.log('PASS  the AI never receives a name, number or link');

    // Asking for erasure closes an open chat
    await call('/api/app/control/erasure', { action: 'request', leadId: chatLead });
    assert.equal((await pub('/api/public/chat', { text: 'still here' }, token)).status, 404);
    assert.equal((await call(`/api/app/leads/${chatLead}`)).error, 'not_in_scope');
    console.log('PASS  an erased student is hidden and their chat is closed');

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
    const spare = JSON.parse((await send('/api/app/control/codes', { method: 'POST', cookie, device, body: JSON.stringify({ kind: 'visitor' }) })).text).code;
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
    const liveOut = await send('/api/auth/enrol', { method: 'POST', body: JSON.stringify({ code: spare, label: 'Live Outside', publicKeyJwk: jwk }) });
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
