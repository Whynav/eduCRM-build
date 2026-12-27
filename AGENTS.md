# EduCRM: rules for every agent

Read `docs/notes/SPEC.md` for what to build and `docs/notes/STATE.md` for where we are. Do only the tasks you were given.

## Stack
Next.js 16.5.3 or later (App Router), TypeScript strict, Tailwind, Postgres. Local database is PGlite in `.data/pg`, no keys needed.
Hosted database is Postgres through `DATABASE_URL`. Plain SQL with parameters, no ORM, no Supabase client library.
Ask before adding any other dependency.

## Commands
- `npm run seed` wipes and refills synthetic data (stop the dev server first: PGlite allows one process)
- `npm run dev`, `npm run build`, `npx tsc --noEmit`
- `node cost/model.mjs` rebuilds the cost sheet
- `npm test` unit tests; `npm run build && npm run test:gate` security tests. They start their own server and throwaway database. A new security rule needs a test that fails without it

## Folders
- `contracts/` schema, shared types, redactor. **Read-only.** Need a change? Stop and say so.
- `src/server/guard/` the gate. `src/server/vault/` the only code that decrypts contacts. `src/server/db.ts` database.
- `src/server/gateway/` all channels. `src/client/api.ts` the only place the browser calls the API.
- `src/app/api/app/*` staff API. `src/app/api/webhooks/*` and `src/app/api/public/*` write-only, no student data out.

## Security rules, never broken
1. Every `/api/app/*` handler is wrapped in `guarded()`. To refuse, `throw new DenyError(reason, [leadId])`; a returned error would be logged as allowed. Put every student in the response into `ctx.leadIds`. Routes that open one student use `view: true` and `ctx.countView(id)`. Screens that poll use `quiet: true`, which skips the audit row and is refused if the response names a student. Never open a second transaction inside a handler: the local database would freeze. Writes app_user can't make go through `ctx.asOwner()`, after a scope check through `ctx.tx`. `proxy.ts` is never a security boundary.
2. Pages render an empty shell. Student data arrives only through the signed `src/client/api.ts`. Never load it in a Server Component.
3. Contacts are sealed, indexed and opened only by `src/server/vault/`. No phone, email, ciphertext or blind index in any response, log, error, URL, `tel:` or `wa.me` link.
4. All inbound and typed text passes through `redact()` before it is stored as `safe_text`, shown or sent to AI.
5. The audit row commits in the same transaction as the read. No audit row, no data.
6. Role comes from the database on every request. Never trust a role, user id or IP sent by the client.
7. No bypass flags, no fake 403s, no "demo mode" that skips a check.
8. Search never matches part of a phone or email. Lists never return a total count.
9. Synthetic data only. Mark simulated channels as simulated in the UI.

## Cost rules
- Prices come only from `contracts/rates.json`. Never hard-code a rate or a cost claim.
- Every sent message and finished call stores `route` and `cost_inr`.
- No service that charges per user. Missing provider keys fall back to the simulator, labelled.

## UI rules
Ease of use is scored. If a common job takes more than 3 clicks, redesign it.
Read `DESIGN.md` and `tokens.css` first and build only against them. No `transition: all`, no filler copy. Record every design choice you make that nobody asked for in `docs/DESIGN_DECISIONS.md`, with what you rejected.
Use tabular numbers for times and counts. Click targets at least 40px. Every screen has loading, empty and error states.

## Finishing a task
Run `npx tsc --noEmit`, `npm run build` and the tests that cover your change. Fix build errors with the smallest change; no refactoring.
Tick the task in `docs/notes/SPEC.md`, update `docs/notes/STATE.md` (12 lines at most), then commit and push to `origin` after every commit (never force push). If two fixes fail, stop, commit to a `stuck/<name>` branch and report the exact error.
