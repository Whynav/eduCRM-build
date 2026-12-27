'use client';

import { useEffect, useState } from 'react';
import { ApiRequestError, demoOpen, enterDemo } from '@/client/api';
import { btnPrimary } from '@/components/ui';

/** Is the demo open? null while asking. */
export function useDemoOpen(): boolean | null {
  const [open, setOpen] = useState<boolean | null>(null);
  useEffect(() => { void demoOpen().then(setOpen); }, []);
  return open;
}

/** Goes to the real desk. If the demo is locked, the desk itself shows the refusal. */
export function OpenDesk({ label = 'Open the desk', officeTo = '/desk', to: visitorTo = '/desk', className = `${btnPrimary} h-11 px-5` }: { label?: string; to?: string; className?: string; /** Where an office computer goes: its own sign-in, if that is what is missing. */ officeTo?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function go() {
    setBusy(true); setError('');
    let to = visitorTo;
    try { if ((await enterDemo()) === 'office' && officeTo !== '/desk') to = officeTo; } catch (e) {
      if (!(e instanceof ApiRequestError) || e.payload.error === 'invalid_input') {
        setError(e instanceof ApiRequestError ? e.message : 'No connection. Check your network and try again.'); setBusy(false); return;
      }
    }
    window.location.assign(to);
  }
  return <>
    <button type="button" disabled={busy} onClick={() => void go()} className={className}>{busy ? 'Opening' : label}</button>
    {error && <p role="alert" className="w-full text-[14px] text-[var(--blocked)]">{error}</p>}
  </>;
}
