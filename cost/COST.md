# Cost per counsellor seat per month (₹)

| 50 counsellors, with 18% GST | Per seat | Whole office |
|---|---|---|
| **Software, on a computer the college already owns** | **₹0** | **₹0** |
| Software, on a rented server in Mumbai, with AI | ₹36 | ₹1,783 |
| Calls and messages, if the college uses all of them (separate line) | ₹140 | ₹6,998 |

We chose 50 seats. The tables below also show 10 and 200.

## Why the software can be ₹0
There is no licence fee, and the CRM and its database fit on one ordinary computer. With 50 counsellors working at once they used 226 MB of memory together.

**We ran it that way:** the app and its own Postgres on one computer, nothing rented and no outside service. The full set of consent, channel, erasure and visitor tests passed. To see it yourself, follow "Run it" in the [README](../README.md): three commands, no accounts, no keys.

What ₹0 covers, and its limits:
| Part | At ₹0 | Limit |
|---|---|---|
| CRM and database | An office computer that stays on | Electricity and the computer are not counted. If it breaks, the CRM is down until it is restored |
| Backups | A copy each night to a second disk | Someone must check it |
| Summaries | The built-in rules, not AI | Shorter and plainer. AI adds about ₹18 a seat |
| Web chat, inquiry form, walk-ins | Free | None from us |
| Browser calls and video | Free | Cloudflare's relay is free up to 1,000 GB a month, enough for about 148 seats at 5 video hours each |
| Web address | A subdomain of the college's own | Students outside must be able to reach it, so it needs a fixed internet address or a free tunnel. We have not set one up |

## What it costs us today
**₹0.** The live demo runs on free plans. They are for a demo, not for a college:
| Service | Free plan gives | What stops a real college |
|---|---|---|
| [Vercel](https://vercel.com/docs/plans/hobby) (app) | 1 million requests a month | Personal, non-commercial use only. Our desk checks for news every 3 seconds, so about 4 counsellors all day would use it up |
| [Supabase](https://supabase.com/pricing) (database) | 500 MB | Pauses after a week without use |
| [Resend](https://resend.com/docs/knowledge-base/resend-sending-limits) (email) | 100 emails a day, in and out together | Replies reach only our own address until a domain is added |
| [Twilio](https://www.twilio.com/docs/whatsapp/sandbox) (WhatsApp test number) | A small trial allowance | Each person must send a join message, again every 3 days |
| Cloudflare (call relay) | 1,000 GB a month | Enough for a real college |
| Gemini (AI) | A limited number of requests | Google may use free-plan content, so real students need the paid plan |

## What a real college would pay
| 50 counsellors, whole office, per month | |
|---|---|
| Own computer | ₹0 |
| Rented server in Mumbai, with backups and AI | ₹1,783 |
| Same services as our demo, on paid plans (Vercel Pro and Supabase Pro, before extra usage) | ₹4,939 |
| Calls and messages, on top of any of these | ₹6,998 |

To go live, the college also needs: a WhatsApp Business number, its own domain for email, SMS sender registration (DLT), a phone provider, and the demo switch turned off. The channels then plug into the same gateway.

## Full table, rented server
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

On an own computer without AI, software per seat is 0.00, 0.00, 9.60 for 10, 50 and 200 seats. The last one is the video relay past its free limit.

## Assumptions per seat per month
300 call minutes (40% free, 45% WhatsApp calls we place, 15% phone), 200 WhatsApp replies, 60 templates, 10 SMS, 400 emails, 5 video hours, 300 new AI summaries of about 1,000 tokens in and 200 out. Asking again when nothing has changed is free. The call mix is our estimate, not measured data. The app's cost meter replaces it with real usage.

WhatsApp calls we place need the student's permission and are capped at 100 connected calls a day per number, so a 50-seat college needs two or more numbers, or more phone calls.

## If the call mix is wrong
| Everything per seat, with GST | 10 | 50 | 200 |
|---|---|---|---|
| All calls placed on WhatsApp | 296.09 | 217.83 | 215.50 |
| All calls by phone | 381.58 | 303.32 | 300.99 |

Rates checked 2026-12-27. The SMS price and the AI length are assumed. Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, 200 used 255 MB, with no failed requests. GST is applied to every line. Excluded: office internet, electricity, computers, headsets, setup, support, SMS registration, marketing campaigns.

Sources: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://www.business-standard.com/world-news/whatsapp-business-pricing-changes-from-today-what-indian-firms-should-know-126100100165_1.html), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://aistudio.google.com/docs/pricing).
