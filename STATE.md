# State
**Works:** Phase 0 and all of Phase 1: gate, gateway, two-way chat, calls and video, simulator, desk, control page, team page, allocation by course and language, cost meter. `npm run test:gate` covers the gate, Part A and Part C.
**Broken:** nothing known.
**Not yet tested:** a call across two networks, the Cloudflare relay, real WhatsApp or email.
**Next:** record the video from docs/VIDEO.md.
**Live URL:** https://educrm-build.vercel.app. Outsider refused, enrolment and manager sign-in work.
**Known gaps:** WhatsApp needs Meta keys. Calls need Cloudflare relay keys on many mobile networks. Email, SMS and phone are simulated. Hindi labels on the staff screens. `docker-compose.yml` has not been run.
**Hosting:** the demo database is Supabase in Ireland (eu-west-1), so Vercel runs in Dublin (dub1) beside it. Test data only. Do not claim the demo keeps data in India; Mumbai is the production plan.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; plain words in src/components/words.ts, never code names on screen.

## Phase 2: merged
- AI summary, consent links, erasure and the judge's visitor code are in. `npm run test:gate` now runs all four test sets.
- Consent links never go back to staff. They sit in `meta.joinUrl` and reach only the student or parent. With test data, a manager can open them on `/simulator` as the simulated phone.
- The rules, not the AI, decide the next step when a student can't be contacted.
