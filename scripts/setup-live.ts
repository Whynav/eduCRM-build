// One-time setup of the hosted database. Asks for the connection string, makes the keys, fills in test data,
// and writes .env.live, whose contents are pasted into Vercel. Run: npm run setup:live   (add -- --wipe to start again)
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { Writable } from 'node:stream';
import pg from 'pg';

const FILE = '.env.live';
// Whatever is typed or pasted after a secret question is not shown.
let hide = false;
const output = new Writable({ write(chunk, _enc, done) { if (!hide) process.stdout.write(chunk); done(); } });
const rl = readline.createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
async function secret(question: string): Promise<string> {
  process.stdout.write(`${question}\n(it stays hidden as you paste, then press Enter)\n> `);
  hide = true;
  const answer = (await rl.question('')).trim();
  hide = false;
  process.stdout.write('\n');
  return answer;
}
const newPassword = process.argv.includes('--password');
const old = fs.existsSync(FILE) ? Object.fromEntries(fs.readFileSync(FILE, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])) : {};

let url = old.DATABASE_URL ?? (await rl.question('Paste the Supabase "Transaction pooler" connection string:\n> ')).trim().replace(/^["']|["']$/g, '');
const blank = /\[[^\]@]*PASSWORD[^\]@]*\]/i; // Supabase has used more than one wording
if (blank.test(url)) {
  const password = encodeURIComponent(await secret('Paste the database password:'));
  url = url.replace(blank, () => password);
}
if (!/^postgres(ql)?:\/\/.+:.+@.+/.test(url)) { console.error('That does not look like a connection string. It starts with postgresql://'); process.exit(1); }
if (newPassword) {
  if (!old.DATABASE_URL) { console.error('Run npm run setup:live first.'); process.exit(1); }
  const u = new URL(url);
  u.password = encodeURIComponent(await secret('Paste the NEW database password:'));
  url = u.toString();
}
rl.close();

const local = /@(localhost|127\.0\.0\.1)/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
try {
  await client.connect();
} catch (e) {
  console.error(`Could not connect: ${(e as Error).message}\nCheck the password, and that you copied the Transaction pooler string.`);
  process.exit(1);
}
if (newPassword) {
  await client.end();
  fs.writeFileSync(FILE, Object.entries({ ...old, DATABASE_URL: url }).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });
  console.log('The new password works and is saved in .env.live. Your data and logins are unchanged.');
  process.exit(0);
}
if (process.argv.includes('--office')) {
  // The office's internet address can change, mostly on mobile hotspots. This moves "Main Office" to where you are now.
  const now = (await (await fetch('https://api.ipify.org')).text()).trim();
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(now)) { console.error('Could not find your internet address.'); process.exit(1); }
  const r = await client.query(`UPDATE office_sites SET cidr = $1::cidr, active = true WHERE label = 'Main Office'`, [`${now}/32`]);
  if (!r.rowCount) await client.query(`INSERT INTO office_sites (label, cidr, active) VALUES ('Main Office', $1::cidr, true)`, [`${now}/32`]);
  await client.end();
  console.log(`Your office network is now ${now}. Refresh the page.`);
  process.exit(0);
}
if (process.argv.includes('--lend')) {
  // A throwaway password for one test counsellor, safe to show an audience: it still needs the office network and a registered device.
  const { hashPassword } = await import('../src/server/db.ts');
  const password = crypto.randomBytes(6).toString('base64url');
  const r = await client.query(`UPDATE users SET password_hash = $1, locked_until = NULL WHERE email = 'sameer@educrm.local' AND role = 'counsellor'`, [hashPassword(password)]);
  await client.query(`DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE email = 'sameer@educrm.local')`);
  await client.end();
  if (!r.rowCount) { console.error('The test counsellor Sameer was not found.'); process.exit(1); }
  console.log(`Show this one: sameer@educrm.local  ${password}\nRun it again after the demo to change it.`);
  process.exit(0);
}
if (process.argv.includes('--fresh')) {
  // Test students grow old: after a day everyone looks hours late. This moves the made-up students' times forward so their newest message is 4 minutes old.
  // Students who came in by themselves (they carry a provider id) keep their real times. Nothing may land in the future.
  await client.query('BEGIN');
  await client.query(`CREATE TEMP TABLE seeded ON COMMIT DROP AS SELECT l.id FROM leads l WHERE NOT EXISTS (SELECT 1 FROM timeline_events e WHERE e.lead_id = l.id AND e.provider_event_id IS NOT NULL)`);
  await client.query(`CREATE TEMP TABLE shift ON COMMIT DROP AS SELECT now() - max(occurred_at) - interval '4 minutes' AS d FROM timeline_events WHERE direction = 'in' AND lead_id IN (SELECT id FROM seeded)`);
  await client.query(`DELETE FROM shift WHERE d IS NULL OR d < interval '6 minutes'`);
  await client.query(`UPDATE timeline_events SET occurred_at = least(occurred_at + d, now()) FROM shift WHERE lead_id IN (SELECT id FROM seeded)`);
  await client.query(`UPDATE leads SET created_at = least(created_at + d, now()), first_response_due = first_response_due + d, first_response_at = least(first_response_at + d, now()), next_action_at = next_action_at + d FROM shift WHERE id IN (SELECT id FROM seeded)`);
  // Keep one made-up student whose year is up, so destroying their data can always be shown.
  await client.query(`UPDATE leads SET erasure_requested_at = now() - interval '13 months', purge_after = now() - interval '1 month' WHERE id = (
    SELECT id FROM leads WHERE stage = 'dropped' AND erasure_requested_at IS NULL AND id IN (SELECT id FROM seeded) ORDER BY display_name LIMIT 1)
    AND NOT EXISTS (SELECT 1 FROM leads d JOIN vault_keys v ON v.lead_id = d.id WHERE d.purge_after <= now())`);
  await client.query('COMMIT');
  await client.end();
  console.log('Test students are fresh again. Refresh the page.');
  process.exit(0);
}
const filled = (await client.query(`SELECT to_regclass('public.leads') IS NOT NULL AS y`)).rows[0].y;
await client.end();
if (filled && !process.argv.includes('--wipe')) {
  console.error('This database already has EduCRM data. To delete it and start again: npm run setup:live -- --wipe');
  process.exit(1);
}

let ip = '';
try { ip = (await (await fetch('https://api.ipify.org')).text()).trim(); } catch { /* reported below */ }
if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) { console.error('Could not find your internet address. Check your connection and run this again.'); process.exit(1); }

const key = () => crypto.randomBytes(32).toString('base64');
const live: Record<string, string> = {
  DATABASE_URL: url, DATA_MODE: 'synthetic', VAULT_KEY: old.VAULT_KEY ?? key(), INDEX_KEY: old.INDEX_KEY ?? key(), AUDIT_KEY: old.AUDIT_KEY ?? key(), WEBHOOK_SECRET: old.WEBHOOK_SECRET ?? key(),
};
fs.writeFileSync(FILE, Object.entries(live).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', { mode: 0o600 });

const pass = () => crypto.randomBytes(9).toString('base64url');
const run = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/seed.ts'], {
  stdio: 'inherit', env: { ...process.env, ...live, SEED_LIVE: '1', SEED_CONFIRM_WIPE: 'yes', OFFICE_CIDR: `${ip}/32`, SEED_MANAGER_PASSWORD: pass(), SEED_STAFF_PASSWORD: pass() },
});
if (run.status !== 0) process.exit(1);
console.log(`\nYour office network is ${ip}. Save the passwords and bootstrap code above.`);
console.log('Next: copy everything in .env.live into Vercel, under Environment Variables, then deploy.');
