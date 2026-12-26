'use client';

import { useState } from 'react';

export default function ChatPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<{ role: 'me' | 'desk'; text: string }[]>([]);
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || !phone.trim()) return;
    setStatus('sending');
    setError('');
    try {
      const res = await fetch('/api/public/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, text }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setError(data.message || 'Could not send message.');
        return;
      }
      setMessages((prev) => [...prev, { role: 'me', text }, { role: 'desk', text: data.message }]);
      setText('');
      setStatus('idle');
    } catch {
      setStatus('error');
      setError('Network error while sending message.');
    }
  }

  return (
    <main className="min-h-screen p-6 flex items-start justify-center">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Admissions chat</h1>
          <p className="text-xs text-[var(--muted)]">Real web chat · write-only. Messages are redacted before staff view them.</p>
        </div>

        <div className="min-h-[140px] max-h-[260px] overflow-y-auto space-y-2 p-3 rounded-[6px] border border-[var(--line)] bg-[var(--bg)]">
          {messages.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">Start a conversation with our admissions team.</p>
          ) : (
            messages.map((m, i) => (
              <div
                key={i}
                className={`p-2 rounded-[6px] text-sm ${
                  m.role === 'me'
                    ? 'bg-[var(--action)] text-white ml-8'
                    : 'bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] mr-8'
                }`}
              >
                {m.text}
              </div>
            ))
          )}
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm"
            />
            <input
              required
              placeholder="Phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm font-mono-tabular"
            />
          </div>
          <div className="flex gap-2">
            <input
              required
              placeholder="Type your message..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="flex-1 h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm"
            />
            <button
              type="submit"
              disabled={status === 'sending'}
              className="h-10 px-4 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60"
            >
              Send
            </button>
          </div>
        </form>

        {error && <p className="text-xs text-[var(--blocked)]">{error}</p>}
      </div>
    </main>
  );
}
