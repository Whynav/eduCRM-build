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
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const text = (t: string) => t.split(/(\{\{contact:[^}]+\}\})/g).map((part, i) => {
    const id = /^\{\{contact:([^}]+)\}\}$/.exec(part)?.[1];
    const c = id ? byId.get(id) : undefined;
    return id ? <SealedContact key={i} contact={c} active={c?.id === actions.active} disabled={actions.disabled} onPick={actions.onPick} onCall={actions.onCall} /> : <Fragment key={i}>{part}</Fragment>;
  });
  return (
    <div ref={box} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5" role="log" aria-label="Conversation">
      <div className="max-w-[720px] mx-auto space-y-3">
        {events.length === 0 && <p className="py-12 text-center text-[var(--muted)]">Nothing here yet. Say hello below.</p>}
        {events.map((e, i) => {
          const newDay = i === 0 || day(events[i - 1].occurredAt) !== day(e.occurredAt);
          const isCall = e.channel === 'call' || e.channel === 'video', mine = e.direction === 'out';
          const paid = mine || isCall;
          return (
            <Fragment key={e.id}>
              {newDay && <p className="pt-3 pb-1 text-center text-xs font-medium text-[var(--muted)]">{day(e.occurredAt)}</p>}
              {e.direction === 'internal' && !e.meta.note ? (
                <p className="text-center text-[13px] text-[var(--muted)]">{e.safeText} {e.actorName && `${e.actorName}, `}{time(e.occurredAt)}</p>
              ) : (
                <article className={`w-fit max-w-[88%] rounded-[6px] px-3.5 py-2.5 ${e.meta.note ? 'bg-[var(--note)]' : mine ? 'ml-auto bg-[var(--tint)]' : 'bg-[var(--surface)] border border-[var(--line)]'}`}>
                  <header className="flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--muted)]">
                    {e.meta.note ? <span className="font-medium">Note, only staff see this</span> : <><Icon name={e.channel === 'call' ? 'phone' : e.channel} className="size-3.5" /><span className="font-medium text-[var(--ink)]">{CHANNEL[e.channel]}</span></>}
                    <span className="tabular-nums">{time(e.occurredAt)}</span>
                    {isCall && Boolean(e.meta.durationSec) && <span className="tabular-nums">{length(e.meta.durationSec!)}</span>}
                    {paid && <span className="tabular-nums">{rupees(e.costInr)}</span>}
                    {e.meta.simulated && <span>simulated</span>}
                    {e.meta.unverified && <span title="Typed into a public form, so the sender is not proven.">not verified</span>}
                    {e.actorName && <span className="sr-only">by {e.actorName}</span>}
                  </header>
                  {e.meta.subject && <p className="mt-1 font-semibold">{e.meta.subject}</p>}
                  <div className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap break-words">{text(e.safeText)}</div>
                </article>
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
