'use client';

import { use, useState } from 'react';
import { ApiRequestError, enterReview } from '@/client/api';
import { btnPrimary, panel } from '@/components/ui';

/** Waits for a press, so a link preview in a mail app never uses up a place. */
export default function ReviewPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function open() {
    setBusy(true); setError('');
    try { await enterReview(code); window.location.assign('/desk'); }
    catch (e) { setError(e instanceof ApiRequestError ? e.message : 'No connection. Check your network and try again.'); setBusy(false); }
  }

  return (
    <main className="min-h-dvh grid place-items-center p-4 sm:p-6 bg-[var(--bg)]">
      <div className={`${panel} w-full max-w-md p-6 sm:p-8 space-y-5`}>
        <div className="space-y-2">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Reviewer access</h1>
          <p className="text-[16px] leading-[24px] text-[var(--muted)]">
            This opens the real staff side of EduCRM, filled with made-up students. No password needed.
          </p>
        </div>
        <button type="button" disabled={busy} onClick={() => void open()} className={`${btnPrimary} w-full h-11`}>{busy ? 'Opening' : 'Open EduCRM'}</button>
        {error && <p role="alert" className="px-4 py-3 rounded-[var(--r-block)] text-[14px] bg-[var(--blocked-bg)] text-[var(--blocked)]">{error}</p>}
        <p className="text-[13px] leading-[20px] text-[var(--muted)]">
          Messages you send are simulated and reach nobody. Everyone without this link is still refused, and that attempt is logged.
        </p>
      </div>
    </main>
  );
}
