// Cost per counsellor seat per month. Run: node cost/model.mjs  (writes cost/COST.md and cost/cost.csv)
import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync(new URL('../contracts/rates.json', import.meta.url)));
export const usage = { voiceMin: 300, mix: { free: 0.40, whatsappOut: 0.45, phone: 0.15 }, replies: 200, utility: 60, sms: 10,
  email: 400, videoGb: 6.75, aiIn: 0.3, aiOut: 0.06 };
export function seat(n, u = usage) {
  const p = r.perUnitInr, fx = r.usdInr;
  const software = {
    'Server (app + database, Mumbai)': (n > 50 ? r.usd.server_large : r.usd.server_small) * fx / n,
    'Backups and domain': r.fixedInr.backup_and_domain / n,
    'AI summaries and drafts': (u.aiIn * r.usd.ai_in_per_m + u.aiOut * r.usd.ai_out_per_m) * fx,
    'Video and browser-call relay': Math.max(0, u.videoGb * n - r.free.turn_gb) * r.usd.turn_gb * fx / n };
  const usageCost = {
    'WhatsApp calls we place': u.voiceMin * u.mix.whatsappOut * p.call_whatsapp_out_min,
    'Phone calls': u.voiceMin * u.mix.phone * p.call_phone_min + r.fixedInr.phone_number / n,
    'Free calls (student taps, or browser link)': 0,
    'WhatsApp replies': Math.max(0, u.replies * n - r.free.whatsapp_reply_per_number) * p.whatsapp_reply / n,
    'WhatsApp templates': u.utility * p.whatsapp_utility, 'SMS (fallback only)': u.sms * p.sms, 'Email': u.email * p.email };
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), g = 1 + r.gst;
  return { software, usageCost, softwareGst: sum(software) * g, totalGst: (sum(software) + sum(usageCost)) * g };
}
const sizes = [10, 50, 200], all = sizes.map(n => seat(n)), f = x => x.toFixed(2);
const rows = k => Object.keys(all[0][k]).map(l => [l, ...all.map(a => f(a[k][l]))]);
const phoneOnly = sizes.map(n => seat(n, { ...usage, mix: { free: 0, whatsappOut: 0, phone: 1 } }).totalGst);
const waOnly = sizes.map(n => seat(n, { ...usage, mix: { free: 0, whatsappOut: 1, phone: 0 } }).totalGst);
const table = [['SOFTWARE', '', '', ''], ...rows('software'), ['Software per seat, with GST', ...all.map(a => f(a.softwareGst))],
  ['CALLS AND MESSAGES', '', '', ''], ...rows('usageCost'), ['Everything per seat, with GST', ...all.map(a => f(a.totalGst))]];
const g = 1 + r.gst, inr = x => `₹${Math.round(x).toLocaleString('en-IN')}`;
const calls = all.map(a => a.totalGst - a.softwareGst), relay = sizes.map((n, i) => all[i].software['Video and browser-call relay'] * g);
const ai = all[1].software['AI summaries and drafts'] * g, relayFreeSeats = Math.floor(r.free.turn_gb / usage.videoGb);
const rented = (r.usd.vercel_pro + r.usd.supabase_pro) * r.usdInr * g;
const md = `# Cost per counsellor seat per month (₹)

| 50 counsellors, with 18% GST | Per seat | Whole office |
|---|---|---|
| **Software, on a computer the college already owns** | **₹0** | **₹0** |
| Software, on a rented server in Mumbai, with AI | ${inr(all[1].softwareGst)} | ${inr(all[1].softwareGst * 50)} |
| Calls and messages, if the college uses all of them (separate line) | ${inr(calls[1])} | ${inr(calls[1] * 50)} |

We chose 50 seats. The tables below also show 10 and 200.

## Why the software can be ₹0
There is no licence fee, and the CRM and its database fit on one ordinary computer. With 50 counsellors working at once they used 226 MB of memory together.

**We ran it that way:** the app and its own Postgres on one computer, nothing rented and no outside service. The full set of consent, channel, erasure and visitor tests passed. To see it yourself, follow "Run it" in the [README](../README.md): three commands, no accounts, no keys.

What ₹0 covers, and its limits:
| Part | At ₹0 | Limit |
|---|---|---|
| CRM and database | An office computer that stays on | Electricity and the computer are not counted. If it breaks, the CRM is down until it is restored |
| Backups | A copy each night to a second disk | Someone must check it |
| Summaries | The built-in rules, not AI | Shorter and plainer. AI adds about ${inr(ai)} a seat |
| Web chat, inquiry form, walk-ins | Free | None from us |
| Browser calls and video | Free | Cloudflare's relay is free up to 1,000 GB a month, enough for about ${relayFreeSeats} seats at 5 video hours each |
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
| Rented server in Mumbai, with backups and AI | ${inr(all[1].softwareGst * 50)} |
| Same services as our demo, on paid plans (Vercel Pro and Supabase Pro, before extra usage) | ${inr(rented)} |
| Calls and messages, on top of any of these | ${inr(calls[1] * 50)} |

To go live, the college also needs: a WhatsApp Business number, its own domain for email, SMS sender registration (DLT), a phone provider, and the demo switch turned off. The channels then plug into the same gateway.

## Full table, rented server
| | 10 seats | 50 seats | 200 seats |
|---|---|---|---|
${table.map(t => `| ${t[1] === '' || t[0].includes('GST') ? `**${t[0]}**` : t[0]} | ${t.slice(1).join(' | ')} |`).join('\n')}

On an own computer without AI, software per seat is ${relay.map(f).join(', ')} for 10, 50 and 200 seats. The last one is the video relay past its free limit.

## Assumptions per seat per month
300 call minutes (40% free, 45% WhatsApp calls we place, 15% phone), 200 WhatsApp replies, 60 templates, 10 SMS, 400 emails, 5 video hours, 300 new AI summaries of about 1,000 tokens in and 200 out. Asking again when nothing has changed is free. The call mix is our estimate, not measured data. The app's cost meter replaces it with real usage.

WhatsApp calls we place need the student's permission and are capped at 100 connected calls a day per number, so a 50-seat college needs two or more numbers, or more phone calls.

## If the call mix is wrong
| Everything per seat, with GST | 10 | 50 | 200 |
|---|---|---|---|
| All calls placed on WhatsApp | ${waOnly.map(f).join(' | ')} |
| All calls by phone | ${phoneOnly.map(f).join(' | ')} |

Rates checked ${r.asOf}. The SMS price and the AI length are assumed. Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, 200 used 255 MB, with no failed requests. GST is applied to every line. Excluded: office internet, electricity, computers, headsets, setup, support, SMS registration, marketing campaigns.

Sources: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://www.business-standard.com/world-news/whatsapp-business-pricing-changes-from-today-what-indian-firms-should-know-126100100165_1.html), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://aistudio.google.com/docs/pricing).
`;
fs.writeFileSync(new URL('./COST.md', import.meta.url), md);
fs.writeFileSync(new URL('./cost.csv', import.meta.url), [['Line', '10 seats', '50 seats', '200 seats'], ['SOFTWARE ON A COMPUTER THE COLLEGE OWNS, WITHOUT AI', '', '', ''], ['Software per seat, with GST', ...relay.map(f)], ['RENTED SERVER IN MUMBAI, WITH AI', '', '', ''], ...table].map(x => x.map(c => `"${c}"`).join(',')).join('\n'));
