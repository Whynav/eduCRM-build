'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ensureDeviceKeyPair, setStoredDeviceId } from '@/client/api';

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
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Register this device</h1>
          <p className="text-sm text-[var(--muted)]">
            This browser gets its own key, which can’t be copied to another device.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">One-time code</span>
            <input
              type="text"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="From your manager"
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm font-mono-tabular"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Name for this device</span>
            <input
              type="text"
              required
              placeholder="Front desk laptop"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={status === 'working'}
            className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60"
          >
            {status === 'working' ? 'Registering' : 'Register device'}
          </button>
        </form>

        {message && (
          <div
            className={`p-3 rounded-[6px] border text-sm ${
              status === 'error'
                ? 'border-[var(--blocked)] text-[var(--blocked)]'
                : 'border-[var(--action)] text-[var(--ink)]'
            }`}
          >
            <p>{message}</p>
            {deviceId && (
              <p className="mt-1 text-xs text-[var(--muted)] font-mono-tabular">Device {deviceId.slice(0, 8)}</p>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-[var(--line)] flex justify-between text-sm">
          <Link href="/login" className="text-[var(--action)] font-medium">
            Go to sign in
          </Link>
          <Link href="/" className="text-[var(--muted)]">
            Home
          </Link>
        </div>
      </div>
    </main>
  );
}
