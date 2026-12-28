'use client';

import Link from 'next/link';
import type { Role } from '@contracts/edu-crm';
import { tabActive, tabIdle } from '@/components/ui';

export function StaffNav({ role, active }: { role: Role; active: 'desk' | 'team' | 'control' | 'simulator' }) {
  const cls = (id: string) => (active === id ? tabActive : tabIdle);

  return (
    <>
      <Link href="/desk" className={cls('desk')}>Desk</Link>
      {(role === 'team_lead' || role === 'manager') && (
        <Link href="/team" className={cls('team')}>Team</Link>
      )}
      {role === 'manager' && (
        <>
          <Link href="/control" className={cls('control')}>Control</Link>
          {/* In the bar's right side on anything wider than a phone. */}
          <Link href="/simulator" className={`${cls('simulator')} md:hidden`}>Try channels</Link>
        </>
      )}
    </>
  );
}
