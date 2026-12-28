# EduCRM design

Read this and `tokens.css` before any UI work. The pictures in `docs/design/` are the target: `desk.png`, `control.png` (1440 wide) and `try.png` (390 wide). Where a picture and this file disagree, this file wins. Names, numbers and button sets in the pictures are examples; keep the app's real data, controls and wording.

## The idea
Everything is black, white and grey. **Yellow means sealed, and nothing else.** On a shared screen, eyes go to the sealed number, which is the thing we are proud of. Red means blocked or can't be undone, and nothing else.

People use this all day, so it must feel familiar: list on the left, conversation in the middle, details on the right. We are bold in one place only.

## Rules
- Colours, radii and shadows come from `tokens.css`. No hex values in components.
- No Inter. No gradients, no purple, no coloured shadows, no emoji, no dark theme.
- No page built as a centred headline over three equal cards.
- No capital-letter labels, no small label above a heading, no arrows on buttons, no serif, no single coloured or italic word in a heading.
- No middle dots between facts. Use a comma or a new line.
- Bold means a name, a heading or something late. Nothing else.
- White rounded panels are the main areas of a page only. Never a card inside a card. Group inside a panel with space and one thin line.
- One black button per area. Others are grey. Delete-type buttons are white with red text.
- Spacing is 4, 8, 12, 16, 20, 24, 32 or 48.
- No new packages.

## Type
Geist, with IBM Plex Sans Devanagari for Hindi and Marathi, because Geist has no Indian letters. No monospace: use tabular numbers for times, counts and masked numbers.

| Use | Size / line | Weight |
|---|---|---|
| Small facts: time, channel, table heads | 13 / 20 | 400 |
| Interface text, buttons | 14 / 20 | 400, buttons 500 |
| Messages and the message box | 16 / 24 (taller when a seal is inside) | 400 |
| Panel headings | 14 on Desk's side panel, 18 / 28 elsewhere | 600 |
| Student name, page heading | 24 / 30, letter-spacing -0.6px | 600 |
| Big number | 30 / 38, letter-spacing -0.75px | 600 |

## The sealed contact
A yellow pill: lock icon, who it is, masked value, and for phones a black round call button with a yellow handset. The same everywhere: 30px high inside a message (the call button's clickable area still reaches 40px), 44px high and full width in the side panel. The selected one has a 2px black ring. When disabled, it keeps its yellow and only the call button fades. Hidden usernames use the same yellow without a button.

## Screens
**Desk.** 304px list, conversation, 296px details, 12px gaps on the grey page.
- List row: name and waiting time on one line, channel icon and course below. Late rows say "Late 18 min" in bold black. The selected row is grey.
- Incoming messages are grey blocks on the left, ours are black on the right. Channel and time sit above, in small grey text. System lines are centred small grey text.
- The message box is one grey block with everything for sending inside it. Send is the only black button.
- Must work at **1152 x 720**, which is a laptop at 125% zoom on a Teams call: list 264, details 256, and message, Send and sealed contacts all visible without scrolling the page.

**Top bar, all staff pages.** One row on the grey page, no dark strip. Left: EduCRM and the page tabs. Right: for staff, the real office network, device and name, which must come from the server. For a visitor, the demo controls: the role switch, Try channels, Tour. The role switch is one joined track with a black choice, so it reads as a setting and not as more pages. Under 1024px it is a menu.

**Control.** Section links stay on the left while the page scrolls. A new blocked attempt is a pale red block with a red lock; once a minute old it turns plain. "Sealed contacts revealed" leads the staff report, in yellow.

**Team.** Late students first, then load per counsellor as a plain table. No charts.

**Judges' and student pages** (`/try`, `/chat`, `/apply`, `/walkin`, consent). Built for a phone first. One column, 16px text, buttons 44px or taller, the message box three lines high and always above the keyboard. After sending, the message shows "Sent". Form fields have a visible edge (`--field`) and a label above, 8px apart.

**Refused.** Full page, red word "Blocked", what happened, how to fix it, and the log entry number.

**Watermark.** Stays on every student view. Faint, but readable in a photo.

## Phone is its own layout
Under 900px, staff pages show one thing at a time: the list, then the conversation with a Back button, with contacts and details behind a "Details" button. Tables become rows with a label beside each value. Nothing scrolls sideways.

## States
Every control has hover, pressed, focus, disabled and busy states. Focus is a 2px black ring with a 2px gap, yellow on black. Loading shows grey shapes the size of the real content, not a spinner. Empty screens say what to do next. Errors sit beside the thing that failed and say how to fix it.

## Movement
150 to 200ms, only when something changes: a new message or alert fades in over a short 4px rise. Nothing moves on page load. Off when the person prefers reduced motion.

## Must pass
Text contrast 4.5 to 1, field edges and icons 3 to 1, never colour alone, everything usable by keyboard, click targets 40px (44px on phones).
