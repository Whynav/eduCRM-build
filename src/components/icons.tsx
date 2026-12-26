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
  back: 'M12 4.5 6.5 10l5.5 5.5',
  send: 'M3.5 10 17 3.5 13 17l-3-5.5zM10 11.5 17 3.5',
  check: 'M4 10.5 8 14.5 16 5.5',
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return <svg viewBox="0 0 20 20" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={PATHS[name]} /></svg>;
}
/** The seal: a stamped edge with a closed ring. Used only for sealed contacts. */
export function Seal({ className = 'size-4' }: { className?: string }) {
  const edge = Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 7.4 : 9.2; return `${(10 + r * Math.cos(a)).toFixed(2)},${(10 + r * Math.sin(a)).toFixed(2)}`; }).join(' ');
  return <svg viewBox="0 0 20 20" aria-hidden className={`shrink-0 ${className}`}><polygon points={edge} fill="currentColor" /><circle cx="10" cy="10" r="4.6" fill="none" stroke="var(--surface)" strokeWidth="1.3" /><path d="M7.9 10.1 9.4 11.6 12.2 8.5" fill="none" stroke="var(--surface)" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
