import { DenyError, guarded } from '@/server/guard/index.ts';

// There is no export. The route exists so an attempt is refused, logged and shown to the manager.
const refuse = guarded({ roles: ['counsellor', 'team_lead', 'manager'], action: 'leads.export' }, async () => {
  throw new DenyError('export_blocked');
});
export { refuse as GET, refuse as POST };
