'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { CallRoom } from '@/components/call/CallRoom';

export default function JoinCallPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';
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
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Admissions call</h1>
          <p className="text-xs text-[var(--muted)]">Tap Join and allow the microphone. Your number is not shared.</p>
        </div>
        {error ? (
          <div className="p-4 bg-[var(--surface)] border border-[var(--blocked)] rounded-[6px] text-sm text-[var(--blocked)]">
            {error}
          </div>
        ) : !kind ? (
          <div className="p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[6px] text-sm text-[var(--muted)]">
            Checking call link...
          </div>
        ) : (
          <CallRoom mode="guest" kind={kind} token={token} />
        )}
      </div>
    </main>
  );
}
