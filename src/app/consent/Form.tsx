'use client';

import { useEffect, useState } from 'react';
import { ageBandFrom } from '@/server/gateway/age';
import { btnDanger, btnPrimary, field, panel } from '@/components/ui';

/** What the link says about itself, only to draw the right form at once. The server checks the link's signature before it shows or saves anything. */
function roleIn(token: string): 'student' | 'parent' | null {
  try { const r = JSON.parse(atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).role; return r === 'student' || r === 'parent' ? r : null; } catch { return null; }
}

export function ConsentForm() {
  const [token, setToken] = useState('');
  useEffect(() => { const t = window.location.pathname.split('/')[2] ?? ''; setToken(t); setRole(roleIn(t)); if (!roleIn(t)) setError('This link is not complete. Open it again from the message.'); }, []);

  const [role, setRole] = useState<'student' | 'parent' | null>(null);
  const [error, setError] = useState('');
  const [dob, setDob] = useState('');
  const [agree, setAgree] = useState(false);
  const [parentPhone, setParentPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ message: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/public/consent/${token}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setRole(null);
          setError(data.message || 'This consent link is invalid or expired.');
          return;
        }
        setRole(data.role);
      })
      .catch(() => undefined); // a weak signal: the form is already there, and sending it checks the link again
  }, [token]);

  const isMinor = role === 'student' && dob ? ageBandFrom(dob) === 'minor' : false;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/public/consent/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', dob, agree, parentPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not save consent.');
        return;
      }
      setDone({ message: data.message });
    } catch {
      setError('Network error while saving consent.');
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch(`/api/public/consent/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'withdraw' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not update consent.');
        return;
      }
      setDone({ message: data.message });
    } catch {
      setError('Network error while updating consent.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)]">
      <div className={`${panel} w-full max-w-md p-6 sm:p-8 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">
            {role === 'parent' ? 'Parent or guardian consent' : 'Age and contact consent'}
          </h1>
          <p className="text-[14px] text-[var(--muted)]">
            We keep only whether you are 18 or over, never your date of birth. This is a test build, so identity is not checked.
          </p>
        </div>

        {error && (
          <div role="alert" className="px-4 py-3 rounded-[var(--r-block)] bg-[var(--blocked-bg)] text-[14px] text-[var(--blocked)]">
            {error}
          </div>
        )}

        {done ? (
          <p role="status" className="px-4 py-3 rounded-[var(--r-block)] bg-[var(--bg)] text-[14px]">{done.message}</p>
        ) : role ? (
          <form onSubmit={submit} className="space-y-4 text-[14px]">
            {role === 'student' && (
              <label className="block space-y-2">
                <span className="font-medium">Date of birth</span>
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className={`${field} w-full h-11 text-[16px] tabular-nums`}
                />
              </label>
            )}

            {isMinor ? (
              <div className="space-y-3 p-4 rounded-[var(--r-block)] bg-[var(--bg)]">
                <p className="font-semibold text-[var(--ink)]">
                  Under 18: a parent or guardian must confirm consent before we contact you.
                </p>
                <label className="block space-y-2">
                  <span className="font-medium">Parent phone number</span>
                  <input
                    required
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className={`${field} w-full h-11 text-[16px] tabular-nums`}
                  />
                </label>
              </div>
            ) : (
              <label className="flex items-start gap-3 p-4 rounded-[var(--r-block)] bg-[var(--bg)]">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5 size-5 accent-[var(--action)] shrink-0"
                />
                <span>
                  {role === 'parent'
                    ? 'I am the parent or guardian. The college may contact my child about admission.'
                    : 'The college may contact me about admission.'}
                </span>
              </label>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button type="submit" disabled={busy} className={`${btnPrimary} w-full h-11`}>
                {busy ? 'Saving...' : isMinor ? 'Send link to parent' : 'Save consent'}
              </button>
              <button type="button" disabled={busy} onClick={() => void withdraw()} className={`${btnDanger} w-full h-11`}>
                {role === 'parent' ? 'No, do not contact us' : 'Stop contacting me'}
              </button>
            </div>
          </form>
        ) : !error ? (
          <p className="text-[14px] text-[var(--muted)]">Checking link...</p>
        ) : null}
      </div>
    </main>
  );
}
