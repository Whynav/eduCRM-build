'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';
import type { ApiError, PerimeterStatus, Role } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';

export type Me = { user: { id: string; name: string; role: Role }; perimeter: PerimeterStatus };

/** Real status of the three locks. It only renders after the server has checked all of them. */
export function PerimeterStrip({ me, children }: { me: Me; children?: React.ReactNode }) {
  const router = useRouter();
  const locks = [['Office network', me.perimeter.siteLabel], ['This device', me.perimeter.deviceLabel], ['Signed in', me.user.name]];
  return (
    <header className="h-12 shrink-0 px-4 flex items-center gap-5 bg-[var(--ink)] text-white">
      <Link href="/desk" className="font-semibold text-[15px]">EduCRM</Link>
      <ul className="flex items-center gap-4 text-[13px] min-w-0 overflow-hidden">
        {locks.map(([k, v], i) => <li key={k} className={`${i ? 'hidden md:flex' : 'flex'} items-center gap-1.5 whitespace-nowrap`}><Icon name="check" className="size-4 text-[#7FD3B0]" /><span className="text-white/70">{k}</span><span>{v}</span></li>)}
      </ul>
      <nav className="ml-auto flex items-center gap-1 text-[13px]">{children}
        <button type="button" onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); }} className="h-9 px-3 rounded-[6px] text-white/80 hover:bg-white/10">Sign out</button>
      </nav>
    </header>
  );
}

/** Full-screen refusal: what happened, how to fix it, and the log entry. */
export function Refusal({ error }: { error: ApiError }) {
  const fix: Partial<Record<ApiError['error'], [string, string, string?, string?]>> = {
    off_network: ['You are outside the office network', 'Student data opens only on the office network. Connect to the office Wi-Fi, then try again.'],
    device_unregistered: ['This device is not registered', 'Ask your manager for a one-time code, then register this device.', '/enrol', 'Register device'],
    device_pending: ['Waiting for approval', 'Your manager needs to approve this device. Try again once they have.'],
    device_revoked: ['This device was removed', 'Ask your manager if you should still have access on it.'],
    device_mismatch: ['This sign-in belongs to another device', 'Sign in again on this device.', '/login', 'Sign in'],
    no_session: ['Please sign in', 'You are not signed in on this device.', '/login', 'Sign in'],
    session_expired: ['Please sign in again', 'You were signed out to keep student data safe.', '/login', 'Sign in'],
    view_quota: ['You have reached the hourly limit', 'You opened the most students allowed in an hour. Your manager has been told and can help.'],
  };
  const [title, body, href, action] = fix[error.error] ?? ['This was blocked', error.message];
  return (
    <main role="alert" className="min-h-dvh grid place-items-center p-6 bg-[var(--surface)]">
      <div className="max-w-md">
        <p className="text-[var(--blocked)] font-semibold">Blocked</p>
        <h1 className="mt-2 text-[28px] leading-tight font-semibold">{title}</h1>
        <p className="mt-3 text-base text-[var(--muted)]">{body}</p>
        <div className="mt-6 flex gap-3">
          {href && <Link href={href} className="h-11 px-5 inline-flex items-center rounded-[6px] bg-[var(--action)] text-white font-medium">{action}</Link>}
          <button type="button" onClick={() => location.reload()} className="h-11 px-5 rounded-[6px] border border-[var(--line)]">Try again</button>
        </div>
        {error.auditSeq && <p className="mt-8 text-[13px] text-[var(--muted)]">This attempt was logged as entry <span className="font-mono-tabular text-[var(--ink)]">{error.auditSeq}</span>.</p>}
      </div>
    </main>
  );
}

/** Names whoever took a photo of the screen. It deters; it does not prevent. */
export function Watermark({ me }: { me: Me }) {
  const url = useMemo(() => {
    const line = `${me.user.name}  ${me.perimeter.deviceLabel}  ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}`.replace(/[<>&"']/g, '');
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="460" height="230"><text x="10" y="150" transform="rotate(-18 230 115)" font-family="sans-serif" font-size="14" fill="#13201B" fill-opacity="0.055">${line}</text></svg>`)}")`;
  }, [me]);
  return <div aria-hidden className="pointer-events-none absolute inset-0 z-10" style={{ backgroundImage: url }} />;
}
