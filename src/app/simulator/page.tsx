'use client';

import { useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiRequestError } from '@/client/api';
import { SimulatedPhones } from '@/components/consent/SimulatedPhones';
import type { Channel } from '@contracts/edu-crm';

const CHANNELS: Exclude<Channel, 'system'>[] = [
  'whatsapp', 'sms', 'call', 'email', 'webchat', 'video', 'walkin',
];

const CHANNEL_NAME: Record<string, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'Email', webchat: 'Web chat', voice: 'Phone call', video: 'Video call', walkin: 'Walk-in', web: 'Website', web_form: 'Website form', call: 'Call' };

export default function SimulatorPage() {
  const [channel, setChannel] = useState<Exclude<Channel, 'system'>>('whatsapp');
  const [kind, setKind] = useState<'phone' | 'email'>('phone');
  const [value, setValue] = useState('+919876543210');
  const [name, setName] = useState('Riya Sharma');
  const [text, setText] = useState('Hi, call papa on nau aath saat che paanch char teen do ek zero');
  const [status, setStatus] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [result, setResult] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('sending');
    setResult('');
    try {
      const res = await apiFetch<{
        ok: boolean;
        status?: string;
        providerEventId?: string;
        message?: string;
      }>('/api/app/dispatch/simulate', {
        method: 'POST',
        body: { channel, kind, value, name, text },
      });
      if (!res.ok) {
        setStatus('error');
        setResult(res.message || 'Simulated event rejected.');
        return;
      }
      setStatus('ok');
      setResult(`Accepted via signed webhook (${res.status}) · ID ${res.providerEventId}`);
    } catch (err) {
      setStatus('error');
      if (err instanceof ApiRequestError) {
        setResult(`${err.payload.message}${err.payload.auditSeq ? ` (Audit #${err.payload.auditSeq})` : ''}`);
      } else {
        setResult('Could not send simulated event.');
      }
    }
  }

  return (
    <main className="min-h-screen p-6 flex flex-col items-center gap-6">
      <div className="w-full max-w-xl bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-[var(--ink)]">Channel simulator</h1>
            <p className="text-xs text-[var(--muted)]">
              Send a test message as a student. It goes through the same door as a real one.
            </p>
          </div>
          <Link
            href="/desk"
            className="h-10 px-3 shrink-0 inline-flex items-center rounded-[6px] border border-[var(--line)] text-xs font-medium text-[var(--ink)]"
          >
            Back to desk
          </Link>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Channel</span>
              <select
                value={channel}
                onChange={(e) => {
                  const ch = e.target.value as Exclude<Channel, 'system'>;
                  setChannel(ch);
                  if (ch === 'email') setKind('email');
                }}
                className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>{CHANNEL_NAME[ch] ?? ch}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Sender type</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'phone' | 'email')}
                className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
              >
                <option value="phone">Phone</option>
                <option value="email">Email</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Made-up number or email</span>
            <input
              type="text"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm font-mono-tabular"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Student name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Message. Any number inside gets sealed.</span>
            <textarea
              required
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full p-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm"
            />
          </label>

          <button
            type="submit"
            disabled={status === 'sending'}
            className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60"
          >
            {status === 'sending' ? 'Sending...' : 'Send test message'}
          </button>
        </form>

        {result && (
          <div
            className={`p-3 rounded-[6px] border text-sm ${
              status === 'error'
                ? 'border-[var(--blocked)] text-[var(--blocked)]'
                : 'border-[var(--action)] text-[var(--ink)]'
            }`}
          >
            {result}
          </div>
        )}
      </div>
      <SimulatedPhones />
    </main>
  );
}
