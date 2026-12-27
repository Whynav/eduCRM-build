'use client';

import { useEffect, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { SimulatedPhones } from '@/components/consent/SimulatedPhones';
import { SevenChannels } from '@/components/SevenChannels';
import { btnPrimary, field, panel } from '@/components/ui';
import { StaffNav } from '@/components/control/ControlNav';
import { lastMe, PageOutline, PerimeterStrip, Refusal, rememberMe, type Me } from '@/components/desk/Frame';
import { until, useTour } from '@/components/tour/Tour';
import { simulatorSteps } from '@/components/tour/steps';
import type { ApiError, Channel } from '@contracts/edu-crm';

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
  const [me, setMe] = useState<Me | null>(lastMe);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  useEffect(() => {
    apiFetch<Me>('/api/app/me').then((m) => (m.user.role === 'manager' ? (rememberMe(m), setMe(m)) : setFatal({ error: 'role_denied', message: 'Only managers can open the simulator.' })))
      .catch((e) => setFatal(e instanceof ApiRequestError ? e.payload : { error: 'server_error', message: 'No connection. Check your network and try again.' }));
  }, []);
  const startTour = useTour(simulatorSteps(async () => {
    document.querySelector<HTMLButtonElement>('[data-tour="seven"] button')?.click();
    await until(() => document.querySelector('[data-tour="all-sent"]'), 40_000);
  }), { part: 2, ready: Boolean(me), count: [0, 2] });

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
      setResult(`Accepted via signed webhook (${res.status}), ID ${res.providerEventId}`);
    } catch (err) {
      setStatus('error');
      if (err instanceof ApiRequestError) {
        setResult(`${err.payload.message}${err.payload.auditSeq ? ` (entry ${err.payload.auditSeq})` : ''}`);
      } else {
        setResult('Could not send simulated event.');
      }
    }
  }

  if (fatal) return <Refusal error={fatal} />;
  if (!me) return <PageOutline />;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)]">
    <PerimeterStrip me={me} onTour={() => void startTour()}><StaffNav role={me.user.role} active="simulator" /></PerimeterStrip>
    <main className="flex-1 p-4 sm:p-6 flex flex-col items-center gap-4">
      <SevenChannels />
      <div data-tour="one" className={`${panel} w-full max-w-xl p-6 space-y-5`}>
        <div className="border-b border-[var(--line)] pb-4">
          <div className="space-y-1">
            <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Channel simulator</h1>
            <p className="text-[14px] text-[var(--muted)]">
              Send a test message as a student. It goes through the same door as a real one.
            </p>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Channel</span>
              <select
                value={channel}
                onChange={(e) => {
                  const ch = e.target.value as Exclude<Channel, 'system'>;
                  setChannel(ch);
                  if (ch === 'email') setKind('email');
                }}
                className={`${field} w-full`}
              >
                {CHANNELS.map((ch) => (
                  <option key={ch} value={ch}>{CHANNEL_NAME[ch] ?? ch}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Sender type</span>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as 'phone' | 'email')}
                className={`${field} w-full`}
              >
                <option value="phone">Phone</option>
                <option value="email">Email</option>
              </select>
            </label>
          </div>

          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Made-up number or email</span>
            <input
              type="text"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className={`${field} w-full tabular-nums`}
            />
          </label>

          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Student name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`${field} w-full`}
            />
          </label>

          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Message. Any number inside gets sealed.</span>
            <textarea
              required
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full p-3.5 rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] text-[16px] leading-[24px]"
            />
          </label>

          <button type="submit" disabled={status === 'sending'} className={`${btnPrimary} w-full h-11`}>
            {status === 'sending' ? 'Sending...' : 'Send test message'}
          </button>
        </form>

        {result && (
          <div
            role="status"
            className={`px-4 py-3 rounded-[var(--r-block)] text-[14px] ${
              status === 'error'
                ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]'
                : 'bg-[var(--bg)] text-[var(--ink)]'
            }`}
          >
            {result}
          </div>
        )}
      </div>
      <SimulatedPhones />
    </main>
    </div>
  );
}
