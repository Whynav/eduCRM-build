'use client';

import { Fragment, useEffect, useRef } from 'react';
import type { SealedContact as Contact, TimelineEvent } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';
import { SealedContact } from '@/components/sealed-contact/SealedContact';
import { CHANNEL, day, length, rupees, time } from './format';

export type ContactActions = { active: string | null; disabled: boolean; onPick: (c: Contact) => void; onCall: (c: Contact) => void };

export function Timeline({ events, contacts, actions }: { events: TimelineEvent[]; contacts: Contact[]; actions: ContactActions }) {
  const box = useRef<HTMLDivElement>(null);
  const last = events.at(-1)?.id;
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [last]);
  // The message box can grow and squeeze this area. Keep the newest message in view when it does.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => el.scrollTo({ top: el.scrollHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const text = (t: string) => t.split(/(\{\{contact:[^}]+\}\}|\[username sealed\])/g).map((part, i) => {
    if (part === '[username sealed]') return <span key={i} data-tour="sealed" className="inline-flex items-center gap-1.5 h-[30px] px-2.5 align-middle rounded-full bg-[var(--seal)] text-[var(--ink)] text-[14px]"><Icon name="lock" className="size-3.5" />Username</span>;
    const id = /^\{\{contact:([^}]+)\}\}$/.exec(part)?.[1];
    const c = id ? byId.get(id) : undefined;
    return id ? (
      <SealedContact
        key={i}
        size="inline"
        contact={c}
        active={c?.id === actions.active}
        disabled={actions.disabled}
        onPick={actions.onPick}
        onCall={actions.onCall}
      />
    ) : (
      <Fragment key={i}>{part}</Fragment>
    );
  });

  return (
    <div ref={box} data-tour="chat" className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4" role="log" aria-label="Conversation">
      <div className="space-y-4">
        {events.length === 0 && (
          <p className="py-12 text-center text-[14px] text-[var(--muted)]">Nothing here yet. Say hello below.</p>
        )}
        {events.map((e, i) => {
          const newDay = i === 0 || day(events[i - 1].occurredAt) !== day(e.occurredAt);
          const isCall = e.channel === 'call' || e.channel === 'video';
          const mine = e.direction === 'out';
          const paid = mine || isCall;
          const isNote = Boolean(e.meta.note);
          const metaParts = [
            isNote ? 'Note, only staff see this' : mine ? 'You' : CHANNEL[e.channel],
            time(e.occurredAt),
            isCall && Boolean(e.meta.durationSec) ? length(e.meta.durationSec!) : null,
            paid && e.costInr > 0 ? rupees(e.costInr) : null,
            e.meta.simulated ? 'simulated' : null,
            e.meta.unverified ? 'not verified' : null,
          ].filter(Boolean);

          return (
            <Fragment key={e.id}>
              {newDay && (
                <p className="pt-2 pb-1 text-center text-[13px] text-[var(--muted)]">{day(e.occurredAt)}</p>
              )}
              {e.direction === 'internal' && !isNote ? (
                <p className="text-center text-[13px] text-[var(--muted)]">
                  {text(e.safeText.replace(/\.$/, ''))}{e.actorName ? `, ${e.actorName}` : ''}, {time(e.occurredAt)}
                </p>
              ) : (
                <div className={`flex flex-col ${mine && !isNote ? 'items-end' : 'items-start'}`}>
                  <header className="mb-1 px-1 flex flex-wrap items-center gap-x-1.5 text-[13px] leading-[20px] text-[var(--muted)]">
                    {!isNote && !mine && <Icon name={e.channel === 'call' ? 'phone' : e.channel} className="size-3.5" />}
                    <span className="tabular-nums">{metaParts.join(', ')}</span>
                    {e.actorName && <span className="sr-only">by {e.actorName}</span>}
                  </header>
                  <article
                    className={`appear w-fit max-w-[82%] px-4 py-2.5 rounded-[var(--r-block)] text-[16px] leading-[24px] whitespace-pre-wrap break-words ${
                      isNote
                        ? 'bg-[var(--note)] border border-[var(--line)] text-[var(--ink)]'
                        : mine
                          ? 'bg-[var(--ink)] text-[var(--on-action)]'
                          : 'bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {e.meta.subject && <p className="mb-1 font-semibold">{e.meta.subject}</p>}
                    <div>{text(e.safeText)}</div>
                  </article>
                </div>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
