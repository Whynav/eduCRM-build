'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ensureDeviceKeyPair, setStoredDeviceId } from '@/client/api';
import { btnPrimary, field, panel } from '@/components/ui';

export default function EnrolPage() {
  const [code, setCode] = useState('');
  const [label, setLabel] = useState('');
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [deviceId, setDeviceId] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('working');
    setMessage('');
    try {
      const { publicKeyJwk } = await ensureDeviceKeyPair();
      const res = await fetch('/api/auth/enrol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim(), label: label.trim(), publicKeyJwk }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setMessage(data.message || 'That did not work. Try again.');
        return;
      }
      setStoredDeviceId(data.deviceId);
      setDeviceId(data.deviceId);
      setStatus('done');
      setMessage(
        data.status === 'active'
          ? 'Device registered. You can sign in now.'
          : 'Device registered. Your manager needs to approve it before you can sign in.'
      );
    } catch (err) {
      setStatus('error');
      setMessage(err instanceof Error ? err.message : 'Enrolment failed.');
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--bg)]">
      <div className={`${panel} w-full max-w-md p-6 sm:p-8 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Register this device</h1>
          <p className="text-[14px] text-[var(--muted)]">
            This browser gets its own key, which can’t be copied to another device.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">One-time code</span>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="From your manager"
              className={`${field} w-full h-11 tabular-nums`}
            />
          </label>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Name for this device</span>
            <input
              type="text"
              required
              placeholder="Front desk laptop"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className={`${field} w-full h-11`}
            />
          </label>
          <button type="submit" disabled={status === 'working'} className={`${btnPrimary} w-full h-11`}>
            {status === 'working' ? 'Registering' : 'Register device'}
          </button>
        </form>

        {message && (
          <div
            role="status"
            className={`px-4 py-3 rounded-[var(--r-block)] text-[14px] ${
              status === 'error'
                ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]'
                : 'bg-[var(--bg)] text-[var(--ink)]'
            }`}
          >
            <p>{message}</p>
            {deviceId && (
              <p className="mt-1 text-[13px] text-[var(--muted)] tabular-nums">Device {deviceId.slice(0, 8)}</p>
            )}
          </div>
        )}

        <div className="pt-4 border-t border-[var(--line)] flex justify-between text-[14px]">
          <Link href="/login" className="font-medium underline underline-offset-2">
            Go to sign in
          </Link>
          <Link href="/" className="text-[var(--muted)] hover:text-[var(--ink)]">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
