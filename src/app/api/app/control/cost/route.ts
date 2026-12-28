import rates from '@contracts/rates.json' with { type: 'json' };
import { guarded } from '@/server/guard/index.ts';
import type { CostMeter, Route } from '@contracts/edu-crm.ts';

export const GET = guarded(
  { roles: ['manager'], action: 'control.cost.view' },
  async (ctx) => {
    const meter = await ctx.asOwner(async (ownerTx) => {
      const seatRes = await ownerTx.query<{ n: number }>(
        `SELECT greatest(count(*), 1)::int AS n FROM users WHERE active = true AND role = 'counsellor'`
      );
      const seats = seatRes.rows[0].n;

      const month = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
      const routeRes = await ownerTx.query<{ route: Route; count: number; cost_inr: string; simulated: number }>(
        `SELECT route,
                count(*)::int AS count,
                coalesce(sum(cost_inr), 0)::text AS cost_inr,
                count(*) FILTER (WHERE coalesce((meta->>'simulated')::boolean, false))::int AS simulated
         FROM timeline_events
         WHERE to_char(occurred_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') = $1
         GROUP BY route
         ORDER BY sum(cost_inr) DESC, count(*) DESC`,
        [month]
      );

      const serverUsd = seats > 50 ? rates.usd.server_large : rates.usd.server_small;
      const fixedExGst = serverUsd * rates.usdInr + rates.fixedInr.backup_and_domain + rates.fixedInr.phone_number;
      const softwareInr = fixedExGst * (1 + rates.gst);
      const usageExGst = routeRes.rows.reduce((sum, r) => sum + Number(r.cost_inr), 0);
      const usageInr = usageExGst * (1 + rates.gst);
      const hasSimulated = routeRes.rows.some((r) => r.simulated > 0);

      const result: CostMeter & { hasSimulated: boolean; onFreePlans: boolean; gstRate: number } = {
        month,
        seats,
        softwareInr: Number(softwareInr.toFixed(2)),
        usageInr: Number(usageInr.toFixed(2)),
        perSeatInr: Number(((softwareInr + usageInr) / seats).toFixed(2)),
        // Same sum as "Software" at 50 seats in cost/COST.md: one server, backups and AI summaries.
        softwareAt50Inr: Number((((rates.usd.server_small * rates.usdInr + rates.fixedInr.backup_and_domain) / 50
          + (rates.aiPerSeat.in_m * rates.usd.ai_in_per_m + rates.aiPerSeat.out_m * rates.usd.ai_out_per_m) * rates.usdInr) * (1 + rates.gst)).toFixed(2)),
        byRoute: routeRes.rows.filter((r) => r.route !== 'internal').map((r) => ({
          route: r.route,
          count: r.count,
          costInr: Number(Number(r.cost_inr).toFixed(4)),
        })),
        hasSimulated,
        onFreePlans: process.env.DATA_MODE === 'synthetic',
        gstRate: rates.gst,
      };
      return result;
    });

    return meter;
  }
);
