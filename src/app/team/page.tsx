'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { alertText, alertTitle } from '@/components/words';
import { PerimeterStrip, Refusal, Watermark, type Me } from '@/components/desk/Frame';
import { STAGE, day, time } from '@/components/desk/format';
import { StaffNav } from '@/components/control/ControlNav';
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
      }>('/api/app/team');
      setCounsellors(data.counsellors);
      setOverdue(data.overdue);
      setAlerts(data.alerts);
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

  if (fatal) return <Refusal error={fatal} />;
  if (!me) return <main className="min-h-dvh grid place-items-center text-[var(--muted)]" role="status">Checking network, device and sign-in</main>;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <PerimeterStrip me={me}>
        <StaffNav role={me.user.role} active="team" />
      </PerimeterStrip>

      <main className="relative flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        <Watermark me={me} />

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div>
            <h1 className="text-xl font-semibold">Team</h1>
            <p className="text-[13px] text-[var(--muted)]">Who is waiting too long, and who has room to help.</p>
          </div>
          {notice && (
            <p className={`text-[13px] font-medium ${notice.bad ? 'text-[var(--blocked)]' : 'text-[var(--action)]'}`}>
              {notice.text}
            </p>
          )}
        </div>

        {/* Overdue queue */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <h2 className="text-[15px] font-semibold">Overdue students</h2>
            <span className="text-[12px] font-mono-tabular text-[var(--muted)]">{overdue.length} shown</span>
          </div>

          {overdue.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">No overdue students right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                    <th className="py-2 font-medium">Student</th>
                    <th className="py-2 font-medium">Course</th>
                    <th className="py-2 font-medium">Stage</th>
                    <th className="py-2 font-medium">Due</th>
                    <th className="py-2 font-medium">Assigned to</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {overdue.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 font-medium">{l.displayName}</td>
                      <td className="py-2 text-[var(--muted)]">{l.course} · {l.language}</td>
                      <td className="py-2 text-[var(--muted)]">{STAGE[l.stage]}</td>
                      <td className="py-2 font-mono-tabular text-[var(--blocked)] whitespace-nowrap">
                        {l.dueAt ? `${day(l.dueAt)}, ${time(l.dueAt)}` : '—'}
                      </td>
                      <td className="py-2">
                        <select
                          aria-label={`Assign ${l.displayName}`}
                          value={l.ownerId ?? ''}
                          disabled={busy}
                          onChange={(e) => void reassign(l.id, e.target.value)}
                          className="h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[13px]"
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
          )}
        </section>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Load per counsellor */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
            <h2 className="text-[15px] font-semibold border-b border-[var(--line)] pb-3">Load per counsellor</h2>
            {counsellors.length === 0 ? (
              <p className="text-[13px] text-[var(--muted)]">No active counsellors in this team.</p>
            ) : (
              <table className="w-full text-[13px] border-collapse">
                <thead>
                  <tr className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                    <th className="py-1.5 font-medium">Counsellor</th>
                    <th className="py-1.5 font-medium text-right">Open</th>
                    <th className="py-1.5 font-medium text-right">Overdue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {counsellors.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2 font-medium">{c.name}</td>
                      <td className="py-2 text-right font-mono-tabular">{c.openLeads}</td>
                      <td className={`py-2 text-right font-mono-tabular ${c.overdue > 0 ? 'text-[var(--blocked)] font-medium' : 'text-[var(--muted)]'}`}>
                        {c.overdue}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {/* Team alerts */}
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
            <h2 className="text-[15px] font-semibold border-b border-[var(--line)] pb-3">Team alerts</h2>
            {alerts.length === 0 ? (
              <p className="text-[13px] text-[var(--muted)]">No open team alerts.</p>
            ) : (
              <ul className="divide-y divide-[var(--line)]">
                {alerts.map((a) => (
                  <li key={a.id} className="py-2.5 text-[13px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={a.severity === 'critical' ? 'text-[var(--blocked)] font-medium' : 'text-[var(--warning)] font-medium'}>
                        {alertTitle(a.kind)}
                      </span>
                      <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                        {a.hits > 1 ? `${a.hits} hits` : '1 hit'}
                      </span>
                    </div>
                    <p>{alertText(a.kind, a.message)}{a.userName ? `. Account: ${a.userName}` : ''}</p>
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
