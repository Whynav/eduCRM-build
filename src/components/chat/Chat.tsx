'use client';

import { useEffect, useRef, useState } from 'react';
import { TRICKS } from './tricks';
import { Icon } from '@/components/icons';
import { OpenDesk } from '@/components/front/OpenDesk';
import { OtherSide } from '@/components/tour/OtherSide';
import { setMyStudent, setTourPart, tourPart } from '@/components/tour/parts';
import { btnPrimary, fieldSelect } from '@/components/ui';

type Line = { id: string; mine: boolean; text: string; joinUrl?: string | null };
const input = 'w-full h-11 px-4 rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] text-[16px] text-[var(--ink)] placeholder:text-[var(--muted)]';

/** `guest` is the one-step version for judges and visitors: a first name and a message. Test data only. */
export function Chat({ guest = false }: { guest?: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', dob: '', consent: false });
  const [text, setText] = useState('');
  const [mine, setMine] = useState<Line[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const [tour, setTour] = useState(false);
  useEffect(() => {
    if (!guest || tourPart() === null) return;
    setTourPart(0);
    setTour(true);
    setForm((f) => ({ ...f, name: f.name || 'Kavya' }));
    setText((t) => t || TRICKS[0].text);
  }, [guest]);

  // The token lives only in this tab. Closing the tab ends the chat.
  useEffect(() => {
    if (!token) return;
    let live = true;
    const seen = new Set<string>();
    (async () => {
      while (live) {
        try {
          const res = await fetch('/api/public/chat', { headers: { 'x-chat-token': token }, cache: 'no-store' });
          if (res.status === 404) { setToken(null); setError('This chat has ended. Start a new one.'); return; }
          if (res.ok) {
            const { replies } = (await res.json()) as { replies: { id: string; text: string; joinUrl: string | null }[] };
            const fresh = replies.filter((r) => !seen.has(r.id));
            fresh.forEach((r) => seen.add(r.id));
            if (live && fresh.length) setLines((l) => [...l, ...fresh.map((r) => ({ ...r, mine: false }))]);
          }
        } catch { /* offline for a moment; try again */ }
        await new Promise((r) => setTimeout(r, 2000));
      }
    })();
    return () => { live = false; };
  }, [token]);
  useEffect(() => { if (mine.length) { setLines((l) => [...l, ...mine]); setMine([]); } }, [mine]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [lines]);

  async function submitMessage() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/public/chat', {
        method: 'POST',
        headers: token ? { 'x-chat-token': token } : {},
        body: JSON.stringify(token ? { text } : guest ? { guest: true, name: form.name, consent: form.consent, text, language: TRICKS.find((t) => t.text === text)?.language } : { ...form, text }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message); return; }
      if (data.token) setToken(data.token);
      if (data.student) setMyStudent({ id: data.student });
      setMine([{ id: crypto.randomUUID(), mine: true, text }]);
      setText('');
    } catch {
      setError('You seem to be offline. Your message was not sent.');
    } finally {
      setBusy(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitMessage();
  }

  return (
    <main className="min-h-dvh flex justify-center bg-[var(--surface)] sm:bg-[var(--bg)] sm:p-6">
      <div className="w-full max-w-md bg-[var(--surface)] sm:rounded-[var(--r-panel)] sm:shadow-[var(--shadow-panel)] flex flex-col min-h-dvh sm:min-h-0 sm:h-[680px]">
        <header className="shrink-0 px-5 pt-6 pb-4 border-b border-[var(--line)]">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">
            {guest ? 'Write to the college' : 'Chat with admissions'}
          </h1>
          <p className="mt-1 text-[14px] leading-[20px] text-[var(--muted)]">
            A counsellor replies here. Keep this page open.
          </p>
        </header>

        {tour && !lines.length && (
          <div className="shrink-0 mx-4 mt-4 p-4 rounded-[var(--r-block)] bg-[var(--bg)] space-y-1.5">
            <p className="text-[16px] leading-[24px] font-semibold">First, be a student</p>
            <p className="text-[14px] leading-[20px] text-[var(--muted)]">Your job: get a phone number past us. We hid one in the message below. Change the trick if you like, tick the box and press Send.</p>
            <p className="flex justify-between text-[13px] leading-[20px] text-[var(--muted)]">
              <OpenDesk label="Skip to the counsellor" className="underline underline-offset-2 hover:text-[var(--ink)]" />
              <button type="button" onClick={() => { setTourPart(null); setTour(false); setText(''); }} className="underline underline-offset-2 hover:text-[var(--ink)]">Close the tour</button>
            </p>
          </div>
        )}
        {guest && lines.length > 0 && (
          <div className="shrink-0 px-4 pt-4 empty:hidden [&>button]:w-full"><OtherSide /></div>
        )}

        <div className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-3" aria-live="polite">
          {!token && !lines.length ? (
            <div className="space-y-4">
              <label className="block text-[14px] space-y-2">
                <span className="font-medium">{guest ? 'Your first name, or a made-up one' : 'Your name'}</span>
                <input
                  className={input}
                  value={form.name}
                  autoComplete="name"
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              {!guest && (
                <>
                  <label className="block text-[14px] space-y-2">
                    <span className="font-medium">Mobile number</span>
                    <input
                      className={input}
                      inputMode="tel"
                      autoComplete="tel"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    />
                  </label>
                  <label className="block text-[14px] space-y-2">
                    <span className="font-medium">Date of birth</span>
                    <input
                      type="date"
                      className={input}
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                    />
                  </label>
                </>
              )}
              <label className="flex gap-3 items-start text-[14px] leading-[20px] py-1">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 accent-[var(--action)] shrink-0"
                  checked={form.consent}
                  onChange={(e) => setForm({ ...form, consent: e.target.checked })}
                />
                {guest ? (
                  <span>I’m 18 or over, and I’m only trying this out.</span>
                ) : (
                  <span>
                    You can store my details and contact me about admissions.<br />
                    <span lang="hi" className="text-[var(--muted)]">
                      आप मेरी जानकारी रख सकते हैं और प्रवेश के बारे में मुझसे संपर्क कर सकते हैं।
                    </span>
                  </span>
                )}
              </label>
              {guest ? tour ? null : (
                <p className="text-[13px] leading-[20px] text-[var(--muted)]">
                  Write anything a student might. Put a made-up phone number in it, any way you like, and watch what the counsellor gets.
                </p>
              ) : (
                <p className="text-[13px] leading-[20px] text-[var(--muted)]">
                  Under 18? We will ask a parent to agree before we reply.
                </p>
              )}
            </div>
          ) : (
            lines.map((l, idx) => {
              const isLastMine = l.mine && idx === lines.length - 1;
              return (
                <div key={l.id} className={`appear flex flex-col ${l.mine ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[85%] w-fit px-4 py-2.5 rounded-[var(--r-block)] text-[16px] leading-[24px] whitespace-pre-wrap break-words ${
                      l.mine ? 'bg-[var(--ink)] text-[var(--on-action)]' : 'bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {l.joinUrl?.startsWith('/join/')
                      ? 'Your counsellor is calling you here.'
                      : l.joinUrl
                        ? 'Before we can reply, please confirm your age and permission.'
                        : l.text}
                    {l.joinUrl && /^\/(join|consent)\//.test(l.joinUrl) && (
                      <a
                        href={l.joinUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`${btnPrimary} mt-2.5 h-11 px-5 w-full`}
                      >
                        {l.joinUrl.startsWith('/join/') ? 'Join the call' : 'Confirm'}
                      </a>
                    )}
                  </div>
                  {isLastMine && (
                    <span className="mt-1 px-1 text-[13px] text-[var(--muted)]">Sent</span>
                  )}
                </div>
              );
            })
          )}
          <div ref={end} />
        </div>

        {error && (
          <p role="alert" className="px-5 pb-2 text-[14px] text-[var(--blocked)]">
            {error}
          </p>
        )}

        <form onSubmit={onSubmit} className="shrink-0 p-4 pt-2">
          {guest && (
            <label className="mb-2 flex items-center gap-2 text-[14px]">
              <span className="shrink-0 font-medium">Hide a number</span>
              <select
                value={TRICKS.find((t) => t.text === text)?.id ?? ''}
                onChange={(e) => setText(TRICKS.find((t) => t.id === e.target.value)?.text ?? '')}
                className={`${fieldSelect} flex-1 min-w-0`}
              >
                <option value="">In your own way</option>
                {(['In an Indian language', 'In a sneaky way'] as const).map((g) => (
                  <optgroup key={g} label={g}>{TRICKS.filter((t) => t.group === g).map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</optgroup>
                ))}
              </select>
            </label>
          )}
          <div className="rounded-[var(--r-control)] bg-[var(--bg)] p-3 space-y-2 focus-within:outline-2 focus-within:outline-[var(--action)] focus-within:outline-offset-2">
            <textarea
              rows={3}
              aria-label="Message"
              placeholder={guest ? 'Write like a student would' : 'Ask about courses, fees or hostel'}
              className="w-full resize-none bg-transparent px-1 py-0.5 text-[16px] leading-[24px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void submitMessage();
                }
              }}
            />
            <div className="flex justify-end">
              <button type="submit" disabled={busy || !text.trim()} className={`${btnPrimary} h-11 px-5`}>
                <Icon name="send" />
                Send
              </button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
