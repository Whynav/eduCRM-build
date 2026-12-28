/** Shared class sets built strictly from tokens.css. One source of truth for buttons, tabs, fields and panels. */

export const panel =
  'bg-[var(--surface)] rounded-[var(--r-panel)] shadow-[var(--shadow-panel)]';

export const block =
  'rounded-[var(--r-block)]';

export const btnPrimary =
  'h-10 px-4 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--action)] text-[var(--on-action)] text-[14px] font-medium hover:bg-[var(--action-hover)] active:scale-[0.98] disabled:opacity-45 transition-[background-color,transform] duration-150 whitespace-nowrap';

export const btnSecondary =
  'h-10 px-4 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--bg)] text-[var(--ink)] text-[14px] font-medium hover:bg-[var(--tint)] active:scale-[0.98] disabled:opacity-45 transition-[background-color,transform] duration-150 whitespace-nowrap';

export const btnDanger =
  'h-10 px-4 inline-flex items-center justify-center gap-2 rounded-full bg-[var(--surface)] border border-[var(--line)] text-[var(--blocked)] text-[14px] font-medium hover:bg-[var(--blocked-bg)] active:scale-[0.98] disabled:opacity-45 transition-[background-color,transform] duration-150 whitespace-nowrap';

export const btnIcon =
  'size-10 inline-flex items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] hover:bg-[var(--tint)] active:scale-[0.98] disabled:opacity-45 transition-[background-color,transform] duration-150 shrink-0';

export const tabActive =
  'h-9 px-4 inline-flex items-center justify-center rounded-full bg-[var(--surface)] text-[var(--ink)] text-[14px] font-medium shadow-[var(--shadow-panel)] whitespace-nowrap';

export const tabIdle =
  'h-9 px-4 inline-flex items-center justify-center rounded-full text-[var(--muted)] text-[14px] font-medium hover:text-[var(--ink)] hover:bg-[var(--tint)] transition-colors duration-150 whitespace-nowrap';

/** A setting with a few choices, joined in one track so it can't be mistaken for page tabs. */
export const segments =
  'inline-flex items-center rounded-full bg-[var(--tint)] p-0.5';

export const segmentActive =
  'h-9 px-3.5 inline-flex items-center justify-center rounded-full bg-[var(--ink)] text-[var(--on-action)] text-[13px] font-medium whitespace-nowrap';

export const segmentIdle =
  'h-9 px-3.5 inline-flex items-center justify-center rounded-full text-[var(--muted)] text-[13px] font-medium hover:text-[var(--ink)] transition-colors duration-150 whitespace-nowrap';

export const tabDarkActive =
  'h-9 px-2.5 xl:px-3.5 inline-flex items-center justify-center rounded-full bg-[var(--ink)] text-[var(--on-action)] text-[13px] font-medium whitespace-nowrap';

export const tabDarkIdle =
  'h-9 px-2.5 xl:px-3.5 inline-flex items-center justify-center rounded-full text-[var(--muted)] text-[13px] font-medium hover:bg-[var(--tint)] hover:text-[var(--ink)] transition-colors duration-150 whitespace-nowrap';

export const field =
  'h-10 px-3.5 rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] text-[var(--ink)] text-[14px]';

export const fieldSelect =
  'h-10 px-3.5 rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] text-[14px] font-medium hover:bg-[var(--tint)] transition-colors duration-150';
