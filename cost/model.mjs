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
const md = `# Cost per counsellor seat per month (₹)

**At 50 seats: ₹${Math.round(all[1].softwareGst)} for the software, ₹${Math.round(all[1].totalGst)} including every call and message. Both with 18% GST.**

| | 10 seats | 50 seats | 200 seats |
|---|---|---|---|
${table.map(t => `| ${t[1] === '' || t[0].includes('GST') ? `**${t[0]}**` : t[0]} | ${t.slice(1).join(' | ')} |`).join('\n')}

## Assumptions per seat per month
300 call minutes (40% free, 45% WhatsApp calls we place, 15% phone), 200 WhatsApp replies, 60 templates, 10 SMS, 400 emails, 5 video hours, 300 new AI summaries of about 1,000 tokens in and 200 out. Asking again when nothing has changed is free. The call mix is our estimate, not measured data. The app's cost meter replaces it with real usage.

WhatsApp calls we place need the student's permission and are capped at 100 connected calls a day per number, so a 50-seat college needs two or more numbers, or more phone calls.

## If the call mix is wrong
| Everything per seat, with GST | 10 | 50 | 200 |
|---|---|---|---|
| All calls placed on WhatsApp | ${waOnly.map(f).join(' | ')} |
| All calls by phone | ${phoneOnly.map(f).join(' | ')} |

Rates checked ${r.asOf}. The SMS price and the AI length are assumed. Server size is measured: 50 counsellors working at once used 226 MB of memory for the app and database together, 200 used 255 MB, with no failed requests. GST is applied to every line. Excluded: office internet, computers, headsets, setup, support, SMS registration, marketing campaigns.

Sources: [WhatsApp calls](https://developers.facebook.com/documentation/business-messaging/whatsapp/calling/pricing/), [WhatsApp messages](https://www.business-standard.com/world-news/whatsapp-business-pricing-changes-from-today-what-indian-firms-should-know-126100100165_1.html), [phone](https://www.plivo.com/voice/pricing/in/), [server](https://aws.amazon.com/lightsail/pricing), [email](https://aws.amazon.com/ses/pricing/), [video relay](https://developers.cloudflare.com/realtime/pricing/), [AI](https://aistudio.google.com/docs/pricing).
`;
fs.writeFileSync(new URL('./COST.md', import.meta.url), md);
fs.writeFileSync(new URL('./cost.csv', import.meta.url), [['Line', '10 seats', '50 seats', '200 seats'], ...table].map(x => x.map(c => `"${c}"`).join(',')).join('\n'));
