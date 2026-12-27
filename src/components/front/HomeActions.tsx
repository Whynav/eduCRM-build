'use client';

import Link from 'next/link';
import { btnPrimary, btnSecondary, tabIdle } from '@/components/ui';
import { OpenDesk, useDemoOpen } from './OpenDesk';

const second = `${btnSecondary} h-11 px-5 bg-[var(--surface)] border border-[var(--line)]`;

/** The front page's buttons. Open: walk into the real desk. Locked: a sample tour, and a door that refuses. */
export function HomeActions() {
  const open = useDemoOpen();
  return (
    <div className={`space-y-6 ${open === null ? 'invisible' : ''}`}>
      <div className="flex flex-wrap gap-3">
        {open ? <OpenDesk /> : <Link href="/tour" className={`${btnPrimary} h-11 px-5`}>Take the tour</Link>}
        <Link href="/try" className={second}>Write as a student</Link>
        <Link href="/apply" className={`${tabIdle} h-11`}>Send an inquiry</Link>
      </div>
      <p className="text-[13px] leading-[20px] text-[var(--muted)]">
        {open
          ? <>The desk is open for judging, with made-up students. <Link href="/outsider" className="underline underline-offset-2 text-[var(--ink)]">See what an outsider normally gets</Link>.</>
          : <>Staff: <Link href="/desk" className="underline underline-offset-2 text-[var(--ink)]">try to open the desk</Link> from here. Outside the office, it refuses and logs you.</>}
      </p>
    </div>
  );
}
