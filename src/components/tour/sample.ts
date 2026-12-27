import type { AiNote, Channel, LeadDetail, LeadRow, RouteOption, TimelineEvent } from '@contracts/edu-crm';
import { listRouteOptions, RATE } from '@/server/gateway/routes.ts';

/** Invented students for the public tour. Nothing here comes from the database, and nothing done here is sent. */
const MIN = 60_000;
type Said = [minsAgo: number, channel: Channel, who: 'in' | 'out' | 'internal', text: string, extra?: { call?: number; subject?: string; note?: boolean; cost?: number }];
type Person = { row: Partial<LeadRow> & Pick<LeadRow, 'displayName' | 'course' | 'city' | 'language' | 'needs'>; ago: number; phone: string; email?: string; parent?: string; said: Said[]; ai: Omit<AiNote, 'createdAt' | 'model'> };

const people: Person[] = [
  {
    row: { displayName: 'Riya Sharma', course: 'BBA', city: 'Indore', language: 'Hinglish', needs: 'reply', stage: 'counselled', source: 'website' }, ago: 6, phone: '••••3210', parent: '••••4482', email: 'r•••@example.com',
    said: [
      [1560, 'walkin', 'in', 'Visited the campus with her father. Asked about BBA fees and the hostel.'],
      [1500, 'email', 'out', 'Here is the BBA fee sheet we spoke about. Hostel rooms are on page two.', { subject: 'BBA fees and hostel', cost: RATE.email }],
      [190, 'call', 'out', 'Browser call. Explained the entrance test and the scholarship slabs.', { call: 412 }],
      [185, 'call', 'internal', 'Father decides on fees. Call him after 6 pm.', { note: true }],
      [48, 'sms', 'in', 'Is the last date for the form still 15 January?'],
      [40, 'whatsapp', 'out', 'Yes, 15 January. I can keep a hostel form ready for you too.', { cost: RATE.whatsapp }],
      [6, 'whatsapp', 'in', 'Haan please. Papa se baat kar lo, unka number {{contact:p}} hai'],
    ],
    ai: { summary: 'BBA student from Indore. Visited the campus and wants a hostel room.\nHer father decides on fees and she has asked us to call him.', nextAction: 'Call her father after 6 pm about fees.', draftReply: 'Thanks Riya. I will call your father after 6 pm today and keep the hostel form ready.', inputSeen: 'Student: Haan please. Papa se baat kar lo, unka number [sealed] hai\nCounsellor: Yes, 15 January. I can keep a hostel form ready for you too.\nStudent: Is the last date for the form still 15 January?' },
  },
  {
    row: { displayName: 'Arjun Patel', course: 'B.Tech CSE', city: 'Bhopal', language: 'English', needs: 'reply', stage: 'new', source: 'webchat' }, ago: 14, phone: '••••7745',
    said: [[16, 'webchat', 'in', 'Do you take JEE scores for direct admission?'], [14, 'webchat', 'in', 'You can reach me on {{contact:s}} as well']],
    ai: { summary: 'Asks if JEE scores are accepted for direct admission to B.Tech CSE.', nextAction: 'Reply with the JEE cut-off.', draftReply: 'Hi Arjun, yes, we accept JEE scores. Could you share yours so I can check your chances?', inputSeen: 'Student: Do you take JEE scores for direct admission?\nStudent: You can reach me on [sealed] as well' },
  },
  {
    row: { displayName: 'Meera Nair', course: 'B.Com', city: 'Kochi', language: 'English', needs: 'today', stage: 'contacted', source: 'email' }, ago: -90, phone: '••••9031', email: 'm•••@example.com',
    said: [[1450, 'email', 'in', 'Please send the B.Com syllabus and fee details.', { subject: 'B.Com details' }], [1400, 'email', 'out', 'Attached both. Shall we speak tomorrow evening?', { subject: 'Re: B.Com details', cost: RATE.email }]],
    ai: { summary: 'Wants the B.Com syllabus and fees. Both were sent yesterday.', nextAction: 'Call this evening as agreed.', draftReply: 'Hi Meera, is this evening still a good time to talk?', inputSeen: 'Student: Please send the B.Com syllabus and fee details.\nCounsellor: Attached both. Shall we speak tomorrow evening?' },
  },
  {
    row: { displayName: 'Kabir Khan', course: 'MBA', city: 'Jabalpur', language: 'Hindi', needs: 'later', stage: 'visit', source: 'whatsapp' }, ago: -2880, phone: '••••1168',
    said: [[2900, 'whatsapp', 'in', 'क्या मैं शनिवार को कैंपस देखने आ सकता हूँ?'], [2880, 'whatsapp', 'out', 'जी हाँ, शनिवार सुबह 11 बजे आइए।', { cost: RATE.whatsapp }]],
    ai: { summary: 'Coming to see the campus on Saturday at 11 am.', nextAction: 'Send a reminder on Friday.', draftReply: null, inputSeen: 'Student: क्या मैं शनिवार को कैंपस देखने आ सकता हूँ?' },
  },
  {
    row: { displayName: 'Ananya Das', course: 'BA Psychology', city: 'Kolkata', language: 'English', needs: 'later', stage: 'applied', source: 'video' }, ago: -4320, phone: '••••5520',
    said: [[4400, 'video', 'out', 'Video call. Went through the form together.', { call: 905 }], [4390, 'webchat', 'in', 'Submitted it, thank you!']],
    ai: { summary: 'Has submitted her form after a video call.', nextAction: 'Check her documents.', draftReply: null, inputSeen: 'Student: Submitted it, thank you!' },
  },
];

export type Sample = { rows: LeadRow[]; detail: Record<string, LeadDetail>; options: (id: string, contactId: string) => RouteOption[] };

export function makeSample(now: number): Sample {
  const iso = (minsAgo: number) => new Date(now - minsAgo * MIN).toISOString();
  const detail: Record<string, LeadDetail> = {};
  const rows = people.map((p, i): LeadRow => {
    const id = `s${i + 1}`;
    const contacts: LeadDetail['contacts'] = [
      { id: `${id}-s`, kind: 'phone', relation: 'student', masked: p.phone },
      ...(p.parent ? [{ id: `${id}-p`, kind: 'phone' as const, relation: 'father', masked: p.parent }] : []),
      ...(p.email ? [{ id: `${id}-e`, kind: 'email' as const, relation: 'student', masked: p.email }] : []),
    ];
    const timeline = p.said.map(([ago, channel, direction, text, x], n): TimelineEvent => ({
      id: `${id}-${n}`, channel, direction, safeText: text.replace(/\{\{contact:(\w)\}\}/g, `{{contact:${id}-$1}}`), route: 'internal', costInr: x?.cost ?? 0,
      actorName: direction === 'in' ? null : 'Neha', occurredAt: iso(ago), meta: { durationSec: x?.call, subject: x?.subject, note: x?.note },
    }));
    const lead: LeadRow = {
      id, source: 'website', cameFrom: 'Instagram ad', stage: 'new', ownerName: 'Neha', ageBand: 'adult', consent: 'given', firstResponseDue: null, nextActionAt: p.ago < 0 ? iso(p.ago) : null, needsAt: iso(p.ago),
      lastChannel: p.said.at(-1)![1], ...p.row,
    };
    detail[id] = { lead, contacts, timeline, ai: { ...p.ai, model: 'sample', createdAt: iso(5) }, viewsLeftThisHour: 29 };
    return lead;
  });
  return {
    rows, detail,
    options: (id, contactId) => {
      const c = detail[id].contacts.find((x) => x.id === contactId)!, last = detail[id].lead.lastChannel;
      return listRouteOptions({ hasPhone: c.kind === 'phone', hasEmail: c.kind === 'email', ageBand: 'adult', consent: 'given', chatOpen: c.relation === 'student' && last === 'webchat', lastChannel: last });
    },
  };
}
