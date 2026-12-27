import type { Step } from './Tour';

/** The Desk, in the order a counsellor uses it. Phones pass `show` to bring each part forward. */
export const deskSteps = (show: { list: () => void; chat: () => void; details: () => void }): Step[] => [
  { at: '[data-tour="queue"]', side: 'right', show: show.list, title: 'Your students', text: 'Everyone who contacted the college, on any channel. Whoever needs a reply first is at the top.' },
  { at: '[data-tour="chat"]', side: 'right', show: show.chat, title: 'One conversation', text: 'Calls, WhatsApp, SMS, email, web chat, video and walk-ins all land here, in order.' },
  { at: '[data-tour="chat"] [data-tour="sealed"]', side: 'bottom', show: show.chat, title: 'The number is hidden', text: 'The student typed a number here. EduCRM sealed it before anyone could read it. Yellow always means sealed.' },
  { at: '[data-tour="contacts"]', side: 'left', show: show.details, title: 'Call without the number', text: 'Pick who to write to or call. EduCRM connects you, and the full number never reaches this screen.' },
  { at: '[data-tour="composer"]', side: 'top', show: show.chat, title: 'Reply from one box', text: 'Choose how to send it and see the price first. Web chat and browser calls are free.' },
  { at: '[data-tour="ai"]', side: 'left', show: show.details, title: 'A quick summary', text: 'AI reads the chat with names and numbers removed, then suggests a reply. A person always presses Send.' },
];

/** Control, in the order that answers a judge's questions. */
export const controlSteps: Step[] = [
  { at: '#alerts', side: 'bottom', title: 'Blocked attempts', text: 'Every refused try shows up here in seconds, with who tried and why it was refused.' },
  { at: '#staff', side: 'top', title: 'When someone leaves', text: 'One press signs them out everywhere and passes their students to the rest of the team.' },
  { at: '#import', side: 'top', title: 'Bring your own list', text: 'Load students from a spreadsheet. Numbers are sealed on the way in, and there is no way to export them.' },
  { at: '#log', side: 'top', title: 'A log that shows tampering', text: 'Every student opened and every refusal is written down. Change one old entry and the check finds it.' },
  { at: '#cost', side: 'top', title: 'What each seat costs', text: 'Software and messages, worked out from real use, for this office and for 50 people.' },
];
