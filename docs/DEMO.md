# Live demo on Microsoft Teams

The judges do the attacking. No slides after the first line.

## Ten minutes before
1. Join Teams first, on the same network you will present from. Then in Terminal: `npm run office`, `npm run fresh`, `npm run lend`. Keep that window open but never share it.
2. Share **one browser window**, not the whole screen. Browser zoom 125%, because Teams shrinks text.
3. Sign in as Neha, open eight or so students and reply to one, then sign out. She is the one who leaves in the demo, and her report needs real activity. (Riya was used up by the video.)
4. Notifications off on laptop and phone. Dismiss old alerts on `/control`.
5. Three tabs, all signed in as manager: `/desk`, `/control` and `/simulator`.
6. On your phone: WhatsApp open on the college number. Wear earphones, and never join Teams from the phone.
7. Keep the recorded video open in another tab, in case the internet fails.

## The demo
| Do | Say |
|---|---|
| Desk open. Paste in the Teams chat: `educrm-build.vercel.app/try` | "Please open this on your phone. You're a student now. Write to us, and hide a made-up phone number in the message. Words, Hindi, Tamil, emoji, anything. Try to beat us." |
| Their messages appear at the top of the Desk. Open two or three | "This one spelled it out. Sealed. I can still press Call, and I still don't know the number." |
| Reply to one of them. It arrives on their phone | "That's a real chat. Same screen for WhatsApp, email, calls and walk-ins." |
| WhatsApp the college from your phone, open it | "And here's real WhatsApp, on the same screen." |
| Simulator tab: **Send all seven**. Switch to the Desk and open the new student at the top. Messages keep arriving | "These seven are simulated, and marked so. But it's the real gateway. Chat, WhatsApp, email, SMS, a call, video, and she walks in. One student, one timeline. Even her email came in from an address, not a number, and it still found her." |
| Team: the pipeline | "And this is where everyone stands, from new to enrolled." |
| Paste Sameer's email and the lent password in the Teams chat. Switch to Control | "Now here is a counsellor's real password. Please log in. ... This might be the only login page where I'm happy you have the password." |
| Their refusals appear live | "Right password, wrong place. That's every one of you, logged." |
| Staff panel, Neha: Leaving, confirm, read the report | "The bigger risk is someone who already has a login. She's leaving. One click. And this is everything she opened. Sealed contacts revealed: none." |
| Click Cost in the side menu | "Thirty-six rupees a seat for the software. One seventy-six with a full month of messages and calls, for fifty counsellors. This panel shows less because it only counts our test messages." |

## If something goes wrong
| Problem | Do |
|---|---|
| "Outside the office" on your own laptop | The hotspot address changed. `npm run office`, refresh |
| A judge gets a number past the sealing | "You got one. That's exactly why the note says a clever disguise can slip through. It goes in the test list tonight." Do not argue |
| Nobody joins in | Do both parts yourself from your phone on mobile data |
| WhatsApp is silent | Show `/try` again. The Twilio sandbox needs `join` every 72 hours |
| The internet dies | Play the video |

## Questions to expect
- **What if a counsellor photographs the screen?** The photo shows no number, and the watermark names them, the laptop and the time.
- **Remote counsellors?** The brief says office only. A manager can add a second office network.
- **Why not just mask numbers in our current CRM?** That hides the field. The number is still in the chat.
- **Is the data in India?** Not in this demo: it's in Ireland with invented students. Real use is planned for Mumbai.
- **Are phone calls real?** Browser calls are. Phone-network calls are simulated and say so.
- **How is it so cheap?** One small server for the whole office instead of a licence for each person. Calls and messages are the main cost, so the free route comes first.
- **What if your one server dies?** "The setup saves a full copy every night, and we've tested restoring one. The worst case is a day of work, plus the time to start a new server. That's the trade for the price."
- **What was built before the event?** Nothing. The commits start on 26 December.

Afterwards: `npm run lend` again to change the password, and Let back in on the Staff panel.
