'use client';

import { useEffect, useState } from 'react';
import type { ApiError } from '@contracts/edu-crm';
import { Refusal } from '@/components/desk/Frame';
import { useTour } from '@/components/tour/Tour';
import { outsiderSteps } from '@/components/tour/steps';

/** What anyone without a registered office computer gets. A real refusal from the real gate, with its own log entry. */
export default function OutsiderPage() {
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    let live = true;
    fetch('/api/auth/outsider', { cache: 'no-store' }).then((r) => r.json()).then((e) => { if (live) setError(e); })
      .catch(() => { if (live) setError({ error: 'server_error', message: 'No connection. Check your network and try again.' }); });
    return () => { live = false; };
  }, []);
  useTour(outsiderSteps, { part: 5, ready: Boolean(error) });
  return error ? <Refusal error={error} outsider /> : <div className="min-h-dvh bg-[var(--surface)]" role="status" aria-label="Trying the door" />;
}
