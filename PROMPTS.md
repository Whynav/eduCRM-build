# Prompts for Antigravity
Start a new conversation for each prompt. Commit before starting the next.

## 1. Skeleton (one agent)
> Read AGENTS.md, SPEC.md and contracts/. Plan first, then do tasks 0.1 and 0.2 only. Use contracts/schema.sql exactly. Seed must work with no environment file: generate local keys into `.env.local` if missing and print the manager login and bootstrap code. Locally the office network is 127.0.0.1/32 through DEV_CLIENT_IP. Mark `@electric-sql/pglite` in `serverExternalPackages` and keep one database instance on `globalThis`. Set `allowImportingTsExtensions` in tsconfig so contracts/redact.test.ts compiles, and run it under `npm test`. Show me the output of the build and tests.

## 2. First working slice (one agent)
> Read AGENTS.md, SPEC.md and STATE.md. Do tasks 0.3 and 0.4. Pages render an empty shell and load data through src/client/api.ts. Write test:gate for acceptance tests 1 to 6 as real HTTP requests, not mocks. In the browser, enrol a device, sign in as a counsellor, open one student, and show me screenshots.

**Stop here.** Deploy, run the tests against the live URL, and have Claude review `src/server/guard/` before going on.

## 3. Three agents at once
Each gets this opening, then its own part:
> Read AGENTS.md, SPEC.md and STATE.md. Work only in the folders listed. Do not edit contracts/, src/server/guard/, src/server/db.ts, package.json, SPEC.md or STATE.md; the other agents share them. Report what you finished instead. Commit only your own files.

**A, Gateway:** `src/server/gateway/`, `src/server/vault/`, `src/app/api/webhooks/`, `src/app/api/public/`, `src/app/api/app/dispatch/`, `src/app/simulator/`, `src/app/apply/`, `src/app/walkin/`, `src/app/chat/`, `src/app/join/`, `src/components/call/`
> Build Phase 1 A. Every inbound event goes: verify signature, drop duplicates, redact and seal contacts, match student, append to timeline. Contacts found inside a message become new sealed contacts on that student. Then build `chooseRoute()` from contracts/rates.json and one WebRTC component used for browser calls (camera off) and video, with polled signalling through call_rooms. Prove acceptance tests 7, 9 and 13.

**B, Desk:** `src/app/desk/`, `src/components/desk/`, `src/components/sealed-contact/`, `src/app/api/app/leads/`
> Build Phase 1 B. Follow Design closely. The sealed contact must look and work the same in the side panel and inside a message. Meet every target under "Ease of use" and count the clicks in your report. Use realistic seeded content and check at 1440px and 1024px wide.

**C, Control:** `src/app/team/`, `src/app/control/`, `src/components/control/`, `src/app/api/app/team/`, `src/app/api/app/control/`, `src/server/allocation/`
> Build Phase 1 C. The manager sees a blocked attempt within 3 seconds by polling. The chain check names the first broken row. The cost meter reads cost_inr and contracts/rates.json; prove test 14. Export `assignLead(tx, leadId)` from src/server/allocation/ for the gateway to call.

## 4. Join up, AI, consent (one agent)
> Read AGENTS.md, SPEC.md and STATE.md. Connect the gateway to allocation, then do 2.1 and 2.2. AI receives safe_text only. Prove acceptance tests 8, 10, 11 and 12.

## 5. Harsh review (new conversation)
> Do not edit code. Act as a CRM developer judging this. Use the live app as each role with DevTools open. Try to find one full phone number, open another counsellor's student, and export a list. Then, as a counsellor on their first day, reply to a new student, call them and set a follow-up, counting every click and every moment you were unsure. Then score the app out of 100 using the table in SPEC.md, and list the ten things that look most generic or unfinished, each with a specific fix. Do not praise anything.

## 6. Finish
> Fix the review items I paste below, smallest change first. Then write README.md: the problem in three lines, screenshot, live link, one-command local setup, the diagram from SPEC.md, a real versus simulated table, and test results. Do not claim anything the tests do not prove.
