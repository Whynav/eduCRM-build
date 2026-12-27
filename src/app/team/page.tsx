'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiRequestError } from '@/client/api';
import { alertText, alertTitle } from '@/components/words';
import { PerimeterStrip, Refusal, Watermark, type Me } from '@/components/desk/Frame';
import { STAGE, STAGES, day, time } from '@/components/desk/format';
import { StaffNav } from '@/components/control/ControlNav';
import { useTour } from '@/components/tour/Tour';
import { teamSteps } from '@/components/tour/steps';
import { Icon } from '@/components/icons';
import { field, panel } from '@/components/ui';
import type { Alert, ApiError, Stage } from '@contracts/edu-crm';

type TeamCounsellor = {
  id: string;
  name: string;
  teamId: string | null;
  openLeads: number;
  overdue: number;
};

type OverdueLead = {
  id: string;
  displayName: string;
  course: string;
  language: string;
  stage: Stage;
  ownerId: string | null;
  ownerName: string | null;
  dueAt: string | null;
};

type InPipeline = { id: string; name: string; course: string; stage: Stage; late: boolean; total: number };

const FATAL = new Set<ApiError['error']>([
  'off_network', 'no_session', 'session_expired', 'device_unregistered',
  'device_pending', 'device_revoked', 'device_mismatch', 'bad_signature', 'role_denied', 'locked',
]);

export default function TeamPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  const [counsellors, setCounsellors] = useState<TeamCounsellor[]>([]);
  const [overdue, setOverdue] = useState<OverdueLead[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [pipeline, setPipeline] = useState<InPipeline[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);

  const fail = useCallback((e: unknown) => {
    const err: ApiError = e instanceof ApiRequestError
      ? e.payload
      : { error: 'server_error', message: 'No connection. Check your network and try again.' };
    if (FATAL.has(err.error)) setFatal(err);
    else setNotice({ bad: true, text: `${err.message}${err.auditSeq ? ` (entry ${err.auditSeq})` : ''}` });
  }, []);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{
        counsellors: TeamCounsellor[];
        overdue: OverdueLead[];
        alerts: Alert[];
        pipeline: InPipeline[];
      }>('/api/app/team');
      setCounsellors(data.counsellors);
      setOverdue(data.overdue);
      setAlerts(data.alerts);
      setPipeline(data.pipeline);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  useEffect(() => {
    apiFetch<Me>('/api/app/me')
      .then((m) => {
        if (m.user.role !== 'team_lead' && m.user.role !== 'manager') {
          setFatal({ error: 'role_denied', message: 'Only team leads and managers can open Team.' });
          return;
        }
        setMe(m);
      })
      .catch(fail);
  }, [fail]);

  useEffect(() => {
    if (!me) return;
    void load();
  }, [me, load]);

  async function reassign(leadId: string, ownerId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await apiFetch<{ ownerName: string }>('/api/app/team/assign', {
        method: 'POST',
        body: { leadId, ownerId },
      });
      setNotice({ text: `Reassigned to ${res.ownerName}.` });
      await load();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  const startTour = useTour(teamSteps, { part: 3, ready: Boolean(me && pipeline.length) });

  if (fatal) return <Refusal error={fatal} />;
  if (!me) {
    return (
      <main className="min-h-dvh grid place-items-center bg-[var(--bg)] text-[var(--muted)]" role="status">
        Checking network, device and sign-in
      </main>
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <PerimeterStrip me={me} onTour={() => void startTour()}>
        <StaffNav role={me.user.role} active="team" />
      </PerimeterStrip>

      <main className="relative flex-1 max-w-6xl w-full mx-auto px-4 lg:px-6 py-4 space-y-4">
        <Watermark me={me} />

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Team</h1>
            <p className="text-[14px] text-[var(--muted)]">Who is waiting too long, and who has room to help.</p>
          </div>
          {notice && (
            <p
              role="status"
              className={`px-4 py-2 rounded-full text-[13px] font-medium ${
                notice.bad ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]' : 'bg-[var(--surface)] shadow-[var(--shadow-panel)] text-[var(--ink)]'
              }`}
            >
              {notice.text}
            </p>
          )}
        </div>

        <section data-tour="pipeline" className={`${panel} p-6 space-y-4`} aria-labelledby="pipeline">
          <h2 id="pipeline" className="text-[18px] leading-[28px] font-semibold">Pipeline</h2>
          <ol className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-x-4 gap-y-6">
            {STAGES.map((s) => {
              const here = pipeline.filter((p) => p.stage === s), total = here[0]?.total ?? 0;
              return (
                <li key={s} className="min-w-0">
                  <h3 className="flex items-baseline justify-between gap-2 pb-2 border-b border-[var(--line)] text-[14px] font-medium">
                    {STAGE[s]} <span className="text-[18px] leading-[28px] font-semibold tabular-nums">{total}</span>
                  </h3>
                  <ul className="pt-1">
                    {here.map((p) => (
                      <li key={p.id}>
                        <Link href={`/desk#${p.id}`} className="block -mx-2 px-2 py-1.5 rounded-[12px] hover:bg-[var(--bg)]">
                          <span className="block truncate text-[14px]">{p.name}</span>
                          <span className="block truncate text-[13px] text-[var(--muted)]">{p.late && <strong className="font-semibold text-[var(--ink)]">Late{p.course && ', '}</strong>}{p.course}{!p.late && !p.course && 'New enquiry'}</span>
                        </Link>
                      </li>
                    ))}
                    {total > here.length && <li className="py-1.5 text-[13px] text-[var(--muted)]">and {total - here.length} more</li>}
                    {total === 0 && <li className="py-1.5 text-[13px] text-[var(--muted)]">No one here</li>}
                  </ul>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Overdue students */}
        <section data-tour="overdue" className={`${panel} p-6 space-y-4`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[18px] leading-[28px] font-semibold">Overdue students</h2>
            <span className="text-[13px] tabular-nums text-[var(--muted)]">{overdue.length} shown</span>
          </div>

          {overdue.length === 0 ? (
            <p className="text-[14px] text-[var(--muted)]">No overdue students right now.</p>
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-[14px] border-collapse">
                  <thead>
                    <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:pr-3 [&>th]:font-normal">
                      <th>Student</th>
                      <th>Course</th>
                      <th>Stage</th>
                      <th>Due</th>
                      <th>Assigned to</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {overdue.map((l) => (
                      <tr key={l.id} className="[&>td]:py-3 [&>td]:pr-3">
                        <td className="font-semibold">{l.displayName}</td>
                        <td className="text-[var(--muted)]">{l.course}, {l.language}</td>
                        <td className="text-[var(--muted)]">{STAGE[l.stage]}</td>
                        <td className="tabular-nums font-semibold whitespace-nowrap">
                          {l.dueAt ? `${day(l.dueAt)}, ${time(l.dueAt)}` : '—'}
                        </td>
                        <td>
                          <select
                            aria-label={`Assign ${l.displayName}`}
                            value={l.ownerId ?? ''}
                            disabled={busy}
                            onChange={(e) => void reassign(l.id, e.target.value)}
                            className={field}
                          >
                            {counsellors.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ul className="md:hidden divide-y divide-[var(--line)]">
                {overdue.map((l) => (
                  <li key={l.id} className="py-4 space-y-2 text-[14px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold">{l.displayName}</span>
                      <span className="text-[13px] tabular-nums font-semibold whitespace-nowrap">
                        {l.dueAt ? `${day(l.dueAt)}, ${time(l.dueAt)}` : '—'}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--muted)]">{l.course}, {l.language}, {STAGE[l.stage]}</p>
                    <label className="block space-y-1 text-[13px] text-[var(--muted)]">
                      <span>Assigned to</span>
                      <select
                        aria-label={`Assign ${l.displayName}`}
                        value={l.ownerId ?? ''}
                        disabled={busy}
                        onChange={(e) => void reassign(l.id, e.target.value)}
                        className={`${field} w-full`}
                      >
                        {counsellors.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <div className="grid lg:grid-cols-2 gap-4">
          {/* Load per counsellor */}
          <section data-tour="load" className={`${panel} p-6 space-y-4`}>
            <h2 className="text-[18px] leading-[28px] font-semibold">Load per counsellor</h2>
            {counsellors.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)]">No active counsellors in this team.</p>
            ) : (
              <table className="w-full text-[14px] border-collapse">
                <thead>
                  <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:font-normal">
                    <th>Counsellor</th>
                    <th className="text-right">Open</th>
                    <th className="text-right">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {counsellors.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 font-semibold">{c.name}</td>
                      <td className="py-3 text-right tabular-nums">{c.openLeads}</td>
                      <td className={`py-3 text-right tabular-nums ${c.overdue > 0 ? 'font-semibold text-[var(--ink)]' : 'text-[var(--muted)]'}`}>
                        {c.overdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Team alerts */}
          <section className={`${panel} p-6 space-y-4`}>
            <h2 className="text-[18px] leading-[28px] font-semibold">Team alerts</h2>
            {alerts.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)]">No open team alerts.</p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {alerts.map((a) => (
                  <li key={a.id} className="py-3 flex items-start gap-3 text-[14px]">
                    <Icon
                      name="lock"
                      className={`size-4 mt-1 ${a.severity === 'critical' ? 'text-[var(--blocked)]' : 'text-[var(--muted)]'}`}
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className={a.severity === 'critical' ? 'font-semibold text-[var(--blocked)]' : 'font-semibold text-[var(--ink)]'}>
                          {alertTitle(a.kind)}
                        </span>
                        <span className="tabular-nums text-[13px] text-[var(--muted)]">
                          {a.hits > 1 ? `${a.hits} hits` : '1 hit'}
                        </span>
                      </div>
                      <p className="text-[13px] text-[var(--muted)]">
                        {alertText(a.kind, a.message)}{a.userName ? `, ${a.userName}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
