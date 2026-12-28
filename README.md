# EduCRM

**Counsellors do the whole admissions job without ever seeing a phone number.**

**[Watch the 3-minute video](https://youtu.be/yfXpN97BhAA)**, or **[open the live demo](https://educrm-build.vercel.app)** and press **Take the tour**. Four minutes, no login.

- **Numbers are sealed even inside a chat message,** in digits, in words, in eight Indian languages.
- **A stolen password opens nothing.** Every request passes five checks, and every view is logged.
- **₹0 to run today. ₹24 a seat** for a college of 50. Calls and messages are pay-as-you-use, about ₹93.

![A counsellor's desk. The student typed a number in Hindi words, and it shows as a sealed yellow contact with a call button](docs/pictures/desk.png)

*The student typed "Papa ka number hai nau aath saat che paanch…". The counsellor gets a sealed contact they can call, never the number.*

| | |
|---|---|
| **Security note** | [One page, PDF](docs/SECURITY.pdf) |
| **Cost per counsellor a month** | [Cost sheet](cost/COST.md): **₹0** today, on free plans, for about 4 counsellors. **₹24** for the software in a college of 50, plus about ₹93 for calls and messages. ₹117 in all, with GST |
| **Everything it does** | [Full feature list](docs/PRODUCT.md) |
| **Slides** | [10 slides, PDF](https://drive.google.com/file/d/1aQJV0gifUh7aGN2f8Y3RIyKIh93zijAR/view?usp=sharing) |

Built for TAWG Creatology's problem statement, NOVA '26 AI Hackathon, IIM Bangalore.

## What the brief asks, and where to see it
| The brief | What we built | See it |
|---|---|---|
| Only registered office devices, on the office network | Each request must come from the office network, a signed-in person and a registered browser, with a fresh signature | [Try to get in from outside](https://educrm-build.vercel.app/outsider) |
| Contacts masked | Numbers and emails are sealed, in their field and **inside messages** too | [Write as a student](https://educrm-build.vercel.app/try) |
| Bulk export blocked | There is no export. Asking for one is refused and logged. A counsellor can open 30 students an hour | Control, Log |
| Every view logged | Each entry is locked to the one before, so an edited entry is named | Control, "Check the log" |
| Every channel on one timeline, through one gateway | Calls, WhatsApp, SMS, email, web chat, video and walk-ins | Try channels, "Send all seven" |
| Lead capture and allocation | A link and QR code for each ad or fair, duplicates matched, each student given to a counsellor | Control, Sources |
| Counselling pipeline | New to enrolled, with late replies on top | Team |
| Views for counsellors, team leads and managers | Three roles, enforced by the server. Visitors can switch between them | **See it as**, at the top |

The demo is open for judging, so anyone can look around as a visitor. One switch closes it, and then only the office computers get in.

## Three things other CRMs miss
**1. Numbers hide inside messages.** Masking a phone field does nothing when a student types the number into the chat. We catch it in digits, in words, in eight Indian languages, and split across two messages.

**2. The leak is often someone who works there.** A counsellor who sends their own number to a student is stopped, and the manager is told. When someone leaves, one button locks them out and hands over their students, and "What did they see?" lists everyone they opened.

![The counsellor tried to send a personal number. A red message says it was blocked and logged](docs/pictures/blocked.png)

**3. Many applicants are under 18.** Nobody can message or call them until a parent agrees, on a link the staff never see.

## How a lead gets in
![A table of ads and school fairs, with inquiries, counselled and enrolled for each](docs/pictures/sources.png)

- **Many ways in:** web chat, form, WhatsApp, email, SMS, phone, video, walk-in desk, or an old spreadsheet ([try this one](samples/students.csv)).
- **No duplicates:** the same number or email joins the student already there. The same number with a different name is flagged, since brothers and sisters share phones.
- **Someone owns it at once:** by course, then language, then who has the fewest open.
- **Nobody is forgotten:** a first reply is due in 15 minutes of office hours.

## Channels
| Channel | Status |
|---|---|
| Web chat, form, walk-in | **Working** |
| Calls and video | **Working,** in the browser. The student taps a link, with no app and no number shown |
| WhatsApp | **Working, both ways** |
| Email | **Working.** Mail lands on the desk. Connect the college's mailbox to reply to anyone |
| SMS | **Built.** Goes live with a registered sender, which India requires |

Every channel uses the same gateway, so an ordinary phone line plugs in the same way. In the demo, anything that isn't really sent is marked "demo". [How to connect each channel](docs/CHANNELS.md).

**Try the email:** write to `admissions@esteixso.resend.app` and it lands on the desk. Any visitor can read it, so make up a story.

## Works on a phone too
![The student list, a conversation, and the refusal an unregistered phone gets](docs/pictures/phone.png)

## How it works
```mermaid
flowchart LR
  S["Student: call, WhatsApp, SMS, email,<br/>web chat, video, walk-in"] --> W["One gateway"]
  W --> R["Find and seal every<br/>number and email"]
  R --> V[("Vault<br/>encrypted, one key per student")]
  R --> T[("One timeline<br/>safe text only")]
  C["Office browser<br/>holds a key that can't be exported"] -->|"every request signed"| G{"The gate"}
  G -->|"1 office network, 2 sign-in, 3 registered device,<br/>4 fresh signature, 5 role and view limit"| T
  G --> A[("Log<br/>each entry locked to the last")]
  C -->|"contact id, never the number"| D["Send or call"]
  D --> V
  D --> P["Phone, WhatsApp or mail provider"] --> S
  T -->|"no names, no numbers"| AI["AI summary and draft"]
```

All staff requests for data pass the same checks on the server. The screens only show the result.

**Built with** Next.js, TypeScript, React, Tailwind and Postgres. **Outside services** only deliver things: Vercel and Supabase (hosting), Gemini (AI), Twilio, Resend and Cloudflare's call relay. Made during the event with Claude, Gemini and Google Antigravity.

## Run it
You need Node 22 or newer. No database, account or key to set up.
```bash
npm install
npm run seed     # makes 60 sample students, prints logins and a one-time code
npm run dev      # http://localhost:3000
```
1. Open `/enrol` and enter the one-time code. This registers your browser.
2. Sign in as `manager@educrm.local` with the password that was printed.
3. Counsellors sign in as `riya@educrm.local` and others, with the staff password.

To put it on a server, with backups: [docs/HOSTING.md](docs/HOSTING.md).

## Tests
```bash
npm test                               # sealing, signatures, network rules
npm run build && npm run test:gate     # the full app, attacked from outside and inside
```
They try a stolen login, a copied request, another counsellor's student, the 31st student in an hour, an edited log entry, a child posing as their own parent, and a counsellor who has left. Each must fail.

We also filled a database with 20,000 students and 400,000 messages. A counsellor's screens answered in under 0.2 seconds on one small machine.

## Where things are
| Folder | Holds |
|---|---|
| `src/server/guard` | The checks and the log |
| `src/server/vault` | Encrypted contacts |
| `src/server/gateway` | Every channel, in and out |
| `src/server/consent`, `ai`, `allocation` | Permission, summaries, who gets which student |
| `contracts` | Database schema, sealing rules, price list |
| `docs` | Security, features, hosting, channels and [design](docs/DESIGN.md) |
| `scripts/seed.ts` | Makes the sample students |
