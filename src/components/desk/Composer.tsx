'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Route, RouteOption, SealedContact as Contact } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';
import { IconSelect } from '@/components/IconSelect';
import { btnIcon, btnPrimary, btnSecondary } from '@/components/ui';

/** One grey block with everything for sending inside it. Send is the only black button. */
export function Composer({ to, options, busy, onSend, onCall, onNote, ask }: {
  ask?: ReactNode;
  to: Contact | null; options: RouteOption[] | null; busy: boolean;
  onSend: (text: string, route: Route) => Promise<boolean>;
  onCall: (route: Route, video?: boolean) => void;
  onNote: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [note, setNote] = useState(false);
  const [msg, setMsg] = useState<Route | ''>('');
  const [line, setLine] = useState<Route | ''>('');
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { setMsg(''); setLine(''); if (window.matchMedia('(min-width: 768px)').matches) box.current?.focus({ preventScroll: true }); }, [to?.id]); // on a phone the keyboard would cover the conversation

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
    <label>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => set(e.target.value as Route)}
        title={list.find((o) => o.route === value)?.why}
        className="h-10 px-3 rounded-full bg-[var(--surface)] border border-[var(--line)] text-[13px] font-medium text-[var(--ink)] max-w-[132px] xl:max-w-[180px]"
      >
        {list.map((o) => (
          <option key={o.route} value={o.route} disabled={!o.allowed}>
            {o.label}{o.allowed ? '' : `. ${o.why}`}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="shrink-0 px-3 md:px-4 pb-3 md:pb-4 pt-2">
      <div data-tour="composer" className={`rounded-[var(--r-control)] p-3 space-y-2 has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-[var(--action)] ${note ? 'bg-[var(--note)] border border-[var(--line)]' : 'bg-[var(--bg)]'}`}>
        {blocked && !note && (
          <div data-tour="permission" className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 rounded-[var(--r-block)] bg-[var(--surface)] text-[14px] text-[var(--ink)]">
            <p>{blocked}</p>
            {ask}
          </div>
        )}
        <textarea
          ref={box}
          rows={2}
          value={text}
          disabled={Boolean(blocked) && !note}
          aria-label={note ? 'Note' : 'Message'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
          placeholder={note ? 'Write a note for your team' : to ? `Write to ${to.relation} ${to.masked}` : 'Message'}
          className="w-full resize-none px-1 py-0.5 bg-transparent text-[16px] leading-[24px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none disabled:opacity-55"
        />
        <div className="flex flex-wrap items-center gap-2">
          {!note && route && pick('Send by', messages, route.route, setMsg)}
          <button
            type="button"
            aria-pressed={note}
            onClick={() => { setNote(!note); box.current?.focus(); }}
            className="h-10 px-3 rounded-full text-[13px] font-medium text-[var(--muted)] hover:bg-[var(--tint)] hover:text-[var(--ink)] transition-colors duration-150"
          >
            {note ? 'Cancel note' : 'Add note'}
          </button>
          <div className="ml-auto flex items-center gap-2">
            {!note && call && (
              <>
                <span className="hidden xl:inline-flex">{pick('Call by', calls, call.route, setLine)}</span>
                <IconSelect label={`Call by: ${call.label}`} icon="down" value={call.route} onChange={(v) => setLine(v as Route)} className="xl:hidden bg-[var(--surface)] border border-[var(--line)]">
                  {calls.map((o) => <option key={o.route} value={o.route} disabled={!o.allowed}>{o.label}{o.allowed ? '' : `. ${o.why}`}</option>)}
                </IconSelect>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onCall('browser', true)}
                  aria-label="Video call, free"
                  title="Video call, free"
                  className={btnIcon}
                >
                  <Icon name="video" />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onCall(call.route)}
                  className={`${btnSecondary} bg-[var(--surface)] border border-[var(--line)]`}
                >
                  <Icon name="phone" />
                  Call
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void send()}
              disabled={!canSend}
              className={btnPrimary}
            >
              {!note && <Icon name="send" />}
              {note ? 'Save note' : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
