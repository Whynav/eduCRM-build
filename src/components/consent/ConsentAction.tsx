'use client';

import { useState } from 'react';
import { apiFetch } from '@/client/api';

export function ConsentAction({
  leadId,
  ageBand,
  consent,
  onDone,
  onError,
}: {
  leadId: string;
  ageBand: 'adult' | 'minor' | 'unknown';
  consent: 'pending' | 'given' | 'withdrawn';
  onDone: (msg: string) => void;
  onError: (err: unknown) => void;
}) {
  const [busy, setBusy] = useState(false);

  if (consent === 'given') return null;

  async function ask() {
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message?: string; consentUrl?: string }>(
        `/api/app/consent/${leadId}`,
        { method: 'POST' }
      );
      if (!res.ok) {
        onDone(res.message || 'Consent link already sent today.');
        return;
      }
      onDone(`Consent link sent${res.consentUrl ? ` (${res.consentUrl})` : ''}.`);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-3 rounded-[6px] border border-[var(--warning)] bg-[var(--bg)] space-y-2 text-[13px]">
      <p className="text-[var(--warning)] font-medium">
        {consent === 'withdrawn'
          ? 'This student withdrew consent.'
          : ageBand === 'minor'
            ? 'Under 18: parental consent is required.'
            : 'Age or consent not confirmed yet.'}
      </p>
      {consent !== 'withdrawn' && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void ask()}
          className="h-9 px-3 rounded-[6px] bg-[var(--action)] text-white text-[13px] font-medium disabled:opacity-50"
        >
          {busy ? 'Sending...' : 'Ask for age and consent'}
        </button>
      )}
    </div>
  );
}
