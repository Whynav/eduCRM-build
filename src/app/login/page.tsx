'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getStoredDeviceId, signIn } from '@/client/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'working' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setDeviceId(getStoredDeviceId());
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('working');
    setMessage('');
    try {
      // Sent even from an unregistered browser, so the attempt is refused and logged by the server.
      const role = await signIn(email.trim(), password);
      router.push(role === 'manager' ? '/control' : role === 'team_lead' ? '/team' : '/desk');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Sign in failed.');
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Sign in</h1>
          <p className="text-sm text-[var(--muted)]">Works only on a registered device, on the office network.</p>
        </div>

        {!deviceId && (
          <div className="p-3 rounded-[6px] border border-[var(--warning)] text-sm text-[var(--warning)]">
            This browser is not registered yet.{' '}
            <Link href="/enrol" className="underline font-medium">
              Register it
            </Link>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="riya@educrm.local"
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={status === 'working'}
            className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60"
          >
            {status === 'working' ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {message && (
          <div className="p-3 rounded-[6px] border border-[var(--blocked)] text-sm text-[var(--blocked)]">
            {message}
          </div>
        )}

        <div className="pt-2 border-t border-[var(--line)] flex justify-between text-sm">
          <Link href="/enrol" className="text-[var(--action)] font-medium">
            Register this device
          </Link>
          <Link href="/" className="text-[var(--muted)]">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
