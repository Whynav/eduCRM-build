'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { day, time } from '@/components/desk/format';
import { btnSecondary, panel } from '@/components/ui';

type Row = { id: string; name: string; real: boolean; last: string | null; missing: string[]; connect?: boolean };

/** SMS has its settings, but India needs a registered sender before texts arrive. A first real text proves it works. */
const waiting = (r: Row) => r.id === 'sms' && r.real && !r.last;

/** What is truly connected, so nobody has to guess which messages are real. */
export function Channels() {
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState('');
  const load = useCallback(() => {
    apiFetch<{ channels: Row[] }>('/api/app/control/channels').then((r) => setRows(r.channels)).catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    const t = window.setInterval(() => { if (!document.hidden) load(); }, 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  async function connect() {
    setNote('Connecting');
    try {
      await apiFetch('/api/app/control/channels', { method: 'POST' });
      setNote('Connected. Text the college number to try it.');
    } catch (e) {
      setNote(e instanceof ApiRequestError ? e.payload.message : 'That did not work. Try again.');
    }
  }

  return (
    <section id="channels" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
      <div>
        <h2 className="text-[18px] leading-[28px] font-semibold">Channels</h2>
        <p className="text-[13px] text-[var(--muted)]">
          Web chat, website form, walk-in and browser calls always work.
        </p>
      </div>
      <ul className="divide-y divide-[var(--line)] text-[14px]">
        {rows.map((r) => (
          <li key={r.id} className="py-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="w-28 font-semibold">{r.name}</span>
            <span className={`w-32 text-[13px] ${r.real ? 'text-[var(--ink)] font-medium' : 'text-[var(--muted)]'}`}>
              {waiting(r) ? 'Built' : r.real ? 'Connected' : r.id === 'relay' || r.id === 'ai' ? 'Not connected' : 'Demo'}
            </span>
            <span className="flex-1 min-w-48 text-[13px] text-[var(--muted)]">
              {waiting(r) ? 'Goes live with a registered sender' : r.real
                ? (r.last ? `Last real message ${day(r.last)}, ${time(r.last)}` : r.id === 'relay' ? 'Calls work across networks' : r.id === 'ai' ? 'Summaries and drafts' : 'No message yet')
                : <>Missing <span className="tabular-nums text-[var(--ink)]">{r.missing.join(', ')}</span></>}
            </span>
            {r.connect && (
              <button type="button" onClick={() => void connect()} className={btnSecondary}>
                Connect number
              </button>
            )}
          </li>
        ))}
      </ul>
      {note && <p role="status" className="text-[13px] text-[var(--ink)]">{note}</p>}
    </section>
  );
}
