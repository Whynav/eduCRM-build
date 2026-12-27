import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeSheet, readSheet } from './sheet.ts';
import { replyDue, tenAm } from './hours.ts';

test('reads an Excel export with quotes, commas and Windows line ends', () => {
  const { rows } = readSheet('Student Name,Mobile No.,Father\'s Mobile,E-mail,Course,Remarks\r\n"Rao, Ananya",98111 77701,9811177702,a@x.com,BBA,"Said ""call later"""\r\n,,,,,\r\n');
  assert.deepEqual(rows, [{ row: 2, name: 'Rao, Ananya', phone: '98111 77701', parentPhone: '9811177702', email: 'a@x.com', course: 'BBA', city: '', language: '', note: 'Said "call later"' }]);
});
test('reads a Meta lead ads export: UTF-16, tabs, p: numbers', () => {
  const t = 'full_name\tphone_number\temail\tcity\nRohan Das\tp:+919811177703\tr@x.com\tPune\n';
  const b = new Uint8Array(2 + t.length * 2); b.set([0xff, 0xfe]); [...t].forEach((c, i) => { b[2 + i * 2] = c.charCodeAt(0); });
  assert.equal(readSheet(decodeSheet(b)).rows[0].phone, 'p:+919811177703'); assert.equal(readSheet(decodeSheet(b)).rows[0].name, 'Rohan Das');
});
test('says which column is missing', () => { assert.match(readSheet('Name,Course\nA,BBA').missing!, /Phone/); assert.match(readSheet('Phone\n98').missing!, /Name/); });
test('the 15 minutes start when the office opens', () => {
  const due = (t: string) => replyDue(new Date(`${t}+05:30`)).toISOString(), ist = (t: string) => new Date(`${t}+05:30`).toISOString();
  assert.equal(due('2026-12-28T18:30:00'), ist('2026-12-28T18:45:00'));
  assert.equal(due('2026-12-28T02:00:00'), ist('2026-12-28T09:15:00'));
  assert.equal(due('2026-12-28T22:10:00'), ist('2026-12-29T09:15:00'));
  assert.equal(due('2026-12-31T23:59:00'), ist('2027-01-01T09:15:00'));
  assert.equal(tenAm(1, new Date('2026-12-28T00:30:00+05:30')).toISOString(), ist('2026-12-29T10:00:00'));
});
