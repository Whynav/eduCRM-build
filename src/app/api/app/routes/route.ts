import { DenyError, guarded } from '@/server/guard/index.ts';
import { loadReach } from '@/server/gateway/reach.ts';
import { listRouteOptions } from '@/server/gateway/routes.ts';

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** GET ?leadId=&contactId= (contactId optional). Prices and permission only: no student data. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const leadId = q.get('leadId') ?? '', contactId = q.get('contactId') || undefined;
  return guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'routes.list', quiet: true }, async (ctx) => {
    if (!UUID_RE.test(leadId) || (contactId && !UUID_RE.test(contactId))) throw new DenyError('not_in_scope');
    const reach = await loadReach(ctx.tx, ctx.asOwner, leadId, contactId);
    if (!reach) throw new DenyError('not_in_scope', [leadId]);
    return listRouteOptions(reach.route);
  })(req);
}
