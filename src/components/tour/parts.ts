/** The full tour: one student's story, told from six chairs. Each page plays its own part and hands over to the next. */
export const PARTS = [
  { name: 'Student', path: '/try' },
  { name: 'Counsellor', path: '/desk' },
  { name: 'Channels', path: '/simulator' },
  { name: 'Team lead', path: '/team' },
  { name: 'Manager', path: '/control' },
  { name: 'Outsider', path: '/outsider' },
] as const;
export type Part = 0 | 1 | 2 | 3 | 4 | 5;

// Kept for this tab only, and only to steer the tour. None of it decides what anyone may see.
const TOUR = 'educrm_full_tour', STUDENT = 'educrm_my_student';
const get = (k: string) => { try { return window.sessionStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string | null) => { try { if (v === null) window.sessionStorage.removeItem(k); else window.sessionStorage.setItem(k, v); } catch { /* the pages still work */ } };

export const onFullTour = () => get(TOUR) === '1';
export const setFullTour = (on: boolean) => set(TOUR, on ? '1' : null);
/** The student this visitor just wrote as: an id from the guest chat, or only a name from the form. */
export const setMyStudent = (s: { id?: string; name?: string }) => set(STUDENT, JSON.stringify(s));
export const myStudent = (): { id?: string; name?: string } | null => { try { return JSON.parse(get(STUDENT) ?? 'null'); } catch { return null; } };
