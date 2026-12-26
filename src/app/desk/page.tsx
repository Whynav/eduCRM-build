'use client';

import { StaffNav } from '@/components/control/ControlNav';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { CallRoom } from '@/components/call/CallRoom';
import { AiPanel } from '@/components/ai/AiPanel';
import { ConsentAction } from '@/components/consent/ConsentAction';
import { AfterCall } from '@/components/desk/AfterCall';
import { Composer } from '@/components/desk/Composer';
import { followUps, day, STAGE, STAGES, time } from '@/components/desk/format';
import { PerimeterStrip, Refusal, Watermark, type Me } from '@/components/desk/Frame';
import { Queue, type Filters } from '@/components/desk/Queue';
import { Timeline } from '@/components/desk/Timeline';
import { Icon } from '@/components/icons';
import { SealedContact } from '@/components/sealed-contact/SealedContact';
import type { ApiError, DispatchResult, LeadDetail, LeadPage, LeadPatch, LeadRow, Route, RouteOption, SealedContact as Contact, Stage } from '@contracts/edu-crm';

/** These end the session on screen. Anything else is shown beside the action that failed. */
const FATAL = new Set<ApiError['error']>(['off_network', 'no_session', 'session_expired', 'device_unregistered', 'device_pending', 'device_revoked', 'device_mismatch', 'bad_signature', 'locked']);
type Toast = { text: string; bad?: boolean; undo?: () => void };

export default function DeskPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [fatal, setFatal] = useState<ApiError | null>(null);
  const [filters, setFilters] = useState<Filters>({ q: '', stage: '', due: '' });
  const [rows, setRows] = useState<LeadRow[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<LeadDetail | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [to, setTo] = useState<Contact | null>(null);
  const [options, setOptions] = useState<RouteOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState<{ id: string; kind: 'call' | 'video'; leadId: string } | null>(null);
  const [wrapUp, setWrapUp] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const current = useRef<string | null>(null);

  const fail = useCallback((e: unknown) => {
    const err: ApiError = e instanceof ApiRequestError ? e.payload : { error: 'server_error', message: 'No connection. Check your network and try again.' };
    if (FATAL.has(err.error)) setFatal(err);
    else setToast({ bad: true, text: `${err.message}${err.auditSeq ? ` Logged as entry ${err.auditSeq}.` : ''}` });
  }, []);

  const loadQueue = useCallback(async (next?: string) => {
    setLoading(true);
    try {
      const q = new URLSearchParams(Object.entries({ ...filters, cursor: next ?? '' }).filter(([, v]) => v));
      const page = await apiFetch<LeadPage>(`/api/app/leads${q.size ? `?${q}` : ''}`);
      setRows((r) => (next && r ? [...r, ...page.rows] : page.rows));
      setCursor(page.nextCursor);
      return page.rows;
    } catch (e) { fail(e); return null; } finally { setLoading(false); }
  }, [filters, fail]);

  const openLead = useCallback(async (id: string) => {
    const same = current.current === id;
    current.current = id;
    setOpenId(id);
    if (!same) { setOpen(null); setTo(null); setOptions(null); setWrapUp(null); }
    try {
      const d = await apiFetch<LeadDetail>(`/api/app/leads/${id}`);
      if (current.current !== id) return;
      setOpen(d);
      setTo((t) => d.contacts.find((c) => c.id === t?.id) ?? d.contacts.find((c) => c.kind === 'phone') ?? d.contacts[0] ?? null);
    } catch (e) { if (!same) { current.current = null; setOpenId(null); } fail(e); }
  }, [fail]);

  useEffect(() => { apiFetch<Me>('/api/app/me').then(setMe).catch(fail); }, [fail]);
  const first = useRef(true);
  useEffect(() => {
    if (!me) return;
    const t = window.setTimeout(async () => {
      const got = await loadQueue();
      if (first.current && got?.[0] && window.matchMedia('(min-width: 768px)').matches) void openLead(got[0].id);
      first.current = false;
    }, first.current ? 0 : 250);
    return () => window.clearTimeout(t);
  }, [me, loadQueue, openLead]);

  // Routes depend on the contact and on whether the student has the chat open, so refresh them with the conversation.
  const marker = open?.timeline.at(-1)?.id;
  const toId = to?.id, leadId = open?.lead.id;
  useEffect(() => {
    if (!toId || !leadId) return;
    let live = true;
    apiFetch<RouteOption[]>(`/api/app/routes?leadId=${leadId}&contactId=${toId}`).then((o) => { if (live) setOptions(o); }).catch(fail);
    return () => { live = false; };
  }, [toId, leadId, marker, fail]);

  // Poll two change markers, then load through the logged routes only when something moved.
  const reload = useRef({ loadQueue, openLead });
  reload.current = { loadQueue, openLead };
  const ready = Boolean(me) && !fatal;
  useEffect(() => {
    if (!ready) return;
    let live = true, queue: string | null = null, lead: string | null = null, of: string | null = null;
    (async () => {
      while (live) {
        await new Promise((r) => setTimeout(r, 3000));
        if (!live || document.hidden) continue;
        setNow(Date.now());
        try {
          const id = current.current;
          const p = await apiFetch<{ queue: string; lead: string | null }>(`/api/app/leads/pulse${id ? `?id=${id}` : ''}`);
          if (queue && p.queue !== queue) void reload.current.loadQueue();
          if (id && of === id && lead && p.lead !== lead && current.current === id) void reload.current.openLead(id);
          queue = p.queue; lead = p.lead; of = id;
        } catch (e) { if (e instanceof ApiRequestError && FATAL.has(e.payload.error)) { fail(e); return; } }
      }
    })();
    return () => { live = false; };
  }, [ready, fail]);

  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 10_000); return () => window.clearTimeout(t); }, [toast]);

  async function act(fn: () => Promise<void>): Promise<boolean> {
    setBusy(true);
    try { await fn(); if (current.current) await openLead(current.current); void loadQueue(); return true; }
    catch (e) { fail(e); return false; } finally { setBusy(false); }
  }
  const send = (text: string, route: Route) => act(async () => { await apiFetch('/api/app/dispatch', { method: 'POST', body: { leadId: open!.lead.id, contactId: to!.id, channel: route, route, text } }); });
  const save = (p: LeadPatch, text: string, undo?: LeadPatch) => act(async () => {
    const id = open!.lead.id;
    await apiFetch(`/api/app/leads/${id}`, { method: 'PATCH', body: p });
    setToast({ text, undo: undo && (() => { void act(async () => { await apiFetch(`/api/app/leads/${id}`, { method: 'PATCH', body: undo }); setToast({ text: 'Undone.' }); }); }) });
  });
  function call(contact: Contact, route: Route | undefined, video = false) {
    if (room) { setToast({ bad: true, text: 'Finish the current call first.' }); return; }
    void act(async () => {
      const id = open!.lead.id;
      const r = await apiFetch<DispatchResult>('/api/app/dispatch', { method: 'POST', body: { leadId: id, contactId: contact.id, channel: video ? 'video' : 'call', route } });
      if (r.roomId) setRoom({ id: r.roomId, kind: video ? 'video' : 'call', leadId: id });
      else setWrapUp(id);
    });
  }
  const callEnded = useCallback(() => setRoom((r) => { if (r) setWrapUp(r.leadId); return null; }), []);

  if (fatal) return <Refusal error={fatal} />;
  if (!me) return <main className="min-h-dvh grid place-items-center text-[var(--muted)]" role="status">Checking network, device and sign-in</main>;

  const lead = open?.lead, blocked = !options?.some((o) => o.allowed);
  const actions = { active: to?.id ?? null, disabled: blocked || busy, onPick: setTo, onCall: (c: Contact) => { setTo(c); call(c, undefined); } };
  const changeStage = (stage: Stage) => { const was = lead!.stage; void save({ stage }, `${lead!.displayName} moved to ${STAGE[stage]}.`, { stage: was }); };
  const select = 'h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[13px]';
  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <PerimeterStrip me={me}>{me.user.role !== 'counsellor' && <StaffNav role={me.user.role} active="desk" />}</PerimeterStrip>
      <div className="flex-1 min-h-0 grid md:grid-cols-[280px_minmax(0,1fr)] lg:grid-cols-[288px_minmax(0,1fr)_288px] xl:grid-cols-[320px_minmax(0,1fr)_320px]">
        <div className={`min-h-0 ${openId ? 'hidden md:block' : ''}`}>
          <Queue rows={rows} filters={filters} setFilters={setFilters} openId={openId} onOpen={(id) => void openLead(id)} more={cursor ? () => void loadQueue(cursor) : null} loading={loading} now={now} />
        </div>
        <main className={`relative min-h-0 flex flex-col ${openId ? '' : 'hidden md:flex'}`}>
          {lead && open ? <>
            <Watermark me={me} />
            <div className="shrink-0 px-4 sm:px-6 py-3 bg-[var(--surface)] border-b border-[var(--line)] flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" aria-label="Back to students" onClick={() => { current.current = null; setOpenId(null); setOpen(null); }} className="md:hidden -ml-2 size-10 grid place-items-center"><Icon name="back" className="size-5" /></button>
              <div className="min-w-0 mr-auto">
                <h1 className="text-lg font-semibold truncate">{lead.displayName}</h1>
                <p className="text-[13px] text-[var(--muted)]">{[lead.course, lead.city, lead.language].filter(Boolean).join(', ')}{lead.ageBand === 'minor' && <strong className="font-medium text-[var(--warning)]">, under 18</strong>}</p>
              </div>
              <label className="text-[13px] text-[var(--muted)]">Stage <select className={`${select} ml-1 text-[var(--ink)] font-medium`} value={lead.stage} disabled={busy} onChange={(e) => changeStage(e.target.value as Stage)}>{STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}</select></label>
              <label className="text-[13px] text-[var(--muted)]">Follow up <select className={`${select} ml-1 text-[var(--ink)]`} value="now" disabled={busy}
                onChange={(e) => void save({ nextActionAt: e.target.value || null }, e.target.value ? 'Follow-up set.' : 'Follow-up cleared.', { nextActionAt: lead.nextActionAt && Date.parse(lead.nextActionAt) > Date.now() ? lead.nextActionAt : null })}>
                <option value="now">{lead.nextActionAt ? `${day(lead.nextActionAt)}, ${time(lead.nextActionAt)}` : 'Not set'}</option>{followUps().map((f) => <option key={f.label} value={f.at}>{f.label}</option>)}{lead.nextActionAt && <option value="">Clear</option>}</select></label>
            </div>
            <Timeline events={open.timeline} contacts={open.contacts} actions={actions} />
            {blocked && lead.consent !== 'given' && (
              <div className="px-4 sm:px-6 pt-2 bg-[var(--surface)] border-t border-[var(--line)]">
                <div className="max-w-[720px] mx-auto">
                  <ConsentAction
                    leadId={lead.id}
                    ageBand={lead.ageBand}
                    consent={lead.consent}
                    onError={fail}
                    onDone={(msg) => {
                      setToast({ text: msg });
                      void openLead(lead.id);
                    }}
                  />
                </div>
              </div>
            )}
            <Composer to={to} options={options} busy={busy} onSend={send} onCall={(r, v) => to && call(to, r, v)} onNote={(note) => save({ note }, 'Note saved.')} />
          </> : <div className="flex-1 grid place-items-center text-[var(--muted)]" role="status">{openId ? 'Opening' : 'Choose a student to begin'}</div>}
        </main>
        <aside aria-label="Student details" className={`${room || (lead && wrapUp === lead.id) ? 'fixed inset-x-3 bottom-3 z-20 max-h-[80dvh] rounded-[6px] shadow-[0_8px_32px_rgba(19,32,27,0.24)] lg:static lg:shadow-none lg:rounded-none lg:max-h-none' : 'hidden lg:block'} overflow-y-auto bg-[var(--surface)] lg:border-l border-[var(--line)] p-4 space-y-5`}>
          {room && <CallRoom key={room.id} mode="host" kind={room.kind} roomId={room.id} autoStart onEnded={callEnded} />}
          {!room && lead && wrapUp === lead.id && <AfterCall key={lead.id} stage={lead.stage} onSkip={() => setWrapUp(null)} onSave={async (p) => { const ok = await save(p, 'Saved. Next student is ready.', undefined); if (ok) setWrapUp(null); return ok; }} />}
          {open && <div className={`${room || wrapUp ? 'hidden lg:block' : ''} space-y-5`}>
            <section className="space-y-2">
              <h2 className="text-[13px] font-semibold">Contacts</h2>
              <div className="flex flex-col items-start gap-1.5">{open.contacts.map((c) => <SealedContact key={c.id} contact={c} active={c.id === to?.id} disabled={actions.disabled} onPick={actions.onPick} onCall={actions.onCall} />)}</div>
              <p className="text-[13px] text-[var(--muted)]">Sealed. Write or call without seeing the number.</p>
            </section>
            <AiPanel
              key={open.lead.id}
              leadId={open.lead.id}
              initial={open.ai}
              onError={fail}
              onUseDraft={(draft) => {
                const el = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
                if (!el) return;
                const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
                setter?.call(el, draft);
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.focus();
                setToast({ text: 'Draft placed in message box. Review before sending.' });
              }}
            />
            <section className="space-y-1.5 text-[13px]">
              <h2 className="font-semibold">Details</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 [&>dt]:text-[var(--muted)]">
                <dt>Counsellor</dt><dd>{open.lead.ownerName ?? 'Not assigned'}</dd>
                <dt>Consent</dt><dd>{{ given: 'Given', pending: open.lead.ageBand === 'minor' ? 'Waiting for a parent' : 'Not yet', withdrawn: 'Withdrawn' }[open.lead.consent]}</dd>
                <dt>Your views left</dt><dd className="tabular-nums">{open.viewsLeftThisHour} this hour</dd>
              </dl>
            </section>
          </div>}
        </aside>
      </div>
      <div aria-live="polite" className="fixed left-1/2 -translate-x-1/2 top-14 z-30 w-max max-w-[calc(100vw-2rem)]">
        {toast && <div className={`appear flex items-center gap-4 pl-4 pr-2 min-h-12 rounded-[6px] text-white shadow-[0_8px_24px_rgba(19,32,27,0.24)] ${toast.bad ? 'bg-[var(--blocked)]' : 'bg-[var(--ink)]'}`}>
          <span className="py-2">{toast.text}</span>
          {toast.undo && <button type="button" onClick={toast.undo} className="h-9 px-3 rounded-[6px] font-semibold text-[#7FD3B0] hover:bg-white/10">Undo</button>}
          <button type="button" aria-label="Close" onClick={() => setToast(null)} className="size-9 rounded-[6px] hover:bg-white/10">×</button></div>}
      </div>
    </div>
  );
}
