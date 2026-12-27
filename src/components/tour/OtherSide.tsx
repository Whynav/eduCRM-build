'use client';

import { OpenDesk, useDemoOpen } from '@/components/front/OpenDesk';

/** After writing as a student: go and look at it from the counsellor's chair. Only while the demo is open. */
export function OtherSide() {
  return useDemoOpen() ? <OpenDesk label="See what the counsellor gets" to="/desk?mine" /> : null;
}
