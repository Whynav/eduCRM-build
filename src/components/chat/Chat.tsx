'use client';

import { useEffect, useRef, useState } from 'react';

type Line = { id: string; mine: boolean; text: string; joinUrl?: string | null };
const input = 'w-full h-11 px-3 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-base';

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

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/public/chat', {
        method: 'POST', headers: token ? { 'x-chat-token': token } : {}, body: JSON.stringify(token ? { text } : guest ? { guest: true, name: form.name, consent: form.consent, text } : { ...form, text }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.message); return; }
      if (data.token) setToken(data.token);
      setMine([{ id: crypto.randomUUID(), mine: true, text }]);
      setText('');
    } catch { setError('You seem to be offline. Your message was not sent.'); } finally { setBusy(false); }
  }

  return (
    <main className="min-h-dvh flex justify-center sm:p-6">
      <div className="w-full max-w-md bg-[var(--surface)] sm:border border-[var(--line)] sm:rounded-[6px] flex flex-col min-h-dvh sm:min-h-0 sm:h-[640px]">
        <header className="px-5 py-4 border-b border-[var(--line)]">
          <h1 className="text-lg font-semibold">{guest ? 'Write to the college' : 'Chat with admissions'}</h1>
          <p className="text-sm text-[var(--muted)]">A counsellor replies here. Keep this page open.</p>
        </header>
        <div className="flex-1 overflow-y-auto p-5 space-y-2" aria-live="polite">
          {!token && !lines.length ? (
            <div className="space-y-3">
              <label className="block text-sm space-y-1"><span>{guest ? 'Your first name, or a made-up one' : 'Your name'}</span><input className={input} value={form.name} autoComplete="name" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              {!guest && <>
              <label className="block text-sm space-y-1"><span>Mobile number</span><input className={input} inputMode="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <label className="block text-sm space-y-1"><span>Date of birth</span><input type="date" className={input} value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} /></label>
              </>}
              <label className="flex gap-3 items-start text-sm py-1"><input type="checkbox" className="mt-0.5 size-5 accent-[var(--action)]" checked={form.consent} onChange={(e) => setForm({ ...form, consent: e.target.checked })} />
                {guest ? <span>I’m 18 or over, and I’m only trying this out.</span> : <span>You can store my details and contact me about admissions.<br /><span lang="hi" className="text-[var(--muted)]">आप मेरी जानकारी रख सकते हैं और प्रवेश के बारे में मुझसे संपर्क कर सकते हैं।</span></span>}</label>
              {guest ? <p className="text-[13px] text-[var(--muted)]">Write anything a student might. Put a made-up phone number in it, any way you like, and watch what the counsellor gets.</p> : <p className="text-xs text-[var(--muted)]">Under 18? We will ask a parent to agree before we reply.</p>}
            </div>
          ) : lines.map((l) => (
            <div key={l.id} className={`max-w-[85%] w-fit px-3 py-2 rounded-[6px] text-[15px] whitespace-pre-wrap break-words ${l.mine ? 'ml-auto bg-[var(--action)] text-white' : 'bg-[var(--bg)]'}`}>
              {l.joinUrl?.startsWith('/join/') ? 'Your counsellor is calling you here.' : l.joinUrl ? 'Before we can reply, please confirm your age and permission.' : l.text}
              {l.joinUrl && /^\/(join|consent)\//.test(l.joinUrl) && <a href={l.joinUrl} target="_blank" rel="noreferrer" className="mt-2 h-10 px-4 flex items-center justify-center rounded-[6px] bg-[var(--action)] text-white text-sm font-medium">{l.joinUrl.startsWith('/join/') ? 'Join the call' : 'Confirm'}</a>}
            </div>
          ))}
          <div ref={end} />
        </div>
        {error && <p role="alert" className="px-5 pb-2 text-sm text-[var(--blocked)]">{error}</p>}
        <form onSubmit={send} className="p-4 border-t border-[var(--line)] flex gap-2">
          <input aria-label="Message" placeholder={guest ? 'Write like a student would' : 'Ask about courses, fees or hostel'} className={input} value={text} onChange={(e) => setText(e.target.value)} />
          <button disabled={busy} className="h-11 px-5 rounded-[6px] bg-[var(--action)] text-white font-medium disabled:opacity-60">Send</button>
        </form>
      </div>
    </main>
  );
}
