'use client';

import { useCallback, useEffect, useState } from 'react';
import { Channels } from '@/components/control/Channels';
import { People } from '@/components/control/People';
import { apiFetch, ApiRequestError } from '@/client/api';
import { actionText, alertText, alertTitle, REASON } from '@/components/words';
import { PerimeterStrip, Refusal, Watermark, type Me } from '@/components/desk/Frame';
import { day, time } from '@/components/desk/format';
import { StaffNav } from '@/components/control/ControlNav';
import { ReportsAndCost, type CostMeterView, type CounsellorReportRow, type FunnelRow } from '@/components/control/ReportsAndCost';
import { ErasureSection } from '@/components/consent/ErasureSection';
import type { Alert, ApiError, AuditRow, ChainCheck } from '@contracts/edu-crm';

type DeviceRow = {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'revoked';
  approvedByName: string | null;
  isCurrent: boolean;
  createdAt: string;
};

type SiteRow = {
  id: string;
  label: string;
  cidr: string;
  active: boolean;
  isCurrent: boolean;
  expiresAt: string | null;
};

const FATAL = new Set<ApiError['error']>([
  'off_network', 'no_session', 'session_expired', 'device_unregistered',
  'device_pending', 'device_revoked', 'device_mismatch', 'bad_signature', 'role_denied', 'locked',
]);

/** One click can make several entries in a row. Every entry stays in the log; the table shows a run on one line. */
function grouped(rows: AuditRow[]) {
  const out: { row: AuditRow; from: number; times: number }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (last && r.outcome === 'allowed' && last.row.outcome === 'allowed' && r.leadIds.length === 0 && last.row.leadIds.length === 0
      && actionText(r.action) === actionText(last.row.action) && r.actorName === last.row.actorName && r.deviceLabel === last.row.deviceLabel) { last.from = r.seq; last.times++; }
    else out.push({ row: r, from: r.seq, times: 1 });
  }
  return out;
}

export default function ControlPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  const [chain, setChain] = useState<ChainCheck | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [newSiteLabel, setNewSiteLabel] = useState('');
  const [newSiteCidr, setNewSiteCidr] = useState('');
  const [issuedCode, setIssuedCode] = useState<{ code: string; kind: string; expiresInHours: number } | null>(null);
  const [funnel, setFunnel] = useState<FunnelRow[]>([]);
  const [counsellors, setCounsellors] = useState<CounsellorReportRow[]>([]);
  const [cost, setCost] = useState<CostMeterView | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);

  const fail = useCallback((e: unknown) => {
    const err: ApiError = e instanceof ApiRequestError
      ? e.payload
      : { error: 'server_error', message: 'No connection. Check your network and try again.' };
    if (FATAL.has(err.error)) setFatal(err);
    else setNotice({ bad: true, text: `${err.message}${err.auditSeq ? ` (entry ${err.auditSeq})` : ''}` });
  }, []);

  const loadStatic = useCallback(async () => {
    try {
      const [d, s, r, c] = await Promise.all([
        apiFetch<{ devices: DeviceRow[] }>('/api/app/control/devices'),
        apiFetch<{ sites: SiteRow[] }>('/api/app/control/sites'),
        apiFetch<{ funnel: FunnelRow[]; counsellors: CounsellorReportRow[] }>('/api/app/control/reports'),
        apiFetch<CostMeterView>('/api/app/control/cost'),
      ]);
      setDevices(d.devices);
      setSites(s.sites);
      setFunnel(r.funnel);
      setCounsellors(r.counsellors);
      setCost(c);
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const loadLive = useCallback(async () => {
    try {
      const [a, au] = await Promise.all([
        apiFetch<{ alerts: Alert[] }>('/api/app/control/alerts'),
        apiFetch<{ rows: AuditRow[] }>('/api/app/control/audit'),
      ]);
      setAlerts(a.alerts);
      setAuditRows(au.rows);
    } catch (e) {
      if (e instanceof ApiRequestError && FATAL.has(e.payload.error)) setFatal(e.payload);
    }
  }, []);

  useEffect(() => {
    apiFetch<Me>('/api/app/me')
      .then((m) => {
        if (m.user.role !== 'manager') {
          setFatal({ error: 'role_denied', message: 'Only managers can open Control.' });
          return;
        }
        setMe(m);
      })
      .catch(fail);
  }, [fail]);

  useEffect(() => {
    if (!me) return;
    void loadStatic();
    void loadLive();
    const timer = window.setInterval(() => {
      if (!document.hidden) void loadLive();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [me, loadStatic, loadLive]);

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      await Promise.all([loadLive(), loadStatic()]);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function runChainCheck() {
    setBusy(true);
    try {
      const res = await apiFetch<ChainCheck>('/api/app/control/audit', { method: 'POST' });
      setChain(res);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }

  async function toggleSite(site: SiteRow) {
    if (site.active && site.isCurrent) {
      const ok = window.confirm(
        `Warning: "${site.label}" (${site.cidr}) matches your current network. Disabling it will lock you out immediately. Continue?`
      );
      if (!ok) return;
    }
    await act(async () => {
      await apiFetch('/api/app/control/sites', {
        method: 'POST',
        body: { action: 'toggle', id: site.id, active: !site.active },
      });
      setNotice({ text: site.active ? `Disabled ${site.label}.` : `Enabled ${site.label}.` });
    });
  }

  if (fatal) return <Refusal error={fatal} />;
  if (!me) return <main className="min-h-dvh grid place-items-center text-[var(--muted)]" role="status">Checking network, device and sign-in</main>;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <PerimeterStrip me={me}>
        <StaffNav role={me.user.role} active="control" />
      </PerimeterStrip>

      <main className="relative flex-1 max-w-6xl w-full mx-auto p-6 space-y-6">
        <Watermark me={me} />

        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div>
            <h1 className="text-xl font-semibold">Control</h1>
            <p className="text-[13px] text-[var(--muted)]">
              Who tried to get in, what was opened, and what it costs.
            </p>
          </div>
          {notice && (
            <p className={`text-[13px] font-medium ${notice.bad ? 'text-[var(--blocked)]' : 'text-[var(--action)]'}`}>
              {notice.text}
            </p>
          )}
        </div>

        {/* 1. Live blocked attempts (polled every 2.5s via quiet: true) */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <div>
              <h2 className="text-[15px] font-semibold">Blocked attempts and alerts</h2>
              <p className="text-[13px] text-[var(--muted)]">Live. Repeats are counted on one line.</p>
            </div>
            <span className="text-[12px] font-mono-tabular text-[var(--muted)]">{alerts.length} open</span>
          </div>

          {alerts.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">No open alerts right now.</p>
          ) : (
            <ul className="divide-y divide-[var(--line)]">
              {alerts.map((a) => (
                <li key={a.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${a.severity === 'critical' ? 'text-[var(--blocked)]' : 'text-[var(--warning)]'}`}>
                        {alertTitle(a.kind)}
                      </span>
                      <span className="font-mono-tabular text-[var(--muted)]">
                        {a.hits > 1 ? `${a.hits} times` : 'once'}
                      </span>
                      {a.auditSeq && (
                        <span className="font-mono-tabular text-[var(--muted)]">log entry {a.auditSeq}</span>
                      )}
                    </div>
                    <p className="text-[var(--ink)]">{alertText(a.kind, a.message)}{a.userName ? `. Account: ${a.userName}` : ''}</p>
                    <p className="text-[12px] text-[var(--muted)] font-mono-tabular">
                      {day(a.createdAt)}, {time(a.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act(async () => {
                      await apiFetch('/api/app/control/alerts', { method: 'POST', body: { id: a.id } });
                    })}
                    className="h-10 px-4 rounded-[6px] border border-[var(--line)] text-[13px] hover:bg-[var(--bg)]"
                  >
                    Dismiss
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <People onChanged={() => void loadStatic()} />

        {/* 2. Audit log and chain check */}
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div>
              <h2 className="text-[15px] font-semibold">Audit log check</h2>
              <p className="text-[13px] text-[var(--muted)]">Every entry is locked to the one before it. Changing one shows up here.</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runChainCheck()}
              className="h-10 px-4 rounded-[6px] bg-[var(--action)] text-white text-[13px] font-medium disabled:opacity-60"
            >
              Check the log
            </button>
          </div>

          {chain && (
            <div className={`p-3 rounded-[6px] border text-[13px] ${chain.ok ? 'border-[var(--action)] text-[var(--ink)]' : 'border-[var(--blocked)] text-[var(--blocked)]'}`}>
              {chain.ok ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Nothing has been changed in <strong className="font-mono-tabular">{chain.count}</strong>  entries.</span>
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)] break-all">Seal: {chain.head.slice(0, 16)}</span>
                </div>
              ) : (
                <span>Someone changed entry <strong className="font-mono-tabular">#{chain.brokenAtSeq}</strong>.</span>
              )}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                  <th className="py-2 font-medium">Entry</th>
                  <th className="py-2 font-medium">Time</th>
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">Outcome</th>
                  <th className="py-2 font-medium">Who</th>
                  <th className="py-2 font-medium">Device</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {grouped(auditRows).slice(0, 15).map(({ row: r, from, times }) => (
                  <tr key={r.seq}>
                    <td className="py-2 font-mono-tabular">#{from === r.seq ? r.seq : `${from}–${r.seq}`}</td>
                    <td className="py-2 font-mono-tabular text-[var(--muted)] whitespace-nowrap">{time(r.at)}</td>
                    <td className="py-2">{actionText(r.action)}{times > 1 && <span className="text-[var(--muted)]">, {times} times</span>}</td>
                    <td className={`py-2 font-medium ${r.outcome === 'blocked' ? 'text-[var(--blocked)]' : 'text-[var(--action)]'}`}>
                      {r.outcome === 'blocked' ? `Blocked: ${r.reason ? REASON[r.reason] : ''}` : 'Allowed'}
                    </td>
                    <td className="py-2 text-[var(--muted)]">{r.actorName ?? '—'}</td>
                    <td className="py-2 text-[var(--muted)]">{r.deviceLabel ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <Channels />

        {/* 3. Devices & enrolment codes + Office networks */}
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
              <h2 className="text-[15px] font-semibold">Registered devices</h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(async () => {
                    const res = await apiFetch<{ code: string; kind: string; expiresInHours: number }>('/api/app/control/codes', {
                      method: 'POST',
                      body: { kind: 'device' },
                    });
                    setIssuedCode(res);
                  })}
                  className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px] font-medium hover:bg-[var(--bg)]"
                >
                  New device code
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(async () => {
                    setIssuedCode(await apiFetch<{ code: string; kind: string; expiresInHours: number }>('/api/app/control/codes', { method: 'POST', body: { kind: 'visitor' } }));
                  })}
                  className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px] font-medium hover:bg-[var(--bg)]"
                >
                  Code for a judge
                </button>
              </div>
            </div>

            {issuedCode && (
              <div className="p-3 rounded-[6px] border border-[var(--action)] text-[13px] space-y-1">
                <p className="text-[var(--muted)]">{issuedCode.kind === 'visitor' ? 'Lets one judge in from their own network. Test data only.' : 'Registers one office device.'} Works once, for {issuedCode.expiresInHours === 1 ? '1 hour' : `${issuedCode.expiresInHours} hours`}.</p>
                <p className="font-mono-tabular text-base font-semibold">{issuedCode.code}</p>
              </div>
            )}

            <ul className="divide-y divide-[var(--line)]">
              {devices.map((d) => (
                <li key={d.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      {d.label}
                      {d.isCurrent && <span className="ml-2 text-[12px] text-[var(--action)]">(this device)</span>}
                    </div>
                    <div className="text-[12px] text-[var(--muted)] font-mono-tabular">
                      {d.status}{d.approvedByName ? ` · approved by ${d.approvedByName}` : ''}
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {d.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act(async () => {
                          await apiFetch('/api/app/control/devices', { method: 'POST', body: { id: d.id, status: 'active' } });
                        })}
                        className="h-10 px-3 rounded-[6px] bg-[var(--action)] text-white text-[13px] font-medium"
                      >
                        Approve
                      </button>
                    )}
                    {d.status !== 'revoked' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act(async () => {
                          await apiFetch('/api/app/control/devices', { method: 'POST', body: { id: d.id, status: 'revoked' } });
                        })}
                        className="h-10 px-3 rounded-[6px] border border-[var(--blocked)] text-[var(--blocked)] text-[13px]"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-4">
            <h2 className="text-[15px] font-semibold border-b border-[var(--line)] pb-3">Office networks</h2>
            <ul className="divide-y divide-[var(--line)]">
              {sites.map((s) => (
                <li key={s.id} className="py-3 flex items-center justify-between gap-3 text-[13px]">
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      {s.label}
                      {s.isCurrent && <span className="ml-2 text-[12px] text-[var(--action)]">(you are here)</span>}
                    </div>
                    <div className="text-[12px] text-[var(--muted)] font-mono-tabular">
                      {s.cidr} · {s.active ? 'active' : 'disabled'}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void toggleSite(s)}
                    className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px] hover:bg-[var(--bg)]"
                  >
                    {s.active ? 'Disable' : 'Enable'}
                  </button>
                </li>
              ))}
            </ul>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSiteLabel.trim() || !newSiteCidr.trim()) return;
                void act(async () => {
                  await apiFetch('/api/app/control/sites', {
                    method: 'POST',
                    body: { action: 'add', label: newSiteLabel.trim(), cidr: newSiteCidr.trim() },
                  });
                  setNewSiteLabel('');
                  setNewSiteCidr('');
                  setNotice({ text: 'Office network added.' });
                });
              }}
              className="pt-2 border-t border-[var(--line)] grid grid-cols-[1fr_140px_auto] gap-2"
            >
              <input
                placeholder="Branch name"
                value={newSiteLabel}
                onChange={(e) => setNewSiteLabel(e.target.value)}
                className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px]"
              />
              <input
                placeholder="10.0.0.0/24"
                value={newSiteCidr}
                onChange={(e) => setNewSiteCidr(e.target.value)}
                className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-[13px] font-mono-tabular"
              />
              <button type="submit" disabled={busy} className="h-10 px-4 rounded-[6px] bg-[var(--action)] text-white text-[13px] font-medium">
                Add
              </button>
            </form>
          </section>
        </div>

        {/* 4. Erasure requests (s.12) */}
        <ErasureSection onError={fail} onChanged={(text) => { setNotice({ text }); void loadStatic(); }} />

        {/* 5. Reports and live cost meter */}
        <ReportsAndCost funnel={funnel} counsellors={counsellors} cost={cost} />
      </main>
    </div>
  );
}
