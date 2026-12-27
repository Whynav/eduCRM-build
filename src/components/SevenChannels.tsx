'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { setSeven, tourPart } from '@/components/tour/parts';
import { btnPrimary, btnSecondary, panel } from '@/components/ui';

const NAMES = ['Ananya Rao', 'Farhan Ali', 'Sneha Kulkarni', 'Rohan Das', 'Zoya Khan', 'Arnav Gupta', 'Tara Menon'];
const GAP_MS = 2500; // long enough to watch each one land on the Desk

/** One invented student who reaches the college seven ways. Each message goes through the real gateway on its own. */
const story = (email: string) => [
  { channel: 'webchat', label: 'Web chat', text: `Hi, I want to join BBA. My email is ${email}` },
  { channel: 'whatsapp', label: 'WhatsApp', text: 'Same person from the website chat. Is hostel available?' },
  { channel: 'email', label: 'Email', text: 'Sending my class 12 marks, 91 percent. Please check if I can apply.', subject: 'My marks for BBA', byEmail: true },
  { channel: 'sms', label: 'SMS', text: 'Missed your call. I am free after 5.' },
  { channel: 'call', label: 'Phone call', text: 'Asked about fees and paying in instalments.', durationSec: 184 },
  { channel: 'video', label: 'Video call', text: 'Saw the campus and hostel on video. Liked the library.', durationSec: 420 },
  { channel: 'walkin', label: 'Walk-in', text: 'Visited with father. His number is nau aath saat che paanch char teen do ek shunya' },
];

export function SevenChannels() {
  const [name, setName] = useState('');
  const [sent, setSent] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(true);
  const turn = useRef(Math.floor(Math.random() * NAMES.length));
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const steps = story('student@example.com');

  async function run() {
    const who = NAMES[turn.current++ % NAMES.length], id = Math.floor(100000 + Math.random() * 900000);
    const phone = `6000${id}`, email = `${who.split(' ')[0].toLowerCase()}${id}@example.com`;
    setName(who); setSent(0); setError(''); setBusy(true);
    try {
      for (const [i, s] of story(email).entries()) {
        if (i) await new Promise((r) => setTimeout(r, tourPart() === null ? GAP_MS : 150));
        if (!live.current) return;
        await apiFetch('/api/app/dispatch/simulate', {
          method: 'POST',
          body: { channel: s.channel, kind: s.byEmail ? 'email' : 'phone', value: s.byEmail ? email : phone, name: who, text: s.text, subject: s.subject, durationSec: s.durationSec },
        });
        setSent(i + 1);
      }
      setSeven(who);
    } catch (e) { setError(e instanceof ApiRequestError ? e.payload.message : 'The connection dropped. Try again.'); } finally { setBusy(false); }
  }

  return (
    <section data-tour="seven" className={`${panel} w-full max-w-xl p-6 space-y-4`}>
      <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-[18px] leading-[28px] font-semibold">One student, seven channels</h2>
          <p className="text-[14px] text-[var(--muted)]">Press send, then open the student to see one conversation. Every message is marked simulated.</p>
        </div>
        <button type="button" disabled={busy} onClick={() => void run()} className={`${btnPrimary} shrink-0`}>{busy ? 'Sending' : 'Send all seven'}</button>
      </div>
      <ol className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 text-[14px]">
        {steps.map((s, i) => <li key={s.channel} className={i < sent ? 'font-medium' : 'text-[var(--muted)]'}>{s.label}{i < sent && <span className="font-normal">, sent</span>}</li>)}
      </ol>
      <p role="status" className="text-[14px]">{sent > 0 && !error && (sent < steps.length ? `${name} is at the top of the Desk now.` : `All seven are on ${name}’s one timeline.`)}</p>
      {sent === steps.length && !busy && <Link data-tour="all-sent" href="/desk?seven" className={btnSecondary}>Open {name}’s conversation</Link>}
      {error && <p role="alert" className="text-[14px] text-[var(--blocked)]">{error}</p>}
    </section>
  );
}
