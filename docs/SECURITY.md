# Security note

**The promise:** student data opens only on a registered device, on the office network, for the person whose job needs it. Every view is recorded.

## Five checks on every request
| Check | What it stops |
|---|---|
| **Office network.** The address must be on the manager's list | Logging in from home |
| **Sign-in.** Role is read from the database each time | A fake manager |
| **Registered device.** Each browser holds a key that the browser won't export | Stolen passwords and cookies |
| **Fresh signature.** Each request is signed, works once and expires in 60 seconds | Copied or altered requests |
| **Role and limit.** The database itself returns only your students, 30 different ones an hour | Snooping and slow copying |

If any check fails, nothing is returned and the attempt is logged. The manager is alerted, except for a single wrong password, which alerts after five.

## Numbers stay sealed
- Phones and emails are encrypted (AES-256-GCM), with one key per student.
- Numbers, emails and usernames typed inside messages are sealed too: in words, in eight Indian languages, disguised, or split across two messages.
- To call or write, the browser sends a contact id and the server looks up the number.
- There is no export. Asking for one is refused and logged. Old spreadsheets go in, sealed on arrival, and never come out.
- Staff messages that share a contact or move a student to a private chat are blocked.

## While the demo is open for judging
A manager can open the demo so judges can look around without a password. It works only with made-up data. Each visitor's browser gets its own key on the spot and every request must be signed with it. Visitors may use any network while the demo is open; office computers still need the office network. Visitors can switch between counsellor, team lead and manager, and the server applies that role's real limits. They can read and try things, but their messages never leave the system and every other change is refused. "Lock now" on Control puts every visitor out at once and leaves only the office computers.

## The log
If the log entry can't be written, no data is returned. Each entry is locked to the one before it, so the manager's check names any edited entry. Deleting the newest entries is only visible if the manager keeps a copy of the latest seal.

## When someone leaves
One button signs them out everywhere, blocks their login and hands over their students. "What did they see?" lists every student they opened, from the log. DPDP Rule 7 wants a detailed breach report in 72 hours. Opening many students but working with few raises an alert.

## Children and consent
Many applicants are 17. No one under 18 can be contacted until a parent agrees. The permission link goes to the parent only, never to staff or the child, and a child's own number is refused as the parent's. Replying STOP ends all contact. We don't score students, and we store the age band, not the date of birth.

## The law (DPDP Act 2023, Rules 2025)
Main duties start on 13 May 2027, with penalties up to ₹250 crore for weak safeguards. We are built for them: safeguards and logs (Rule 6), parental consent (s.9, Rule 10), erasure (s.12) with the one-year minimum retention (Rule 8(3)). An erased student is hidden at once, and their key is destroyed after that date.

## AI
The AI gets the conversation without known names, numbers or emails, and can't send or change anything. The demo uses Google's free plan with invented data; a real college must use the paid plan, where content is not used for training.

## What we can't stop
- A photo of the screen, memory, or a student saying their number aloud on a call. Each screen shows the user's name, device and time, so a photo can be traced.
- Remote-control apps such as AnyDesk on an office laptop, or a copied browser profile used inside the office. The college must block those apps. Numbers stay sealed either way.
- Student names and courses are visible to their own counsellor. Scrolling the list is logged, not limited.
- A clever disguise can slip through. A child could give a friend's number as a parent's; a real launch needs an identity check such as DigiLocker.
- Whoever runs the server must be trusted. Messages also pass through phone and WhatsApp companies.
- This demo runs in Ireland with invented students, and does not yet pin the database's certificate. Real use is planned for Mumbai, with it pinned.
