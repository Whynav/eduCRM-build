import test from 'node:test';
import assert from 'node:assert/strict';
import { redact } from '../../../contracts/redact.ts';
import { TRICKS } from './tricks.ts';

for (const t of TRICKS) test(`the tour's example is caught: ${t.label}`, () => {
  const seen: string[] = [];
  const out = redact(t.text, (c) => { seen.push(c.value); return '[sealed]'; });
  if (t.id === 'insta') { assert.ok(!out.includes('kavya_sharma07'), out); return; }
  assert.deepEqual(seen, [t.id === 'email' ? 'kavya.sharma@gmail.com' : '+919876543210'], out);
  assert.match(out, /BBA/);
});
