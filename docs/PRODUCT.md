# EduCRM: the full product, in plain words

## The problem
Colleges in India run admissions through counsellors who call, message and email thousands of students. Two things go wrong.

**Student data walks out.** Counsellors save numbers on their own phones, download the lead list, or log in from home. From 13 May 2027 the DPDP Act applies, with penalties up to ₹250 crore.

**The conversation is scattered.** Calls are in one tool, WhatsApp in another, email in a third. Nobody sees the whole student.

Most CRMs answer the first problem by hiding the phone field. That fails the moment a student types "Papa ka number hai nau aath saat che…" into the chat.

## Our answer
A counsellor can do the whole admissions job without ever seeing a phone number. The number is sealed as it arrives, wherever it was typed. The counsellor presses Call or Send, and our server makes the connection.

## Everything it does, and where to show it

### Keeping data in the office
- [x] **Five checks on every staff request:** office network, sign-in, registered device, fresh signature, role and limit. *Show: /outsider*
- [x] **Sealed contacts:** phones and emails encrypted, one key per student. *Show: Desk*
- [x] **Numbers caught inside messages:** digits, words, eight Indian languages, split across two messages. *Show: /try*
- [x] **No export:** asking for one is refused and logged. *Show: Control*
- [x] **30 students an hour:** the 31st is refused and the manager is told.
- [x] **Staff can't share a private contact** or move a student to a private chat. *Show: type a number in a reply on Desk*
- [x] **Alerts for the manager** as attempts happen. *Show: Control, Blocked attempts*
- [x] **A log that names an edited entry.** *Show: Control, Check the log*
- [x] **"What did they see?"** for any staff member. *Show: Control, People*
- [x] **Leaving staff:** one button signs them out, blocks them and hands over their students.
- [x] **Name, device and time across each screen,** so a photo can be traced.

### One conversation for every channel
- [x] **Seven channels, one gateway, one timeline.** *Show: Simulator, Send all seven*
- [x] **Same person matched** by number or email. A shared number with a different name is flagged, not merged.
- [x] **Cheapest way to reply first,** with its price.
- [x] **The student taps a link to talk or do video,** with no app and no number shown.
- [x] **AI summary and draft reply on request.** Known names and contacts are removed first. A person sends every message.

### Running admissions
- [x] **A link and QR code for each ad, fair or poster,** counted through to enrolled. *Show: Control, Sources*
- [x] **Old spreadsheets go in,** sealed on arrival.
- [x] **Each student given to someone** by course, language, then fewest open. The reason is shown.
- [x] **First reply due in 15 minutes** of office hours. Late ones rise to the top.
- [x] **Pipeline from new to enrolled.** *Show: Team*
- [x] **Three roles:** counsellor, team lead, manager. *Show: See it as*

### Permission and children
- [x] **Under 18:** nobody can message or call until a parent agrees, on a link staff never see.
- [x] **STOP ends all contact.**
- [x] **Erasure:** the student is hidden at once, and their key is destroyed after the one-year period the rules require.

### For people trying it
- [x] **Guided tour** of about four minutes, no login.
- [x] **Works on a phone.** Checked in Chrome at phone, tablet and laptop sizes, not yet on an iPhone.

## Real today, and simulated today
| | |
|---|---|
| **Real** | Web chat, form, walk-in, browser calls, video |
| **Real, with a limit** | WhatsApp, on a test number that needs a join message. Email: anyone can write in, but replies reach only our own address until a mailbox is connected |
| **Simulated, and marked** | SMS, phone-network calls, WhatsApp calls, the parent's identity check |

While the demo is open for judging, visitors skip the office network check. "Lock now" on Control closes it.

## What we used
| For | Used |
|---|---|
| The app | Next.js, TypeScript, React, Tailwind, Postgres |
| Hosting | Vercel and Supabase |
| AI | Gemini |
| Messages and calls | Twilio, Resend, Cloudflare's call relay |
| Building it | Claude, Gemini, Google Antigravity |

## What it costs
**₹0** for what runs today, on free plans, for about 4 counsellors and invented students. **₹117 per counsellor a month** for a college of 50, with calls, messages and GST. If students tap our link less than we assume, it could reach ₹157 or more. [Every line](../cost/COST.md).

## What it can't stop
A photo of the screen, a good memory, or a number said aloud on a call. [The full list](SECURITY.md).

## What comes next
1. **Before a real college:** a server in Mumbai, a WhatsApp Business number, a registered SMS sender, a phone provider, and a paid AI plan.
2. **For children:** a real identity check for parents, such as DigiLocker.
3. **First trial:** one college, one admission season. Measure how often students tap the link, because that decides the cost.
