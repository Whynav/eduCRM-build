import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDb, hashPassword, sha256Hex } from '../src/server/db.ts';
import { redact } from '../contracts/redact.ts';

function ensureEnvLocal(): Record<string, string> {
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

function wrapStudentKey(studentKey: Buffer, vaultKeyBase64: string): string {
  const masterKey = Buffer.from(vaultKeyBase64, 'base64');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey, iv);
  const enc = Buffer.concat([cipher.update(studentKey), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

function encryptContact(plaintext: string, studentKey: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', studentKey, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

function blindIndex(value: string, indexKeyBase64: string): string {
  const normalized = value.trim().toLowerCase().replace(/[\s\-()]/g, '');
  return crypto.createHmac('sha256', Buffer.from(indexKeyBase64, 'base64')).update(normalized).digest('hex');
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `••••${digits.slice(-4)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '••••';
  return `${local[0]}•••@${domain}`;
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
const CHANNELS = ['call', 'whatsapp', 'sms', 'email', 'webchat', 'video', 'walkin'] as const;
const STAGES = ['new', 'contacted', 'counselled', 'visit', 'applied', 'enrolled', 'dropped'] as const;

async function main() {
  const env = ensureEnvLocal();
  const vaultKey = process.env.VAULT_KEY || env.VAULT_KEY;
  const indexKey = process.env.INDEX_KEY || env.INDEX_KEY;

  // For local PGlite, wipe .data/pg so re-seeding starts cleanly.
  if (!process.env.DATABASE_URL) {
    const dataDir = process.env.PGLITE_DATA_DIR || path.join(process.cwd(), '.data', 'pg');
    fs.rmSync(dataDir, { recursive: true, force: true });
    fs.mkdirSync(dataDir, { recursive: true });
  }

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
  const counsellors: { id: string; teamId: string }[] = [];
  for (const c of counsellorDefs) {
    const res = await db.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role, team_id, languages, courses)
       VALUES ($1, $2, $3, 'counsellor', $4, $5, $6) RETURNING id`,
      [c.name, c.email, staffPasswordHash, c.teamId, c.langs, c.courses]
    );
    counsellors.push({ id: res.rows[0].id, teamId: c.teamId });
  }

  // Bootstrap code for registering the first device
  const bootstrapCode = 'BOOT-' + crypto.randomBytes(6).toString('hex').toUpperCase();
  await db.query(
    `INSERT INTO enrol_codes (code_hash, kind, expires_at)
     VALUES ($1, 'bootstrap', now() + interval '7 days')`,
    [sha256Hex(bootstrapCode)]
  );

  // 60 synthetic students
  for (let i = 0; i < 60; i++) {
    const owner = counsellors[i % counsellors.length];
    const name = `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;
    const course = COURSES[i % COURSES.length];
    const city = CITIES[i % CITIES.length];
    const language = LANGUAGES[i % LANGUAGES.length];
    const channel = CHANNELS[i % CHANNELS.length];
    const stage = STAGES[i % STAGES.length];
    const isMinor = i < 5;
    const isPastPurge = i === 59;

    const ageBand = isMinor ? 'minor' : 'adult';
    const consent = isMinor ? 'pending' : 'given';
    const consentBy = isMinor ? null : 'self';
    const erasureRequestedAt = isPastPurge ? new Date(Date.now() - 400 * 86400_000).toISOString() : null;
    const purgeAfter = isPastPurge ? new Date(Date.now() - 30 * 86400_000).toISOString() : null;

    const leadRes = await db.query<{ id: string }>(
      `INSERT INTO leads (
         display_name, course, city, language, source, stage,
         owner_id, team_id, age_band, consent, consent_by,
         first_response_due, next_action_at, erasure_requested_at, purge_after
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now() + interval '15 minutes', now() + interval '2 hours', $12::timestamptz, $13::timestamptz)
       RETURNING id`,
      [name, course, city, language, channel, stage, owner.id, owner.teamId, ageBand, consent, consentBy, erasureRequestedAt, purgeAfter]
    );
    const leadId = leadRes.rows[0].id;

    // Vault key + encrypted contact
    const studentKey = crypto.randomBytes(32);
    await db.query(
      `INSERT INTO vault_keys (lead_id, wrapped_key) VALUES ($1, $2)`,
      [leadId, wrapStudentKey(studentKey, vaultKey)]
    );

    const syntheticPhone = `+9198765${String(10000 + i).slice(-5)}`;
    const syntheticEmail = `${name.toLowerCase().replace(/\s+/g, '.')}.${i}@example.test`;

    const phoneContact = await db.query<{ id: string }>(
      `INSERT INTO contacts (lead_id, kind, relation, ciphertext, blind_index, masked)
       VALUES ($1, 'phone', 'student', $2, $3, $4) RETURNING id`,
      [leadId, encryptContact(syntheticPhone, studentKey), blindIndex(syntheticPhone, indexKey), maskPhone(syntheticPhone)]
    );
    const emailContact = await db.query<{ id: string }>(
      `INSERT INTO contacts (lead_id, kind, relation, ciphertext, blind_index, masked)
       VALUES ($1, 'email', 'student', $2, $3, $4) RETURNING id`,
      [leadId, encryptContact(syntheticEmail, studentKey), blindIndex(syntheticEmail, indexKey), maskEmail(syntheticEmail)]
    );

    const rawText =
      i === 0
        ? `Hi, interested in ${course}. Call papa on ${syntheticPhone} after 6 pm.`
        : `Interested in ${course} admissions in ${city}. You can reach me via ${syntheticEmail}.`;
    const safeText = redact(rawText, (c) =>
      c.kind === 'phone' ? `{{contact:${phoneContact.rows[0].id}}}` : `{{contact:${emailContact.rows[0].id}}}`
    );

    const route =
      channel === 'call' ? 'browser' :
      channel === 'whatsapp' ? 'whatsapp' :
      channel === 'sms' ? 'sms' :
      channel === 'email' ? 'email' :
      channel === 'webchat' ? 'webchat' :
      channel === 'video' ? 'browser' : 'walkin';

    await db.query(
      `INSERT INTO timeline_events (lead_id, channel, direction, safe_text, route, cost_inr, meta, actor_id)
       VALUES ($1, $2, 'in', $3, $4, 0, $5::jsonb, NULL)`,
      [leadId, channel, safeText, route, JSON.stringify({ simulated: channel !== 'webchat' && channel !== 'walkin' })]
    );
  }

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
