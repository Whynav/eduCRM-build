import { guarded } from '@/server/guard/index.ts';
import type { PerimeterStatus } from '@contracts/edu-crm.ts';

export const GET = guarded(
  { roles: ['counsellor', 'team_lead', 'manager'], action: 'perimeter.check' },
  async (ctx) => {
    const status: PerimeterStatus = {
      network: true,
      device: true,
      session: true,
      siteLabel: ctx.siteLabel,
      deviceLabel: ctx.deviceLabel,
    };
    return {
      user: { id: ctx.userId, name: ctx.userName, role: ctx.role, teamId: ctx.teamId },
      perimeter: status,
      review: ctx.review,
      viewAs: ctx.viewAs?.name ?? null,
    };
  }
);
