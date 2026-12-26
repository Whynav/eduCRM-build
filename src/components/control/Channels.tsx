'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { day, time } from '@/components/desk/format';

type Row = { id: string; name: string; real: boolean; last: string | null; missing: string[]; connect?: boolean };

/** What is truly connected, so nobody has to guess which messages are real. */
export function Channels() {
  const [rows, setRows] = useState<Row[]>([]);
  const [note, setNote] = useState('');
  const load = useCallback(() => { apiFetch<{ channels: Row[] }>('/api/app/control/channels').then((r) => setRows(r.channels)).catch(() => undefined); }, []);
  useEffect(() => { load(); const t = window.setInterval(() => { if (!document.hidden) load(); }, 15_000); return () => window.clearInterval(t); }, [load]);
  async function connect() {
    setNote('Connecting');
    try { await apiFetch('/api/app/control/channels', { method: 'POST' }); setNote('Connected. Text the college number to try it.'); } catch (e) { setNote(e instanceof ApiRequestError ? e.payload.message : 'That did not work. Try again.'); }
  }
  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
      <div className="border-b border-[var(--line)] pb-3">
        <h2 className="text-[15px] font-semibold">Channels</h2>
        <p className="text-[13px] text-[var(--muted)]">Web chat, website form, walk-in and browser calls are always real.</p>
      </div>
      <ul className="divide-y divide-[var(--line)] text-[13px]">
        {rows.map((r) => (
          <li key={r.id} className="py-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="w-24 font-medium">{r.name}</span>
            <span className={`w-28 font-medium ${r.real ? 'text-[var(--action)]' : 'text-[var(--warning)]'}`}>{r.real ? 'Connected' : r.id === 'relay' || r.id === 'ai' ? 'Not connected' : 'Simulated'}</span>
            <span className="flex-1 min-w-48 text-[var(--muted)]">{r.real ? (r.last ? `Last real message ${day(r.last)}, ${time(r.last)}` : r.id === 'relay' ? 'Calls work across networks' : r.id === 'ai' ? 'Summaries and drafts' : 'No message yet') : <>Missing <span className="font-mono-tabular text-[12px]">{r.missing.join(', ')}</span></>}</span>
            {r.connect && <button type="button" onClick={() => void connect()} className="h-9 px-3 rounded-[6px] border border-[var(--line)] font-medium hover:bg-[var(--bg)]">Connect number</button>}
          </li>
        ))}
      </ul>
      {note && <p role="status" className="text-[13px]">{note}</p>}
    </section>
  );
}
