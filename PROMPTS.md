# Prompts for Antigravity
Start a new conversation for each prompt. Commit before starting the next.

## 1. Skeleton (one agent)
> Read AGENTS.md, SPEC.md and contracts/. Plan first, then do tasks 0.1 and 0.2 only. Use contracts/schema.sql exactly. Seed must work with no environment file: generate local keys into `.env.local` if missing and print the manager login and bootstrap code. Locally the office network is 127.0.0.1/32 through DEV_CLIENT_IP. Mark `@electric-sql/pglite` in `serverExternalPackages` and keep one database instance on `globalThis`. Set `allowImportingTsExtensions` in tsconfig so contracts/redact.test.ts compiles, and run it under `npm test`. Show me the output of the build and tests.

## 2. First working slice (one agent)
> Read AGENTS.md, SPEC.md and STATE.md. Do tasks 0.3 and 0.4. Pages render an empty shell and load data through src/client/api.ts. Write test:gate for acceptance tests 1 to 6 as real HTTP requests, not mocks. In the browser, enrol a device, sign in as a counsellor, open one student, and show me screenshots.

**Done.** Reviewed and hardened by Claude.

## 3. Three agents at once
Each agent works in its **own worktree and branch** (`phase1-a`, `phase1-b`, `phase1-c`), because the local database and dev server allow only one process per folder. If only one agent runs, a plain branch in the main folder is fine. In a new worktree run `npm install` and `npm run seed` first, and use port 3001, 3002 or 3003.

Rules for all three:
- Read AGENTS.md, SPEC.md and STATE.md, then plan.
- Edit only your listed folders. Do not edit contracts/, src/server/guard/, src/server/vault/, src/server/db.ts, package.json, SPEC.md, STATE.md or another agent's folders. If you need a change there, stop and describe it.
- Build against the paths in "API between the parts" in SPEC.md. If another part isn't merged yet, show its error state. No fake data in the UI.
- Finish with `npx tsc --noEmit`, `npm run build`, `npm test` and `npm run test:gate`, all passing. Put your own new tests in `scripts/tests/<a|b|c>.ts`.
- Commit and push your branch. **Do not merge.** Report what works, what doesn't and screenshots.

### Part A, Gateway (branch `phase1-a`)
**Done and merged.**

Folders: `src/server/gateway/`, `src/app/api/webhooks/`, `src/app/api/public/`, `src/app/api/app/dispatch/`, `src/app/api/app/routes/`, `src/app/api/app/rooms/`, `src/app/simulator/`, `src/app/apply/`, `src/app/walkin/`, `src/app/chat/`, `src/app/join/`, `src/components/call/`

Every inbound event goes: verify signature, drop duplicates, match student, seal contacts, redact, append to timeline. Use `sealContact`, `openContact` and `sealText` from src/server/vault/. Contacts found inside a message become new sealed contacts on that student. Build `chooseRoute()` from contracts/rates.json, and one WebRTC component for browser calls (camera off) and video, with polled signalling through call_rooms. Block outreach to under-18s without consent. Prove acceptance tests 7, 9, 12 and 13.

### Part B, Desk (branch `phase1-b`)
**Done and merged.** Reuse its parts: `PerimeterStrip`, `Refusal` and `Watermark` in src/components/desk/Frame.tsx, `Icon` in src/components/icons.tsx, `SealedContact`, and the helpers in src/components/desk/format.ts. Match its look.

Folders: `src/app/desk/`, `src/components/desk/`, `src/components/sealed-contact/`, `src/app/api/app/leads/`

Rebuild `/desk` to the Design and Ease of use sections. The current page only proves the data flows; replace its look completely. Three panels: queue, timeline, and sealed contacts with an AI panel placeholder. The sealed contact must look and work the same in the side panel and inside a message. The timeline reads oldest to newest like a chat, incoming and outgoing look different, and calls show length and cost. "Up next" sorts overdue, due today, then new. Fix paging: `nextCursor` is returned but ignored today. No total count. Add search by name, filters, notes, stage with undo, follow-ups, the after-call panel and the watermark. Check at 1440px and 1024px. Count the clicks for each Ease of use target in your report.

### Part C, Control (branch `phase1-c`)
**Done and merged.**

Folders: `src/app/team/`, `src/app/control/`, `src/components/control/`, `src/app/api/app/team/`, `src/app/api/app/control/`, `src/server/allocation/`

The manager sees a blocked attempt within 3 seconds by polling (use `quiet: true`), with the `hits` count. Add: approve and revoke devices, create one-time enrolment codes, office networks (warn before removing the one you are using), audit list with a chain check that names the first broken row, funnel and counsellor reports, reassign, and the cost meter from cost_inr plus contracts/rates.json. Export `assignLead(tx, leadId)` from src/server/allocation/ for the gateway. It replaces the simple owner choice in `createLead()` in src/server/gateway/inbound.ts; Claude will connect it at merge. Prove test 14, and that a counsellor gets `role_denied` on every control path.

## 4. AI, consent, judge access (one agent, branch `phase2`)
Folders: `src/server/ai/`, `src/server/consent/`, `src/app/api/app/ai/`, `src/app/api/app/consent/`, `src/app/api/app/control/erasure/`, `src/app/api/public/consent/`, `src/app/consent/`, `src/components/ai/`, `src/components/consent/`, `scripts/tests/d.ts`. You may also edit `src/app/desk/page.tsx`, `src/app/control/page.tsx`, `src/components/words.ts` and `src/app/api/auth/enrol/route.ts`. Nothing else. Commit and push after each step.

**Step 1, AI panel.** `POST /api/app/ai/[leadId]`, run by a button, "Summarise", never automatically.
- Input is only `safe_text` from the last 30 events, with each `{{contact:id}}` replaced by "[sealed father's number]". No names, no contacts. Save exactly what was sent as `input_seen`.
- Read the data and check scope in one guarded call, call Gemini outside any transaction, then save in a second guarded call or a new transaction. Never hold the database open during a network call. 10 second limit.
- Model from `GEMINI_MODEL`, key from `GEMINI_API_KEY`. No key or any failure: a rules-based summary, with `model` saved as "rules" and shown as "Without AI".
- Output is JSON with summary (3 short lines), nextAction, draftReply in the student's language. Check it with plain code and drop it if it doesn't fit. Student text goes inside clear markers as data. Pass the draft through `offPlatform()`.
- UI in the desk's right panel: summary, next step, "Use this reply" (puts the draft in the message box, never sends), and "What the AI saw", which opens the exact redacted input. That last one is a demo moment.

**Step 2, consent.** A student whose age or consent is unknown can't be answered today.
- Where the composer shows the block, add one button: "Ask for age and consent". It sends a fixed template, not free text, on the channel the student last used, with a link to `/consent/[token]`. Allowed at most once a day per student, logged on the timeline, priced from rates.json.
- The page asks date of birth and consent. An adult who agrees is unlocked. For an under-18, it asks for a parent's name and number, seals that number as a contact, and sends the parent their own link. Parent approval sets consent "given" by "parent". Say on the page that identity checking is simulated in this build.
- "Stop contacting me" on the same page sets consent "withdrawn".

**Step 3, erasure.** On `/control`, a manager enters a request for one student found by name. The student disappears from every staff screen at once, and `purge_after` is set one year ahead. "Purge what is due" deletes the vault key, contacts and message text for students past that date. The audit check must still pass afterwards. The seed has one student ready to purge.

**Step 4, judge access.** A visitor code from `/control` lasts 24 hours and works only when `DATA_MODE=synthetic`. Using it at `/enrol` from any network adds that one address as an office site and makes the device active, both expiring in 24 hours. Without a valid visitor code, an outside address is still refused. This changes the gate's front door, so test it hardest: used twice, expired, wrong code, normal device code from outside, and `DATA_MODE=live` must all be refused.

Prove tests 10 and 12, plus every refusal above, in `scripts/tests/d.ts`, and add it to `npm run test:gate`.

## 5. Harsh review (new conversation)
> Do not edit code. Act as a CRM developer judging this. Use the live app as each role with DevTools open. Try to find one full phone number, open another counsellor's student, and export a list. Then, as a counsellor on their first day, reply to a new student, call them and set a follow-up, counting every click and every moment you were unsure. Then score the app out of 100 using the table in SPEC.md, and list the ten things that look most generic or unfinished, each with a specific fix. Do not praise anything.

## 6. Finish
> Fix the review items I paste below, smallest change first. Then write README.md: the problem in three lines, screenshot, live link, one-command local setup, the diagram from SPEC.md, a real versus simulated table, and test results. Do not claim anything the tests do not prove.

**Done.** The README exists. Do not rewrite it.

## 7. Design polish, last (one agent, branch `polish`)
> Read AGENTS.md, STATE.md and the Design section of SPEC.md. Features are finished. Change how things look, never what they do.
>
> You may edit only: `src/app/globals.css`, `src/components/**`, and the markup in `src/app/**/page.tsx`. Do not touch `src/server`, `src/app/api`, `contracts`, `scripts`, `docs` or `package.json`. Keep every aria-label, button name and heading text, because tests and the demo script use them. No new packages, no gradients, no emoji, no invented numbers.
>
> Fix in this order, and commit after each:
> 1. **`/try` and `/chat` on a phone (390px).** Judges see this first. Labels sit too close to their boxes. The message box should grow to three lines so a long message can be read before sending. Show a clear "Sent" state.
> 2. **`/desk` at 1440px with 125% zoom**, which is how it looks on a Teams call. The sealed contact must be the clearest thing on the screen. When a new message arrives, its row should appear with one short, calm movement. Respect reduced motion.
> 3. **`/control`.** The page is long. Give it a sticky row of links to its sections. Alerts mix two typefaces; use one. A new blocked attempt should be impossible to miss.
> 4. **The Staff report.** "Sealed contacts revealed: None" is the line that matters. Make it lead.
> 5. **The front page `/`.** Check it at 390px and 1440px.
> 6. **Every page:** loading, empty and error states, keyboard focus, contrast of 4.5 to 1 for text. The watermark must stay readable in a photo without making tables hard to read.
>
> Then run `npm test` and `npm run build && npm run test:gate`. Everything must pass. Report before and after screenshots of each page, and anything you chose not to change. Do not merge to `main`; Claude checks first.
