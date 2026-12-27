# State
**Works:** everything in SPEC.md, plus: spreadsheet import, adding a counsellor, late timers that start at opening time (9 am to 9 pm), pipeline on Team, seven channels on one student from the simulator, nightly backup with a tested restore, judges' page `/try`, staff leaving, "What did they see?", STOP on any channel, an alert for opening many students and working with few, sealing across languages and across messages.
**Tested live by hand:** WhatsApp both ways, email in and permission link out, web chat, browser call through the relay, outsider refused, AI summaries.
**Not tested live:** email reply, video call, SMS out. SMS from India to the US number does not arrive.
**Lead capture:** a link and QR code per ad or fair (`lead_sources`, `leads.came_from`), counted through to enrolled on Control. Visitors switch role with “See it as”; the gate applies that person's limits (`devices.view_as`).
**Next:** build is frozen apart from fixes. Video, slides, submit.
**Live URL:** https://educrm-build.vercel.app. Outsider refused, enrolment and manager sign-in work.
**Known gaps:** phone calls are simulated. A child can still name a friend as the parent; needs DigiLocker. Staff screens are English only. `docker-compose.yml` has not been run.
**Hosting:** the demo database is Supabase in Ireland (eu-west-1), so Vercel runs in Dublin (dub1) beside it. Test data only. Do not claim the demo keeps data in India; Mumbai is the production plan.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; plain words in src/components/words.ts, never code names on screen.

## Phase 2: merged
- AI summary, consent links, erasure and the judge's visitor code are in. `npm run test:gate` now runs all four test sets.
- Consent links never go back to staff. They sit in `meta.joinUrl` and reach only the student or parent. With test data, a manager can open them on `/simulator` as the simulated phone.
- The rules, not the AI, decide the next step when a student can't be contacted.
