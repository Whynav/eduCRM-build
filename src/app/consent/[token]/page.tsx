'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ageBandFrom } from '@/server/gateway/age';

export default function ConsentPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const [role, setRole] = useState<'student' | 'parent' | null>(null);
  const [error, setError] = useState('');
  const [dob, setDob] = useState('');
  const [agree, setAgree] = useState(false);
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ message: string; parentUrl?: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`/api/public/consent/${token}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setError(data.message || 'This consent link is invalid or expired.');
          return;
        }
        setRole(data.role);
      })
      .catch(() => setError('Could not load consent page.'));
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
        body: JSON.stringify({ action: 'submit', dob, agree, parentName, parentPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not save consent.');
        return;
      }
      setDone({ message: data.message, parentUrl: data.parentUrl });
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
    <main className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)]">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold">
            {role === 'parent' ? 'Parent or guardian consent' : 'Age and contact consent'}
          </h1>
          <p className="text-[13px] text-[var(--muted)]">
            Identity checking is simulated in this build. Only your age band is stored, never your date of birth.
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-[6px] border border-[var(--blocked)] text-[13px] text-[var(--blocked)]">
            {error}
          </div>
        )}

        {done ? (
          <div className="space-y-3 text-[13px]">
            <p className="p-3 rounded-[6px] border border-[var(--action)]">{done.message}</p>
            {done.parentUrl && (
              <Link
                href={done.parentUrl}
                className="h-10 px-4 inline-flex items-center rounded-[6px] bg-[var(--action)] text-white font-medium"
              >
                Open parent consent page (simulated)
              </Link>
            )}
          </div>
        ) : role ? (
          <form onSubmit={submit} className="space-y-3 text-[13px]">
            {role === 'student' && (
              <label className="block space-y-1">
                <span className="font-medium text-[var(--muted)]">Date of birth</span>
                <input
                  type="date"
                  required
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] font-mono-tabular"
                />
              </label>
            )}

            {isMinor ? (
              <div className="space-y-3 p-3 rounded-[6px] border border-[var(--warning)] bg-[var(--bg)]">
                <p className="text-[var(--warning)] font-medium">
                  Under 18: a parent or guardian must confirm consent before we contact you.
                </p>
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--muted)]">Parent or guardian name</span>
                  <input
                    required
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-medium text-[var(--muted)]">Parent phone number</span>
                  <input
                    required
                    value={parentPhone}
                    onChange={(e) => setParentPhone(e.target.value)}
                    className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] font-mono-tabular"
                  />
                </label>
              </div>
            ) : (
              <label className="flex items-start gap-2.5 p-3 rounded-[6px] border border-[var(--line)] bg-[var(--bg)]">
                <input
                  type="checkbox"
                  checked={agree}
                  onChange={(e) => setAgree(e.target.checked)}
                  className="mt-0.5 size-4"
                />
                <span>
                  {role === 'parent'
                    ? 'I am the parent or guardian and agree to admissions counselling contact.'
                    : 'I agree to be contacted by the admissions team for counselling.'}
                </span>
              </label>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white font-medium disabled:opacity-50"
              >
                {busy ? 'Saving...' : isMinor ? 'Send link to parent' : 'Save consent'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void withdraw()}
                className="w-full h-10 rounded-[6px] border border-[var(--blocked)] text-[var(--blocked)] font-medium"
              >
                Stop contacting me
              </button>
            </div>
          </form>
        ) : !error ? (
          <p className="text-[13px] text-[var(--muted)]">Checking link...</p>
        ) : null}
      </div>
    </main>
  );
}
