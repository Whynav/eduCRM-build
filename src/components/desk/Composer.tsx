'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Route, RouteOption, SealedContact as Contact } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';

const field = 'h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[13px] w-[148px]';

/** One box for every channel. The right route is already chosen; changing it is optional. */
export function Composer({ to, options, busy, onSend, onCall, onNote, ask }: {
  ask?: ReactNode;
  to: Contact | null; options: RouteOption[] | null; busy: boolean; onSend: (text: string, route: Route) => Promise<boolean>; onCall: (route: Route, video?: boolean) => void; onNote: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [msg, setMsg] = useState<Route | ''>('');
  const [line, setLine] = useState<Route | ''>('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setMsg(''); setLine(''); box.current?.focus({ preventScroll: true }); }, [to?.id]);

  const messages = options?.filter((o) => o.unit === 'message') ?? [], calls = options?.filter((o) => o.unit === 'minute') ?? [];
  const route = messages.find((o) => o.route === msg && o.allowed) ?? messages.find((o) => o.allowed);
  const call = calls.find((o) => o.route === line && o.allowed) ?? calls.find((o) => o.allowed);
  const blocked = options && !route && !call ? options[0]?.why : null;
  const canSend = Boolean(text.trim()) && !busy && (note || Boolean(route));

  async function send() {
    if (!canSend) return;
    if (await (note ? onNote(text) : onSend(text, route!.route))) { setText(''); setNote(false); }
  }
  const pick = (label: string, list: RouteOption[], value: string, set: (r: Route) => void) => (
    <label><span className="sr-only">{label}</span>
      <select className={field} value={value} onChange={(e) => set(e.target.value as Route)} title={list.find((o) => o.route === value)?.why}>
        {list.map((o) => <option key={o.route} value={o.route} disabled={!o.allowed}>{o.label}{o.allowed ? '' : `. ${o.why}`}</option>)}
      </select></label>
  );
  return (
    <div className="border-t border-[var(--line)] bg-[var(--surface)] px-4 sm:px-6 py-3">
      <div className="max-w-[720px] mx-auto space-y-2">
        {blocked && !note && <div className="pl-3 pr-1.5 py-1.5 min-h-10 flex flex-wrap items-center justify-between gap-2 rounded-[6px] bg-[var(--note)] text-[var(--warning)]"><p>{blocked}</p>{ask}</div>}
        <textarea ref={box} rows={2} value={text} disabled={Boolean(blocked) && !note} aria-label={note ? 'Note' : 'Message'}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
          placeholder={note ? 'Write a note for your team' : to ? `Message ${to.relation} ${to.masked}` : 'Message'}
          className={`w-full resize-none px-3 py-2 rounded-[6px] border border-[var(--line)] text-[15px] leading-relaxed disabled:opacity-60 ${note ? 'bg-[var(--note)]' : 'bg-[var(--bg)]'}`} />
        <div className="flex flex-wrap items-center gap-2">
          {!note && route && pick('Send by', messages, route.route, setMsg)}
          <button type="button" onClick={() => void send()} disabled={!canSend} className="h-10 px-4 inline-flex items-center gap-2 rounded-[6px] bg-[var(--action)] text-white font-medium disabled:opacity-50 transition-[background-color,transform] duration-150 active:scale-[0.97]">
            {!note && <Icon name="send" />}{note ? 'Save note' : 'Send'}</button>
          <button type="button" aria-pressed={note} onClick={() => { setNote(!note); box.current?.focus(); }} className="h-10 px-3 rounded-[6px] text-[13px] text-[var(--muted)] hover:bg-[var(--bg)]">{note ? 'Cancel note' : 'Add note'}</button>
          {!note && call && (
            <div className="sm:ml-auto flex gap-2">
              {pick('Call by', calls, call.route, setLine)}
              <button type="button" disabled={busy} onClick={() => onCall(call.route)} className="h-10 px-4 inline-flex items-center gap-2 rounded-[6px] bg-[var(--ink)] text-white font-medium disabled:opacity-50 transition-[background-color,transform] duration-150 active:scale-[0.97]"><Icon name="phone" />Call</button>
              <button type="button" disabled={busy} onClick={() => onCall('browser', true)} aria-label="Video call, free" title="Video call, free" className="w-10 h-10 grid place-items-center rounded-[6px] border border-[var(--line)] hover:bg-[var(--bg)] disabled:opacity-50"><Icon name="video" /></button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
