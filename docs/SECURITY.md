# Security note

**The promise:** student data opens only on a registered device, on the office network, for the person whose job needs it. Every view is recorded.

## Five checks on every request
| Check | What it stops |
|---|---|
| **Office network.** The address must be on the manager's list | Logging in from home |
| **Sign-in.** Role is read from the database each time | Someone claiming to be a manager |
| **Registered device.** Each browser holds a key that the browser won't export | A stolen password or copied cookies |
| **Fresh signature.** Each request is signed, works once and expires in 60 seconds | Copied or altered requests |
| **Role and limit.** The database itself returns only your students, 30 different ones an hour | Snooping and slow copying |

If any check fails, nothing is returned, the attempt is logged and the manager gets an alert.

## Numbers stay sealed
- Phones and emails are encrypted (AES-256-GCM) with a separate key for each student.
- Numbers typed inside messages are found and sealed as well, including ones spelled out in English or Hindi words.
- To call or write, the browser sends a contact id. The server looks up the real number. Staff screens never receive it.
- There is no export. Asking for one is refused and logged.
- Messages that contain a personal number, or ask a student to move to a private chat, are blocked before sending.

## The log
The log entry is saved together with the data request: if it can't be written, no data is returned. Each entry is locked to the one before it, so an edited entry is named by the manager's check. It is tamper-evident, not tamper-proof: deleting the newest entries is only visible if the manager keeps a copy of the latest seal.

## Children and consent
Many applicants are 17. No one under 18 can be contacted until a parent agrees. The permission link goes to the parent only, never to staff or the child. We do not score or rank students by behaviour. We store the age band, not the date of birth.

## The law (DPDP Act 2023, Rules 2025)
Main duties start on 13 May 2027, with penalties up to ₹250 crore for weak safeguards. We are built for them: safeguards and logs (Rule 6), parental consent (s.9, Rule 10), erasure (s.12) with the one-year minimum retention (Rule 8(3)). On an erasure request the student is hidden from staff at once, and the key is destroyed after the retention date. The college decides how data is used; we process it on its behalf.

## AI
The AI gets the conversation with known student and staff names, numbers and emails removed. It has no tools and can't send, change or approve anything. The demo uses Google's free plan with invented data only; a real college must use the paid plan, where content is not used for training.

## What we can't stop
- A photo of the screen, or memory. Each screen carries the user's name, device and time, so a photo can be traced.
- Unusual spellings of a number, or a name we don't know, can slip through.
- Whoever runs the server and database must be trusted. Messages also pass through phone and WhatsApp companies.
- This demo runs in Ireland with invented students, and does not yet pin the database's certificate. We plan to host real use in Mumbai with the certificate pinned.
