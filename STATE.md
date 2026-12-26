# State
**Works:** Phase 0, Part B (the full `/desk`: queue, timeline, composer, calls, after-call panel, undo, phone layout) and Part A: signed webhooks, matching, sealing, simulator, routes and prices, dispatch, inquiry form, walk-in, two-way web chat, browser call and video, off-platform block. `npm run test:gate` runs 29 checks, on PGlite and Postgres 16.
**Broken:** nothing known.
**Not yet tested:** Supabase itself, a live URL, a call across two different networks, the Cloudflare relay, real WhatsApp or email.
**Next:** Part C (control). See PROMPTS.md section 3. Then Phase 2.
**Live URL:** none.
**After pulling:** run `npm install` and `npm run seed` (the schema changed), then enrol the browser again.
**Known gap:** a student whose age is unknown can't be answered until they fill a form. Phase 2.2 adds an age and consent request.
**Decisions:** no lead scoring; no Supabase client library; no demo toggles; replies go where the student last wrote; fonts are bundled.
