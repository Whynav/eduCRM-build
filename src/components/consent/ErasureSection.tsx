'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { day } from '@/components/desk/format';
import { btnDanger, btnSecondary, field, panel } from '@/components/ui';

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
      onChanged(`${name} is hidden from staff. Everything is destroyed in one year.`);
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
      onChanged(`Destroyed the data of ${res.purgedCount} ${res.purgedCount === 1 ? 'student' : 'students'}. The log is still complete.`);
      await load(query);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="erasure" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[18px] leading-[28px] font-semibold">Delete a student’s data</h2>
          <p className="text-[13px] text-[var(--muted)]">
            Staff stop seeing the student at once. The law keeps a record for one year, then everything is destroyed for good.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || state.dueCount === 0}
          onClick={() => void purgeDue()}
          className={btnDanger}
        >
          Destroy what is due ({state.dueCount})
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load(query);
        }}
        className="flex flex-wrap gap-2"
      >
        <label className="sr-only" htmlFor="erasure-search">Search student by name</label>
        <input
          id="erasure-search"
          placeholder="Search student by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className={`${field} flex-1 min-w-[200px]`}
        />
        <button type="submit" disabled={busy} className={btnSecondary}>
          Find
        </button>
      </form>

      {state.matches.length > 0 && (
        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {state.matches.map((m) => (
            <li key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]">
              <span>
                <strong className="font-semibold">{m.displayName}</strong>, {m.course}, {m.stage}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void requestErasure(m.id, m.displayName)}
                className={btnDanger}
              >
                Delete data
              </button>
            </li>
          ))}
        </ul>
      )}

      {state.pending.length === 0 ? (
        <p className="text-[13px] text-[var(--muted)]">Nobody has asked yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] text-[14px] border-t border-[var(--line)]">
          {state.pending.map((p) => (
            <li key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">{p.purged ? 'Deleted student' : p.displayName}</span>
              <span className="text-[13px] tabular-nums text-[var(--muted)]">
                {p.purged
                  ? 'Destroyed'
                  : p.purgeAfter
                    ? Date.parse(p.purgeAfter) <= Date.now() ? 'Ready to destroy' : `Hidden now, destroyed after ${day(p.purgeAfter)}`
                    : 'Scheduled'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
