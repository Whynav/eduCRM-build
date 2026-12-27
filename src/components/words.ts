import type { DenyReason, Route } from '@contracts/edu-crm';

/** Plain words for the codes in the log. Staff and judges read these, not the code names. */
export const REASON: Record<DenyReason, string> = {
  off_network: 'Outside the office network', no_session: 'Wrong password or not signed in', session_expired: 'Sign-in had expired',
  device_unregistered: 'Unregistered device', device_pending: 'Device not approved yet', device_revoked: 'Removed device',
  device_mismatch: 'Sign-in copied to another device', bad_signature: 'Device key did not match', stale_request: 'Old request sent again',
  replayed_request: 'Copied request sent again', role_denied: 'Not allowed for this role', not_in_scope: 'Not their student',
  view_quota: 'Opened too many students', export_blocked: 'Tried to export', off_platform_contact: 'Tried to share a private contact',
  consent_required: 'No consent to contact', locked: 'Too many wrong passwords', review_only: 'Switched off for visitors',
};
const ACTION: Record<string, string> = {
  'auth.login': 'Sign in', 'device.enrol': 'Register a device', 'perimeter.check': 'Open EduCRM', 'leads.list': 'See the student list', 'leads.read': 'Open a student',
  'leads.update': 'Update a student', 'leads.export': 'Export students', 'gateway.dispatch': 'Message or call', 'simulator.send': 'Send a test event',
  'room.poll': 'Join a call', 'room.signal': 'Join a call', 'routes.list': 'See ways to contact', 'leads.pulse': 'Check for updates',
  'demo.enter': 'Enter the open demo', 'demo.view_as': 'Switch role as a visitor', 'control.sources.add': 'Add a link for an ad or fair', 'demo.outsider': 'Try to get in from outside', 'control.review.view': 'Check the demo lock', 'control.review.update': 'Open or lock the demo', 'control.leads.import': 'Import a spreadsheet', 'control.people.update': 'Change who can sign in', 'control.people.report': 'See what someone opened', 'control.channels.connect': 'Connect the SMS number', 'simulator.inbox': 'Open the simulated phones', 'ai.summarise': 'Summarise a student', 'consent.request': 'Ask for permission', 'control.erasure.run': 'Erase a student',
  'team.view': 'Open team page', 'team.assign': 'Reassign a student', 'control.audit.verify': 'Check the log', 'control.codes.create': 'Create a device code',
  'control.devices.update': 'Change a device', 'control.sites.update': 'Change office networks', 'control.alerts.resolve': 'Dismiss an alert',
};
export const actionText = (a: string) => ACTION[a] ?? (a.startsWith('control.') ? 'Open control page' : a);
export const alertTitle = (kind: string) => REASON[kind as DenyReason] ?? (kind === 'view_quota_warning' ? 'Opening many students' : kind === 'looking_not_working' ? 'Opening students, contacting almost none' : kind.replaceAll('_', ' '));
/** Refusals are stored as "code: action". Other alerts already carry a sentence. */
export const alertText = (kind: string, message: string) => (message.startsWith(`${kind}: `) ? `While trying to: ${actionText(message.slice(kind.length + 2)).toLowerCase()}` : message);
export const ROUTE: Record<Route, string> = {
  internal: 'Internal', browser: 'Browser call or video', whatsapp_in: 'WhatsApp call from student', whatsapp_out: 'WhatsApp call by us', phone: 'Phone call',
  whatsapp: 'WhatsApp message', sms: 'SMS', email: 'Email', webchat: 'Web chat', walkin: 'Walk-in',
};
