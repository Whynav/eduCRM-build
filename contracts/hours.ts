// Shared by the server and the Desk, so both agree on what is late.
/** When students are answered, in India time. A message at 2 am is not late at 2:15: its 15 minutes start when the office opens. */
const OPEN = 9, CLOSE = 21, REPLY_MIN = 15, IST_MIN = 330;

export function replyDue(from: Date = new Date()): Date {
  const local = new Date(from.getTime() + IST_MIN * 60_000); // read with getUTC*, this shows India's clock
  const h = local.getUTCHours();
  if (h >= OPEN && h < CLOSE) return new Date(from.getTime() + REPLY_MIN * 60_000);
  const opens = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + (h >= CLOSE ? 1 : 0), OPEN, REPLY_MIN);
  return new Date(opens - IST_MIN * 60_000);
}
/** 10 am India time, this many days from now. */
export function tenAm(daysAhead: number, from: Date = new Date()): Date {
  const local = new Date(from.getTime() + IST_MIN * 60_000);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + daysAhead, 10) - IST_MIN * 60_000);
}
