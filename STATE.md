# State
**Works:** Phase 0 and all of Phase 1: gate, gateway, two-way chat, calls and video, simulator, desk, control page, team page, allocation by course and language, cost meter. `npm run test:gate` covers the gate, Part A and Part C.
**Broken:** nothing known.
**Not yet tested:** Supabase itself, a live URL, a call across two networks, the Cloudflare relay, real WhatsApp or email.
**Next:** Phase 2, PROMPTS.md section 4, on branch `phase2`. Then deploy.
**Live URL:** none.
**Known gaps:** a student of unknown age can't be answered yet (step 2). Visitor codes can be created but do nothing yet (step 4).
**Hosting:** the demo database is Supabase in Ireland (eu-west-1), so Vercel runs in Dublin (dub1) beside it. Test data only. Do not claim the demo keeps data in India; Mumbai is the production plan.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; plain words in src/components/words.ts, never code names on screen.

## Phase 2: merged
- AI summary, consent links, erasure and the judge's visitor code are in. `npm run test:gate` now runs all four test sets.
- Consent links never go back to staff. They sit in `meta.joinUrl` and reach only the student or parent. With test data, a manager can open them on `/simulator` as the simulated phone.
- The rules, not the AI, decide the next step when a student can't be contacted.
