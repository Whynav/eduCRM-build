'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { btnPrimary, btnSecondary, panel } from '@/components/ui';

type State = { available: boolean; open: boolean; visitors: number };

/** One switch: anyone can look around, or only the office computers get in. */
export function DemoLock({ busy, act, say }: { busy: boolean; act: (fn: () => Promise<void>) => Promise<void>; say: (text: string) => void }) {
  const [state, setState] = useState<State | null>(null);
  const load = useCallback(() => apiFetch<State>('/api/app/control/review').then(setState).catch(() => undefined), []);
  useEffect(() => { void load(); }, [load]);
  if (!state?.available) return null;

  const change = (action: 'open' | 'lock') => act(async () => {
    const { out } = await apiFetch<{ out: number }>('/api/app/control/review', { method: 'POST', body: { action } });
    await load();
    say(action === 'open' ? 'Open. Anyone with the website link can look around.' : `Locked. ${out === 0 ? 'Nobody else was in.' : `${out} ${out === 1 ? 'browser was' : 'browsers were'} put out.`}`);
  });

  return (
    <section id="lock" className={`${panel} p-6 flex flex-wrap items-center justify-between gap-4 scroll-mt-20`}>
      <div className="max-w-[36rem]">
        <h2 className="text-[18px] leading-[28px] font-semibold">{state.open ? 'Open for judging' : 'Locked'}</h2>
        <p className="text-[13px] leading-[20px] text-[var(--muted)]">
          {state.open
            ? `Anyone with the website link can look around, with made-up students. ${state.visitors} ${state.visitors === 1 ? 'browser has' : 'browsers have'} come in so far.`
            : 'Only registered office computers on the office network get in.'}
        </p>
      </div>
      {state.open
        ? <button type="button" disabled={busy} onClick={() => void change('lock')} className={btnPrimary}>Lock now</button>
        : <button type="button" disabled={busy} onClick={() => void change('open')} className={btnSecondary}>Open for judging</button>}
    </section>
  );
}
