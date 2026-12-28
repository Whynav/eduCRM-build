# Cost per counsellor seat per month

- **₹0** to run what is live today, on free plans, for about 4 counsellors.
- **₹24 a seat** for the software, in a college of 50 counsellors.
- **Calls and messages are pay-as-you-use,** about ₹93 a seat if they are used every day. With them, the total is ₹117.

GST of 18% is included in these three prices.

| Per seat a month | Version 1: what we use today | Version 2: a college using it every day |
|---|---|---|
| Made for | About 4 counsellors, sample students | 50 counsellors, real students |
| **Software:** server, database, backups, AI | ₹0 | ₹24 |
| **Calls and messages**, on their own line | ₹0 | ₹93 |
| **Total** | **₹0** | **₹117** |
| Whole office | ₹0 | ₹5,867 |

**Version 1 is real and running:** it is our [live demo](https://educrm-build.vercel.app), on free plans, with their limits below. **Version 2 is what we would tell a college to budget.** Figures are rounded to the rupee.

## Next to a CRM a college might buy
| | A user a month |
|---|---|
| Zoho CRM's paid plans, billed yearly, before GST | ₹800 to ₹2,600 |
| EduCRM for 50 seats, software only, with GST | ₹24 |
| EduCRM for 50 seats, with calls and messages, with GST | ₹117 |

Zoho's price is what a customer pays, with support and more features. Ours is the running cost. [Zoho's price list](https://www.zoho.com/crm/crm-for-everyone/pricing.html), read 27 December 2026.

## Version 1: what we use, and where it stops
| Service | What it does | Free limit |
|---|---|---|
| Vercel | Runs the app | 1 million requests a month, about 4 counsellors working all day. Non-commercial use only |
| Supabase | Database | 500 MB. Pauses after a week unused |
| Gemini | AI summaries | A limited number of requests. Google may use the content |
| Cloudflare | Relay for browser calls and video | 1,000 GB a month |
| Resend | Email | 100 emails a day, in and out. Replies only to our own address, unless a mailbox is connected |
| Twilio | WhatsApp test number | A small trial allowance. Each person sends a join message first, again every 3 days |
| None needed | SMS, phone and WhatsApp calls, shown as demo messages | Nothing is sent, so nothing is charged |

So ₹0 runs the whole demo for a small team. A real college moves to Version 2, because these free plans are not for commercial use.

## Version 2: what a college would use instead
| Part | Version 1 | Why it changes | Version 2 | Per seat |
|---|---|---|---|---|
| App and database | Vercel and Supabase, free | Vercel's free plan is non-commercial. Supabase's pauses after a week unused | One server in Mumbai, with nightly backups | ₹18 |
| AI summaries | Gemini, free | Google may use free-plan content | A small paid model, priced on Claude Haiku 5.5 | ₹7 |
| Browser calls and video | Cloudflare relay, free | It is enough: 50 seats use about 338 of the 1,000 free GB | The same | ₹0 |
| WhatsApp, email, SMS | Twilio's test number, Resend | Test number needs a join message. Resend stops at 100 emails a day | WhatsApp from Meta, Amazon SES, a registered SMS sender | ₹40 |
| WhatsApp and phone calls | Demo messages. Browser calls are used instead, free | Some students need a ring on WhatsApp or the phone | Meta, and Plivo for the few without WhatsApp | ₹53 |

## How the ₹117 is worked out
One counsellor, one month, in a college of 50 counsellors. They talk to students for 300 minutes: 70% on links the student taps, 27% on WhatsApp calls we place, 3% by phone.

| Line | Working | ₹ per seat |
|---|---|---|
| Server | $7 a month × ₹93.01 ÷ 50 seats | 13.02 |
| Backups and domain | ₹93 a month ÷ 50 seats | 1.86 |
| AI summaries | 300 summaries: 0.3 million tokens in × $0.10, 0.06 million out × $0.50, × ₹93.01 | 5.58 |
| Browser calls and video | 6.75 GB × 50 seats = 338 GB, inside the 1,000 GB free | 0.00 |
| **Software** | | **20.46** |
| WhatsApp calls we place | 81 minutes × ₹0.3885 | 31.47 |
| Phone calls | 9 minutes × ₹0.63, plus one ₹200 number ÷ 50 seats | 9.67 |
| Calls the student taps | 210 minutes = 35 talks, one link each × ₹0.115 | 4.03 |
| WhatsApp replies | 200 replies, less 20 free (1,000 free a month ÷ 50 seats), × ₹0.115 | 20.70 |
| WhatsApp templates | 60 × ₹0.115 | 6.90 |
| SMS | 10 × ₹0.25 | 2.50 |
| Email | 400 × ₹0.009301 | 3.72 |
| **Calls and messages** | | **78.98** |
| **Before GST** | 20.46 + 78.98 | **99.45** |
| GST | 18% | 17.90 |
| **Per seat a month** | | **117.35** |
| **Whole office** | 117.35 × 50 seats | **₹5,867** |

The amounts of use are our assumptions. The prices are published ones, except SMS, which we assumed. Sources are at the end. Totals can differ by a paisa because each line is rounded.

## Why ₹117 and not more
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

## Assumptions and what to connect
- **To connect for Version 2:** Amazon SES, Plivo, WhatsApp calling, and the paid AI model, which we have not tested in Indian languages. Staying on Gemini's paid plan would add ₹12 a seat. WhatsApp messages from Meta are built but tested only against a stand-in.
- **One server is one point of failure.** Up to a day of work can be lost, and the CRM is down until it is restored. A larger server plus a standby adds about ₹37 a seat.
- **WhatsApp calls we place** need the student's permission and are capped at 100 connected calls a day per number.
- **Keeping the demo's services on their paid plans** instead of one server would cost ₹99 a seat, before extra usage.
- The SMS price is assumed. Not included: office internet, electricity, computers, headsets, setup, support, SMS and calling registration, marketing campaigns.
- Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, with no failed requests.

Prices checked 2026-12-27: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://comparecrest.com/blog/whatsapp-business-api-pricing-india/), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://claude.com/pricing), [Vercel](https://vercel.com/docs/plans/hobby), [Supabase](https://supabase.com/pricing), [Resend](https://resend.com/docs/knowledge-base/resend-sending-limits). ₹93.01 to the dollar.
