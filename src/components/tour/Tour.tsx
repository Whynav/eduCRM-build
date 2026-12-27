'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import type { Driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { btnPrimary, btnSecondary } from '@/components/ui';

export type Step = {
  /** Finds elements marked data-tour="…" or by id. The last match is used. */
  at: string; title: string; text: string; side?: 'top' | 'right' | 'bottom' | 'left';
  /** On a phone only one part of the desk shows at a time, so a step can bring its part forward first. */
  show?: () => void;
};

const find = (at: string) => [...document.querySelectorAll<HTMLElement>(at)].at(-1);
const settled = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/** One tour engine for the public page, the Desk and Control. Nothing starts by itself. */
export function useTour(steps: Step[], onEnd?: (finished: boolean) => void) {
  const running = useRef<Driver | null>(null);
  const latest = useRef({ steps, onEnd });
  useEffect(() => { latest.current = { steps, onEnd }; });
  useEffect(() => () => running.current?.destroy(), []);

  return useCallback(async () => {
    if (running.current) return;
    const { driver } = await import('driver.js');
    const list = latest.current.steps.filter((s) => find(s.at));
    if (!list.length) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const show = async (i: number) => { const s = latest.current.steps.find((x) => x.at === list[i].at); if (s?.show) { flushSync(s.show); await settled(); } };
    let finished = false;
    const go = async (i: number) => {
      if (i >= list.length) { finished = true; d.destroy(); return; }
      if (i < 0) return;
      await show(i); d.moveTo(i);
    };
    const d: Driver = driver({
      animate: !still, duration: 200, smoothScroll: false, overlayColor: '#0a0a0a', overlayOpacity: 0.26, stagePadding: 10, stageRadius: 24,
      popoverOffset: 12, popoverClass: 'tour', overlayClickBehavior: 'none', disableActiveInteraction: true, showProgress: true,
      progressText: '{{current}} of {{total}}', nextBtnText: 'Next', prevBtnText: 'Back', doneBtnText: 'Done', closeBtnLabel: 'Close the tour',
      steps: list.map((s) => ({ element: () => find(s.at)!, popover: { title: s.title, description: s.text, side: s.side, align: 'start' } })),
      onNextClick: () => void go((d.getActiveIndex() ?? 0) + 1),
      onPrevClick: () => void go((d.getActiveIndex() ?? 0) - 1),
      onDestroyed: () => { running.current = null; latest.current.onEnd?.(finished); },
    });
    running.current = d;
    await show(0);
    d.drive();
  }, []);
}

/** A slim row that offers the tour once. It takes its own space, so it never covers anything. */
export function TourOffer({ id, onStart }: { id: string; onStart: () => void }) {
  const key = `educrm_tour_${id}`;
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setOpen(!window.localStorage.getItem(key)); } catch { setOpen(true); } }, [key]);
  if (!open) return null;
  const done = () => { try { window.localStorage.setItem(key, '1'); } catch { /* offered again next time */ } setOpen(false); };
  return (
    <TourRow text="New here? See how it works in one minute.">
      <button type="button" onClick={() => { flushSync(done); onStart(); }} className={btnPrimary}>Start tour</button>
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
