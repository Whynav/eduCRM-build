'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonReport } from '@contracts/edu-crm';
import { apiFetch, ApiRequestError } from '@/client/api';
import { day, time } from '@/components/desk/format';
import { AddPerson } from '@/components/control/AddPerson';
import { btnDanger, btnPrimary, btnSecondary, panel, tabDarkActive, tabDarkIdle } from '@/components/ui';

type Person = { id: string; name: string; role: string; active: boolean; signedIn: boolean; openStudents: number; opened: number; contacted: number; isYou: boolean };
const ROLE: Record<string, string> = { counsellor: 'Counsellor', team_lead: 'Team lead', manager: 'Manager' };

export function People({ onChanged }: { onChanged: () => void }) {
  const [people, setPeople] = useState<Person[]>([]);
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
  const shown = useRef<string | null>(null); // bring a newly opened report into view once, not on every refresh
  const [report, setReport] = useState<(PersonReport & { id: string }) | null>(null);
  const [asking, setAsking] = useState<Person | null>(null);
  const [done, setDone] = useState<{ message: string; to: { name: string; n: number }[] } | null>(null);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiFetch<{ people: Person[]; teams: { id: string; name: string }[] }>('/api/app/control/people').then((r) => { setPeople(r.people); setTeams(r.teams); setStale(false); }).catch(() => setStale(true));
  }, []);
  useEffect(() => {
    load();
    const t = window.setInterval(() => { if (!document.hidden) load(); }, 10_000);
    return () => window.clearInterval(t);
  }, [load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try { await fn(); }
    catch (e) { setError(e instanceof ApiRequestError ? e.payload.message : 'That did not work. Try again.'); }
    finally { setBusy(false); }
  };

  const see = (id: string, days: number) => run(async () => {
    setReport({ ...(await apiFetch<PersonReport>(`/api/app/control/people/${id}?days=${days}`)), id });
  });

  const change = (p: Person, action: 'leave' | 'return') => run(async () => {
    const r = await apiFetch<{ message: string; to: { name: string; n: number }[] }>('/api/app/control/people', {
      method: 'POST',
      body: { id: p.id, action },
    });
    setDone(r);
    setAsking(null);
    load();
    onChanged();
    if (action === 'leave') {
      setReport({ ...(await apiFetch<PersonReport>(`/api/app/control/people/${p.id}?days=30`)), id: p.id });
    }
  });

  const never = report?.opened.filter((o) => !o.contacted).length ?? 0;

  return (
    <div className="space-y-4">
      <section id="staff" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
        <div>
          <h2 className="text-[18px] leading-[28px] font-semibold">Staff</h2>
          <p className="text-[13px] text-[var(--muted)]">
            Someone leaving? Lock them out and hand over their students in one step.
          </p>
        </div>

        {done && (
          <div role="status" className="appear p-4 rounded-[var(--r-block)] bg-[var(--bg)] text-[14px]">
            <p className="font-semibold">{done.message}</p>
            {done.to.length > 0 && <p className="text-[var(--muted)] mt-0.5">{done.to.map((t) => `${t.name} got ${t.n}`).join(', ')}.</p>}
          </div>
        )}
        {error && <p role="alert" className="text-[14px] text-[var(--blocked)]">{error}</p>}
        {stale && <p role="status" className="text-[14px] text-[var(--blocked)]">{people.length ? 'This list may be out of date. Trying again.' : 'Could not load the staff list. Trying again.'}</p>}

        <AddPerson teams={teams} onAdded={() => { load(); onChanged(); }} />

        {/* Desktop table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2.5 [&>th]:pr-3 [&>th]:font-normal">
                <th>Name</th>
                <th>Role</th>
                <th className="text-right">Students</th>
                <th className="text-right">Opened today</th>
                <th className="text-right">Contacted today</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {people.map((p) => (
                <tr key={p.id} className={`[&>td]:py-3 [&>td]:pr-3 ${p.active ? '' : 'text-[var(--muted)]'}`}>
                  <td className="font-semibold">
                    {p.name}
                    {p.signedIn && <span className="ml-2 text-[13px] font-normal text-[var(--muted)]">signed in</span>}
                    {!p.active && <span className="ml-2 text-[13px] font-normal text-[var(--muted)]">locked out</span>}
                  </td>
                  <td className="text-[var(--muted)]">{ROLE[p.role]}</td>
                  <td className="text-right tabular-nums">{p.openStudents}</td>
                  <td className="text-right tabular-nums">{p.opened}</td>
                  <td className="text-right tabular-nums">{p.contacted}</td>
                  <td className="text-right whitespace-nowrap space-x-2">
                    <button type="button" disabled={busy} data-opened={p.opened} onClick={() => void see(p.id, 7)} className={btnSecondary}>
                      What did they see?
                    </button>
                    {!p.isYou && (p.active ? (
                      <button type="button" disabled={busy} onClick={() => { setDone(null); setAsking(p); }} className={btnDanger}>
                        Leaving
                      </button>
                    ) : (
                      <button type="button" disabled={busy} onClick={() => void change(p, 'return')} className={btnSecondary}>
                        Let back in
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Phone labelled rows */}
        <ul className="md:hidden divide-y divide-[var(--line)]">
          {people.map((p) => (
            <li key={p.id} className={`py-4 space-y-2.5 text-[14px] ${p.active ? '' : 'text-[var(--muted)]'}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold">{p.name}</span>
                <span className="text-[13px] text-[var(--muted)]">{ROLE[p.role]}</span>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-[13px]">
                <div><dt className="text-[var(--muted)]">Students</dt><dd className="tabular-nums font-medium">{p.openStudents}</dd></div>
                <div><dt className="text-[var(--muted)]">Opened</dt><dd className="tabular-nums font-medium">{p.opened}</dd></div>
                <div><dt className="text-[var(--muted)]">Contacted</dt><dd className="tabular-nums font-medium">{p.contacted}</dd></div>
              </dl>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} data-opened={p.opened} onClick={() => void see(p.id, 7)} className={`${btnSecondary} min-h-[44px]`}>
                  What did they see?
                </button>
                {!p.isYou && (p.active ? (
                  <button type="button" disabled={busy} onClick={() => { setDone(null); setAsking(p); }} className={`${btnDanger} min-h-[44px]`}>
                    Leaving
                  </button>
                ) : (
                  <button type="button" disabled={busy} onClick={() => void change(p, 'return')} className={`${btnSecondary} min-h-[44px]`}>
                    Let back in
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>

        {asking && (
          <div role="alertdialog" aria-label={`Lock out ${asking.name}`} className="appear p-5 rounded-[var(--r-block)] bg-[var(--blocked-bg)] space-y-3 text-[14px]">
            <p>
              <strong className="font-semibold text-[var(--blocked)]">Lock out {asking.name}?</strong> They are signed out on every computer at once, and {asking.openStudents} students go to other counsellors by course and language.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => void change(asking, 'leave')}
                className="h-10 px-5 rounded-full bg-[var(--blocked)] text-[var(--on-action)] text-[14px] font-medium disabled:opacity-50"
              >
                {busy ? 'Handing over' : 'Lock out and hand over'}
              </button>
              <button type="button" onClick={() => setAsking(null)} className={btnSecondary}>Cancel</button>
            </div>
          </div>
        )}
      </section>

      {report && (
        <section key={report.id} ref={(el) => { if (el && shown.current !== report.id) { shown.current = report.id; el.scrollIntoView({ block: 'center' }); } }} data-tour="report" className={`${panel} appear p-6 space-y-5`} aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-[18px] leading-[28px] font-semibold">What {report.name} saw</h3>
            <div className="flex flex-wrap items-center gap-1">
              {([[1, 'Today'], [7, '7 days'], [30, '30 days'], [365, 'A year']] as const).map(([d, l]) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={report.days === d}
                  disabled={busy}
                  onClick={() => void see(report.id, d)}
                  className={report.days === d ? tabDarkActive : tabDarkIdle}
                >
                  {l}
                </button>
              ))}
              <button type="button" aria-label="Close" onClick={() => { shown.current = null; setReport(null); }} className="size-10 rounded-full hover:bg-[var(--tint)] text-[16px]">
                ×
              </button>
            </div>
          </div>

          <dl className="flex flex-wrap items-stretch gap-6 md:gap-10">
            <div className="px-5 py-3.5 rounded-[var(--r-block)] bg-[var(--seal)] text-[var(--ink)] min-w-[200px]">
              <dt className="text-[13px] font-medium">Sealed contacts revealed</dt>
              <dd className="text-[30px] leading-[38px] tracking-[-0.75px] font-semibold mt-0.5">None</dd>
            </div>
            <div className="py-2">
              <dt className="text-[13px] text-[var(--muted)]">Students opened</dt>
              <dd className="text-[30px] leading-[38px] tracking-[-0.75px] font-semibold tabular-nums mt-0.5">{report.opened.length}</dd>
            </div>
            <div className="py-2">
              <dt className="text-[13px] text-[var(--muted)]">Never contacted</dt>
              <dd className={`text-[30px] leading-[38px] tracking-[-0.75px] font-semibold tabular-nums mt-0.5 ${never > 5 ? 'text-[var(--blocked)]' : ''}`}>{never}</dd>
            </div>
            <div className="py-2">
              <dt className="text-[13px] text-[var(--muted)]">Names in lists</dt>
              <dd className="text-[30px] leading-[38px] tracking-[-0.75px] font-semibold tabular-nums mt-0.5">{report.listed}</dd>
            </div>
            <div className="py-2">
              <dt className="text-[13px] text-[var(--muted)]">Times refused</dt>
              <dd className="text-[30px] leading-[38px] tracking-[-0.75px] font-semibold tabular-nums mt-0.5">{report.blocked}</dd>
            </div>
          </dl>

          <p className="text-[13px] text-[var(--muted)]">
            {report.last ? `Last active ${day(report.last).replace(/^[TY]/, (c) => c.toLowerCase())}, ${time(report.last)}, on ${report.devices.join(', ') || 'no registered device'}.` : 'No activity in this time.'} This comes from the log, and opening this report was logged too.
          </p>

          {report.opened.length > 0 && (
            <ul className="relative max-h-64 overflow-y-auto divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {report.opened.map((o, i) => (
                <li key={i} className="py-2.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-[14px]">
                  <span className="font-semibold w-44 truncate">{o.name}</span>
                  <span className="text-[13px] text-[var(--muted)] w-28">{o.course}</span>
                  <span className="flex-1 text-[13px] tabular-nums text-[var(--muted)]">
                    {o.times === 1 ? 'Opened once' : `Opened ${o.times} times`}, last {day(o.last).replace(/^[TY]/, (c) => c.toLowerCase())}, {time(o.last)}
                  </span>
                  <span className={`text-[13px] ${o.contacted ? 'text-[var(--ink)]' : 'font-semibold text-[var(--ink)]'}`}>
                    {o.contacted ? 'Contacted' : 'Never contacted'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
