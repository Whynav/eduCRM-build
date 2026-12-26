# Cost per counsellor seat per month (₹)

**At 50 seats: ₹36 for the software, ₹176 including every call and message. Both with 18% GST.**

| | 10 seats | 50 seats | 200 seats |
|---|---|---|---|
| **SOFTWARE** |  |  |  |
| Server (app + database, Mumbai) | 65.11 | 13.02 | 5.58 |
| Backups and domain | 9.30 | 1.86 | 0.47 |
| AI summaries and drafts | 15.35 | 15.35 | 15.35 |
| Video and browser-call relay | 0.00 | 0.00 | 8.14 |
| **Software per seat, with GST** | 105.91 | 35.67 | 34.85 |
| **CALLS AND MESSAGES** |  |  |  |
| WhatsApp calls we place | 52.45 | 52.45 | 52.45 |
| Phone calls | 48.35 | 32.35 | 29.35 |
| Free calls (student taps, or browser link) | 0.00 | 0.00 | 0.00 |
| WhatsApp replies | 11.50 | 20.70 | 22.43 |
| WhatsApp templates | 6.90 | 6.90 | 6.90 |
| SMS (fallback only) | 2.50 | 2.50 | 2.50 |
| Email | 3.72 | 3.72 | 3.72 |
| **Everything per seat, with GST** | 253.90 | 175.64 | 173.31 |

## Assumptions per seat per month
300 call minutes (40% free, 45% WhatsApp calls we place, 15% phone), 200 WhatsApp replies, 60 templates, 10 SMS, 400 emails, 5 video hours, 300 new AI summaries of about 1,000 tokens in and 200 out. Asking again when nothing has changed is free. The call mix is our estimate, not measured data. The app's cost meter replaces it with real usage.

WhatsApp calls we place need the student's permission and are capped at 100 connected calls a day per number, so a 50-seat college needs two or more numbers, or more phone calls.

## If the call mix is wrong
| Everything per seat, with GST | 10 | 50 | 200 |
|---|---|---|---|
| All calls placed on WhatsApp | 296.09 | 217.83 | 215.50 |
| All calls by phone | 381.58 | 303.32 | 300.99 |

Rates checked 2026-12-27. The SMS price and the AI length are assumed. Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, 200 used 255 MB, with no failed requests. GST is applied to every line. Excluded: office internet, computers, headsets, setup, support, SMS registration, marketing campaigns.

Sources: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://www.business-standard.com/world-news/whatsapp-business-pricing-changes-from-today-what-indian-firms-should-know-126100100165_1.html), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://aistudio.google.com/docs/pricing).
