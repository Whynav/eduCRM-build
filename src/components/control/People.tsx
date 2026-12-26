'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PersonReport } from '@contracts/edu-crm';
import { apiFetch, ApiRequestError } from '@/client/api';
import { day, time } from '@/components/desk/format';

type Person = { id: string; name: string; role: string; active: boolean; signedIn: boolean; openStudents: number; opened: number; contacted: number; isYou: boolean };
const ROLE: Record<string, string> = { counsellor: 'Counsellor', team_lead: 'Team lead', manager: 'Manager' };
const btn = 'h-9 px-3 rounded-[6px] border text-[13px] font-medium disabled:opacity-50';

export function People({ onChanged }: { onChanged: () => void }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [report, setReport] = useState<(PersonReport & { id: string }) | null>(null);
  const [asking, setAsking] = useState<Person | null>(null);
  const [done, setDone] = useState<{ message: string; to: { name: string; n: number }[] } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { apiFetch<{ people: Person[] }>('/api/app/control/people').then((r) => setPeople(r.people)).catch(() => undefined); }, []);
  useEffect(() => { load(); const t = window.setInterval(() => { if (!document.hidden) load(); }, 10_000); return () => window.clearInterval(t); }, [load]);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setError(''); try { await fn(); } catch (e) { setError(e instanceof ApiRequestError ? e.payload.message : 'That did not work. Try again.'); } finally { setBusy(false); } };
  const see = (id: string, days: number) => run(async () => { setReport({ ...(await apiFetch<PersonReport>(`/api/app/control/people/${id}?days=${days}`)), id }); });
  const change = (p: Person, action: 'leave' | 'return') => run(async () => {
    const r = await apiFetch<{ message: string; to: { name: string; n: number }[] }>('/api/app/control/people', { method: 'POST', body: { id: p.id, action } });
    setDone(r); setAsking(null); load(); onChanged();
    if (action === 'leave') setReport({ ...(await apiFetch<PersonReport>(`/api/app/control/people/${p.id}?days=30`)), id: p.id });
  });
  const never = report?.opened.filter((o) => !o.contacted).length ?? 0;
  return (
    <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
      <div className="border-b border-[var(--line)] pb-3">
        <h2 className="text-[15px] font-semibold">Staff</h2>
        <p className="text-[13px] text-[var(--muted)]">Someone leaving? Lock them out and hand over their students in one step.</p>
      </div>
      {done && <div role="status" className="appear p-3 rounded-[6px] bg-[var(--tint)] text-[13px]"><p className="font-medium">{done.message}</p>{done.to.length > 0 && <p>{done.to.map((t) => `${t.name} got ${t.n}`).join(', ')}.</p>}</div>}
      {error && <p role="alert" className="text-[13px] text-[var(--blocked)]">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead><tr className="text-left text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:pr-3 [&>th]:font-medium"><th>Name</th><th>Role</th><th className="text-right">Students</th><th className="text-right">Opened today</th><th className="text-right">Contacted today</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {people.map((p) => (
              <tr key={p.id} className={`[&>td]:py-2 [&>td]:pr-3 ${p.active ? '' : 'text-[var(--muted)]'}`}>
                <td className="font-medium">{p.name}{p.signedIn && <span className="ml-2 font-normal text-[var(--action)]">signed in</span>}{!p.active && <span className="ml-2 font-normal">locked out</span>}</td>
                <td>{ROLE[p.role]}</td><td className="text-right tabular-nums">{p.openStudents}</td><td className="text-right tabular-nums">{p.opened}</td><td className="text-right tabular-nums">{p.contacted}</td>
                <td className="text-right whitespace-nowrap space-x-2">
                  <button type="button" disabled={busy} onClick={() => void see(p.id, 7)} className={`${btn} border-[var(--line)] hover:bg-[var(--bg)]`}>What did they see?</button>
                  {!p.isYou && (p.active
                    ? <button type="button" disabled={busy} onClick={() => { setDone(null); setAsking(p); }} className={`${btn} border-[var(--blocked)] text-[var(--blocked)]`}>Leaving</button>
                    : <button type="button" disabled={busy} onClick={() => void change(p, 'return')} className={`${btn} border-[var(--line)]`}>Let back in</button>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {asking && (
        <div role="alertdialog" aria-label={`Lock out ${asking.name}`} className="appear p-4 rounded-[6px] border border-[var(--blocked)] space-y-3 text-[13px]">
          <p><strong>Lock out {asking.name}?</strong> They are signed out on every computer at once, and {asking.openStudents} students go to other counsellors by course and language.</p>
          <div className="flex gap-2"><button type="button" autoFocus disabled={busy} onClick={() => void change(asking, 'leave')} className="h-10 px-4 rounded-[6px] bg-[var(--blocked)] text-white font-medium disabled:opacity-50">{busy ? 'Handing over' : 'Lock out and hand over'}</button><button type="button" onClick={() => setAsking(null)} className="h-10 px-4 rounded-[6px] hover:bg-[var(--bg)]">Cancel</button></div>
        </div>
      )}
      {report && (
        <div className="appear p-4 rounded-[6px] bg-[var(--bg)] space-y-3 text-[13px]" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[15px] font-semibold">What {report.name} saw</h3>
            <div className="flex gap-1">{[[1, 'Today'], [7, '7 days'], [30, '30 days'], [365, 'A year']].map(([d, l]) => <button key={d} type="button" aria-pressed={report.days === d} disabled={busy} onClick={() => void see(report.id, Number(d))} className={`h-9 px-3 rounded-[6px] ${report.days === d ? 'bg-[var(--ink)] text-white' : 'hover:bg-[var(--surface)]'}`}>{l}</button>)}<button type="button" aria-label="Close" onClick={() => setReport(null)} className="size-9 rounded-[6px] hover:bg-[var(--surface)]">×</button></div>
          </div>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 [&_dt]:text-[var(--muted)] [&_dd]:text-xl [&_dd]:font-semibold [&_dd]:tabular-nums">
            <div><dt>Sealed contacts revealed</dt><dd className="text-[var(--action)]">None</dd></div>
            <div><dt>Students opened</dt><dd>{report.opened.length}</dd></div>
            <div><dt>Opened but never contacted</dt><dd className={never > 5 ? 'text-[var(--blocked)]' : ''}>{never}</dd></div>
            <div><dt>Names seen in lists</dt><dd>{report.listed}</dd></div>
            <div><dt>Times refused</dt><dd>{report.blocked}</dd></div>
          </dl>
          <p className="text-[var(--muted)]">{report.last ? `Last active ${day(report.last)}, ${time(report.last)}, on ${report.devices.join(', ') || 'no registered device'}.` : 'No activity in this time.'} This comes from the log, and opening this report was logged too.</p>
          {report.opened.length > 0 && <ul className="max-h-64 overflow-y-auto divide-y divide-[var(--line)] bg-[var(--surface)] border border-[var(--line)] rounded-[6px]">
            {report.opened.map((o, i) => <li key={i} className="px-3 py-2 flex flex-wrap gap-x-4"><span className="font-medium w-40 truncate">{o.name}</span><span className="text-[var(--muted)] w-24">{o.course}</span><span className="flex-1">{o.times === 1 ? 'Opened once' : `Opened ${o.times} times`}, last {day(o.last)}, {time(o.last)}</span><span className={o.contacted ? 'text-[var(--action)]' : 'text-[var(--warning)]'}>{o.contacted ? 'Contacted' : 'Never contacted'}</span></li>)}
          </ul>}
        </div>
      )}
    </section>
  );
}
