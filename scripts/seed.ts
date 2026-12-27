import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, hashPassword, sha256Hex } from '../src/server/db.ts';
import { redact } from '../contracts/redact.ts';
import { sealContact, sealText } from '../src/server/vault/index.ts';
import { story } from './stories.ts';

function ensureEnvLocal(): Record<string, string> {
  if (process.env.SEED_LIVE) return process.env as Record<string, string>; // setup-live.ts has already made the keys
  const envPath = path.join(process.cwd(), '.env.local');
  const existing: Record<string, string> = {};

  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      existing[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }

  const defaults: Record<string, string> = {
    DEV_CLIENT_IP: '127.0.0.1',
    DATA_MODE: 'synthetic',
    VAULT_KEY: crypto.randomBytes(32).toString('base64'),
    INDEX_KEY: crypto.randomBytes(32).toString('base64'),
    AUDIT_KEY: crypto.randomBytes(32).toString('base64'),
    WEBHOOK_SECRET: crypto.randomBytes(32).toString('hex'),
    SEED_MANAGER_PASSWORD: crypto.randomBytes(12).toString('base64url'),
    SEED_STAFF_PASSWORD: crypto.randomBytes(12).toString('base64url'),
  };

  let changed = false;
  for (const [k, v] of Object.entries(defaults)) {
    if (!existing[k] && !process.env[k]) {
      existing[k] = v;
      changed = true;
    }
  }

  if (changed) {
    const lines = Object.entries(existing).map(([k, v]) => `${k}=${v}`);
    fs.writeFileSync(envPath, lines.join('\n') + '\n', 'utf8');
    console.log('Generated missing local keys in .env.local');
  }

  for (const [k, v] of Object.entries(existing)) {
    if (!process.env[k]) process.env[k] = v;
  }

  return existing;
}

const FIRST_NAMES = [
  'Aarav', 'Diya', 'Kabir', 'Meera', 'Rohan', 'Ananya', 'Vivaan', 'Ishita', 'Arjun', 'Sanya',
  'Karan', 'Neha', 'Dev', 'Priya', 'Siddharth', 'Riya', 'Nikhil', 'Kavya', 'Aditya', 'Tanvi',
];
const LAST_NAMES = [
  'Sharma', 'Verma', 'Patel', 'Gupta', 'Singh', 'Mehta', 'Nair', 'Iyer', 'Rao', 'Desai',
  'Joshi', 'Kulkarni', 'Chaudhary', 'Malhotra', 'Bhatia',
];
const COURSES = ['BBA', 'BCA', 'B.Tech CS', 'MBA', 'B.Com Hons', 'B.Des'];
const CITIES = ['Jaipur', 'Lucknow', 'Indore', 'Pune', 'Bhopal', 'Noida', 'Surat', 'Nagpur', 'Patna', 'Chandigarh'];
const LANGUAGES = ['Hindi', 'English', 'Marathi', 'Gujarati'];
const STAGES = ['new', 'contacted', 'counselled', 'visit', 'new', 'applied', 'contacted', 'enrolled', 'counselled', 'dropped'] as const;
const SOURCES = [['instagram', 'Instagram ad'], ['google', 'Google search ad'], ['school-fair', 'School fair, Indore'], ['friend', 'A friend or old student']];
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString();

async function main() {
  const env = ensureEnvLocal();
  if (process.env.DATABASE_URL && process.env.SEED_CONFIRM_WIPE !== 'yes') {
    throw new Error('DATABASE_URL is set. Seeding deletes everything in that database. Set SEED_CONFIRM_WIPE=yes to go ahead.');
  }

  // For local PGlite, wipe .data/pg so re-seeding starts cleanly.
  if (!process.env.DATABASE_URL) {
    const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), '.data', 'pg');
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.mkdirSync(dataDir, { recursive: true });
  }

  if (process.env.SEED_LIVE) console.log('Preparing the database...');
  const db = await getDb();

  if (process.env.DATABASE_URL) {
    await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  }

  const schemaSql = fs.readFileSync(path.join(process.cwd(), 'contracts', 'schema.sql'), 'utf8');
  await db.exec(schemaSql);

  // Office site for local development
  await db.query(
    `INSERT INTO office_sites (label, cidr, active) VALUES ($1, $2::cidr, true)`,
    ['Local Office', '127.0.0.1/32']
  );
  if (process.env.OFFICE_CIDR) {
    await db.query(`INSERT INTO office_sites (label, cidr, active) VALUES ('Main Office', $1::cidr, true)`, [process.env.OFFICE_CIDR]);
  }

  // Teams
  const t1 = await db.query<{ id: string }>(`INSERT INTO teams (name) VALUES ('North Desk') RETURNING id`);
  const t2 = await db.query<{ id: string }>(`INSERT INTO teams (name) VALUES ('South Desk') RETURNING id`);
  const teamNorth = t1.rows[0].id;
  const teamSouth = t2.rows[0].id;

  const managerEmail = 'manager@educrm.local';
  const managerPassword = process.env.SEED_MANAGER_PASSWORD || env.SEED_MANAGER_PASSWORD;
  const staffPassword = process.env.SEED_STAFF_PASSWORD || env.SEED_STAFF_PASSWORD;
  const managerPasswordHash = hashPassword(managerPassword);
  const staffPasswordHash = hashPassword(staffPassword);

  // 1 Manager
  await db.query(
    `INSERT INTO users (name, email, password_hash, role, team_id, languages, courses)
     VALUES ($1, $2, $3, 'manager', NULL, $4, $5)`,
    ['Anjali Rao', managerEmail, managerPasswordHash, ['English', 'Hindi'], COURSES]
  );

  // 2 Team Leads
  await db.query(
    `INSERT INTO users (name, email, password_hash, role, team_id, languages, courses)
     VALUES ($1, $2, $3, 'team_lead', $4, $5, $6)`,
    ['Vikram Nair', 'lead.north@educrm.local', staffPasswordHash, teamNorth, ['Hindi', 'English'], ['BBA', 'BCA', 'B.Tech CS']]
  );
  await db.query(
    `INSERT INTO users (name, email, password_hash, role, team_id, languages, courses)
     VALUES ($1, $2, $3, 'team_lead', $4, $5, $6)`,
    ['Sunita Desai', 'lead.south@educrm.local', staffPasswordHash, teamSouth, ['English', 'Marathi', 'Gujarati'], ['MBA', 'B.Com Hons', 'B.Des']]
  );

  // 6 Counsellors (3 per team)
  const counsellorDefs = [
    { name: 'Riya Kapoor', email: 'riya@educrm.local', teamId: teamNorth, langs: ['Hindi', 'English'], courses: ['BBA', 'BCA'] },
    { name: 'Aman Verma', email: 'aman@educrm.local', teamId: teamNorth, langs: ['Hindi'], courses: ['B.Tech CS', 'BCA'] },
    { name: 'Neha Singh', email: 'neha@educrm.local', teamId: teamNorth, langs: ['English', 'Hindi'], courses: ['BBA', 'MBA'] },
    { name: 'Kiran Joshi', email: 'kiran@educrm.local', teamId: teamSouth, langs: ['Marathi', 'English'], courses: ['B.Com Hons', 'B.Des'] },
    { name: 'Pooja Patel', email: 'pooja@educrm.local', teamId: teamSouth, langs: ['Gujarati', 'Hindi'], courses: ['MBA', 'BBA'] },
    { name: 'Sameer Kulkarni', email: 'sameer@educrm.local', teamId: teamSouth, langs: ['English', 'Marathi'], courses: ['B.Tech CS', 'B.Des'] },
  ];
  const counsellors: { id: string; teamId: string; langs: string[] }[] = [];
  for (const c of counsellorDefs) {
    const res = await db.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role, team_id, languages, courses)
       VALUES ($1, $2, $3, 'counsellor', $4, $5, $6) RETURNING id`,
      [c.name, c.email, staffPasswordHash, c.teamId, c.langs, c.courses]
    );
    counsellors.push({ id: res.rows[0].id, teamId: c.teamId, langs: c.langs });
  }

  // Bootstrap code for registering the first device
  const bootstrapCode = 'BOOT-' + crypto.randomBytes(6).toString('hex').toUpperCase();
  await db.query(
    `INSERT INTO enrol_codes (code_hash, kind, expires_at)
     VALUES ($1, 'bootstrap', now() + interval '7 days')`,
    [sha256Hex(bootstrapCode)]
  );

  // The ads, fairs and posters students came from. Invented, like the students.
  const sources: string[] = [];
  for (const [code, name] of SOURCES) sources.push((await db.query<{ id: string }>(`INSERT INTO lead_sources (code, name) VALUES ($1, $2) RETURNING id`, [code, name])).rows[0].id);

  // 60 synthetic students
  const addStudent = async (i: number) => {
    const owner = counsellors[i % counsellors.length];
    const round = Math.floor(i / 6); // the i-th student of each counsellor
    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + Math.floor(i / 20) * 4) % LAST_NAMES.length];
    const course = COURSES[(i * 5 + round) % COURSES.length];
    const city = CITIES[(i * 3 + round) % CITIES.length];
    const language = owner.langs[round % owner.langs.length];
    const isMinor = i < 5, isPastPurge = i === 59;
    const stage = isMinor ? 'new' : STAGES[(round + i) % STAGES.length];
    const isNew = stage === 'new', closed = stage === 'enrolled' || stage === 'dropped';
    const createdMs = isNew ? -(4 + (i * 7) % 40) * MIN : -(2 + (i * 5) % 20) * DAY;
    const parentSaidYes = i === 4;
    const phone = `+9198765${String(43210 - i * 37)}`;
    const fatherPhone = `+9191234${String(56780 + i * 11)}`;
    const email = `${first}.${last}${i}@example.test`.toLowerCase();
    const tale = story({ i, first, course, city, stage, hindi: language === 'Hindi', phone, fatherPhone, email });

    const leadRes = await db.query<{ id: string }>(
      `INSERT INTO leads (display_name, course, city, language, source, stage, owner_id, team_id, age_band, consent, consent_by,
         created_at, first_response_due, first_response_at, next_action_at, erasure_requested_at, purge_after, came_from)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18) RETURNING id`,
      [
        `${first} ${last}`, course, city, language, tale[0].channel, stage, owner.id, owner.teamId,
        isMinor ? 'minor' : 'adult', isMinor && !parentSaidYes ? 'pending' : 'given', isMinor ? (parentSaidYes ? 'parent' : null) : 'self',
        iso(createdMs), iso(createdMs + 15 * MIN), isNew ? null : iso(createdMs + (3 + (i % 9)) * MIN),
        closed || isNew ? null : iso((((i * 11) % 60) - 20) * HOUR),
        isPastPurge ? iso(-400 * DAY) : null, isPastPurge ? iso(-30 * DAY) : null,
        sources[stage === 'enrolled' ? [2, 3, 2, 1][i % 4] : [0, 1, 0, 2, 0, 3, 1][i % 7]],
      ]
    );
    const leadId = leadRes.rows[0].id;
    const ids = new Map<string, string>([
      [phone, await sealContact(db, leadId, { kind: 'phone', value: phone })],
      [email, await sealContact(db, leadId, { kind: 'email', value: email })],
    ]);

    for (const [n, ev] of tale.entries()) {
      // Numbers typed inside a message become sealed contacts of their own.
      const found: { kind: 'phone' | 'email'; value: string }[] = [];
      redact(ev.text, (c) => { found.push(c); return ''; });
      for (const c of found) if (!ids.has(c.value)) ids.set(c.value, await sealContact(db, leadId, { ...c, relation: ev.relation ?? 'other' }));
      const safeText = redact(ev.text, (c) => `{{contact:${ids.get(c.value)}}}`);
      let at = isNew ? createdMs + n * MIN : createdMs + (n / tale.length) * -createdMs * 0.9;
      // Past conversations happen in office hours, India time.
      if (at < -DAY) { const ist = new Date(Date.now() + at + 5.5 * HOUR); at += (10 + ((i + n * 3) % 8) - ist.getUTCHours()) * HOUR; }
      await db.query(
        `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, raw_ciphertext, route, cost_inr, meta, actor_id, occurred_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10)`,
        [
          leadId, ev.channel, ev.direction, safeText, await sealText(db, leadId, ev.text), ev.route, ev.costInr,
          JSON.stringify({ ...(ev.durationSec ? { durationSec: ev.durationSec } : {}), ...(ev.subject ? { subject: ev.subject } : {}), simulated: true }),
          ev.direction === 'in' ? null : owner.id, iso(at),
        ]
      );
    }
  };
  // A hosted database is far away, so add several students at once and show progress.
  const todo = Array.from({ length: 60 }, (_, i) => i);
  let done = 0;
  await Promise.all(Array.from({ length: process.env.DATABASE_URL ? 10 : 1 }, async () => {
    for (let i = todo.shift(); i !== undefined; i = todo.shift()) {
      await addStudent(i);
      done++;
      if (process.env.SEED_LIVE && done % 5 === 0) process.stdout.write(`\rAdding test students: ${done} of 60 `);
    }
  }));

  console.log('\nSeed complete: 2 teams, 1 manager, 2 team leads, 6 counsellors, 60 students (5 minors, 1 past purge date).');
  console.log('------------------------------------------------------------');
  console.log(`Manager login : ${managerEmail}`);
  console.log(`Manager pass  : ${managerPassword}`);
  console.log(`Staff pass    : ${staffPassword}`);
  console.log(`Bootstrap code: ${bootstrapCode}`);
  console.log('------------------------------------------------------------');
  console.log('Other staff accounts (use Staff pass above):');
  console.log('  lead.north@educrm.local, lead.south@educrm.local');
  console.log('  riya@, aman@, neha@, kiran@, pooja@, sameer@educrm.local');

  await db.close();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
