# State
**Works:** Phase 0. Enrol, login, gate, audit chain, view quota, account lockout, export refusal, plain `/desk`. `npm run test:gate` passes on PGlite and on Postgres 16.
**Broken:** nothing known.
**Not yet tested:** Supabase itself, a live URL, a real change of network.
**Next:** Phase 1, parts A, B and C in separate worktrees. See PROMPTS.md section 3.
**Live URL:** none.
**After pulling:** run `npm install` and `npm run seed` (the schema changed), then enrol the browser again.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; cheapest route first; fonts are bundled, not fetched.
