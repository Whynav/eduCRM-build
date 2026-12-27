'use client';

import { useEffect, useState } from 'react';
import { CallRoom } from '@/components/call/CallRoom';
import { panel } from '@/components/ui';

export function JoinCall() {
  const [token, setToken] = useState('');
  useEffect(() => { const t = window.location.pathname.split('/')[2] ?? ''; setToken(t); if (!t) setError('This link is not complete. Open it again from the message.'); }, []);
  const [kind, setKind] = useState<'call' | 'video' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    fetch(`/api/public/join/${token}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setError(data.message || 'This call link is invalid or expired.');
          return;
        }
        setKind(data.kind);
      })
      .catch(() => setError('Could not load call link.'));
  }, [token]);

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)]">
      <div className="w-full max-w-md space-y-4">
        <div className="space-y-1 px-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Admissions call</h1>
          <p className="text-[14px] text-[var(--muted)]">Tap Join and allow the microphone. Your number is not shared.</p>
        </div>
        {error ? (
          <div role="alert" className={`${panel} p-6 text-[14px] text-[var(--blocked)]`}>
            {error}
          </div>
        ) : !kind ? (
          <div role="status" className={`${panel} p-6 text-[14px] text-[var(--muted)]`}>
            Checking call link...
          </div>
        ) : (
          <CallRoom mode="guest" kind={kind} token={token} />
        )}
      </div>
    </main>
  );
}
