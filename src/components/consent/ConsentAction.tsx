'use client';

import { useState } from 'react';
import { apiFetch } from '@/client/api';
import { btnPrimary } from '@/components/ui';

export function ConsentAction({ leadId, onDone, onError }: { leadId: string; onDone: (msg: string) => void; onError: (err: unknown) => void }) {
  const [busy, setBusy] = useState(false);
  async function ask() {
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message?: string }>(`/api/app/consent/${leadId}`, { method: 'POST' });
      onDone(res.message ?? 'Asked for permission.');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" disabled={busy} onClick={() => void ask()} className={`${btnPrimary} shrink-0`}>
      {busy ? 'Asking' : 'Ask for permission'}
    </button>
  );
}
