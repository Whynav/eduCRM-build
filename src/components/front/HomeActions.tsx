'use client';

import Link from 'next/link';
import { useFullTour } from '@/components/tour/Tour';
import { btnPrimary, btnSecondary, tabIdle } from '@/components/ui';
import { OpenDesk, useDemoOpen } from './OpenDesk';

const second = `${btnSecondary} h-11 px-5 bg-[var(--surface)] border border-[var(--line)]`;
const link = 'underline underline-offset-2 text-[var(--ink)]';

/** The front page's buttons. Open: the full tour, or straight into the real desk. Locked: a sample tour, and a door that refuses. */
export function HomeActions() {
  const open = useDemoOpen(), begin = useFullTour();
  return (
    <div className={`space-y-6 ${open === null ? 'invisible' : ''}`}>
      <div className="flex flex-wrap gap-3">
        {open
          ? <><button type="button" onClick={begin} className={`${btnPrimary} h-11 px-5`}>Take the tour</button><OpenDesk className={second} /></>
          : <><Link href="/tour" className={`${btnPrimary} h-11 px-5`}>Take the tour</Link><Link href="/try" className={second}>Write as a student</Link><Link href="/apply" className={`${tabIdle} h-11`}>Send an inquiry</Link></>}
      </div>
      <p className="text-[13px] leading-[20px] text-[var(--muted)] max-w-[34rem]">
        {open
          ? <>Open for judging, with made-up students. You can also <Link href="/try" className={link}>write as a student</Link>, <Link href="/apply" className={link}>send an inquiry</Link> or <Link href="/outsider" className={link}>see what an outsider gets</Link>.</>
          : <>Staff: <Link href="/desk" className={link}>try to open the desk</Link> from here. Outside the office, it refuses and logs you.</>}
      </p>
    </div>
  );
}
