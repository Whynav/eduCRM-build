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
Folders: `src/app/team/`, `src/app/control/`, `src/components/control/`, `src/app/api/app/team/`, `src/app/api/app/control/`, `src/server/allocation/`

The manager sees a blocked attempt within 3 seconds by polling (use `quiet: true`), with the `hits` count. Add: approve and revoke devices, create one-time enrolment codes, office networks (warn before removing the one you are using), audit list with a chain check that names the first broken row, funnel and counsellor reports, reassign, and the cost meter from cost_inr plus contracts/rates.json. Export `assignLead(tx, leadId)` from src/server/allocation/ for the gateway. It replaces the simple owner choice in `createLead()` in src/server/gateway/inbound.ts; Claude will connect it at merge. Prove test 14, and that a counsellor gets `role_denied` on every control path.

## 4. Join up, AI, consent (one agent)
> Read AGENTS.md, SPEC.md and STATE.md. The three branches are already merged. Connect the gateway to allocation, then do 2.1 and 2.2. AI receives safe_text only. Prove acceptance tests 8, 10, 11 and 12.

## 5. Harsh review (new conversation)
> Do not edit code. Act as a CRM developer judging this. Use the live app as each role with DevTools open. Try to find one full phone number, open another counsellor's student, and export a list. Then, as a counsellor on their first day, reply to a new student, call them and set a follow-up, counting every click and every moment you were unsure. Then score the app out of 100 using the table in SPEC.md, and list the ten things that look most generic or unfinished, each with a specific fix. Do not praise anything.

## 6. Finish
> Fix the review items I paste below, smallest change first. Then write README.md: the problem in three lines, screenshot, live link, one-command local setup, the diagram from SPEC.md, a real versus simulated table, and test results. Do not claim anything the tests do not prove.
