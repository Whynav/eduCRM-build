import { getDb } from '@/server/db.ts';
import { checkSite, deny } from '@/server/guard/index.ts';

const ACTION = 'demo.outsider';

/** The real gate with the open demo's pass left out, so a visitor can see and log a genuine refusal. It never lets anyone in. */
export async function GET(req: Request) {
  const site = await checkSite(req, await getDb(), ACTION, true);
  return site instanceof Response ? site : deny('device_unregistered', { ip: site.ip, action: ACTION });
}
