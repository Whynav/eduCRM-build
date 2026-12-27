import type { Step } from './Tour';

type Show = () => void | Promise<void>;

/** The Desk, in the order a counsellor uses it. `own`: the open student is the one this visitor just wrote as. */
export const deskSteps = (show: { list: Show; chat: Show; details: Show; child?: Show }, own = false): Step[] => [
  { at: '[data-tour="queue"]', side: 'right', show: show.list, title: own ? 'You’re in this list' : 'Every student, in order',
    text: 'Everyone who contacted the college is here, whoever needs a reply first at the top. Each is given to a counsellor by course, language and who has the least to do.',
    why: 'Nobody waits for someone to notice them.' },
  { at: '[data-tour="chat"] [data-tour="sealed"]', side: 'bottom', show: show.chat, maybe: true, title: own ? 'Your number, sealed' : 'The number is hidden',
    text: own ? 'This is your message. You wrote the number in words, and EduCRM still caught it before anyone could read it.' : 'The student typed a number here. EduCRM sealed it before anyone could read it.',
    why: 'Staff can’t copy, sell or walk out with a number they never saw.' },
  { at: '[data-tour="contacts"]', side: 'left', show: show.details, title: 'Call without the number', text: 'The counsellor picks who to call or write to. EduCRM makes the connection.',
    why: 'They do the whole job, and the full number never reaches this screen.' },
  { at: '[data-tour="composer"]', side: 'top', show: show.chat, title: 'One box for every reply', text: 'Pick WhatsApp, SMS, email, web chat or a call, and see the price before sending. Web chat and browser calls are free.',
    why: 'The cheapest way is always in sight, so the cost stays low.' },
  { at: '[data-tour="ai"]', side: 'left', show: show.details, title: 'A summary when they want one', text: 'AI reads the chat with names and numbers taken out, then suggests a reply. A person always presses Send.',
    why: 'It saves reading time without giving away who the student is.' },
  ...(show.child ? [{ at: '[data-tour="permission"]', side: 'top' as const, show: show.child, title: 'Under 18? A parent decides', text: 'This student is under 18, so messages and calls are blocked until a parent agrees.',
    why: 'India’s data law protects children, and here nobody can forget it.' }] : []),
];

export const simulatorSteps: Step[] = [
  { at: '[data-tour="seven"]', side: 'bottom', title: 'One student, seven ways in', text: 'Web chat, WhatsApp, email, SMS, phone, video and walk-in. Press Send all seven after the tour, and watch them land in one conversation.',
    why: 'A counsellor never has to check seven apps or ask the same question twice.' },
  { at: '[data-tour="one"]', side: 'top', title: 'Test any message', text: 'This sends a message as a student would. It goes through the same checks as a real one, and is always marked as simulated.',
    why: 'You can test every channel here without bothering a real student.' },
];

export const teamSteps: Step[] = [
  { at: '[data-tour="pipeline"]', side: 'bottom', title: 'From first message to enrolled', text: 'Every student by stage. Click a name to open their conversation.',
    why: 'A team lead sees where students get stuck.' },
  { at: '[data-tour="overdue"]', side: 'top', title: 'Who has waited too long', text: 'Late students come first. Change the name on the right to hand one to someone else.',
    why: 'A slow reply can lose an admission, so late ones can’t hide.' },
  { at: '[data-tour="load"]', side: 'top', title: 'Who has room to help', text: 'How many students each counsellor has, and how many are late.',
    why: 'Work gets shared fairly before anyone falls behind.' },
];

/** Control, top to bottom, so the page only ever scrolls one way. */
export const controlSteps: Step[] = [
  { at: '#alerts', side: 'bottom', title: 'Blocked attempts, live', text: 'Every refused try shows up here in seconds: who, what and why.',
    why: 'The manager hears about a problem while it is happening.' },
  { at: '#staff', side: 'top', title: 'What did each person see?', text: 'See every student a person opened. If someone is leaving, one press signs them out everywhere and hands over their students.',
    why: 'Some leaks come from people who already have access.' },
  { at: '#import', side: 'top', title: 'Bring your own list', text: 'Load students from a spreadsheet. Numbers are sealed on the way in, and there is no export.',
    why: 'A college can switch over without its data leaking on the way out.' },
  { at: '#log', side: 'top', title: 'A log that shows tampering', text: 'Every student opened and every refusal is written down. Each entry is locked to the one before it.',
    why: 'If someone changes an old entry, the check finds it.' },
  { at: '#devices', side: 'top', title: 'Only these computers, only this network', text: 'A computer needs its own key and the office network. The manager can remove one at any time.',
    why: 'A stolen password alone opens nothing.' },
  { at: '#cost', side: 'top', title: 'What each person costs', text: 'Software, messages and calls, worked out from what was used, for this office and for one of 50.',
    why: 'A college can check the price for itself.' },
  { at: '#erasure', side: 'top', title: 'A student can ask to be deleted', text: 'Staff stop seeing them at once. After the year the law asks for, their contacts, their messages and the key that opened them are destroyed.',
    why: 'Hiding someone is not deleting them. Here the data is really gone.' },
];

export const outsiderSteps: Step[] = [
  { at: '[data-tour="refusal"]', side: 'bottom', title: 'And this is everyone else', text: 'It’s open to you for judging. On a normal day, anyone outside the office gets this. This try is real, and it’s now in the log with that number.',
    why: 'That’s the whole story: every student gets helped, and nobody has to see a number.' },
];
