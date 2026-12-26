'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { time } from '@/components/desk/format';
import { btnPrimary, btnSecondary, panel } from '@/components/ui';

type Link = { name: string; who: string; url: string; at: string };

/** Stands in for the student's or parent's phone, because the messages in this build are simulated. */
export function SimulatedPhones() {
  const [links, setLinks] = useState<Link[] | null>(null);
  const load = useCallback(() => {
    apiFetch<{ links: Link[] }>('/api/app/dispatch/simulate').then((r) => setLinks(r.links)).catch(() => setLinks([]));
  }, []);
  useEffect(load, [load]);
  return (
    <section className={`${panel} w-full max-w-xl p-6 space-y-3`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[18px] leading-[28px] font-semibold">Permission links on simulated phones</h2>
        <button type="button" onClick={load} className={btnSecondary}>Refresh</button>
      </div>
      <p className="text-[13px] text-[var(--muted)]">With a real WhatsApp number, only the student or parent would get these.</p>
      {links?.length === 0 && (
        <p className="text-[14px] text-[var(--muted)]">None yet. On the desk, press “Ask for permission” for a student.</p>
      )}
      <ul className="divide-y divide-[var(--line)]">
        {links?.map((l) => (
          <li key={l.url} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]">
            <span>{l.name}{l.who === 'parent' ? '’s parent' : ''}, <span className="tabular-nums text-[var(--muted)]">{time(l.at)}</span></span>
            <a href={l.url} target="_blank" rel="noreferrer" className={btnPrimary}>Open as them</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
