'use client';

import { STAGE, rupees } from '@/components/desk/format';
import { ROUTE } from '@/components/words';
import { panel } from '@/components/ui';
import type { CostMeter, Stage } from '@contracts/edu-crm';

export type FunnelRow = { stage: Stage; count: number };
export type CounsellorReportRow = {
  id: string;
  name: string;
  team_name: string | null;
  open_leads: number;
  enrolled: number;
  overdue: number;
};
export type CostMeterView = CostMeter & { hasSimulated?: boolean; gstRate?: number };

export function ReportsAndCost({
  funnel,
  counsellors,
  cost,
}: {
  funnel: FunnelRow[];
  counsellors: CounsellorReportRow[];
  cost: CostMeterView | null;
}) {
  const maxFunnel = Math.max(1, ...funnel.map((f) => f.count));

  return (
    <div id="cost" className="space-y-4 scroll-mt-20">
      {/* Live cost meter */}
      <section className={`${panel} p-6 space-y-5`}>
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h2 className="text-[18px] leading-[28px] font-semibold">Cost this month</h2>
            <p className="text-[13px] text-[var(--muted)]">
              {cost ? `${cost.seats} counsellors, including ${Math.round((cost.gstRate ?? 0.18) * 100)}% GST` : 'Loading cost data'}
              {cost?.hasSimulated ? '. Test messages, real prices' : ''}{cost ? '. AI summaries are not counted here.' : ''}
            </p>
          </div>
          {cost && (
            <div>
              <div className="text-[30px] leading-[38px] tracking-[-0.75px] font-semibold tabular-nums">
                {rupees(cost.perSeatAt50Inr)} <span className="text-[14px] font-normal tracking-normal text-[var(--muted)]">a seat in an office of 50</span>
              </div>
              <div className="text-[13px] text-[var(--muted)] tabular-nums">
                {rupees(cost.perSeatInr)} a seat for these {cost.seats}: {rupees(cost.softwareInr / cost.seats)} server, {rupees(cost.usageInr / cost.seats)} messages and calls
              </div>
              <div className="text-[13px] text-[var(--muted)]">On a computer the college already owns, the server part is ₹0.</div>
            </div>
          )}
        </div>

        {!cost ? (
          <p className="text-[13px] text-[var(--muted)]">Loading usage breakdown...</p>
        ) : cost.byRoute.length === 0 ? (
          <p className="text-[13px] text-[var(--muted)]">No billable events recorded this month yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[14px] border-collapse">
              <thead>
                <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:font-normal">
                  <th>Route</th>
                  <th className="text-right">Events</th>
                  <th className="text-right">Cost before GST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)] tabular-nums">
                {cost.byRoute.map((r) => (
                  <tr key={r.route}>
                    <td className="py-2.5">{ROUTE[r.route]}</td>
                    <td className="py-2.5 text-right">{r.count}</td>
                    <td className="py-2.5 text-right">{rupees(r.costInr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Funnel and counsellor table side by side */}
      <div className="grid lg:grid-cols-2 gap-4">
        <section className={`${panel} p-6 space-y-4`}>
          <h2 className="text-[18px] leading-[28px] font-semibold">Admissions funnel</h2>
          <ul className="space-y-2.5">
            {funnel.map((row) => (
              <li key={row.stage} className="grid grid-cols-[100px_1fr_40px] items-center gap-3 text-[14px]">
                <span className="text-[var(--ink)]">{STAGE[row.stage]}</span>
                <div className="h-2 rounded-full bg-[var(--bg)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--ink)]"
                    style={{ width: `${Math.round((row.count / maxFunnel) * 100)}%` }}
                  />
                </div>
                <span className="text-right tabular-nums text-[var(--muted)]">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${panel} p-6 space-y-4`}>
          <h2 className="text-[18px] leading-[28px] font-semibold">Counsellor load</h2>
          {counsellors.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">No active counsellors.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-[14px] border-collapse">
                <thead>
                  <tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:font-normal">
                    <th>Counsellor</th>
                    <th>Team</th>
                    <th className="text-right">Open</th>
                    <th className="text-right">Late</th>
                    <th className="text-right">Enrolled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {counsellors.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 font-semibold">{c.name}</td>
                      <td className="py-2.5 text-[var(--muted)]">{c.team_name ?? '—'}</td>
                      <td className="py-2.5 text-right tabular-nums">{c.open_leads}</td>
                      <td className={`py-2.5 text-right tabular-nums ${c.overdue > 0 ? 'font-semibold text-[var(--ink)]' : 'text-[var(--muted)]'}`}>
                        {c.overdue}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{c.enrolled}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
