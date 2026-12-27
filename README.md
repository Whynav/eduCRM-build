# EduCRM

**Counsellors do the whole admissions job without ever seeing a phone number.**

One CRM for calls, WhatsApp, SMS, email, web chat, video and walk-ins. Every channel lands on one student timeline. Student data opens only on a registered device, on the office network.

Built for TAWG Creatology's problem statement, NOVA '26 AI Hackathon, IIM Bangalore.

- **Live demo:** https://educrm-build.vercel.app (made-up students only; it refuses anyone outside the office)
- **Security note, one page:** [PDF](docs/SECURITY.pdf), [text](docs/SECURITY.md)
- **Cost per seat:** [cost/COST.md](cost/COST.md)

## What makes it different
Other CRMs can hide the number in its field. But a student types "papa ka number nau aath saat…" into the chat, and it sits there for anyone to copy. EduCRM seals numbers and emails **inside messages too**, even ones written in words, in eight Indian languages, or split across two messages. The counsellor sees a sealed contact and can still press Call.

**Try it:** open [/try](https://educrm-build.vercel.app/try) and write to the college as a student. Hide a made-up number any way you like.

**The person most likely to take the list is someone who already has a login.** So one button locks out a counsellor who is leaving and hands over their students, and "What did they see?" answers from the log.

**Your old Excel goes in, and no counsellor ever sees a number from it.** A manager imports a CSV on `/control`. Each number is sealed as it arrives, duplicates are matched and students are shared out. Try it with [samples/students.csv](samples/students.csv).

## What is ours
Everything here was written during the event; the commit history starts on 26 December 2026. It is not a skin on an existing CRM. We wrote the gate, the signed requests, the sealing, the locked log, the consent flow and the channel gateway. We use Next.js, Postgres and standard browser features (WebCrypto, WebRTC), and outside services for delivery only: Twilio, Resend, Cloudflare's call relay and Google's Gemini.

## How it works
```mermaid
flowchart LR
  S["Student: call, WhatsApp, SMS, email,<br/>web chat, video, walk-in"] --> W["One gateway"]
  W --> R["Find and seal every<br/>number and email"]
  R --> V[("Vault<br/>encrypted, one key per student")]
  R --> T[("One timeline<br/>safe text only")]
  C["Office browser<br/>holds a key that can't be exported"] -->|"every request signed"| G{"The gate"}
  G -->|"1 office network, 2 sign-in, 3 registered device,<br/>4 fresh signature, 5 role and view limit"| T
  G --> A[("Log<br/>each entry locked to the last")]
  C -->|"contact id, never the number"| D["Send or call"]
  D --> V
  D --> P["Phone, WhatsApp or mail provider"] --> S
  T -->|"no names, no numbers"| AI["AI summary and draft"]
```
All staff data requests pass the same five checks on the server. The screens only show the result.

## What each person gets
| Who | Where | What |
|---|---|---|
| Counsellor | `/desk` | Students in order of urgency, one timeline, one box to write or call, follow-ups, AI summary |
| Team lead | `/team` | Pipeline by stage, late replies, load per counsellor, reassign |
| Manager | `/control` | Blocked attempts, spreadsheet import, staff joining and leaving, what each person saw, log check, devices, networks, erasure, live cost, admissions funnel |
| Student | `/apply`, `/chat`, `/walkin`, `/try` | Can send details in, can't read anything back |

New students go to a counsellor by course, then language, then who has the fewest open.

## What is real and what is simulated
| Channel | In this build |
|---|---|
| Web chat, inquiry form, walk-in | Real |
| Voice call and video in the browser | Real |
| WhatsApp messages, email, SMS | Real when connected ([how](docs/CHANNELS.md)), otherwise simulated. Every simulated message is marked, and `/control` shows which are connected |
| Phone calls and WhatsApp calls | Simulated provider, real gateway |
| Parent's identity check | Simulated |

The simulator sends a signed event to the same address a real provider would use, so going live means adding a provider, not rebuilding the CRM.

## Run it
You need Node 22 or newer. No database to install.
```bash
npm install
npm run seed     # makes 60 invented students, prints logins and a bootstrap code
npm run dev      # http://localhost:3000
```
1. Open `/enrol` and enter the bootstrap code to register this browser.
2. Sign in as `manager@educrm.local` with the password that was printed.
3. Counsellors sign in as `riya@educrm.local` and others, with the staff password.

Optional: `GEMINI_API_KEY` in `.env.local` turns on AI summaries. Without it, a simple rules-based summary is used and labelled so.

To host it: `npm run setup:live` fills an empty Postgres database and writes the settings to paste into your host.

If the office's internet address changes, run `npm run office` from the office to move the allowed network to it.

### Optional connections
| What | Settings |
|---|---|
| Real WhatsApp, email and SMS | See [docs/CHANNELS.md](docs/CHANNELS.md) |
| Private relay for calls, needed on many mobile networks | `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` from Cloudflare Realtime |
| AI summaries | `GEMINI_API_KEY`. The AI may quote fees and dates only from `contracts/college.json` |

### Run it on your own server
`docker-compose.yml` puts the app, Postgres and HTTPS on one small server. This is the setup our cost sheet prices. The live demo runs on Vercel, and this file has not been run on a real server yet.
1. In `.env`, set `DOMAIN`, `DB_PASSWORD`, `DATA_MODE`, `VAULT_KEY`, `INDEX_KEY`, `AUDIT_KEY` and `WEBHOOK_SECRET`. Make each key with `openssl rand -base64 32`, and the password with `openssl rand -hex 24`.
2. `docker compose up -d --build`
3. First time only, from the server: `docker compose run --rm -e SEED_LIVE=1 -e SEED_CONFIRM_WIPE=yes -e OFFICE_CIDR=<office address>/32 -e SEED_MANAGER_PASSWORD=<choose> -e SEED_STAFF_PASSWORD=<choose> app npm run seed`. This empties the database and fills it with test students.

### If the server fails
One server is what keeps the cost low, so this is the trade-off. `docker-compose.yml` saves a full copy every night into `./backups` and keeps 14 days. Copy that folder off the server too. Up to one day of work can be lost, and the CRM is down until it is restored on another machine.

To restore, start only the database on the new server, then load the copy into it. Two "already exists" messages are normal.
```bash
docker compose up -d db
gunzip -c backups/<file>.sql.gz | docker compose exec -T db psql -U edu -d postgres
docker compose up -d
```
Contacts stay encrypted inside the copy, so they can't be read without the three keys. Keep those separately: lose them and the contacts are gone for good. A student erased today stays in older copies for up to 14 days, so run any due erasures again after a restore.

We tested the backup script and a restore into a second, empty Postgres: same students, same history, log still intact. We have not tested the full Docker setup on a real server.

## Tests
```bash
npm test            # sealing numbers, signatures, network rules
npm run build && npm run test:gate   # the full app, attacked from outside and inside
```
The second set tries a stolen login, a copied request, a fake network address, another counsellor's student, the 31st student in an hour, an edited log entry, a child naming themselves as the parent, and a counsellor who has left. Each must fail. `npm test` also tries about 50 ways of disguising a contact, and 31 ordinary messages that must come through unchanged.

We also filled a test database with 20,000 students, 50 counsellors, 400,000 messages and 300,000 log entries. On one small machine, a counsellor's screens answered in under 0.2 seconds, and importing 500 students took 7 seconds.

## Code map
| Folder | Holds |
|---|---|
| `src/server/guard` | The gate and the log |
| `src/server/vault` | Encrypted contacts |
| `src/server/gateway` | Every channel, in and out |
| `src/server/consent`, `ai`, `allocation` | Permission, summaries, who gets which student |
| `contracts` | Database schema, shared types, sealing rules, price list |
| `scripts/seed.ts` | Invented data |

**Built with** Next.js, TypeScript and Postgres, using Claude, Gemini and Google Antigravity.
