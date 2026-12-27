-- EduCRM data contract. PostgreSQL 16+ (hosted) and PGlite (local, no keys).
-- Two roles: the owner runs migrations/seed; every request runs as app_user.
do $$ begin
  if not exists (select 1 from pg_roles where rolname='app_user') then create role app_user nologin; end if;
end $$;
grant app_user to current_user;   -- hosted Postgres 16+ needs this before SET LOCAL ROLE app_user

create table teams (id uuid primary key default gen_random_uuid(), name text not null);
create table users (
  id uuid primary key default gen_random_uuid(), name text not null, email text not null unique,
  password_hash text not null, role text not null check (role in ('counsellor','team_lead','manager')),
  team_id uuid references teams(id), languages text[] not null default '{}', courses text[] not null default '{}',
  max_open_leads int not null default 40, active boolean not null default true, locked_until timestamptz);
-- PERIMETER
-- The demo's open period. While a row is active, visitors get a limited pass. It only works with invented students. Uses are counted from devices.
create table review_links (
  id uuid primary key default gen_random_uuid(), code_hash text not null unique, created_by uuid references users(id),
  max_uses int not null default 20, active boolean not null default true, expires_at timestamptz not null, created_at timestamptz not null default now());
create table office_sites (
  id uuid primary key default gen_random_uuid(), label text not null, cidr cidr not null,
  expires_at timestamptz, active boolean not null default true,           -- expires_at set = visitor pass
  review_link_id uuid references review_links(id));
create table devices (
  id uuid primary key default gen_random_uuid(), label text not null, public_key_jwk jsonb not null,
  status text not null default 'pending' check (status in ('pending','active','revoked')),
  approved_by uuid references users(id), expires_at timestamptz, created_at timestamptz not null default now(),
  review_link_id uuid references review_links(id), review_user_id uuid references users(id),
  view_as uuid references users(id));  -- set = a reviewer's browser, so the gate limits it
-- A device is an office PC, so staff can share it. The session binds one user to one device.
create table sessions (
  id_hash text primary key, user_id uuid not null references users(id), device_id uuid not null references devices(id),
  expires_at timestamptz not null);
create table enrol_codes (
  code_hash text primary key, kind text not null check (kind in ('bootstrap','device','visitor')),
  issued_by uuid references users(id), expires_at timestamptz not null, used_at timestamptz);
create table used_nonces (
  device_id uuid not null references devices(id), nonce text not null, seen_at timestamptz not null default now(),
  primary key (device_id, nonce));

-- Where a student first heard of us: one row for each ad, poster or fair, each with its own link.
create table lead_sources (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null unique, created_at timestamptz not null default now());

-- STUDENTS. No plaintext contact is stored in this table.
create table leads (
  id uuid primary key default gen_random_uuid(), display_name text not null, course text not null, city text,
  language text not null default 'English', source text not null, came_from uuid references lead_sources(id),
  stage text not null default 'new' check (stage in ('new','contacted','counselled','visit','applied','enrolled','dropped')),
  owner_id uuid references users(id), team_id uuid references teams(id),
  age_band text not null default 'unknown' check (age_band in ('adult','minor','unknown')),
  consent text not null default 'pending' check (consent in ('pending','given','withdrawn')),
  consent_by text check (consent_by in ('self','parent')),
  first_response_due timestamptz, first_response_at timestamptz, next_action_at timestamptz,
  erasure_requested_at timestamptz, purge_after timestamptz, created_at timestamptz not null default now());
create index on leads (owner_id, stage); create index on leads (team_id, stage);

-- VAULT. Only server code in src/server/vault may read these.
create table vault_keys (lead_id uuid primary key references leads(id), wrapped_key text not null); -- delete row = unreadable
create table contacts (
  id uuid primary key default gen_random_uuid(),                            -- the opaque contact token
  lead_id uuid not null references leads(id), kind text not null check (kind in ('phone','email')),
  relation text not null default 'student', ciphertext text not null, blind_index text not null,
  masked text not null, created_at timestamptz not null default now(), unique (lead_id, blind_index));
create index on contacts (blind_index);

-- ONE TIMELINE FOR ALL SEVEN CHANNELS
create table timeline_events (
  id uuid primary key default gen_random_uuid(), lead_id uuid not null references leads(id),
  channel text not null check (channel in ('call','whatsapp','sms','email','webchat','video','walkin','system')),
  direction text not null check (direction in ('in','out','internal')),
  safe_text text not null,                                                   -- redacted; contacts appear as {{contact:<id>}}
  raw_ciphertext text, meta jsonb not null default '{}', actor_id uuid references users(id),
  route text not null default 'internal', cost_inr numeric(10,4) not null default 0,  -- drives the live cost meter
  provider_event_id text unique, occurred_at timestamptz not null default now());
create index on timeline_events (lead_id, occurred_at desc);
create index timeline_events_actor_at_idx on timeline_events (actor_id, occurred_at) where actor_id is not null;  -- who contacted how many today
-- Browser calls and video. The student opens /join/<token>; signalling is polled. No student data is returned.
create table call_rooms (
  id uuid primary key default gen_random_uuid(), token_hash text not null unique, lead_id uuid not null references leads(id),
  host_id uuid not null references users(id), kind text not null check (kind in ('call','video')),
  offer jsonb, answer jsonb, host_ice jsonb not null default '[]', guest_ice jsonb not null default '[]',
  started_at timestamptz, ended_at timestamptz, expires_at timestamptz not null);
-- A student's open web chat. The token stays in their browser and only shows messages from this chat.
create table chat_sessions (
  id uuid primary key default gen_random_uuid(), token_hash text not null unique, lead_id uuid not null references leads(id),
  last_seen_at timestamptz not null default now(), created_at timestamptz not null default now());
create index on chat_sessions (lead_id, last_seen_at desc);
create table ai_notes (
  id uuid primary key default gen_random_uuid(), lead_id uuid not null references leads(id), summary text not null,
  next_action text not null, draft_reply text, model text not null, input_seen text not null, created_at timestamptz not null default now());

-- EVIDENCE. actor/lead are ids only, never PII.
create table audit_log (
  seq bigint primary key, at timestamptz not null, actor_id uuid, device_id uuid, ip inet,
  action text not null, outcome text not null check (outcome in ('allowed','blocked')),
  reason text, lead_ids uuid[] not null default '{}', detail jsonb not null default '{}',
  prev_hash text not null unique, hash text not null unique);               -- hash = HMAC(key outside DB)
create index on audit_log (at); create index on audit_log (actor_id, at);
create table alerts (
  id uuid primary key default gen_random_uuid(), kind text not null, severity text not null check (severity in ('info','warn','critical')),
  user_id uuid references users(id), message text not null, hits int not null default 1, audit_seq bigint references audit_log(seq),
  resolved_at timestamptz, created_at timestamptz not null default now());

-- Row scope: identity comes from set_config(..., true) inside each transaction, set from the DB session row.
create function app_uid() returns uuid language sql stable as $$ select nullif(current_setting('app.user_id',true),'')::uuid $$;
create function app_role() returns text language sql stable as $$ select nullif(current_setting('app.role',true),'') $$;
create function app_team() returns uuid language sql stable as $$ select nullif(current_setting('app.team_id',true),'')::uuid $$;
alter table leads enable row level security;
alter table contacts enable row level security;
alter table timeline_events enable row level security;
alter table ai_notes enable row level security;
alter table audit_log enable row level security;
alter table alerts enable row level security;
create policy audit_read on audit_log for select to app_user using (app_role()='manager');
create policy alert_read on alerts for select to app_user using (app_role()='manager' or (app_role()='team_lead'
  and exists (select 1 from users u where u.id=user_id and u.team_id=app_team())));
-- A student who asked for erasure disappears for everyone except the manager, whatever a route's WHERE clause says.
create policy lead_read on leads for select to app_user using (
  app_role()='manager' or (erasure_requested_at is null and
    ((app_role()='team_lead' and team_id=app_team()) or (app_role()='counsellor' and owner_id=app_uid()))));
create policy lead_update on leads for update to app_user using (
  app_role()='manager' or (app_role()='team_lead' and team_id=app_team()) or (app_role()='counsellor' and owner_id=app_uid()))
  with check (app_role()='manager' or (app_role()='team_lead' and team_id=app_team()) or (app_role()='counsellor' and owner_id=app_uid()));
create policy contact_read on contacts for select to app_user using (exists (select 1 from leads l where l.id=lead_id));
create policy event_read on timeline_events for select to app_user using (exists (select 1 from leads l where l.id=lead_id));
create policy event_add on timeline_events for insert to app_user with check (actor_id=app_uid() and exists (select 1 from leads l where l.id=lead_id));
create policy note_read on ai_notes for select to app_user using (exists (select 1 from leads l where l.id=lead_id));
create policy note_add on ai_notes for insert to app_user with check (exists (select 1 from leads l where l.id=lead_id));

grant usage on schema public to app_user;
grant select on teams, lead_sources, leads, timeline_events, ai_notes, audit_log, alerts, office_sites to app_user;
grant select (id,name,role,team_id,languages,courses,active) on users to app_user;
grant select (id,lead_id,kind,relation,masked,created_at) on contacts to app_user;   -- ciphertext and index NOT granted
grant update (stage,owner_id,team_id,next_action_at,first_response_at) on leads to app_user;
grant insert on timeline_events, ai_notes to app_user;
-- audit_log and alerts are written by the server's owner connection in the SAME transaction (RESET ROLE, append, commit).
-- app_user has no write grant on them at all.

-- Supabase only: close its public REST roles. Also turn OFF 'Enable Data API' in the dashboard.
do $$ begin
  if exists (select 1 from pg_roles where rolname='anon') then
    revoke all on all tables in schema public from anon, authenticated;
    alter default privileges in schema public revoke all on tables from anon, authenticated;
  end if;
end $$;
