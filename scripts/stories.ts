import fs from 'node:fs';

const rates = JSON.parse(fs.readFileSync(new URL('../contracts/rates.json', import.meta.url), 'utf8')).perUnitInr as Record<string, number>;
type Channel = 'call' | 'whatsapp' | 'sms' | 'email' | 'webchat' | 'video' | 'walkin';
export type StoryEvent = {
  channel: Channel; direction: 'in' | 'out' | 'internal'; route: string; text: string; costInr: number;
  durationSec?: number; subject?: string; relation?: string;
};
type Who = { i: number; first: string; course: string; city: string; stage: string; hindi: boolean; phone: string; fatherPhone: string; email: string };

/** The same made-up fees the AI is given in contracts/college.json. */
const FEE: Record<string, string> = { BBA: '95,000', BCA: '90,000', 'B.Com Hons': '70,000', 'B.Tech CS': '1,60,000', 'B.Des': '1,40,000', MBA: '2,40,000' };

const DIGITS = ['zero', 'ek', 'do', 'teen', 'char', 'paanch', 'chhe', 'saat', 'aath', 'nau'];
const spoken = (phone: string) => phone.slice(-10).split('').map((d) => DIGITS[Number(d)]).join(' ');
const spaced = (phone: string) => `${phone.slice(-10, -5)} ${phone.slice(-5)}`;

const msg = (channel: Channel, direction: 'in' | 'out', text: string, more: Partial<StoryEvent> = {}): StoryEvent => {
  const cost = direction === 'in' ? 0 : channel === 'whatsapp' ? rates.whatsapp_reply : channel === 'sms' ? rates.sms : channel === 'email' ? rates.email : 0;
  return { channel, direction, route: channel, text, costInr: cost, ...more };
};
const call = (route: 'browser' | 'whatsapp_in' | 'whatsapp_out' | 'phone', sec: number, text: string, channel: 'call' | 'video' = 'call'): StoryEvent => ({
  channel, direction: route === 'whatsapp_in' ? 'in' : 'out', route, text, durationSec: sec, costInr: (sec / 60) * rates[`call_${route}_min`],
});
const visit = (text: string): StoryEvent => ({ channel: 'walkin', direction: 'in', route: 'walkin', text, costInr: 0 });

/** First message, then as many follow-ups as the stage has earned. All invented. */
export function story(w: Who): StoryEvent[] {
  const papa = { relation: 'father' };
  const openers: StoryEvent[] = [
    msg('whatsapp', 'in', `Hi, mujhe ${w.course} ke baare mein jaanna hai. Papa se baat kar lo, unka number ${spoken(w.fatherPhone)} hai, 6 baje ke baad`, papa),
    msg('webchat', 'in', `Hello, is the ${w.course} hostel separate for girls? I am from ${w.city}.`),
    msg('email', 'in', `Sir, I scored 88% in Class 12. Am I eligible for the ${w.course} scholarship? Please reply on ${w.email}`, { subject: `${w.course} scholarship` }),
    visit(`Walked in with mother. Asked about ${w.course} fees and the bus route from ${w.city}.`),
    msg('sms', 'in', `Missed your call. Please ring my father on ${spaced(w.fatherPhone)} after 7`, papa),
    msg('whatsapp', 'in', w.hindi ? `नमस्ते, ${w.course} की फीस कितनी है? मेरा नंबर ${w.phone.slice(-10).replace(/\d/g, (d) => '०१२३४५६७८९'[Number(d)])} है` : `What is the total fee for ${w.course}, including hostel?`),
    call('whatsapp_in', 214, `Student called. Comparing us with two colleges in ${w.city}. Placement record matters most.`),
  ];
  const more: StoryEvent[] = [
    msg('whatsapp', 'out', w.hindi ? `Namaste ${w.first}, ${w.course} ki fee ₹${FEE[w.course] ?? '95,000'} per year hai, aur hostel ₹85,000. Kya main aaj call karun?` : `Hi ${w.first}, ${w.course} is ₹${FEE[w.course] ?? '95,000'} a year and the hostel is ₹85,000. Shall I call you today?`),
    call(w.i % 3 === 0 ? 'whatsapp_out' : 'browser', 180 + (w.i * 37) % 420, `Explained the ${w.course} syllabus and fee instalments. Father wants to see last year's placements.`),
    msg('email', 'out', `Attached the ${w.course} placement report and the instalment plan we discussed.`, { subject: 'Placement report' }),
    msg('whatsapp', 'in', w.hindi ? 'Report mil gayi, thank you. Saturday ko campus dekh sakte hain?' : 'Got the report, thank you. Can we see the campus on Saturday?'),
    call('browser', 640, 'Video tour of the labs and the hostel. Both parents joined.', 'video'),
    visit('Campus visit with parents. Met the department head. Will decide this week.'),
    msg('sms', 'out', 'Reminder: your application form closes on Friday.'),
    msg('whatsapp', 'in', 'Form submitted. Do you need the original marksheet?'),
  ];
  const depth: Record<string, number> = { new: 0, contacted: 1, counselled: 4, visit: 6, applied: 8, enrolled: 8, dropped: 3 };
  const tail = w.stage === 'enrolled' ? [msg('whatsapp', 'out', `Congratulations ${w.first}, your ${w.course} seat is confirmed.`)]
    : w.stage === 'dropped' ? [msg('whatsapp', 'in', 'Thank you, but I have taken admission closer to home.')] : [];
  return [openers[w.i % openers.length], ...more.slice(0, depth[w.stage]), ...tail];
}
