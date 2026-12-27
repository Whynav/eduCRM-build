/** The full tour: one student's story, told from six chairs. Each page plays its own part and hands over to the next. */
export const PARTS = [
  { name: 'Student', path: '/try' },
  { name: 'Counsellor', path: '/desk' },
  { name: 'Channels', path: '/simulator' },
  { name: 'Channels', path: '/desk' }, // back on the desk, to see where all seven landed
  { name: 'Team lead', path: '/team' },
  { name: 'Manager', path: '/control' },
  { name: 'Outsider', path: '/outsider' },
] as const;
export type Part = 0 | 1 | 2 | 3 | 4 | 5 | 6;

// Kept for this tab only, and only to steer the tour. None of it decides what anyone may see.
const TOUR = 'educrm_full_tour', STUDENT = 'educrm_my_student', SEVEN = 'educrm_seven_student', TRIED = 'educrm_tried_sharing';
const get = (k: string) => { try { return window.sessionStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) window.sessionStorage.removeItem(k); else window.sessionStorage.setItem(k, v); } catch { /* the pages still work */ } };

/** Which part of the full tour is playing, or null when nobody is on it. */
export const tourPart = (): number | null => { const v = get(TOUR); return v === null ? null : Number(v); };
export const setTourPart = (part: number | null) => set(TOUR, part === null ? null : String(part));
/** The student this visitor just wrote as: an id from the guest chat, or only a name from the form. */
export const setMyStudent = (s: { id?: string; name?: string }) => set(STUDENT, JSON.stringify(s));
export const myStudent = (): { id?: string; name?: string } | null => { try { return JSON.parse(get(STUDENT) ?? 'null'); } catch { return null; } };
/** The invented student who wrote on all seven channels, by name. */
export const setSeven = (name: string) => set(SEVEN, name);
export const sevenName = () => get(SEVEN) ?? undefined;
/** This visitor tried to send their own number, so the manager's page has a line about them. */
export const setTried = () => set(TRIED, '1');
export const hasTried = () => get(TRIED) === '1';
