// Phase 2 acceptance tests: AI summary (rules + input_seen + test 10), consent flow (test 12 + once/day + withdraw),
// erasure & purge (audit chain still valid), and judge access (visitor codes + every refusal).
// Run `npm run build` first, then: node --experimental-strip-types scripts/tests/d.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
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
  let office: { cookie: string; device: Device };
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
    assert.ok(ai.inputSeen.includes('Reply language:'), 'Expected inputSeen to contain redacted snapshot');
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

    // The pipeline counts everyone, and seven channels meet on one student even though the email arrives from another address
    const pipe = (await call('/api/app/team')).pipeline as { stage: string; total: number; name: string }[];
    const totals = Object.values(Object.fromEntries(pipe.map((p) => [p.stage, p.total]))) as number[];
    assert.ok(totals.length >= 6 && totals.reduce((a, b) => a + b, 0) >= 55); assert.ok(pipe.every((p) => pipe.filter((q) => q.stage === p.stage).length <= 5));
    for (const [channel, kind, text] of [['webchat', 'phone', 'BBA please. My email is seven@example.com'], ['whatsapp', 'phone', 'hi'], ['email', 'email', 'marks'], ['sms', 'phone', 'ok'], ['call', 'phone', 'fees'], ['video', 'phone', 'campus'], ['walkin', 'phone', 'visit']]) {
      await call('/api/app/dispatch/simulate', { channel, kind, value: kind === 'email' ? 'seven@example.com' : '6000123457', name: 'Seven Ways', text });
    }
    const sv = (await call('/api/app/leads?q=Seven')).rows; assert.equal(sv.length, 1, 'one student, not seven');
    assert.equal(new Set((await call(`/api/app/leads/${sv[0].id}`)).timeline.map((e: any) => e.channel).filter((c: string) => c !== 'system')).size, 7);
    assert.ok((await call(`/api/app/leads/${sv[0].id}`)).contacts.some((c: any) => c.masked.includes('@') && c.relation === 'student'), 'an address she wrote from is hers, not just mentioned');
    console.log('PASS  pipeline by stage; seven channels land on one student');

    // A spreadsheet goes in: sealed, matched, shared out, and no number comes back
    const sheet = (rows: object[]) => call('/api/app/control/import', { rows });
    const imp = await sheet([
      { row: 2, name: 'Sheet One', phone: 'p:+919811177731', email: 'sheet.one@example.com', parentPhone: '98111 77732', course: 'BBA', language: 'Hindi', note: 'call papa on nau aath ek ek ek saat saat saat teen teen' },
      { row: 3, name: 'Sheet Two', phone: '9811177734' }, { row: 4, name: 'Bad', phone: '123' }, { row: 5, name: 'Sci', phone: '9.81118E+09' }, { row: 6, phone: '9811177735' }]);
    assert.deepEqual([imp.added, imp.matched, imp.skipped.length], [2, 0, 3]); assert.doesNotMatch(JSON.stringify(imp), /98111|@/);
    const again = await sheet([{ row: 2, name: 'Sheet One', email: 'sheet.one@example.com' }]); assert.deepEqual([again.added, again.matched], [0, 1]);
    const s1 = (await call('/api/app/leads?q=Sheet One')).rows; assert.equal(s1.length, 1); assert.notEqual(s1[0].needs, 'reply', 'an old list must not bury live students');
    const sd = await call(`/api/app/leads/${s1[0].id}`); assert.equal(sd.contacts.length, 4); assert.equal(sd.lead.consent, 'pending'); assert.doesNotMatch(JSON.stringify(sd), /98111|sheet\.one@|nau aath/);
    assert.equal((await call('/api/app/control/import', { rows: Array(26).fill({ name: 'x' }) })).error, 'invalid_input');

    // A new counsellor can be added, and works at once
    const teamId = (await call('/api/app/control/people')).teams[0].id;
    const joiner = { action: 'add', name: 'Isha New', email: 'isha@educrm.local', teamId, courses: ['BBA'], languages: ['Hindi'] };
    const made = await call('/api/app/control/people', joiner); assert.ok(made.password.length >= 12);
    assert.equal((await call('/api/app/control/people', joiner)).error, 'invalid_input', 'the same email twice');
    const isha = await send('/api/auth/login', { method: 'POST', device, body: JSON.stringify({ email: 'isha@educrm.local', password: made.password }) }); assert.equal(isha.status, 200);
    assert.equal(JSON.parse((await send('/api/app/leads', { cookie: isha.cookie, device })).text).rows.length, 0);
    for (const p of ['/api/app/control/import', '/api/app/control/people']) assert.equal((await send(p, { method: 'POST', cookie: isha.cookie, device, body: '{}' })).status, 403);
    assert.ok((await sheet([{ row: 2, name: 'For Isha', phone: '9811177736', course: 'BBA', language: 'Hindi' }])).to['Isha New'], 'and gets the next matching student');
    console.log('PASS  spreadsheet sealed and shared out; a new counsellor starts work; only a manager can do either');

    // The student's own number is not a parent
    await call('/api/app/dispatch/simulate', { channel: 'whatsapp', kind: 'phone', value: '9811177721', name: 'Uma Sly', text: 'Hi' });
    const uma = (await call('/api/app/leads?q=Uma')).rows[0].id; await call(`/api/app/consent/${uma}`, {});
    const umaLink = await inbox('student', 'Uma Sly');
    assert.equal((await pub(`/api/public${umaLink}`, { action: 'submit', dob: child, parentPhone: '+91 98111 77721' })).status, 400);
    assert.equal(await inbox('parent', 'Uma Sly'), undefined); assert.equal((await call(`/api/app/leads/${uma}`)).lead.consent, 'pending');
    console.log('PASS  a child cannot name themselves as the parent');

    // What a judge will try: one step in, numbers in the name, split across messages, and STOP
    const g = await pub('/api/public/chat', { guest: true, name: 'Guesty 9811177722', consent: true, text: 'Hi, about BBA. Mera number 98111' });
    assert.equal(g.status, 202); const gt = { 'x-chat-token': g.json.token };
    const gid = (await call('/api/app/leads?q=Guesty')).rows[0].id;
    await pub('/api/public/chat', { text: '77723 hai' }, gt);
    let gl = await call(`/api/app/leads/${gid}`);
    assert.equal(gl.lead.displayName, 'Guesty'); assert.equal(gl.lead.consent, 'given'); assert.doesNotMatch(JSON.stringify(gl.timeline), /98111|77723/);
    assert.ok(gl.contacts.some((c: any) => c.masked.endsWith('7723')), 'the two halves become one sealed contact');
    await pub('/api/public/chat', { text: 'Stop.' }, gt); gl = await call(`/api/app/leads/${gid}`);
    assert.equal(gl.lead.consent, 'withdrawn');
    assert.equal((await call('/api/app/dispatch', { leadId: gid, contactId: gl.contacts[0].id, channel: 'webchat', text: 'One more thing' })).error, 'consent_required');
    console.log('PASS  live input: no number survives in a name or across two messages, and STOP stops us');

    // Someone leaves
    const riya = await send('/api/auth/login', { method: 'POST', device, body: JSON.stringify({ email: 'riya@educrm.local', password: PASSWORD }) });
    assert.equal(riya.status, 200); const hers = JSON.parse((await send('/api/app/leads', { cookie: riya.cookie, device })).text).rows as { id: string }[];
    const as = (p: string, o: { method?: string; body?: string } = {}) => send(p, { ...o, cookie: riya.cookie, device });
    await as(`/api/app/leads/${hers[0].id}`); await as(`/api/app/leads/${hers[1].id}`);
    assert.equal((await as('/api/app/control/people')).status, 403); 
    const staff = (await call('/api/app/control/people')).people as { id: string; name: string; openStudents: number; isYou: boolean }[];
    const her = staff.find((p) => p.name.startsWith('Riya'))!;
    assert.equal((await as(`/api/app/control/people/${her.id}`)).status, 403, 'only a manager reads this report');
    const saw = await call(`/api/app/control/people/${her.id}?days=1`);
    assert.equal(saw.opened.length, 2); assert.ok(saw.blocked >= 2 && saw.listed >= 2); assert.doesNotMatch(JSON.stringify(saw), /\d{10}|@/);
    assert.equal((await call('/api/app/control/people', { id: staff.find((p) => p.isYou)!.id, action: 'leave' })).error, 'invalid_input');
    const left = await call('/api/app/control/people', { id: her.id, action: 'leave' });
    assert.equal(left.moved, her.openStudents); assert.equal(left.to.reduce((n: number, t: any) => n + t.n, 0), left.moved); assert.ok(!left.to.some((t: any) => t.name === her.name));
    assert.equal((await as('/api/app/leads')).status, 401, 'signed out at once');
    assert.notEqual((await send('/api/auth/login', { method: 'POST', device, body: JSON.stringify({ email: 'riya@educrm.local', password: PASSWORD }) })).status, 200);
    assert.equal((await call('/api/app/control/people')).people.find((p: any) => p.id === her.id).openStudents, 0);
    await call('/api/app/control/people', { id: her.id, action: 'return' });
    assert.equal((await send('/api/auth/login', { method: 'POST', device, body: JSON.stringify({ email: 'riya@educrm.local', password: PASSWORD }) })).status, 200);
    console.log('PASS  someone leaving: signed out, locked out, students handed over; the log answers what they saw');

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

    // Real email and SMS against stand-ins
    const out: { url: string; body: any }[] = [];
    const mail: Record<string, object> = {
      e1: { from: 'Esha Mail <esha@student.test>', subject: 'MBA query 9811177711', text: 'What are the MBA fees?\n\nOn Sat, 26 Dec 2026 at 10:00, Admissions wrote:\n> old text', attachments: [{}], authentication: { dmarc: 'pass', dkim: 'pass' } },
      e2: { from: 'Esha Mail <esha@student.test>', subject: 'x', text: 'Send me my file', authentication: { dmarc: 'fail', dkim: 'fail' } },
    };
    let noMail = false;
    const prov = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { if (q.method === 'POST' && noMail) { r.statusCode = 403; r.end('{}'); return; } if (q.method === 'POST') out.push({ url: q.url!, body: JSON.parse(b) }); r.end(JSON.stringify(q.method === 'GET' ? mail[q.url!.split('/').pop()!] : {})); }); });
    await new Promise<void>((ok) => prov.listen(0, ok));
    const at = `http://127.0.0.1:${(prov.address() as { port: number }).port}`, rs = Buffer.from('resend-secret-key');
    await start({ RESEND_API: at, RESEND_API_KEY: 'k', RESEND_WEBHOOK_SECRET: `whsec_${rs.toString('base64')}`, RESEND_INBOX: 'admissions@x.resend.app', SMS_GATE_API: at, SMS_GATE_USER: 'u', SMS_GATE_PASSWORD: 'p', SMS_GATE_SIGNING_KEY: 'sms-key' });
    const mailIn = async (id: string, age = 0) => {
      const raw = JSON.stringify({ type: 'email.received', data: { email_id: id } }), ts = String(Math.floor(Date.now() / 1000) - age);
      const sig = crypto.createHmac('sha256', rs).update(`m.${ts}.${raw}`).digest('base64');
      return (await fetch(`${BASE}/api/webhooks/resend`, { method: 'POST', headers: { 'svix-id': 'm', 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` }, body: raw })).status;
    };
    const smsIn = async (id: string, sender: string, message: string, key = 'sms-key') => {
      const raw = JSON.stringify({ id, event: 'sms:received', payload: { sender, message, receivedAt: new Date().toISOString() } }), ts = String(Math.floor(Date.now() / 1000));
      return (await fetch(`${BASE}/api/webhooks/sms-gate`, { method: 'POST', headers: { 'x-timestamp': ts, 'x-signature': crypto.createHmac('sha256', key).update(raw + ts).digest('hex') }, body: raw })).status;
    };
    const lead = async (q: string) => (await call(`/api/app/leads?q=${q}`)).rows;
    const agree = async (id: string, find: (o: { body: any }) => string) => { await call(`/api/app/consent/${id}`, {}); await pub(`/api/public${/\/consent\/\S+/.exec(find(out.at(-1)!))![0]}`, { action: 'submit', dob: '2000-01-01', agree: true }); };
    assert.equal(await mailIn('e1', 900), 401, 'an old copied event is refused'); assert.equal(await mailIn('e1'), 200); assert.equal(await mailIn('e1'), 200);
    const esha = (await lead('Esha'))[0].id; let eo = await call(`/api/app/leads/${esha}`);
    const mails = eo.timeline.filter((e: any) => e.channel === 'email'); assert.equal(mails.length, 1); assert.match(mails[0].safeText, /^What are the MBA fees\?\n\(1 file attached/); assert.doesNotMatch(JSON.stringify(eo), /9811177711|esha@/);
    await agree(esha, (o) => o.body.text); assert.equal(out.at(-1)!.body.to[0], 'esha@student.test');
    await call('/api/app/dispatch', { leadId: esha, contactId: eo.contacts[0].id, channel: 'email', text: 'Two lakh forty.' }); assert.equal(out.at(-1)!.body.text, 'Two lakh forty.');
    await mailIn('e2'); eo = await call(`/api/app/leads/${esha}`); assert.equal(eo.timeline.at(-1).meta.unverified, true, 'a forged sender is marked');
    // The free email account refuses anyone but its owner: say so, save nothing.
    mail.e3 = { from: 'Omkar Mail <omkar@college.test>', subject: 'Advice', text: 'Which course?' }; await mailIn('e3');
    const om = (await lead('Omkar'))[0].id; noMail = true;
    const no = await call(`/api/app/consent/${om}`, {}); assert.equal(no.error, 'invalid_input'); assert.match(no.message, /only reply to its owner/); noMail = false;
    assert.equal((await call(`/api/app/leads/${om}`)).timeline.filter((e: any) => e.direction === 'out').length, 0);
    assert.equal(await smsIn('s1', '9811177712', 'EDU hello', 'bad'), 401);
    const before = (await call('/api/app/control/reports')).funnel[0].count;
    await smsIn('s2', 'VM-HDFCBK', 'Your OTP is 123456'); await smsIn('s3', '9811177713', 'Dinner at 8?');
    assert.equal((await call('/api/app/control/reports')).funnel[0].count, before, 'bank codes and personal texts are dropped');
    await smsIn('s4', '9811177712', 'edu BBA fees kitni hai'); await smsIn('s5', '9811177712', 'hostel bhi?');
    const texter = (await lead('New student')).at(0).id, to = await call(`/api/app/leads/${texter}`);
    assert.deepEqual(to.timeline.filter((e: any) => e.channel === 'sms').map((e: any) => e.safeText), ['BBA fees kitni hai', 'hostel bhi?']);
    await agree(texter, (o) => o.body.textMessage.text); assert.equal(out.at(-1)!.body.phoneNumbers[0], '+919811177712');
    const chans = (await call('/api/app/control/channels')).channels; assert.ok(chans.find((c: any) => c.id === 'sms').real && chans.find((c: any) => c.id === 'email').last && !chans.find((c: any) => c.id === 'whatsapp').real);
    // WhatsApp through Twilio, with its own signature
    const tw: string[] = [];
    const twilio = http.createServer((q, r) => { let b = ''; q.on('data', (c) => (b += c)); q.on('end', () => { if (q.method === 'POST') tw.push(b); r.end(q.method === 'GET' ? '{"incoming_phone_numbers":[{"sid":"PN1"}]}' : '{}'); }); });
    await new Promise<void>((ok) => twilio.listen(0, ok));
    await start({ PUBLIC_URL: 'https://crm.test', TWILIO_API: `http://127.0.0.1:${(twilio.address() as { port: number }).port}`, TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_WHATSAPP_FROM: '+1 415 523 8886', TWILIO_SMS_FROM: '+12165009209' });
    const twIn = async (id: string, text: string, key = 'tok', from = 'whatsapp:+919811177714', name = 'Tanmay Wa') => {
      const f: Record<string, string> = { MessageSid: id, From: from, ProfileName: name, Body: text, NumMedia: '0' };
      const sig = crypto.createHmac('sha1', key).update(Object.keys(f).sort().reduce((s, k) => s + k + f[k], 'https://crm.test/api/webhooks/twilio')).digest('base64');
      return (await fetch(`${BASE}/api/webhooks/twilio`, { method: 'POST', headers: { 'x-twilio-signature': sig }, body: new URLSearchParams(f) })).status;
    };
    assert.equal(await twIn('t1', 'hi', 'bad'), 401); await twIn('t0', 'join happy-lion'); assert.equal((await lead('Tanmay')).length, 0);
    assert.equal(await twIn('t1', 'BBA fees?'), 200); await twIn('t1', 'BBA fees?');
    const tan = (await lead('Tanmay'))[0].id; assert.equal((await call(`/api/app/leads/${tan}`)).timeline.filter((e: any) => e.channel === 'whatsapp').length, 1);
    await call(`/api/app/consent/${tan}`, {}); assert.equal(new URLSearchParams(tw[0]).get('To'), 'whatsapp:+919811177714'); assert.match(new URLSearchParams(tw[0]).get('Body')!, /https:\/\/crm\.test\/consent\//);
    await pub(`/api/public${/\/consent\/\S+/.exec(new URLSearchParams(tw[0]).get('Body')!)![0]}`, { action: 'submit', dob: '2000-01-01', agree: true });
    const tc = (await call(`/api/app/leads/${tan}`)).contacts[0].id; await call('/api/app/dispatch', { leadId: tan, contactId: tc, channel: 'sms', text: 'See you Monday.' });
    assert.equal(new URLSearchParams(tw.at(-1)).get('To'), '+919811177714', 'a number proven on WhatsApp can get a real text');
    await twIn('t2', 'Hostel?', 'tok', '+919811177715', 'Sumanta Twilio'); const st = (await lead('Sumanta'))[0].id;
    assert.equal((await call(`/api/app/leads/${st}`)).timeline.filter((e: any) => e.channel === 'sms')[0].safeText, 'Hostel?');
    await call(`/api/app/consent/${st}`, {}); assert.equal(new URLSearchParams(tw.at(-1)).get('To'), '+919811177715'); assert.equal(new URLSearchParams(tw.at(-1)).get('From'), '+12165009209');
    assert.equal((await call('/api/app/control/channels', {})).ok, true); assert.equal(new URLSearchParams(tw.at(-1)).get('SmsUrl'), 'https://crm.test/api/webhooks/twilio');
    const rec = (await call('/api/app/leads?due=recent')).rows; assert.ok(rec.findIndex((l: any) => l.id === tan) < 3, 'an answered student stays easy to find');
    assert.equal(rec.find((l: any) => l.id === tan).needs, 'none');
    twilio.close(); console.log('PASS  WhatsApp through Twilio: signed only, once only, replies go back');
    // With a mailbox connected, the same student gets the reply, and their answer comes back to the CRM.
    const post: string[] = [];
    const box = net.createServer((c) => {
      let data = false, buf = '';
      c.write('220 x\r\n');
      c.on('error', () => undefined);
      c.on('data', (d) => {
        buf += d.toString();
        if (data) { if (buf.endsWith('\r\n.\r\n')) { post.push(buf); buf = ''; data = false; c.write('250 ok\r\n'); } return; }
        for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
          const l = buf.slice(0, i); buf = buf.slice(i + 2);
          if (/^RCPT/.test(l)) post.push(l);
          if (l === 'DATA') { data = true; c.write('354 go\r\n'); } else c.write(/^EHLO/.test(l) ? '250-x\r\n250 AUTH PLAIN\r\n' : /^AUTH/.test(l) ? '235 ok\r\n' : /^QUIT/.test(l) ? '221 bye\r\n' : '250 ok\r\n');
        }
      });
    });
    await new Promise<void>((ok) => box.listen(0, '127.0.0.1', ok));
    await start({ RESEND_API: at, RESEND_API_KEY: 'k', RESEND_WEBHOOK_SECRET: `whsec_${rs.toString('base64')}`, RESEND_INBOX: 'admissions@x.resend.app', SMTP_HOST: '127.0.0.1', SMTP_PORT: String((box.address() as net.AddressInfo).port), SMTP_USER: 'college@mail.test', SMTP_PASSWORD: 'app pass word' });
    noMail = true; assert.equal((await call(`/api/app/consent/${om}`, {})).ok, true);
    assert.match(post[0], /omkar@college\.test/); assert.match(post[1], /Reply-To: admissions@x\.resend\.app/i); assert.match(post[1], /consent\//);
    const invented = (await call('/api/app/leads')).rows.find((l: any) => l.consent === 'given' && l.id !== esha), ic = (await call(`/api/app/leads/${invented.id}`)).contacts.find((c: any) => c.kind === 'email');
    const n = post.length; if (ic) await call('/api/app/dispatch', { leadId: invented.id, contactId: ic.id, channel: 'email', text: 'Hello' }); assert.equal(post.length, n, 'an address that never wrote to us is never emailed');
    box.close(); console.log('PASS  a connected mailbox replies to any student who wrote; without one the refusal is explained');
    prov.close();
    console.log('PASS  real email and SMS: signed only, replies go to the sender, forged senders marked, bank codes and personal texts dropped');

    // Names stay out of what the AI sees
    const all = (await call('/api/app/leads')).rows as { id: string; displayName: string }[];
    for (const l of all.filter((x) => x.displayName !== 'New student').slice(0, 8)) {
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

    office = { cookie, device };

    // The open demo, from an address nobody knows. Locked is the default.
    const visitorsAt = { DEV_CLIENT_IP: '198.51.100.7', DATA_MODE: 'synthetic' };
    const officeCall = async (p: string, body?: object) => JSON.parse((await send(p, { method: body ? 'POST' : 'GET', ...office, body: body && JSON.stringify(body) })).text);
    const rk = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const enter = (key = rk) => send('/api/auth/open', { method: 'POST', body: JSON.stringify({ publicKeyJwk: key.publicKey.export({ format: 'jwk' }) }) });
    await start(visitorsAt);
    assert.equal((await enter()).status, 403, 'locked unless a manager opens it');
    assert.equal(JSON.parse((await send('/api/auth/open')).text).open, false);
    await start();
    assert.equal((await officeCall('/api/app/control/review', { action: 'open' })).ok, true);
    assert.equal(JSON.parse((await enter(kp)).text).office, true, 'an office computer stays an office computer');
    assert.equal((await officeCall('/api/app/me')).review, false);
    assert.equal((await officeCall('/api/app/view-as', { role: 'counsellor' })).error, 'invalid_input', 'office staff keep the role they have');
    // A link for a school fair: the student who used it is counted there, and a made-up code counts for nothing.
    const src = async (code: string | null) => ((await officeCall('/api/app/control/sources')).sources as { code: string | null; inquiries: number }[]).find((x) => x.code === code)?.inquiries;
    assert.equal((await officeCall('/api/app/control/sources', { name: 'School fair, Bhopal' })).code, 'school-fair-bhopal');
    assert.ok((await officeCall('/api/app/control/sources', { name: 'School fair, Bhopal' })).message.includes('already'));
    assert.ok((await officeCall('/api/app/control/sources', { name: 'Call 98765 43210' })).message.includes('phone'));
    const none = await src(null) ?? 0;
    for (const [n, from] of [['Fairlady One', 'school-fair-bhopal'], ['Fairlady Two', 'no-such-code']]) assert.equal((await send('/api/public/inquiry', { method: 'POST', body: JSON.stringify({ name: n, phone: `98222${10000 + n.length + from.length}`, course: 'BBA', dob: '2000-01-01', consent: true, from }) })).status, 202);
    assert.equal(await src('school-fair-bhopal'), 1); assert.equal(await src(null), none + 1);
    console.log('PASS  a student who used a link is counted for that ad or fair');
    await start(visitorsAt);
    assert.equal(JSON.parse((await send('/api/auth/login', { method: 'POST', device, body: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }) })).text).error, 'off_network');
    const inn = await enter();
    assert.equal(inn.status, 201, inn.text);
    const rd: Device = { id: JSON.parse(inn.text).deviceId, key: rk.privateKey };
    const asVisitor = async (p: string, method = 'GET', body?: object) => { const r = await send(p, { method, cookie: inn.cookie, device: rd, body: body && JSON.stringify(body) }); return { status: r.status, json: JSON.parse(r.text) }; };
    const mine = await asVisitor('/api/app/me');
    assert.equal(mine.json.review, true, JSON.stringify(mine.json));
    const seen = (await asVisitor('/api/app/leads')).json.rows as { id: string; consent: string; ageBand: string }[];
    assert.ok(seen.length > 0);
    assert.ok(!JSON.stringify((await asVisitor('/api/app/control/sites')).json.sites).match(/\d+\.\d+\.\d+\.\d+/), 'office addresses stay hidden');
    assert.ok((await asVisitor('/api/app/control/audit')).json.rows.every((r: { ip: string | null }) => r.ip === null));
    assert.ok(!(await asVisitor('/api/app/control/people')).json.people.some((x: { name: string }) => x.name === 'Visitor'));
    // Every write that is not on the short list is refused, whatever is sent.
    for (const p of ['control/people', 'control/sites', 'control/devices', 'control/codes', 'control/import', 'control/erasure', 'control/alerts', 'control/channels', 'control/review', 'team/assign']) {
      assert.equal((await asVisitor(`/api/app/${p}`, 'POST', { action: 'open', kind: 'device' })).json.error, 'review_only', p);
    }
    let wrote = 0;
    for (const l of seen.filter((x) => x.consent === 'given')) {
      const d = (await asVisitor(`/api/app/leads/${l.id}`)).json, c = d.contacts?.find((x: { kind: string }) => x.kind === 'phone');
      if (!c) continue;
      const sent = await asVisitor('/api/app/dispatch', 'POST', { leadId: l.id, contactId: c.id, channel: 'whatsapp', route: 'whatsapp', text: 'Hello from a visitor' });
      assert.equal(sent.status, 200, JSON.stringify(sent.json));
      assert.equal((await asVisitor(`/api/app/leads/${l.id}`)).json.timeline.find((e: { safeText: string }) => e.safeText === 'Hello from a visitor').meta.simulated, true);
      wrote++; break;
    }
    assert.equal(wrote, 1);
    // Switching chairs changes what the server gives, not only what the screen shows.
    const everyone = (await asVisitor('/api/app/leads?due=recent')).json.rows as { id: string; ownerName: string }[];
    assert.equal((await asVisitor('/api/app/view-as', 'POST', { role: 'counsellor' })).status, 200);
    const asC = (await asVisitor('/api/app/me')).json;
    assert.equal(asC.user.role, 'counsellor'); assert.equal(asC.user.name, 'Visitor'); assert.ok(asC.viewAs);
    const own = (await asVisitor('/api/app/leads')).json.rows as { id: string; ownerName: string }[];
    assert.ok(own.length > 0 && own.every((r) => r.ownerName === asC.viewAs), 'one counsellor sees only their own');
    const other = everyone.find((r) => r.ownerName !== asC.viewAs)!;
    assert.equal((await asVisitor(`/api/app/leads/${other.id}`)).json.error, 'not_in_scope');
    assert.equal((await asVisitor(`/api/app/leads/${other.id}`, 'PATCH', { note: 'x' })).json.error, 'not_in_scope');
    for (const p of ['team', 'control/audit', 'control/people', 'control/sources', 'control/devices']) assert.equal((await asVisitor(`/api/app/${p}`)).json.error, 'role_denied', p);
    assert.equal((await asVisitor(`/api/app/leads/${own[0].id}`)).status, 200);
    assert.equal((await asVisitor('/api/app/view-as', 'POST', { role: 'team_lead' })).status, 200);
    assert.equal((await asVisitor('/api/app/team')).status, 200);
    assert.ok(new Set((await asVisitor('/api/app/team')).json.counsellors.map((c: { teamId: string }) => c.teamId)).size === 1, 'one team only');
    assert.equal((await asVisitor('/api/app/control/audit')).json.error, 'role_denied');
    assert.equal((await asVisitor('/api/app/view-as', 'POST', { role: 'owner' })).status, 400);
    assert.equal((await asVisitor('/api/app/view-as', 'POST', { role: 'manager' })).status, 200);
    assert.equal((await asVisitor('/api/app/control/audit')).status, 200);
    assert.equal((await asVisitor('/api/app/control/sources', 'POST', { name: 'Poster' })).json.error, 'review_only');
    console.log('PASS  a visitor can be a counsellor or team lead, and gets exactly that person\'s limits');
    // A staff password typed on a visitor's browser gets nowhere, and a cookie alone is not a way in.
    assert.equal(JSON.parse((await send('/api/auth/login', { method: 'POST', device: rd, body: JSON.stringify({ email: 'manager@educrm.local', password: PASSWORD }) })).text).error, 'review_only');
    assert.equal((await send('/api/app/leads', { cookie: inn.cookie })).status, 403);
    // Their phone changes address between two clicks: the browser's own key still gets them through. A bare device id doesn't, and an office computer isn't helped.
    await start({ DEV_CLIENT_IP: '198.51.100.8', DATA_MODE: 'synthetic' });
    assert.equal((await asVisitor('/api/app/leads')).status, 200);
    assert.equal((await send('/api/app/leads', { cookie: inn.cookie, device: { id: rd.id, key: kp.privateKey } })).status, 403);
    assert.equal((await officeCall('/api/app/leads')).error, 'off_network');
    assert.equal((await send('/api/app/leads')).status, 403);
    // The gate still refuses this same visitor when the open demo is left out of it.
    const outside = await send('/api/auth/outsider');
    assert.equal(outside.status, 403);
    assert.equal(JSON.parse(outside.text).error, 'off_network');
    // The same browser coming back does not count twice. A second browser does.
    assert.equal((await enter()).status, 201);
    assert.equal((await enter(crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' }))).status, 201);
    await start({ ...visitorsAt, DATA_MODE: 'live' });
    assert.equal((await enter()).status, 403);
    assert.equal((await asVisitor('/api/app/leads')).status, 403);
    await start();
    assert.equal((await officeCall('/api/app/control/review')).visitors, 2);
    assert.equal((await officeCall('/api/app/control/review', { action: 'lock' })).out, 2);
    assert.equal((await officeCall('/api/app/leads')).rows.length > 0, true, 'the office computer keeps working');
    assert.equal((await asVisitor('/api/app/leads')).json.error, 'device_revoked', 'even on the office network, a visitor is out');
    await start(visitorsAt);
    assert.equal((await enter()).status, 403);
    assert.equal((await asVisitor('/api/app/leads')).json.error, 'off_network');
    // The office laptop's hotspot changes address while the demo is open. It gets back in, and locking keeps it in.
    await start();
    await officeCall('/api/app/control/review', { action: 'open' });
    await start({ DEV_CLIENT_IP: '198.51.100.9', DATA_MODE: 'synthetic' });
    assert.equal((await officeCall('/api/app/me')).error, 'off_network');
    assert.equal(JSON.parse((await enter(kp)).text).office, true);
    assert.equal((await officeCall('/api/app/me')).review, false);
    assert.equal((await officeCall('/api/app/control/review', { action: 'lock' })).ok, true);
    assert.equal((await officeCall('/api/app/leads')).rows.length > 0, true, 'whoever locks it stays in');
    assert.equal((await enter()).status, 403);
    console.log('PASS  an office laptop on a changed address gets back in while open, and stays in after locking');
    console.log('PASS  open demo: anyone can look, only safe changes, nothing real is sent; one switch puts everyone out and the office computer stays in');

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
