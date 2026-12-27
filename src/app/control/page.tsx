'use client';

import { useCallback, useEffect, useState } from 'react';
import { Channels } from '@/components/control/Channels';
import { People } from '@/components/control/People';
import { Sources } from '@/components/control/Sources';
import { ImportStudents } from '@/components/control/ImportStudents';
import { apiFetch, ApiRequestError } from '@/client/api';
import { actionText, alertText, alertTitle, REASON } from '@/components/words';
import { lastMe, loadMe, PageOutline, rememberMe, PerimeterStrip, Refusal, Watermark, type Me } from '@/components/desk/Frame';
import { day, time } from '@/components/desk/format';
import { StaffNav } from '@/components/control/ControlNav';
import { DemoLock } from '@/components/control/DemoLock';
import { until, useTour } from '@/components/tour/Tour';
import { hasTried } from '@/components/tour/parts';
import { controlSteps } from '@/components/tour/steps';
import { ReportsAndCost, type CostMeterView, type CounsellorReportRow, type FunnelRow } from '@/components/control/ReportsAndCost';
import { ErasureSection } from '@/components/consent/ErasureSection';
import { Icon } from '@/components/icons';
import { btnDanger, btnPrimary, btnSecondary, field, panel, tabDarkActive, tabDarkIdle } from '@/components/ui';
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

const SECTIONS = [
  ['alerts', 'Alerts'],
  ['staff', 'Staff'],
  ['sources', 'Sources'],
  ['import', 'Import'],
  ['log', 'Log'],
  ['channels', 'Channels'],
  ['devices', 'Devices'],
  ['cost', 'Cost'],
  ['erasure', 'Delete data'],
] as const;

const FATAL = new Set<ApiError['error']>([
  'off_network', 'no_session', 'session_expired', 'device_unregistered',
  'device_pending', 'device_revoked', 'device_mismatch', 'bad_signature', 'role_denied', 'locked',
]);

/** One click can make several entries in a row. Every entry stays in the log; the table shows a run on one line. */
function grouped(rows: AuditRow[]) {
  const out: { row: AuditRow; from: number; times: number }[] = [];
  for (const r of rows) {
    const last = out.at(-1);
    if (
      last && r.outcome === 'allowed' && last.row.outcome === 'allowed' && r.leadIds.length === 0 && last.row.leadIds.length === 0
      && actionText(r.action) === actionText(last.row.action) && r.actorName === last.row.actorName && r.deviceLabel === last.row.deviceLabel
    ) {
      last.from = r.seq;
      last.times++;
    } else {
      out.push({ row: r, from: r.seq, times: 1 });
    }
  }
  return out;
}

export default function ControlPage() {
  const [me, setMe] = useState<Me | null>(lastMe);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  const [activeSection, setActiveSection] = useState<string>('alerts');
  // The menu follows the page: the current section is the last one whose top has passed under the bar.
  useEffect(() => {
    const follow = () => {
      const seen = SECTIONS.map(([id]) => id).filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 160);
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4 && window.scrollY > 0;
      setActiveSection(end ? SECTIONS[SECTIONS.length - 1][0] : seen.at(-1) ?? 'alerts');
    };
    window.addEventListener('scroll', follow, { passive: true });
    return () => window.removeEventListener('scroll', follow);
  }, []);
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
    loadMe()
      .then((m) => {
        if (m.user.role !== 'manager') {
          // Ask anyway, so the refusal on screen is the server's own, with its line in the log.
          return apiFetch('/api/app/control/alerts').then(() => undefined);
        }
        rememberMe(m); setMe(m);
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

  const startTour = useTour(controlSteps(hasTried(), {
    // Presses the real buttons on this page, so the tour can only show what the page really does.
    report: async () => {
      const shown = [...document.querySelectorAll<HTMLButtonElement>('[data-opened]')].filter((b) => b.getClientRects().length);
      shown.reverse().sort((a, b) => Number(b.dataset.opened) - Number(a.dataset.opened))[0]?.click();
      await until(() => document.querySelector('[data-tour="report"]'));
    },
    check: async () => { [...document.querySelectorAll<HTMLButtonElement>('#log button')].find((b) => b.textContent?.includes('Check'))?.click(); await until(() => document.querySelector('[data-tour="chain"]')); },
  }), { part: 5, ready: Boolean(me && cost && auditRows.length) });

  if (fatal) return <Refusal error={fatal} />;
  if (!me) {
    return <PageOutline />;
  }

  const nowMs = Date.now();

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
      <PerimeterStrip me={me} onTour={() => void startTour()}>
        <StaffNav role={me.user.role} active="control" />
      </PerimeterStrip>

      <div className="relative flex-1 max-w-[1280px] w-full mx-auto px-4 lg:px-6 py-4 flex flex-col lg:flex-row gap-6 items-start">
        <Watermark me={me} />

        {/* Sticky section links */}
        <nav aria-label="Control sections" className="w-full lg:w-[168px] shrink-0 lg:sticky lg:top-6 flex flex-wrap lg:flex-nowrap lg:flex-col gap-1 pb-1 lg:pb-0">
          {SECTIONS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={() => setActiveSection(id)}
              className={`${activeSection === id ? tabDarkActive : tabDarkIdle} justify-start px-4 h-10`}
            >
              {label}
            </a>
          ))}
        </nav>

        <main className="flex-1 min-w-0 w-full space-y-4">
          <h1 className="sr-only">Control</h1>

          {notice && (
            <div
              role="status"
              className={`appear px-4 py-3 rounded-[var(--r-block)] text-[14px] font-medium ${
                notice.bad ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]' : 'bg-[var(--surface)] shadow-[var(--shadow-panel)] text-[var(--ink)]'
              }`}
            >
              {notice.text}
            </div>
          )}

          {!me.review && <DemoLock busy={busy} act={act} say={(text) => setNotice({ text })} />}

          {/* 1. Blocked attempts (polled every 2.5s via quiet: true) */}
          <section id="alerts" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
            <div className="flex items-baseline justify-between gap-3">
              <div>
                <h2 className="text-[18px] leading-[28px] font-semibold">Blocked attempts</h2>
                <p className="text-[13px] text-[var(--muted)]">Live. Repeats are counted on one line.</p>
              </div>
              <span className="text-[13px] tabular-nums text-[var(--muted)]">{alerts.length} open</span>
            </div>

            {alerts.length === 0 ? (
              <p className="text-[14px] text-[var(--muted)]">No open alerts right now.</p>
            ) : (
              <ul className="space-y-2.5">
                {alerts.map((a) => {
                  const isFresh = nowMs - Date.parse(a.createdAt) < 60_000;
                  return (
                    <li
                      key={a.id}
                      className={`appear px-4 py-3.5 rounded-[var(--r-block)] flex flex-wrap items-center justify-between gap-3 text-[14px] ${
                        isFresh ? 'bg-[var(--blocked-bg)]' : 'bg-[var(--surface)] border border-[var(--line)]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <Icon
                          name="lock"
                          className={`size-5 mt-0.5 ${isFresh ? 'text-[var(--blocked)]' : 'text-[var(--muted)]'}`}
                        />
                        <div className="min-w-0 space-y-0.5">
                          <p className={`font-semibold ${isFresh ? 'text-[var(--blocked)]' : 'text-[var(--ink)]'}`}>
                            {alertTitle(a.kind)}, {a.hits > 1 ? `${a.hits} times` : 'once'}
                          </p>
                          <p className="text-[13px] text-[var(--ink)]">
                            {alertText(a.kind, a.message)}
                            {a.userName ? `, ${a.userName}` : ''}
                            {a.auditSeq ? `, entry ${a.auditSeq}` : ''}
                          </p>
                          <p className="text-[13px] text-[var(--muted)] tabular-nums">
                            {isFresh ? 'Just now' : `${day(a.createdAt)}, ${time(a.createdAt)}`}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act(async () => {
                          await apiFetch('/api/app/control/alerts', { method: 'POST', body: { id: a.id } });
                        })}
                        className={`${btnSecondary} bg-[var(--surface)]`}
                      >
                        Dismiss
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* 2. Staff & "What did they see?" */}
          <People onChanged={() => void loadStatic()} />
          <Sources onError={fail} />
          <ImportStudents onChanged={() => void loadStatic()} />

          {/* 3. Audit log and chain check */}
          <section id="log" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] leading-[28px] font-semibold">Audit log check</h2>
                <p className="text-[13px] text-[var(--muted)]">Every entry is locked to the one before it. Changing one shows up here.</p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runChainCheck()}
                className={btnPrimary}
              >
                Check the log
              </button>
            </div>

            {chain && (
              <div
                data-tour="chain"
                className={`px-4 py-3 rounded-[var(--r-block)] text-[14px] ${
                  chain.ok ? 'bg-[var(--bg)] text-[var(--ink)]' : 'bg-[var(--blocked-bg)] text-[var(--blocked)]'
                }`}
              >
                {chain.ok ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>Nothing has been changed in <strong className="font-semibold tabular-nums">{chain.count}</strong> entries.</span>
                    <span className="tabular-nums text-[13px] text-[var(--muted)] break-all">Seal: {chain.head.slice(0, 16)}</span>
                  </div>
                ) : (
                  <span className="font-semibold">Someone changed entry <span className="tabular-nums">{chain.brokenAtSeq}</span>.</span>
                )}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-[14px] border-collapse">
                <thead>
                  <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:pr-3 [&>th]:font-normal">
                    <th>Entry</th>
                    <th>Time</th>
                    <th>Action</th>
                    <th>Outcome</th>
                    <th>Who</th>
                    <th>Device</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {grouped(auditRows).slice(0, 15).map(({ row: r, from, times }) => (
                    <tr key={r.seq} className="[&>td]:py-2.5 [&>td]:pr-3">
                      <td className="tabular-nums text-[var(--muted)] whitespace-nowrap">{from === r.seq ? r.seq : `${from}–${r.seq}`}</td>
                      <td className="tabular-nums text-[var(--muted)] whitespace-nowrap">{time(r.at)}</td>
                      <td>
                        {actionText(r.action)}
                        {times > 1 && <span className="text-[var(--muted)]">, {times} times</span>}
                      </td>
                      <td className={r.outcome === 'blocked' ? 'font-semibold text-[var(--blocked)]' : 'text-[var(--ink)]'}>
                        {r.outcome === 'blocked' ? `Blocked: ${r.reason ? REASON[r.reason] : ''}` : 'Allowed'}
                      </td>
                      <td className="text-[var(--muted)]">{r.actorName ?? '—'}</td>
                      <td className="text-[var(--muted)]">{r.deviceLabel ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Channels */}
          <Channels />

          {/* 5. Devices & Office networks */}
          <div id="devices" className="grid lg:grid-cols-2 gap-4 scroll-mt-20">
            <section className={`${panel} p-6 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[18px] leading-[28px] font-semibold">Registered devices</h2>
                <div className="flex flex-wrap gap-2">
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
                    className={btnSecondary}
                  >
                    New device code
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void act(async () => {
                      setIssuedCode(await apiFetch<{ code: string; kind: string; expiresInHours: number }>('/api/app/control/codes', { method: 'POST', body: { kind: 'visitor' } }));
                    })}
                    className={btnSecondary}
                  >
                    Code for a judge
                  </button>
                </div>
              </div>

              {issuedCode && (
                <div className="p-4 rounded-[var(--r-block)] bg-[var(--bg)] space-y-1 text-[14px]">
                  <p className="text-[13px] text-[var(--muted)]">
                    {issuedCode.kind === 'visitor' ? 'Lets one judge in from their own network. Test data only.' : 'Registers one office device.'} Works once, for {issuedCode.expiresInHours === 1 ? '1 hour' : `${issuedCode.expiresInHours} hours`}.
                  </p>
                  <p className="tabular-nums text-[20px] font-semibold tracking-tight">{issuedCode.code}</p>
                </div>
              )}

              <ul className="divide-y divide-[var(--line)]">
                {devices.map((d) => (
                  <li key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {d.label}
                        {d.isCurrent && <span className="ml-2 text-[13px] font-normal text-[var(--muted)]">(this device)</span>}
                      </div>
                      <div className="text-[13px] text-[var(--muted)]">
                        {d.status}{d.approvedByName ? `, approved by ${d.approvedByName}` : ''}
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
                          className={btnPrimary}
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
                          className={btnDanger}
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className={`${panel} p-6 space-y-4`}>
              <h2 className="text-[18px] leading-[28px] font-semibold">Office networks</h2>
              <ul className="divide-y divide-[var(--line)]">
                {sites.map((s) => (
                  <li key={s.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-[14px]">
                    <div className="min-w-0">
                      <div className="font-semibold truncate">
                        {s.label}
                        {s.isCurrent && <span className="ml-2 text-[13px] font-normal text-[var(--muted)]">(you are here)</span>}
                      </div>
                      <div className="text-[13px] text-[var(--muted)] tabular-nums">
                        {s.cidr}, {s.active ? 'active' : 'disabled'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleSite(s)}
                      className={btnSecondary}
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
                className="pt-3 border-t border-[var(--line)] flex flex-wrap gap-2"
              >
                <input
                  placeholder="Branch name"
                  value={newSiteLabel}
                  onChange={(e) => setNewSiteLabel(e.target.value)}
                  className={`${field} flex-1 min-w-[140px]`}
                />
                <input
                  placeholder="10.0.0.0/24"
                  value={newSiteCidr}
                  onChange={(e) => setNewSiteCidr(e.target.value)}
                  className={`${field} w-[140px] tabular-nums`}
                />
                <button type="submit" disabled={busy} className={btnSecondary}>
                  Add
                </button>
              </form>
            </section>
          </div>

          {/* 6. Cost & reports */}
          <ReportsAndCost funnel={funnel} counsellors={counsellors} cost={cost} />

          {/* 7. Delete a student's data: DPDP Act s.12, kept one year under Rule 8(3) */}
          <ErasureSection onError={fail} onChanged={(text) => { setNotice({ text }); void loadStatic(); }} />
        </main>
      </div>
    </div>
  );
}
