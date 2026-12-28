// Cost per counsellor seat per month. Run: node cost/model.mjs  (writes cost/COST.md and cost/cost.csv)
import fs from 'node:fs';
const r = JSON.parse(fs.readFileSync(new URL('../contracts/rates.json', import.meta.url)));
export const usage = { voiceMin: 300, mix: { free: 0.70, whatsappOut: 0.27, phone: 0.03 }, talkMin: 6, replies: 200, utility: 60, sms: 10,
  email: 400, videoGb: 6.75, aiIn: r.aiPerSeat.in_m, aiOut: r.aiPerSeat.out_m };
export function seat(n, u = usage) {
  const p = r.perUnitInr, fx = r.usdInr;
  const software = {
    'Server (app + database, Mumbai)': (n > 50 ? r.usd.server_large : r.usd.server_small) * fx / n,
    'Backups and domain': r.fixedInr.backup_and_domain / n,
    'AI summaries and drafts': (u.aiIn * r.usd.ai_in_per_m + u.aiOut * r.usd.ai_out_per_m) * fx,
    'Video and browser-call relay': Math.max(0, u.videoGb * n - r.free.turn_gb) * r.usd.turn_gb * fx / n };
  const usageCost = {
    'WhatsApp calls we place': u.voiceMin * u.mix.whatsappOut * p.call_whatsapp_out_min,
    'Phone calls, for students without WhatsApp': u.mix.phone ? u.voiceMin * u.mix.phone * p.call_phone_min + r.fixedInr.phone_number / n : 0,
    'Calls the student taps to start (we pay only for the link)': u.voiceMin * u.mix.free / u.talkMin * p.whatsapp_reply,
    'WhatsApp replies': Math.max(0, u.replies * n - r.free.whatsapp_reply_per_number) * p.whatsapp_reply / n,
    'WhatsApp templates': u.utility * p.whatsapp_utility, 'SMS (fallback only)': u.sms * p.sms, 'Email': u.email * p.email };
  const sum = o => Object.values(o).reduce((a, b) => a + b, 0), g = 1 + r.gst;
  return { software, usageCost, softwareGst: sum(software) * g, totalGst: (sum(software) + sum(usageCost)) * g };
}
const sizes = [10, 50, 200], all = sizes.map(n => seat(n)), f = x => x.toFixed(2);
const rows = k => Object.keys(all[0][k]).map(l => [l, ...all.map(a => f(a[k][l]))]);
const mixes = [['40% tapped by the student, 3% phone', .4, .57, .03], ['**70% tapped, 3% phone (what we use)**', .7, .27, .03], ['90% tapped, no phone line', .9, .1, 0], ['None tapped, all WhatsApp calls by us', 0, 1, 0], ['None tapped, all by phone', 0, 0, 1]];
const table = [['SOFTWARE', '', '', ''], ...rows('software'), ['Software per seat, with GST', ...all.map(a => f(a.softwareGst))],
  ['CALLS AND MESSAGES', '', '', ''], ...rows('usageCost'), ['Everything per seat, with GST', ...all.map(a => f(a.totalGst))]];
const g = 1 + r.gst, inr = x => `₹${Math.round(x).toLocaleString('en-IN')}`;
const ex = all[1], pick = (o, ...k) => k.reduce((t, x) => t + ex[o][x], 0) * g, U = Object.keys(ex.usageCost), S = Object.keys(ex.software);
const part = { calls: pick('usageCost', U[0], U[1], U[2]), msgs: pick('usageCost', U[3], U[4], U[5], U[6]), ai: pick('software', S[2]), server: pick('software', S[0], S[1], S[3]) };
const hosted = (r.usd.vercel_pro + r.usd.supabase_pro) * r.usdInr * g / 50, gemini = (usage.aiIn * r.usd.gemini_in_per_m + usage.aiOut * r.usd.gemini_out_per_m) * r.usdInr * g;
const N = 50, P = r.perUnitInr, V = usage.voiceMin, M = usage.mix, before = ex.totalGst / g, n0 = x => +x.toFixed(2);
const work = [
  ['Server', `$${r.usd.server_small} a month × ₹${r.usdInr} ÷ ${N} seats`, ex.software[S[0]]],
  ['Backups and domain', `₹${r.fixedInr.backup_and_domain} a month ÷ ${N} seats`, ex.software[S[1]]],
  ['AI summaries', `300 summaries: ${usage.aiIn} million tokens in × $${f(r.usd.ai_in_per_m)}, ${usage.aiOut} million out × $${f(r.usd.ai_out_per_m)}, × ₹${r.usdInr}`, ex.software[S[2]]],
  ['Browser calls and video', `${usage.videoGb} GB × ${N} seats = ${Math.round(usage.videoGb * N)} GB, inside the ${r.free.turn_gb.toLocaleString('en-IN')} GB free`, ex.software[S[3]]],
  ['WhatsApp calls we place', `${n0(V * M.whatsappOut)} minutes × ₹${P.call_whatsapp_out_min}`, ex.usageCost[U[0]]],
  ['Phone calls', `${n0(V * M.phone)} minutes × ₹${f(P.call_phone_min)}, plus one ₹${r.fixedInr.phone_number} number ÷ ${N} seats`, ex.usageCost[U[1]]],
  ['Calls the student taps', `${n0(V * M.free)} minutes = ${n0(V * M.free / usage.talkMin)} talks, one link each × ₹${P.whatsapp_reply}`, ex.usageCost[U[2]]],
  ['WhatsApp replies', `${usage.replies} replies, less ${r.free.whatsapp_reply_per_number / N} free (1,000 free a month ÷ ${N} seats), × ₹${P.whatsapp_reply}`, ex.usageCost[U[3]]],
  ['WhatsApp templates', `${usage.utility} × ₹${P.whatsapp_utility}`, ex.usageCost[U[4]]],
  ['SMS', `${usage.sms} × ₹${f(P.sms)}`, ex.usageCost[U[5]]],
  ['Email', `${usage.email} × ₹${P.email}`, ex.usageCost[U[6]]]];
const md = `# Cost per counsellor seat per month

- **₹0** to run what is live today, on free plans, for about 4 counsellors.
- **${inr(ex.softwareGst)} a seat** for the software, in a college of 50 counsellors.
- **Calls and messages are pay-as-you-use,** about ${inr(ex.totalGst - ex.softwareGst)} a seat if they are used every day. With them, the total is ${inr(ex.totalGst)}.

GST of 18% is included in these three prices.

| Per seat a month | Version 1: what we use today | Version 2: a college using it every day |
|---|---|---|
| Made for | About 4 counsellors, sample students | 50 counsellors, real students |
| **Software:** server, database, backups, AI | ₹0 | ${inr(ex.softwareGst)} |
| **Calls and messages**, on their own line | ₹0 | ${inr(ex.totalGst - ex.softwareGst)} |
| **Total** | **₹0** | **${inr(ex.totalGst)}** |
| Whole office | ₹0 | ${inr(ex.totalGst * 50)} |

**Version 1 is real and running:** it is our [live demo](https://educrm-build.vercel.app), on free plans, with their limits below. **Version 2 is what we would tell a college to budget.** Figures are rounded to the rupee.

## Next to a CRM a college might buy
| | A user a month |
|---|---|
| Zoho CRM's paid plans, billed yearly, before GST | ₹800 to ₹2,600 |
| EduCRM for 50 seats, software only, with GST | ${inr(ex.softwareGst)} |
| EduCRM for 50 seats, with calls and messages, with GST | ${inr(ex.totalGst)} |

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
| App and database | Vercel and Supabase, free | Vercel's free plan is non-commercial. Supabase's pauses after a week unused | One server in Mumbai, with nightly backups | ${inr(part.server)} |
| AI summaries | Gemini, free | Google may use free-plan content | A small paid model, priced on Claude Haiku 5.5 | ${inr(part.ai)} |
| Browser calls and video | Cloudflare relay, free | It is enough: 50 seats use about ${Math.round(usage.videoGb * 50)} of the 1,000 free GB | The same | ₹0 |
| WhatsApp, email, SMS | Twilio's test number, Resend | Test number needs a join message. Resend stops at 100 emails a day | WhatsApp from Meta, Amazon SES, a registered SMS sender | ${inr(part.msgs)} |
| WhatsApp and phone calls | Demo messages. Browser calls are used instead, free | Some students need a ring on WhatsApp or the phone | Meta, and Plivo for the few without WhatsApp | ${inr(part.calls)} |

## How the ${inr(ex.totalGst)} is worked out
One counsellor, one month, in a college of ${N} counsellors. They talk to students for ${V} minutes: ${Math.round(M.free * 100)}% on links the student taps, ${Math.round(M.whatsappOut * 100)}% on WhatsApp calls we place, ${Math.round(M.phone * 100)}% by phone.

| Line | Working | ₹ per seat |
|---|---|---|
${work.slice(0, 4).map(w => `| ${w[0]} | ${w[1]} | ${f(w[2])} |`).join('\n')}
| **Software** | | **${f(ex.softwareGst / g)}** |
${work.slice(4).map(w => `| ${w[0]} | ${w[1]} | ${f(w[2])} |`).join('\n')}
| **Calls and messages** | | **${f(before - ex.softwareGst / g)}** |
| **Before GST** | ${f(ex.softwareGst / g)} + ${f(before - ex.softwareGst / g)} | **${f(before)}** |
| GST | 18% | ${f(ex.totalGst - before)} |
| **Per seat a month** | | **${f(ex.totalGst)}** |
| **Whole office** | ${f(ex.totalGst)} × ${N} seats | **${inr(ex.totalGst * N)}** |

The amounts of use are our assumptions. The prices are published ones, except SMS, which we assumed. Sources are at the end. Totals can differ by a paisa because each line is rounded.

## Why ${inr(ex.totalGst)} and not more
**The student taps, so the talk is free.** Nobody needs a landline or a second phone: the counsellor uses a laptop, the student uses their own phone. The counsellor sends a link, and the student taps it to talk.

| A 6-minute talk, before GST | |
|---|---|
| We ring them on WhatsApp | ₹${f(6 * r.perUnitInr.call_whatsapp_out_min)} |
| We ring them by phone | ₹${f(6 * r.perUnitInr.call_phone_min)} |
| **They tap our link** | **₹${f(r.perUnitInr.whatsapp_reply)}** |

This already works in the browser, and the CRM lists the cheapest way first.

**The call mix is our estimate, not measured.** If it is wrong, 50 seats would cost:
| Talk time | Total per seat |
|---|---|
${mixes.map(([l, free, whatsappOut, phone]) => `| ${l} | ${inr(seat(50, { ...usage, mix: { free, whatsappOut, phone } }).totalGst)} |`).join('\n')}

## Even lower
The software also runs on a computer the college already owns, which removes the server's ${inr(ex.software[S[0]] * g)} a seat. We ran the app and its own database that way, on one computer with nothing rented, and the tests passed. The college then has to keep that computer running.

## What we did not do to cut cost
- **Unlimited mobile plans.** Airtel's and Vi's terms allow personal use only, promotional calls from 10-digit numbers are not allowed, and the counsellor would see the number.
- **The free WhatsApp Business app.** Every number and chat would sit on a phone.

## Every line
| Before GST unless it says so | 10 seats | 50 seats | 200 seats |
|---|---|---|---|
${table.map(t => `| ${t[1] === '' || t[0].includes('GST') ? `**${t[0]}**` : t[0]} | ${t.slice(1).join(' | ')} |`).join('\n')}

**Assumed use, per seat per month:** 300 call minutes in 6-minute talks, 200 WhatsApp replies, 60 WhatsApp templates, 10 SMS, 400 emails, 5 hours of video, 300 AI summaries of about 1,000 tokens in and 200 out.

## Assumptions and what to connect
- **To connect for Version 2:** Amazon SES, Plivo, WhatsApp calling, and the paid AI model, which we have not tested in Indian languages. Staying on Gemini's paid plan would add ${inr(gemini - part.ai)} a seat. WhatsApp messages from Meta are built but tested only against a stand-in.
- **One server is one point of failure.** Up to a day of work can be lost, and the CRM is down until it is restored. A larger server plus a standby adds about ${inr((2 * r.usd.server_large - r.usd.server_small) * r.usdInr / 50 * g)} a seat.
- **WhatsApp calls we place** need the student's permission and are capped at 100 connected calls a day per number.
- **Keeping the demo's services on their paid plans** instead of one server would cost ${inr(hosted)} a seat, before extra usage.
- The SMS price is assumed. Not included: office internet, electricity, computers, headsets, setup, support, SMS and calling registration, marketing campaigns.
- Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, with no failed requests.

Prices checked ${r.asOf}: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://comparecrest.com/blog/whatsapp-business-api-pricing-india/), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://claude.com/pricing), [Vercel](https://vercel.com/docs/plans/hobby), [Supabase](https://supabase.com/pricing), [Resend](https://resend.com/docs/knowledge-base/resend-sending-limits). ₹${r.usdInr} to the dollar.
`;
fs.writeFileSync(new URL('./COST.md', import.meta.url), md);
fs.writeFileSync(new URL('./cost.csv', import.meta.url), [['Line, ₹ per seat per month before GST unless stated', '10 seats', '50 seats', '200 seats'], ...table].map(x => x.map(c => `"${c}"`).join(',')).join('\n'));
