# Cost per counsellor seat per month

**₹117 a seat, everything included, for an office of 50 counsellors, with 18% GST.** That is ₹5,867 a month for the whole office.

| For 50 counsellors | Per seat a month |
|---|---|
| **Software:** server, database, backups, AI | **₹24** |
| **Calls and messages**, on their own line | **₹93** |
| **Total** | **₹117** |

This is what a real college would pay for a setup built for daily work. Our demo runs on free plans and costs us ₹0 today, but those plans are not meant for a college, so we don't use ₹0 as our price. Figures are rounded to the rupee.

## What we use now, and what a college would use
| Part | Demo today, ₹0 | Why that isn't enough | For a real college | Per seat |
|---|---|---|---|---|
| App and database | Vercel and Supabase, free | Vercel's free plan is non-commercial. Supabase's pauses after a week unused | One server in Mumbai, with nightly backups | ₹18 |
| AI summaries | Gemini, free | Google may use free-plan content | A small paid model, priced on Claude Haiku 5.5 | ₹7 |
| Browser calls and video | Cloudflare relay, free | It is enough: 50 seats use about 338 of the 1,000 free GB | The same | ₹0 |
| WhatsApp, email, SMS | Twilio's test number, Resend, and a Gmail mailbox for replies | Test number needs a join message. Resend stops at 100 emails a day | WhatsApp from Meta, Amazon SES, a registered SMS sender | ₹40 |
| WhatsApp and phone calls | Simulated | Not connected | Meta, and Plivo for the few without WhatsApp | ₹53 |

## Why it is low
**The student taps, so the talk is free.** Nobody needs a landline or a second phone: the counsellor uses a laptop, the student uses their own phone. The counsellor sends a link, and the student taps it to talk.

| A 6-minute talk, before GST | |
|---|---|
| We ring them on WhatsApp | ₹2.33 |
| We ring them by phone | ₹3.78 |
| **They tap our link** | **₹0.12** |

This already works in the browser, and the CRM lists the cheapest way first.

**The call mix is our estimate, not measured.** If it is wrong, 50 seats would cost:
| Talk time | Total per seat |
|---|---|
| 40% tapped by the student, 3% phone | ₹157 |
| **70% tapped, 3% phone (what we use)** | ₹117 |
| 90% tapped, no phone line | ₹84 |
| None tapped, all WhatsApp calls by us | ₹202 |
| None tapped, all by phone | ₹292 |

## Even lower
The software also runs on a computer the college already owns, which removes the server's ₹15 a seat. We ran the app and its own database that way, on one computer with nothing rented, and the tests passed. The college then has to keep that computer running.

## What we did not do to cut cost
- **Unlimited mobile plans.** Airtel's and Vi's terms allow personal use only, promotional calls from 10-digit numbers are not allowed, and the counsellor would see the number.
- **The free WhatsApp Business app.** Every number and chat would sit on a phone.

## Every line
| Before GST unless it says so | 10 seats | 50 seats | 200 seats |
|---|---|---|---|
| **SOFTWARE** |  |  |  |
| Server (app + database, Mumbai) | 65.11 | 13.02 | 5.58 |
| Backups and domain | 9.30 | 1.86 | 0.47 |
| AI summaries and drafts | 5.58 | 5.58 | 5.58 |
| Video and browser-call relay | 0.00 | 0.00 | 8.14 |
| **Software per seat, with GST** | 94.39 | 24.15 | 23.32 |
| **CALLS AND MESSAGES** |  |  |  |
| WhatsApp calls we place | 31.47 | 31.47 | 31.47 |
| Phone calls, for students without WhatsApp | 25.67 | 9.67 | 6.67 |
| Calls the student taps to start (we pay only for the link) | 4.03 | 4.03 | 4.03 |
| WhatsApp replies | 11.50 | 20.70 | 22.43 |
| WhatsApp templates | 6.90 | 6.90 | 6.90 |
| SMS (fallback only) | 2.50 | 2.50 | 2.50 |
| Email | 3.72 | 3.72 | 3.72 |
| **Everything per seat, with GST** | 195.61 | 117.35 | 115.02 |

**Assumed use, per seat per month:** 300 call minutes in 6-minute talks, 200 WhatsApp replies, 60 WhatsApp templates, 10 SMS, 400 emails, 5 hours of video, 300 AI summaries of about 1,000 tokens in and 200 out.

## Limits and what is not proven
- **Still to connect:** Amazon SES, Plivo, WhatsApp calling, and the paid AI model, which we have not tested in Indian languages. Staying on Gemini's paid plan would add ₹12 a seat. WhatsApp messages from Meta are built but tested only against a stand-in.
- **One server is one point of failure.** Up to a day of work can be lost, and the CRM is down until it is restored. A larger server plus a standby adds about ₹37 a seat.
- **WhatsApp calls we place** need the student's permission and are capped at 100 connected calls a day per number.
- **Keeping the demo's services on their paid plans** instead of one server would cost ₹99 a seat, before extra usage.
- The SMS price is assumed. Not included: office internet, electricity, computers, headsets, setup, support, SMS and calling registration, marketing campaigns.
- Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, with no failed requests.

Prices checked 2026-12-27: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://comparecrest.com/blog/whatsapp-business-api-pricing-india/), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://claude.com/pricing), [Vercel](https://vercel.com/docs/plans/hobby), [Supabase](https://supabase.com/pricing), [Resend](https://resend.com/docs/knowledge-base/resend-sending-limits). ₹93.01 to the dollar.
