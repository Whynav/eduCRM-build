# Design decisions

Choices nobody asked for, and what else was considered. Add a row whenever you make one.

| Choice | Why | Also considered |
|---|---|---|
| Yellow only for sealed contacts | Stands out on a shared Teams screen, and looks like tape over a number | Green (reads as "success"), blue (reads as a button) |
| Geist plus Plex Devanagari | Geist is in the reference; it has no Hindi letters | Plex Sans alone, Hanken Grotesk |
| Muted text #666, not the reference's #737373 | #737373 is too faint on the grey page | Making the page white |
| Red #c40009, not #e7000b | Easier to read at small sizes and on pale red | The reference red |
| Late is bold words, not amber | Amber would weaken yellow | Amber text, a grey tag |
| No monospace for masked numbers | Tabular numbers line up already, and monospace labels look templated | Plex Mono |
| Lock icon in place of the stamped seal | Understood at a glance; the stamp looked like a "verified" tick | Keeping the stamp |
| Our messages are black | Clear who said what, with no extra colour | Grey on both sides |
| Light top bar | The dark strip was the strongest thing on the page | Dark bar, side menu |
| Section links on Control | The page is long and gets demoed live | Tabs that hide sections |
| Visible edge on form fields | The reference's borderless fields are hard to find when empty | Grey fill only |
| One shared class module (`src/components/ui.ts`) | Keeps button, tab, field and panel radii/heights consistent across every page | Repeating utility strings per component |
| Full-width 44px yellow pill in side panel, 30px inline with 40px hit area | Matches `DESIGN.md` target while preserving phone-size click targets inside chat bubbles | Identical 36px chips everywhere |
| Filter and call type become icon buttons where space is short | Keeps every control without a second row | Hiding them, wrapping to two rows |
| Masked usernames get a yellow pill too | One rule: sealed is yellow | Plain "[username sealed]" text |
| Guided tour with driver.js, the one added package | Small, MIT, no dependencies of its own. It dims the page and keeps focus and keyboard right, which is easy to get wrong by hand | React Joyride (many dependencies), Shepherd and Intro.js (AGPL licence) |
| The tour is one student's story in six parts | The visitor writes as the student, then sees that message as counsellor, team lead and manager. Each card says why it matters | A separate list of features on each page |
| On the tour, people press things | Sending their own number and being blocked, asking the parent, checking the log: the card presses the page's real button and the next card shows the real result | Cards that only describe |
| The tour never starts by itself | It is offered once in a slim row, then waits behind a Tour button | A pop-up on arrival |
| The public tour uses the real desk components with made-up students | It can't drift from the product, and it calls no server | Screenshots, a video |
| On a phone the role switch is one small menu, and an open conversation hides the menus | The bars took half of a small screen, and `DESIGN.md` wants one thing at a time | A second row of role buttons, or a sideways scroll |
| One header row: pages on the left, roles as one joined switch on the right | Pages and roles were two rows of the same white pills, and read as one menu twice | A dropdown on laptops: a visitor might never open it |
| Messages that are not really sent say "demo", and the test page is "Try channels" | "Simulated" read as fake to someone skimming, while the label must stay | No label, or calling SMS live |
