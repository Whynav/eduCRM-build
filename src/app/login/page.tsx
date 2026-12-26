'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { getStoredDeviceId, signIn } from '@/client/api';
import { btnPrimary, field, panel } from '@/components/ui';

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
      const role = await signIn(email.trim(), password);
      router.push(role === 'manager' ? '/control' : role === 'team_lead' ? '/team' : '/desk');
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Sign in failed.');
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)]">
      <div className={`${panel} w-full max-w-md p-6 sm:p-8 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Sign in</h1>
          <p className="text-[14px] text-[var(--muted)]">Works only on a registered device, on the office network.</p>
        </div>

        {!deviceId && (
          <div className="p-3.5 rounded-[var(--r-block)] bg-[var(--bg)] text-[14px] text-[var(--ink)]">
            This browser is not registered yet.{' '}
            <Link href="/enrol" className="underline underline-offset-2 font-semibold">
              Register it
            </Link>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="riya@educrm.local"
              className={`${field} w-full h-11`}
            />
          </label>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${field} w-full h-11`}
            />
          </label>
          <button type="submit" disabled={status === 'working'} className={`${btnPrimary} w-full h-11`}>
            {status === 'working' ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        {message && (
          <div role="alert" className="px-4 py-3 rounded-[var(--r-block)] bg-[var(--blocked-bg)] text-[14px] text-[var(--blocked)]">
            {message}
          </div>
        )}

        <div className="pt-4 border-t border-[var(--line)] flex justify-between text-[14px]">
          <Link href="/enrol" className="font-medium underline underline-offset-2">
            Register this device
          </Link>
          <Link href="/" className="text-[var(--muted)] hover:text-[var(--ink)]">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
