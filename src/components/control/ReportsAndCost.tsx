'use client';

import { STAGE, rupees } from '@/components/desk/format';
import { ROUTE } from '@/components/words';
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
    <div className="space-y-6">
      {/* Live cost meter */}
      <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-[15px] font-semibold">Cost this month</h2>
            <p className="text-[13px] text-[var(--muted)]">
              {cost ? `${cost.seats} counsellors, including ${Math.round((cost.gstRate ?? 0.18) * 100)}% GST` : 'Loading cost data'}
              {cost?.hasSimulated ? '. Test events use real price lists.' : ''}
            </p>
          </div>
          {cost && (
            <div className="text-right font-mono-tabular">
              <div className="text-lg font-semibold text-[var(--ink)]">{rupees(cost.perSeatInr)} a seat</div>
              <div className="text-[13px] text-[var(--ink)]">{rupees(cost.perSeatAt50Inr)} a seat with 50 counsellors at this usage</div>
              <div className="text-[12px] text-[var(--muted)]">
                Server {rupees(cost.softwareInr / cost.seats)}, messages and calls {rupees(cost.usageInr / cost.seats)}
              </div>
            </div>
          )}
        </div>

        {!cost ? (
          <p className="text-[13px] text-[var(--muted)]">Loading usage breakdown...</p>
        ) : cost.byRoute.length === 0 ? (
          <p className="text-[13px] text-[var(--muted)]">No billable events recorded this month yet.</p>
        ) : (
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                <th className="py-2 font-medium">Route</th>
                <th className="py-2 font-medium text-right">Events</th>
                <th className="py-2 font-medium text-right">Cost before GST</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)] font-mono-tabular">
              {cost.byRoute.map((r) => (
                <tr key={r.route}>
                  <td className="py-2 font-sans">{ROUTE[r.route]}</td>
                  <td className="py-2 text-right">{r.count}</td>
                  <td className="py-2 text-right">{rupees(r.costInr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Funnel and counsellor table side by side */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
          <h2 className="text-[15px] font-semibold border-b border-[var(--line)] pb-3">Admissions funnel</h2>
          <ul className="space-y-2">
            {funnel.map((row) => (
              <li key={row.stage} className="grid grid-cols-[100px_1fr_40px] items-center gap-3 text-[13px]">
                <span className="text-[var(--ink)]">{STAGE[row.stage]}</span>
                <div className="h-2 rounded-[2px] bg-[var(--bg)] overflow-hidden">
                  <div
                    className="h-full bg-[var(--action)]"
                    style={{ width: `${Math.round((row.count / maxFunnel) * 100)}%` }}
                  />
                </div>
                <span className="text-right font-mono-tabular text-[var(--muted)]">{row.count}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-5 space-y-3">
          <h2 className="text-[15px] font-semibold border-b border-[var(--line)] pb-3">Counsellor load</h2>
          {counsellors.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">No active counsellors.</p>
          ) : (
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="text-left text-[var(--muted)] border-b border-[var(--line)]">
                  <th className="py-1.5 font-medium">Counsellor</th>
                  <th className="py-1.5 font-medium">Team</th>
                  <th className="py-1.5 font-medium text-right">Open</th>
                  <th className="py-1.5 font-medium text-right">Overdue</th>
                  <th className="py-1.5 font-medium text-right">Enrolled</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {counsellors.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-medium">{c.name}</td>
                    <td className="py-2 text-[var(--muted)]">{c.team_name ?? '—'}</td>
                    <td className="py-2 text-right font-mono-tabular">{c.open_leads}</td>
                    <td className={`py-2 text-right font-mono-tabular ${c.overdue > 0 ? 'text-[var(--blocked)] font-medium' : 'text-[var(--muted)]'}`}>
                      {c.overdue}
                    </td>
                    <td className="py-2 text-right font-mono-tabular">{c.enrolled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
