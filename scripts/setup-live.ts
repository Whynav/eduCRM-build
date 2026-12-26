// One-time setup of the hosted database. Asks for the connection string, makes the keys, fills in test data,
// and writes .env.live, whose contents are pasted into Vercel. Run: npm run setup:live   (add -- --wipe to start again)
import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import pg from 'pg';

const FILE = '.env.live';
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const old = fs.existsSync(FILE) ? Object.fromEntries(fs.readFileSync(FILE, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])) : {};

let url = old.DATABASE_URL ?? (await rl.question('Paste the Supabase "Transaction pooler" connection string:\n> ')).trim().replace(/^["']|["']$/g, '');
if (/\.supabase\.com/.test(url) && !/ap-south-1/.test(url)) {
  console.error('This database is not in Mumbai. Create the Supabase project again with the region South Asia (Mumbai), then run this again.');
  process.exit(1);
}
const blank = /\[[^\]@]*PASSWORD[^\]@]*\]/i; // Supabase has used more than one wording
if (blank.test(url)) {
  const password = encodeURIComponent((await rl.question('Paste the database password:\n> ')).trim());
  url = url.replace(blank, () => password);
}
if (!/^postgres(ql)?:\/\/.+:.+@.+/.test(url)) { console.error('That does not look like a connection string. It starts with postgresql://'); process.exit(1); }
rl.close();

const local = /@(localhost|127\.0\.0\.1)/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
try {
  await client.connect();
} catch (e) {
  console.error(`Could not connect: ${(e as Error).message}\nCheck the password, and that you copied the Transaction pooler string.`);
  process.exit(1);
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
