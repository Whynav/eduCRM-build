'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { btnPrimary, btnSecondary } from '@/components/ui';
import { PARTS, setTourPart, tourPart, type Part } from './parts';

export type Step = {
  /** Finds elements marked data-tour="…" or by id. The last match is used. */
  at: string; title: string; text: string; why: string; side?: 'top' | 'right' | 'bottom' | 'left';
  /** Gets the page ready: opens the right student, or brings a part forward on a phone. */
  show?: () => void | Promise<void>;
  /** Not every student has this. Don't wait long for it; go past it. */
  maybe?: boolean;
  /** Something real to press. The card's main button does it on the page, and the next card shows what happened. */
  act?: { label: string; busy: string; run: () => Promise<void> };
};

const find = (at: string) => [...document.querySelectorAll<HTMLElement>(at)].filter((e) => e.getClientRects().length).at(-1);
const settled = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
/** Waits for something the tour set off, for as long as a person would. */
export async function until(done: () => unknown, ms = 20_000): Promise<void> {
  for (const end = Date.now() + ms; !done(); await new Promise((r) => setTimeout(r, 100))) if (Date.now() > end) throw new Error('nothing happened');
}
async function appears(s: Step) {
  for (let i = 0; i < (s.maybe ? 6 : 40); i++) { if (find(s.at)) return true; await new Promise((r) => setTimeout(r, 75)); }
  return false;
}

/**
 * One engine for every page. The Tour button plays this page's part. On the full tour a page starts its part once it is `ready`,
 * then moves on to the next page. Nothing starts unless someone asked for it.
 */
export function useTour(steps: Step[], { part, ready = false, count, before, onEnd }: { part?: Part; /** When one part is spread over two pages: how many cards came before, and how many in all. */ count?: [number, number]; ready?: boolean; before?: () => Promise<void>; onEnd?: (finished: boolean) => void } = {}) {
  const router = useRouter();
  const running = useRef<Driver | null>(null);
  const busy = useRef(false);
  const latest = useRef({ steps, count, before, onEnd });
  useEffect(() => { latest.current = { steps, count, before, onEnd }; });
  useEffect(() => () => { const d = running.current; running.current = null; d?.destroy(); }, []);

  const start = useCallback(async () => {
    if (running.current || busy.current) return;
    busy.current = true;
    try {
      const { driver } = await import('driver.js');
      await latest.current.before?.();
      const list = latest.current.steps, full = part !== undefined && tourPart() !== null, next = full ? PARTS[part + 1] : undefined;
      const [before, all] = full && latest.current.count ? latest.current.count : [0, list.length];
      const later = full ? PARTS.findIndex((p, i) => i > part && p.name !== PARTS[part].name) : -1; // skipping leaves the whole part, both pages
      if (full) setTourPart(part);
      const pressed = new Set<number>();
      let finished = false, moving = false;
      const show = async (i: number) => { let p: void | Promise<void> = undefined; const f = latest.current.steps[i]?.show ?? list[i].show; if (f) { flushSync(() => { p = f(); }); await p; await settled(); } return appears(list[i]); };
      const onward = (to: number) => { moving = true; d.destroy(); setTourPart(to); router.push(PARTS[to].path); };
      const go = async (i: number, way: 1 | -1) => {
        if (moving) return;
        moving = true;
        try {
          while (i >= 0 && i < list.length && !(await show(i))) i += way;
          if (running.current !== d) return; // closed while a student was opening
        } finally { moving = false; }
        if (i < 0) return;
        if (i < list.length) { d.moveTo(i); return; }
        if (next) return onward(part! + 1);
        finished = true; d.destroy();
      };
      const forward = async () => {
        const i = d.getActiveIndex() ?? 0, act = latest.current.steps[i]?.act ?? list[i].act;
        if (moving) return;
        if (act && !pressed.has(i)) {
          const b = document.querySelector<HTMLButtonElement>('.driver-popover-next-btn');
          if (b) { b.textContent = act.busy; b.disabled = true; }
          moving = true;
          try { await act.run(); pressed.add(i); } catch { /* the next card is passed over if there is nothing to show */ } finally { moving = false; }
          if (running.current !== d) return;
          await settled();
        }
        void go(i + 1, 1);
      };
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const watch = new ResizeObserver(() => { if (!moving) d.refresh(); });
      const d: Driver = driver({
        animate: !still, duration: 200, smoothScroll: false, overlayColor: '#0a0a0a', overlayOpacity: 0.26, stagePadding: 10, stageRadius: 24,
        popoverOffset: 12, popoverClass: 'tour', overlayClickBehavior: 'none', disableActiveInteraction: true, showProgress: true,
        nextBtnText: 'Next', prevBtnText: 'Back', closeBtnLabel: 'Close the tour', doneBtnText: next ? 'Next page' : full ? 'Now try to break it' : 'Done',
        steps: list.map((s, i) => ({
          element: () => find(s.at) ?? document.body,
          popover: {
            title: s.title, popoverClass: s.act ? 'tour tour-act' : 'tour', description: `${s.text}<span class="tour-why">${s.why}</span>`, side: s.side, align: 'start' as const,
            progressText: `${full ? `${PARTS[part].name}, ` : ''}${before + i + 1} of ${all}`,
            onPopoverRender: (p: { wrapper: HTMLElement; nextButton: HTMLButtonElement }) => {
              if (s.act && !pressed.has(i)) p.nextButton.textContent = s.act.label;
              if (later < 0 || i === list.length - 1) return;
              const b = document.createElement('button');
              b.type = 'button'; b.className = 'tour-skip'; b.textContent = `Skip to ${PARTS[later].name.toLowerCase()}`; b.onclick = () => { if (!moving) onward(later); };
              p.wrapper.append(b);
            },
          },
        })),
        onNextClick: () => void forward(),
        onPrevClick: () => void go((d.getActiveIndex() ?? 0) - 1, -1),
        onDestroyed: () => {
          watch.disconnect();
          const mine = running.current === d;
          running.current = null;
          if (!mine || moving) return; // going to another page, not leaving the tour
          if (full) setTourPart(null);
          latest.current.onEnd?.(finished);
          if (full && finished) router.push('/explore');
        },
      });
      running.current = d;
      let first = 0;
      while (first < list.length && !(await show(first))) first++;
      if (first === list.length || running.current !== d) { running.current = null; watch.disconnect(); if (first === list.length && next) { setTourPart(part! + 1); router.push(next.path); } return; }
      d.drive(first);
      watch.observe(document.body);
    } finally { busy.current = false; }
  }, [part, router]);

  useEffect(() => { if (ready && part !== undefined && tourPart() !== null) void start(); }, [ready, part, start]);
  return start;
}

const OFFERED = 'educrm_tour_offered';
const offered = () => { try { window.localStorage.setItem(OFFERED, '1'); } catch { /* offered again next time */ } };

/** Starts the full tour from its first page. */
export function useFullTour() {
  const router = useRouter();
  return () => { offered(); setTourPart(0); router.push(PARTS[0].path); };
}

/** A slim row that offers the tour once. It takes its own space, so it never covers anything. */
export function TourOffer() {
  const [open, setOpen] = useState(false);
  const begin = useFullTour();
  useEffect(() => { try { setOpen(!window.localStorage.getItem(OFFERED) && tourPart() === null); } catch { setOpen(true); } }, []);
  if (!open) return null;
  const done = () => { offered(); setOpen(false); };
  return (
    <TourRow text="New here? Follow one student through every page. You press the buttons. It takes about four minutes.">
      <button type="button" onClick={begin} className={btnPrimary}>Start the tour</button>
      <button type="button" onClick={done} className={`${btnSecondary} bg-transparent`}>Not now</button>
    </TourRow>
  );
}

export function TourRow({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div role="status" className="appear shrink-0 mx-3 mb-3 pl-5 pr-3 py-2.5 rounded-[var(--r-block)] bg-[var(--surface)] shadow-[var(--shadow-panel)] flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="text-[14px] font-medium">{text}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
