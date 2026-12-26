# State
**Works:** Phase 0 (0.1–0.4) complete locally. Next.js 16.5.3, `IBM_Plex_Sans_Devanagari` fallback, random per-install seed passwords in `.env.local`, `guarded()` gate, audit chain (fixed `ORDER BY audit_log.seq`), `/enrol`, `/login`, `/desk` empty-shell UI, `/api/app/leads` + `/api/app/leads/[id]`, `npm run test:gate` passing (tests 2–6 HTTP + audit chain integrity verified).
**Broken:** nothing.
**Not yet tested:** deployed live URL, hosted Postgres, Phase 1 modules.
**Next:** deploy Phase 0 and run `test:gate` against live URL, then start Phase 1 (A/B/C).
**Live URL:** none.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; cheapest route first; push to `origin` after every commit, never force push.
