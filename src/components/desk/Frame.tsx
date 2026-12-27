'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { enterDemo, getStoredDeviceId } from '@/client/api';
import { OpenDesk, useDemoOpen } from '@/components/front/OpenDesk';
import type { ApiError, PerimeterStatus, Role } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';
import { btnPrimary, btnSecondary, tabIdle } from '@/components/ui';

export type Me = { user: { id: string; name: string; role: Role }; perimeter: PerimeterStatus; review?: boolean };

/** Light top bar on the grey page. Shows the real office network, device and signed-in name from the server. */
export function PerimeterStrip({ me, onTour, children }: { me: Me; onTour?: () => void; children?: React.ReactNode }) {
  const router = useRouter();
  const facts = me.review ? 'Visitor, made-up students' : [me.perimeter.siteLabel, me.perimeter.deviceLabel, me.user.name].filter(Boolean).join(', ');
  return (<>
    <header className="h-14 shrink-0 px-4 lg:px-6 flex items-center gap-3 md:gap-5 bg-[var(--bg)] text-[var(--ink)]">
      <Link href="/desk" className="font-semibold text-[16px] tracking-[-0.02em] shrink-0">EduCRM</Link>
      <nav className="flex items-center gap-1 min-w-0 overflow-x-auto py-1 -my-1 px-0.5 [scrollbar-width:none]">{children}</nav>
      <div className="ml-auto flex items-center gap-3 shrink-0">
        <span className="hidden md:inline-flex items-center gap-1.5 text-[13px] text-[var(--muted)] truncate max-w-[360px]" title={facts}>
          <Icon name="shield" className="size-4 text-[var(--muted)]" />
          <span className="truncate">{facts}</span>
        </span>
        {onTour && <button type="button" onClick={onTour} className={`${tabIdle} shrink-0`}>Tour</button>}
        {/* A visitor has no password to come back with. */}
        {!me.review && <button
          type="button"
          onClick={async () => { await fetch('/api/auth/logout', { method: 'POST' }); router.push('/login'); }}
          className={`${tabIdle} shrink-0`}
        >
          Sign out
        </button>}
      </div>
    </header>
    {me.review && (
      <p className="shrink-0 px-4 lg:px-6 pb-2.5 -mt-1 text-[13px] leading-[20px] text-[var(--muted)]">
        Open for judging. Normally only registered office computers get in. <Link href="/outsider" className="underline underline-offset-2 text-[var(--ink)]">See what an outsider gets</Link>
      </p>
    )}
  </>);
}

/** Full-screen refusal: red word "Blocked", what happened, how to fix it, and the log entry number. */
export function Refusal({ error, outsider }: { error: ApiError; /** Shown on purpose to a visitor. */ outsider?: boolean }) {
  const open = useDemoOpen();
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
  const signIn = error.error === 'no_session' || error.error === 'session_expired';
  // While the demo is open, nobody should meet this screen by accident: walk in once, and show it only if that didn't help.
  const [trying, setTrying] = useState(true);
  useEffect(() => {
    if (open === null) return;
    const key = 'educrm_walked_in', may = open && !outsider && (['off_network', 'device_unregistered', 'device_revoked'].includes(error.error) || (signIn && !getStoredDeviceId()));
    let recent = true;
    try { recent = Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 20_000; if (may && !recent) sessionStorage.setItem(key, String(Date.now())); } catch { /* then show the screen */ }
    if (!may || recent) { setTrying(false); return; }
    enterDemo().then(() => window.location.reload()).catch(() => setTrying(false));
  }, [open, outsider, error.error, signIn]);
  const door = open && ['off_network', 'device_unregistered', 'device_revoked', 'no_session', 'session_expired', 'device_mismatch'].includes(error.error);
  const [title, body, href, action] = fix[error.error] ?? ['This was blocked', error.message];
  if (trying && !outsider) return <main className="min-h-dvh bg-[var(--surface)]" role="status" aria-label="Checking" />;
  return (
    <main role="alert" className="min-h-dvh grid place-items-center p-6 bg-[var(--surface)]">
      <div data-tour="refusal" className="max-w-md space-y-3">
        <p className="inline-flex items-center gap-1.5 text-[var(--blocked)] font-semibold text-[14px]">
          <Icon name="lock" className="size-4" />
          Blocked
        </p>
        <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">{title}</h1>
        <p className="text-[16px] leading-[24px] text-[var(--muted)]">{body}</p>
        <div className="pt-3 flex flex-wrap gap-3">
          {door && <OpenDesk label={outsider ? 'Back to the open demo' : 'Enter the open demo'} officeTo={signIn ? '/login' : '/desk'} />}
          {href && !outsider && <Link href={href} className={`${door ? btnSecondary : btnPrimary} h-11 px-5`}>{action}</Link>}
          <button type="button" onClick={() => location.reload()} className={`${btnSecondary} h-11 px-5`}>Try again</button>
        </div>
        {error.auditSeq && (
          <p className="pt-6 text-[13px] text-[var(--muted)]">
            This attempt was logged as entry <span className="tabular-nums text-[var(--ink)] font-medium">{error.auditSeq}</span>.
          </p>
        )}
      </div>
    </main>
  );
}

/** Names whoever took a photo of the screen. It deters; it does not prevent. */
export function Watermark({ me }: { me: Me }) {
  const url = useMemo(() => {
    const line = `${me.user.name}  ${me.perimeter.deviceLabel}  ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}`.replace(/[<>&"']/g, '');
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="460" height="230"><text x="10" y="150" transform="rotate(-18 230 115)" font-family="sans-serif" font-size="14" fill="#0a0a0a" fill-opacity="0.06">${line}</text></svg>`)}")`;
  }, [me]);
  return <div aria-hidden className="pointer-events-none absolute inset-0 z-10 rounded-[var(--r-panel)] overflow-hidden" style={{ backgroundImage: url }} />;
}
