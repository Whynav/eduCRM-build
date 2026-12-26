import type { AgeBand } from '@contracts/edu-crm.ts';

/** Turns a date of birth into a band. The date itself is never stored. */
export function ageBandFrom(dob: string, today = new Date()): AgeBand {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return 'unknown';
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const born = new Date(Date.UTC(y, mo - 1, d));
  if (born.getUTCMonth() !== mo - 1 || born.getTime() > today.getTime() || y < 1920) return 'unknown';
  return Date.UTC(y + 18, mo - 1, d) <= today.getTime() ? 'adult' : 'minor';
}
