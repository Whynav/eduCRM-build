import test from 'node:test'; import assert from 'node:assert/strict'; import { redact, type FoundContact } from './redact.ts';
const run = (t: string) => { const f: FoundContact[] = []; const out = redact(t, c => { f.push(c); return `{{contact:${f.length}}}`; }); return { out, f }; };
const P = '+919876543210';
for (const [t, out, v] of [
  ['call papa on 98765 43210 after 6', 'call papa on {{contact:1}} after 6', P],
  ['+91-9876543210', '{{contact:1}}', P], ['mera number ९८७६५४३२१० hai', 'mera number {{contact:1}} hai', P],
  ['nine eight seven six five four three two one zero', '{{contact:1}}', P],
  ['nau aath saat che paanch char teen do ek zero pe call karo', '{{contact:1}} pe call karo', P],
  ['nine eight double seven six five four three two one', '{{contact:1}}', '+919877654321'],
  ['write to riya.s (at) gmail dot com', 'write to {{contact:1}}', 'riya.s@gmail.com'],
  ['mail riya@college.ac.in please', 'mail {{contact:1}} please', 'riya@college.ac.in'],
  ['fees 125000 for 2027 batch', 'fees 125000 for 2027 batch', null], ['do you have a hostel?', 'do you have a hostel?', null],
  ['order 202612281800', 'order 202612281800', null], ['meet at 5 do not be late', 'meet at 5 do not be late', null],
] as const) test(t, () => { const r = run(t); assert.equal(r.out, out); assert.equal(r.f[0]?.value ?? null, v); });
test('two contacts', () => assert.equal(run('me 9876543210, papa 9123456780').f.length, 2));
test('already redacted text is stable', () => { const s = 'call {{contact:0a1b2c3d-1111-4222-8333-987654321098}}'; assert.equal(run(s).out, s); });

test('an email written in words is sealed whole', () => {
  const seen: string[] = [];
  assert.equal(redact('Mail me at riya dot sharma at gmail dot com please', (c) => { seen.push(c.value); return 'X'; }), 'Mail me at X please');
  assert.deepEqual(seen, ['riya.sharma@gmail.com']);
  seen.length = 0; redact('riya@x.co.in or a (at) b.com', (c) => { seen.push(c.value); return 'X'; });
  assert.deepEqual(seen, ['riya@x.co.in', 'a@b.com']);
});
