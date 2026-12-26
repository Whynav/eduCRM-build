'use client';

import Link from 'next/link';
import type { Role } from '@contracts/edu-crm';

export function StaffNav({ role, active }: { role: Role; active: 'desk' | 'team' | 'control' | 'simulator' }) {
  const linkCls = (id: string) =>
    `h-9 px-3 inline-flex items-center rounded-[6px] whitespace-nowrap ${
      active === id ? 'bg-white/15 text-white font-medium' : 'text-white/80 hover:bg-white/10'
    }`;

  return (
    <>
      <Link href="/desk" className={linkCls('desk')}>Desk</Link>
      {(role === 'team_lead' || role === 'manager') && (
        <Link href="/team" className={linkCls('team')}>Team</Link>
      )}
      {role === 'manager' && (
        <>
          <Link href="/control" className={linkCls('control')}>Control</Link>
          <Link href="/simulator" className={linkCls('simulator')}>Simulator</Link>
        </>
      )}
    </>
  );
}
