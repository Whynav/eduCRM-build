/** One small line set, drawn on a 20px grid. */
const PATHS = {
  phone: 'M6.2 3.5 8 7.2 6.4 8.6a9 9 0 0 0 5 5l1.4-1.6 3.7 1.8v2.4c0 .7-.6 1.3-1.3 1.3A12.7 12.7 0 0 1 2.5 4.8c0-.7.6-1.3 1.3-1.3h2.4Z',
  video: 'M3 5.5h9.5v9H3zM12.5 9l4.5-2.5v7L12.5 11',
  whatsapp: 'M3.5 16.5l1-3.2A6.8 6.8 0 1 1 7 15.6l-3.5.9ZM7.8 7.5c0 2.6 2.1 4.7 4.7 4.7',
  sms: 'M3 4.5h14v9H9l-3.5 3v-3H3z',
  email: 'M3 5h14v10H3zM3 5.5l7 5.5 7-5.5',
  webchat: 'M3 4h11v7H8l-3 2.5V11H3zM16.5 8v6.5H15V17l-3-2.5H9.5',
  walkin: 'M5 17V3.5h8V17M3 17h14M10.5 10v.5',
  system: 'M4 10h12',
  search: 'M9 14.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM13 13l4 4',
  down: 'M5 7.5 10 12.5l5-5',
  filter: 'M3.5 5.5h13M6 10h8M8.5 14.5h3',
  back: 'M12 4.5 6.5 10l5.5 5.5',
  send: 'M3.5 10 17 3.5 13 17l-3-5.5zM10 11.5 17 3.5',
  check: 'M4 10.5 8 14.5 16 5.5',
  lock: 'M6 9V6.8a4 4 0 0 1 8 0V9M4.5 9h11v7.5h-11zM10 12v1.8',
  shield: 'M10 2.8 16 5.2v4.6c0 3.7-2.6 6.4-6 7.4-3.4-1-6-3.7-6-7.4V5.2zM7.6 10.1l1.7 1.7 3.2-3.4',
  clock: 'M10 3.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6ZM10 6.2V10l2.6 1.5',
  sparkle: 'M10 3l1.6 4.4L16 9l-4.4 1.6L10 15l-1.6-4.4L4 9l4.4-1.6zM15.5 3.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={PATHS[name]} /></svg>;
}
/** Kept for compatibility; sealed contacts now use the lock icon per DESIGN.md. */
export function Seal({ className = 'size-4' }: { className?: string }) {
  return <Icon name="lock" className={className} />;
}
