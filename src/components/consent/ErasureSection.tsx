'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { day } from '@/components/desk/format';

type ErasureState = {
  dueCount: number;
  pending: { id: string; displayName: string; requestedAt: string; purgeAfter: string | null; purged: boolean }[];
  matches: { id: string; displayName: string; course: string; stage: string }[];
};

export function ErasureSection({ onError, onChanged }: { onError: (e: unknown) => void; onChanged: (msg: string) => void }) {
  const [query, setQuery] = useState('');
  const [state, setState] = useState<ErasureState>({ dueCount: 0, pending: [], matches: [] });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (q = '') => {
    try {
      const url = q.trim() ? `/api/app/control/erasure?q=${encodeURIComponent(q.trim())}` : '/api/app/control/erasure';
      const data = await apiFetch<ErasureState>(url);
      setState(data);
    } catch (e) {
      onError(e);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  async function requestErasure(leadId: string, name: string) {
    setBusy(true);
    try {
      await apiFetch('/api/app/control/erasure', { method: 'POST', body: { action: 'request', leadId } });
      onChanged(`${name} hidden from staff. Purge scheduled in 1 year (Rule 8(3)).`);
      setQuery('');
      await load('');
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  async function purgeDue() {
    setBusy(true);
    try {
      const res = await apiFetch<{ purgedCount: number }>('/api/app/control/erasure', {
        method: 'POST',
        body: { action: 'purge' },
      });
      onChanged(`Purged ${res.purgedCount} student record(s). Audit chain remains intact.`);
      await load(query);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div>
          <h2 className="text-[15px] font-semibold">Erasure requests (s.12)</h2>
          <p className="text-[13px] text-[var(--muted)]">
            Hides the student from staff at once. Keys and text are destroyed after the 1-year retention date (Rule 8(3)).
          </p>
        </div>
        <button
          type="button"
          disabled={busy || state.dueCount === 0}
          onClick={() => void purgeDue()}
          className="h-10 px-4 rounded-[6px] border border-[var(--blocked)] text-[var(--blocked)] text-[13px] font-medium disabled:opacity-40"
        >
          Purge what is due ({state.dueCount})
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
        className="flex gap-2"
      >
        <input
          placeholder="Search student by name..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px]"
        />
        <button type="submit" disabled={busy} className="h-10 px-4 rounded-[6px] border border-[var(--line)] text-[13px]">
          Find
        </button>
      </form>

      {state.matches.length > 0 && (
        <ul className="divide-y divide-[var(--line)] border border-[var(--line)] rounded-[6px]">
          {state.matches.map((m) => (
            <li key={m.id} className="px-3 py-2.5 flex items-center justify-between gap-3 text-[13px]">
              <span><strong>{m.displayName}</strong> · {m.course} ({m.stage})</span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestErasure(m.id, m.displayName)}
                className="h-9 px-3 rounded-[6px] border border-[var(--blocked)] text-[var(--blocked)] text-[13px]"
              >
                Request erasure
              </button>
            </li>
          ))}
        </ul>
      )}

      {state.pending.length === 0 ? (
        <p className="text-[13px] text-[var(--muted)]">No erasure requests yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] text-[13px]">
          {state.pending.map((p) => (
            <li key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{p.displayName}</span>
              <span className="text-[12px] font-mono-tabular text-[var(--muted)]">
                {p.purged
                  ? 'Purged'
                  : p.purgeAfter
                    ? `Purge after ${day(p.purgeAfter)}`
                    : 'Scheduled'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
