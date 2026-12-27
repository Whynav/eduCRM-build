import type { Channel, LeadRow, Stage } from '@contracts/edu-crm';
import { replyDue } from '@contracts/hours';

export const STAGE: Record<Stage, string> = { new: 'New', contacted: 'Contacted', counselled: 'Counselled', visit: 'Visit', applied: 'Applied', enrolled: 'Enrolled', dropped: 'Dropped' };
export const STAGES = Object.keys(STAGE) as Stage[];
export const CHANNEL: Record<Channel, string> = { call: 'Call', whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', webchat: 'Web chat', video: 'Video', walkin: 'Walk-in', system: 'EduCRM' };

const IST = 'Asia/Kolkata';
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: IST });
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: IST });
export function day(iso: string): string {
  const d = new Date(iso), diff = Math.round((Date.parse(dayKey(d)) - Date.parse(dayKey(new Date()))) / 86_400_000);
  return diff === 0 ? 'Today' : diff === -1 ? 'Yesterday' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: IST });
}
export function span(ms: number): string {
  const m = Math.max(1, Math.round(Math.abs(ms) / 60_000));
  return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} hr` : `${Math.round(m / 1440)} d`;
}
export function needLabel(l: LeadRow, now: number): { text: string; tone: string } {
  const at = l.needsAt ? Date.parse(l.needsAt) : now;
  switch (l.needs) {
    case 'reply': {
      const late = now > replyDue(new Date(at)).getTime();
      return { text: late ? `Late ${span(now - at)}` : span(now - at), tone: late ? 'text-[var(--ink)] font-semibold' : 'text-[var(--muted)]' };
    }
    case 'overdue': return { text: `Late ${span(now - at)}`, tone: 'text-[var(--ink)] font-semibold' };
    case 'today': return { text: `Due ${time(l.needsAt!)}`, tone: 'text-[var(--ink)]' };
    case 'later': return { text: day(l.needsAt!), tone: 'text-[var(--muted)]' };
    case 'closed': return { text: STAGE[l.stage], tone: 'text-[var(--muted)]' };
    default: return { text: l.needsAt ? `${span(now - at)} ago` : 'No follow-up', tone: 'text-[var(--muted)]' };
  }
}
export const length = (sec: number) => `${Math.floor(sec / 60)} min ${sec % 60} s`;
export const rupees = (n: number) => (n === 0 ? 'free' : n < 0.01 ? 'under 1 paisa' : `₹${n.toFixed(2)}`);

/** Follow-up choices in office hours, India time. */
export function followUps(): { label: string; at: string }[] {
  const now = new Date(), today = dayKey(now), at = (add: number, hour: number) => new Date(Date.parse(`${today}T${String(hour).padStart(2, '0')}:00:00+05:30`) + add * 86_400_000).toISOString();
  return [
    { label: 'In 2 hours', at: new Date(+now + 7_200_000).toISOString() },
    { label: 'Tomorrow, 10 am', at: at(1, 10) }, { label: 'In 3 days', at: at(3, 10) }, { label: 'Next week', at: at(7, 10) },
  ];
}
