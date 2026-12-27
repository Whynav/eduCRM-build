# Hosting EduCRM

For trying it on your own computer, see "Run it" in the [README](../README.md).

## Run it on your own server
`docker-compose.yml` puts the app, Postgres and HTTPS on one small server. This is the setup the ₹117 version in our [cost sheet](../cost/COST.md) prices. The live demo runs on Vercel, and this file has not been run on a real server yet.
1. In `.env`, set `DOMAIN`, `DB_PASSWORD`, `DATA_MODE`, `VAULT_KEY`, `INDEX_KEY`, `AUDIT_KEY` and `WEBHOOK_SECRET`. Make each key with `openssl rand -base64 32`, and the password with `openssl rand -hex 24`.
2. `docker compose up -d --build`
3. First time only, from the server: `docker compose run --rm -e SEED_LIVE=1 -e SEED_CONFIRM_WIPE=yes -e OFFICE_CIDR=<office address>/32 -e SEED_MANAGER_PASSWORD=<choose> -e SEED_STAFF_PASSWORD=<choose> app npm run seed`. This empties the database and fills it with test students.

## If the server fails
One server is what keeps the cost low, so this is the trade-off. `docker-compose.yml` saves a full copy every night into `./backups` and keeps 14 days. Copy that folder off the server too. Up to one day of work can be lost, and the CRM is down until it is restored on another machine.

To restore, start only the database on the new server, then load the copy into it. Two "already exists" messages are normal.
```bash
docker compose up -d db
gunzip -c backups/<file>.sql.gz | docker compose exec -T db psql -U edu -d postgres
docker compose up -d
```
Contacts stay encrypted inside the copy, so they can't be read without the three keys. Keep those separately: lose them and the contacts are gone for good. A student erased today stays in older copies for up to 14 days, so run any due erasures again after a restore.

We tested the backup script and a restore into a second, empty Postgres: same students, same history, log still intact. We also ran the app with its own Postgres on one computer, with nothing rented, and passed the consent, channel, erasure and visitor tests there. We have not tested the full Docker setup on a real server.

## On a hosted service, like our demo
`npm run setup:live` fills an empty Postgres database and writes the settings to paste into your host. If the office's internet address changes, run `npm run office` from the office to move the allowed network to it.

## Optional connections
| What | Settings |
|---|---|
| WhatsApp, email and SMS | [CHANNELS.md](CHANNELS.md) |
| Private relay for calls, needed on many mobile networks | `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` from Cloudflare Realtime |
| AI summaries | `GEMINI_API_KEY`. The AI may quote fees and dates only from `contracts/college.json` |
