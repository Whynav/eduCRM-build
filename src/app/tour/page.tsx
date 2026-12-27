'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { redact } from '@contracts/redact.ts';
import type { Channel, Route, SealedContact as Contact, TimelineEvent } from '@contracts/edu-crm';
import { AiPanel } from '@/components/ai/AiPanel';
import { Composer } from '@/components/desk/Composer';
import { STAGE } from '@/components/desk/format';
import { Queue, type Filters } from '@/components/desk/Queue';
import { Timeline } from '@/components/desk/Timeline';
import { SealedContact } from '@/components/sealed-contact/SealedContact';
import { makeSample, type Sample } from '@/components/tour/sample';
import { deskSteps } from '@/components/tour/steps';
import { TourRow, useTour } from '@/components/tour/Tour';
import { btnPrimary, btnSecondary, panel, tabIdle } from '@/components/ui';

/** The real Desk, filled with invented students, for anyone without an office computer. It talks to no server. */
export default function TourPage() {
  const [sample, setSample] = useState<Sample | null>(null);
  useEffect(() => setSample(makeSample(Date.now())), []);
  return sample ? <Desk sample={sample} /> : <div className="h-dvh bg-[var(--bg)]" role="status" aria-label="Loading the tour" />;
}

function Desk({ sample }: { sample: Sample }) {
  const [now] = useState(() => Date.now());
  const [id, setId] = useState(sample.rows[0].id);
  const [pane, setPane] = useState<'list' | 'chat' | 'details'>('chat'); // phones show one part at a time
  const [filters, setFilters] = useState<Filters>({ q: '', stage: '', due: '' });
  const [added, setAdded] = useState<Record<string, TimelineEvent[]>>({});
  const [to, setTo] = useState<Contact>(sample.detail[id].contacts[0]);
  const [row, setRow] = useState<'start' | 'end' | null>('start');
  const [toast, setToast] = useState('');
  const count = useRef(0);
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 6000); return () => window.clearTimeout(t); }, [toast]);

  const start = useTour(deskSteps({ list: () => setPane('list'), chat: () => setPane('chat'), details: () => setPane('details') }), { onEnd: (finished) => { setPane('chat'); setRow(finished ? 'end' : null); } });
  const tour = () => { setRow(null); if (id !== sample.rows[0].id) open(sample.rows[0].id); window.setTimeout(() => void start(), 60); };

  const { lead, contacts, timeline, ai } = sample.detail[id];
  const rows = sample.rows.filter((r) => r.displayName.toLowerCase().includes(filters.q.toLowerCase()) && (!filters.stage || r.stage === filters.stage)
    && (filters.due === '' || filters.due === 'recent' || (filters.due === 'today' ? r.needs === 'today' : r.needs === 'overdue')));
  function open(next: string) { setId(next); setTo(sample.detail[next].contacts[0]); setPane('chat'); }
  function add(text: string, channel: Channel, costInr: number, note = false) {
    const e: TimelineEvent = { id: `new-${++count.current}`, channel, direction: note ? 'internal' : 'out', safeText: redact(text, () => '(sealed contact)'), route: 'internal', costInr, actorName: 'You', occurredAt: new Date().toISOString(), meta: note ? { note: true } : { simulated: true } };
    setAdded((a) => ({ ...a, [id]: [...(a[id] ?? []), e] }));
  }
  const options = sample.options(id, to.id);
  const call = (c: Contact) => { setTo(c); setToast('In the real desk this rings the student. Here, nothing is sent.'); };
  const hide = (p: typeof pane) => (pane === p ? '' : 'hidden');

  return (
    <div className="relative h-dvh flex flex-col overflow-hidden bg-[var(--bg)] text-[var(--ink)]">
      <header className="h-14 shrink-0 px-4 lg:px-6 flex items-center gap-3">
        <Link href="/" className="font-semibold text-[16px] tracking-[-0.02em]">EduCRM</Link>
        <span className="text-[13px] text-[var(--muted)] truncate">Sample desk, made-up students</span>
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <button type="button" onClick={tour} className={tabIdle}>Tour</button>
          <Link href="/" className={`${tabIdle} max-sm:hidden`}>Close</Link>
        </div>
      </header>

      {row === 'start' && (
        <TourRow text="This is what a counsellor sees. Take the one-minute tour, or look around.">
          <button type="button" onClick={tour} className={btnPrimary}>Start tour</button>
          <button type="button" onClick={() => setRow(null)} className={`${btnSecondary} bg-transparent`}>Look around</button>
        </TourRow>
      )}
      {row === 'end' && (
        <TourRow text="That’s the desk. Now try to break it.">
          <Link href="/try" className={btnPrimary}>Try to get a number past it</Link>
          <Link href="/desk" className={btnSecondary}>Try to open the real desk</Link>
        </TourRow>
      )}

      <div className="flex-1 min-h-0 px-3 pb-3 grid gap-3 grid-cols-1 md:grid-cols-[264px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)_256px] xl:grid-cols-[304px_minmax(0,1fr)_296px]">
        <div className={`min-h-0 ${hide('list')} md:block`}>
          <Queue rows={rows} filters={filters} setFilters={setFilters} openId={id} onOpen={open} more={null} loading={false} now={now} />
        </div>
        <main className={`${panel} min-h-0 flex-col overflow-hidden ${pane === 'chat' ? 'flex' : 'hidden'} ${pane === 'details' ? 'md:max-lg:hidden' : ''} md:flex`}>
          <div className="shrink-0 px-5 py-3.5 border-b border-[var(--line)] flex items-center gap-3">
            <div className="min-w-0 mr-auto">
              <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold truncate">{lead.displayName}</h1>
              <p className="text-[13px] leading-[20px] text-[var(--muted)]">{[lead.course, lead.city, lead.language, STAGE[lead.stage]].join(', ')}</p>
            </div>
            <button type="button" onClick={() => setPane('list')} className={`${btnSecondary} md:hidden`}>Students</button>
            <button type="button" onClick={() => setPane('details')} className={`${btnSecondary} lg:hidden`}>Details</button>
          </div>
          <Timeline key={id} events={[...timeline, ...(added[id] ?? [])]} contacts={contacts} actions={{ active: to.id, disabled: false, onPick: setTo, onCall: call }} />
          <Composer
            to={to} options={options} busy={false}
            onSend={async (text, route: Route) => { add(text, route as Channel, options.find((o) => o.route === route)?.costInr ?? 0); return true; }}
            onNote={async (text) => { add(text, 'system', 0, true); return true; }}
            onCall={() => call(to)}
          />
        </main>
        <aside aria-label="Student details" className={`${panel} overflow-y-auto p-5 space-y-5 min-h-0 ${pane === 'details' ? 'max-lg:fixed max-lg:inset-x-3 max-lg:bottom-3 max-lg:z-20 max-lg:max-h-[82dvh] max-lg:shadow-[var(--shadow-float)]' : 'hidden lg:block'}`}>
          <div className="flex items-center justify-between lg:hidden">
            <h2 className="text-[14px] font-semibold">Details</h2>
            <button type="button" onClick={() => setPane('chat')} className={btnSecondary}>Close</button>
          </div>
          <section data-tour="contacts" className="space-y-3">
            <h2 className="text-[14px] font-semibold">Sealed contacts</h2>
            <div className="flex flex-col gap-2">
              {contacts.map((c) => <SealedContact key={c.id} size="panel" contact={c} active={c.id === to.id} onPick={setTo} onCall={call} />)}
            </div>
            <p className="text-[13px] leading-[20px] text-[var(--muted)]">You can call or write. Nobody here can see the number.</p>
          </section>
          <AiPanel
            key={id} sample leadId={id} initial={ai} onError={() => undefined}
            onUseDraft={(draft) => {
              setPane('chat');
              const el = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
              if (!el) return;
              Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, draft);
              el.dispatchEvent(new Event('input', { bubbles: true })); el.focus();
            }}
          />
        </aside>
      </div>
      {toast && <p role="status" className="appear fixed left-1/2 -translate-x-1/2 bottom-5 z-30 w-max max-w-[calc(100vw-24px)] px-5 py-3 rounded-[var(--r-block)] bg-[var(--ink)] text-[var(--on-action)] text-[14px]">{toast}</p>}
    </div>
  );
}
