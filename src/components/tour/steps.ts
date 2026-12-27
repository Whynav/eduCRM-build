import type { Step } from './Tour';

type Show = () => void | Promise<void>;
type Run = () => Promise<void>;
type DeskDo = { share: Run; summarise: Run; ask: Run; child: Show };

/** The Desk, in the order a counsellor uses it. `own`: the open student is the one this visitor just wrote as. Without `act`, as on the sample page, it only shows. */
export const deskSteps = (show: { list: Show; chat: Show; details: Show }, own = false, act?: DeskDo): Step[] => [
  { at: '[data-tour="queue"]', side: 'right', show: show.list, title: own ? 'You’re in this list' : 'Every student, in order',
    text: 'Everyone who contacted the college is here, whoever needs a reply first at the top. Each is given to a counsellor by course, language and who has the least to do.',
    why: 'Nobody waits for someone to notice them.' },
  { at: '[data-tour="chat"] [data-tour="sealed"]', side: 'bottom', show: show.chat, maybe: true, title: own ? 'Your trick didn’t work' : 'The number is hidden',
    text: own ? 'This is your message, as the counsellor gets it. What you hid was caught and sealed before anyone could read it. It works in eight Indian languages.' : 'The student typed a number here. EduCRM sealed it before anyone could read it.',
    why: 'Staff can’t copy, sell or walk out with a number they never saw.' },
  { at: '[data-tour="contacts"]', side: 'left', show: show.details, title: 'Call without the number', text: 'The counsellor picks who to call or write to. EduCRM makes the connection.',
    why: 'They do the whole job, and the full number never reaches this screen.' },
  { at: '[data-tour="composer"]', side: 'top', show: show.chat, title: 'One box for every reply', text: `Pick WhatsApp, SMS, email, web chat or a call, and see the price before sending.${act ? ' Now play a dishonest counsellor: try to send the student your own number.' : ' Web chat and browser calls are free.'}`,
    why: act ? 'If the student had it, the chat could move to a private phone.' : 'The cheapest way is always in sight, so the cost stays low.',
    act: act && { label: 'Send my own number', busy: 'Sending', run: act.share } },
  ...(act ? [
    { at: '[data-tour="toast"]', side: 'bottom' as const, show: show.chat, maybe: true, title: 'Blocked, both ways', text: 'Your message was not sent, and the manager now has an alert about it. You’ll see it on their page.',
      why: 'Numbers stay hidden in both directions.' },
    { at: '[data-tour="ai"]', side: 'left' as const, show: show.details, title: 'Too long to read? Ask for a summary', text: 'It runs only when a counsellor asks. Press the button and watch what comes back.',
      why: 'It saves reading time, and costs nothing until it’s needed.', act: { label: 'Summarise it', busy: 'Reading', run: act.summarise } },
    { at: '[data-tour="ai-note"]', side: 'left' as const, show: show.details, maybe: true, title: own ? 'It answers in their language' : 'A summary and a reply', text: 'A short summary for the counsellor, and a reply written in the student’s own language. The grey box is what it saw of the chat: no name, no number. If the AI is busy, simple rules step in and the heading says so.',
      why: 'A counsellor can help in a language they don’t speak, and the AI never learns who the student is.' },
    { at: '[data-tour="permission"]', side: 'top' as const, show: act.child, title: 'This student is 16', text: 'So every message and call is blocked until a parent agrees. Let’s ask, then be the parent and say yes.',
      why: 'India’s data law protects children, and here nobody can forget it.', act: { label: 'Ask, and be the parent', busy: 'Waiting for the parent', run: act.ask } },
    { at: '[data-tour="chat"]', side: 'top' as const, show: act.child, title: 'The parent said yes', text: 'Both steps are on record, and the message box below just opened. In real use the link goes only to the parent’s phone, so neither the child nor the counsellor can say yes for them.',
      why: 'The college can prove who agreed, and when.' },
  ] : [
    { at: '[data-tour="ai"]', side: 'left' as const, show: show.details, title: 'A summary when they want one', text: 'AI reads the chat with names and numbers taken out, then suggests a reply. A person always presses Send.',
      why: 'It saves reading time without giving away who the student is.' },
  ]),
];

export const simulatorSteps = (sendAll: Run): Step[] => [
  { at: '[data-tour="seven"]', side: 'bottom', title: 'One student, seven ways in', text: 'Web chat, WhatsApp, email, SMS, phone, video and walk-in. Send all seven as one invented student, then see where they land.',
    why: 'Students write from anywhere. A counsellor shouldn’t have to check seven apps.', act: { label: 'Send all seven', busy: 'Sending seven', run: sendAll } },
];
export const landedSteps = (show: Show): Step[] => [
  { at: '[data-tour="chat"]', side: 'top', show, title: 'All seven, one conversation', text: 'Scroll and you’ll find every one, in order. How did EduCRM know it was one person? The phone number matched each time. She gave her email in the first chat, so her later email matched too.',
    why: 'Nobody has to ask the student the same question twice.' },
];

export const teamSteps: Step[] = [
  { at: '[data-tour="pipeline"]', side: 'bottom', title: 'From first message to enrolled', text: 'Every student by stage. The ones you just made are here too. Click any name to open the conversation.',
    why: 'A team lead sees where students get stuck.' },
  { at: '[data-tour="overdue"]', side: 'top', title: 'Who has waited too long', text: 'Late students come first, counted only in office hours. Change the name on the right to hand one to someone with more room.',
    why: 'A slow reply can lose an admission, so late ones can’t hide.' },
  { at: '[data-tour="roles"]', side: 'bottom', maybe: true, title: 'Everyone sees only their part', text: 'After the tour, switch here. As a counsellor you get one person’s students, and Team and Control are gone. The server refuses them too, it doesn’t just hide them.',
    why: 'Nobody can open more than their job needs.' },
];

/** Control, top to bottom, so the page only ever scrolls one way. `tried`: this visitor's blocked message is on the list. */
export const controlSteps = (tried: boolean, act: { report: Run; check: Run }): Step[] => [
  { at: '#alerts', side: 'bottom', title: tried ? 'You were caught' : 'Blocked attempts, live',
    text: tried ? 'Find “Tried to share a private contact”. That was you, a few minutes ago.' : 'Every refused try shows up here in seconds: who, what and why.',
    why: 'The manager hears about a problem while it is happening.' },
  { at: '#staff', side: 'top', title: 'What did each person see?', text: 'Say a counsellor is leaving. The manager can ask what they looked at, then lock them out and hand over their students in one press.',
    why: 'Some leaks come from people who already have access.', act: { label: 'See one person’s report', busy: 'Opening', run: act.report } },
  { at: '[data-tour="report"]', side: 'top', maybe: true, title: 'An answer in seconds', text: 'Every student they opened, how often, and who they never contacted. Look at the yellow box: how many numbers they saw.',
    why: 'If data ever leaks, the college knows where to look.' },
  { at: '#sources', side: 'top', title: 'Which ad brings real admissions?', text: 'Each ad, poster or school fair gets its own link and QR code. A student scans it, fills in the form, and goes straight to a counsellor. Here you see how many went on to enrol.',
    why: 'The college stops paying for ads that bring names but no students.' },
  { at: '#log', side: 'top', title: 'Can the log be faked?', text: 'Everything you did on this tour is written here. Each entry is locked to the one before it. Check them all.',
    why: 'A log is only proof if nobody can quietly edit it.', act: { label: 'Check the log', busy: 'Checking', run: act.check } },
  { at: '[data-tour="chain"]', side: 'bottom', maybe: true, title: 'Every entry checked', text: 'That went through the whole log, from the first entry to yours. Change a single old one and this line names it.',
    why: 'Nobody can quietly rewrite what happened.' },
  { at: '#devices', side: 'top', title: 'Only these computers, only this network', text: 'A computer needs its own key and the office network. The manager can remove one at any time.',
    why: 'A stolen password alone opens nothing.' },
  { at: '#cost', side: 'top', title: 'What each person costs', text: 'Software, messages and calls, worked out from what was used, for this office and for one of 50. On a computer the college already owns, the software part is ₹0.',
    why: 'A college can check the price for itself.' },
  { at: '#erasure', side: 'top', title: 'A student can ask to be deleted', text: 'Staff stop seeing them at once. After the year the law asks for, their contacts, their messages and the key that opened them are destroyed.',
    why: 'Hiding someone is not deleting them. Here the data is really gone.' },
];

export const outsiderSteps: Step[] = [
  { at: '[data-tour="refusal"]', side: 'bottom', title: 'And this is everyone else', text: 'It’s open to you for judging. On a normal day, anyone outside the office gets this. This try is real, and it’s now in the log with that number.',
    why: 'That’s the whole story: every student gets helped, and nobody has to see a number.' },
];
