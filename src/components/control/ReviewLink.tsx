'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { day, time } from '@/components/desk/format';
import { btnDanger, btnPrimary, btnSecondary, panel } from '@/components/ui';

type State = { available: boolean; link: { used: number; most: number; until: string } | null };

/** One link for the people reviewing the demo. Shown once, because only its hash is kept. */
export function ReviewLink({ busy, act }: { busy: boolean; act: (fn: () => Promise<void>) => Promise<void> }) {
  const [state, setState] = useState<State | null>(null);
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => apiFetch<State>('/api/app/control/review').then(setState).catch(() => undefined), []);
  useEffect(() => { void load(); }, [load]);
  if (!state?.available) return null;

  const change = (action: 'new' | 'off') => act(async () => {
    const r = await apiFetch<{ path: string | null }>('/api/app/control/review', { method: 'POST', body: { action } });
    setUrl(r.path ? window.location.origin + r.path : ''); setCopied(false);
    await load();
  });

  return (
    <section id="review" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-[34rem]">
          <h2 className="text-[18px] leading-[28px] font-semibold">Reviewer link</h2>
          <p className="text-[13px] leading-[20px] text-[var(--muted)]">
            {state.link
              ? `On until ${day(state.link.until)}, ${time(state.link.until)}. Opened in ${state.link.used} of ${state.link.most} browsers.`
              : 'Lets the event’s reviewers in from their own network, with test data only. Everyone else stays blocked.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {state.link && <button type="button" disabled={busy} onClick={() => void change('off')} className={btnDanger}>Switch off</button>}
          <button type="button" disabled={busy} onClick={() => { if (!state.link || window.confirm('This switches off the link you already shared. Make a new one?')) void change('new'); }} className={btnSecondary}>
            {state.link ? 'Replace link' : 'Make link'}
          </button>
        </div>
      </div>
      {url && (
        <div className="p-4 rounded-[var(--r-block)] bg-[var(--bg)] flex flex-wrap items-center gap-3">
          <p className="flex-1 min-w-[200px] text-[14px] font-medium break-all">{url}</p>
          <button type="button" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))} className={btnPrimary}>{copied ? 'Copied' : 'Copy link'}</button>
          <p className="w-full text-[13px] text-[var(--muted)]">Copy it now. It isn’t shown again.</p>
        </div>
      )}
    </section>
  );
}
