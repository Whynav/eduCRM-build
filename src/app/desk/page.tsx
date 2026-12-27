'use client';

import { StaffNav } from '@/components/control/ControlNav';
import { TourOffer, useTour } from '@/components/tour/Tour';
import { myStudent } from '@/components/tour/parts';
import { deskSteps } from '@/components/tour/steps';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { CallRoom } from '@/components/call/CallRoom';
import { AiPanel } from '@/components/ai/AiPanel';
import { ConsentAction } from '@/components/consent/ConsentAction';
import { AfterCall } from '@/components/desk/AfterCall';
import { Composer } from '@/components/desk/Composer';
import { followUps, day, STAGE, STAGES, time } from '@/components/desk/format';
import { lastMe, PerimeterStrip, Refusal, rememberMe, Watermark, type Me } from '@/components/desk/Frame';
import { Queue, type Filters } from '@/components/desk/Queue';
import { Timeline } from '@/components/desk/Timeline';
import { Icon } from '@/components/icons';
import { SealedContact } from '@/components/sealed-contact/SealedContact';
import { btnSecondary, fieldSelect, panel } from '@/components/ui';
import type { ApiError, DispatchResult, LeadDetail, LeadPage, LeadPatch, LeadRow, Route, RouteOption, SealedContact as Contact, Stage } from '@contracts/edu-crm';

/** These end the session on screen. Anything else is shown beside the action that failed. */
const FATAL = new Set<ApiError['error']>(['off_network', 'no_session', 'session_expired', 'device_unregistered', 'device_pending', 'device_revoked', 'device_mismatch', 'bad_signature', 'locked']);
type Toast = { text: string; bad?: boolean; undo?: () => void };

/** The student this visitor wrote as. The form gives only a name, so take the newest with that name. */
async function findMine(): Promise<string | undefined> {
  const mine = myStudent();
  if (mine?.id || !mine?.name) return mine?.id;
  return (await apiFetch<LeadPage>(`/api/app/leads?due=recent&q=${encodeURIComponent(mine.name)}`).catch(() => null))?.rows[0]?.id;
}

export default function DeskPage() {
  const [me, setMe] = useState<Me | null>(lastMe);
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
  const [detailsOpen, setDetailsOpen] = useState(false);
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
    if (!same) { setOpen(null); setTo(null); setOptions(null); setWrapUp(null); setDetailsOpen(false); }
    try {
      const d = await apiFetch<LeadDetail>(`/api/app/leads/${id}`);
      if (current.current !== id) return;
      setOpen(d);
      setTo((t) => d.contacts.find((c) => c.id === t?.id) ?? d.contacts.find((c) => c.kind === 'phone') ?? d.contacts[0] ?? null);
    } catch (e) { if (!same) { current.current = null; setOpenId(null); } fail(e); }
  }, [fail]);

  useEffect(() => { apiFetch<Me>('/api/app/me').then((m) => { rememberMe(m); setMe(m); }).catch(fail); }, [fail]);
  const first = useRef(true);
  useEffect(() => {
    if (!me) return;
    const t = window.setTimeout(async () => {
      const got = await loadQueue();
      const asked = window.location.search === '?mine' ? await findMine() : /^#([0-9a-f-]{36})$/.exec(window.location.hash)?.[1]; // opened from the pipeline on Team
      if (first.current && asked) { window.history.replaceState(null, '', '/desk'); void openLead(asked); }
      else if (first.current && got?.[0] && window.matchMedia('(min-width: 900px)').matches) void openLead(got[0].id);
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

  // The tour needs a student with something to show: the one this visitor wrote as, or one who can be written to.
  const star = useRef<{ id: string; own: boolean } | null>(null);
  const child = rows?.find((r) => r.ageBand === 'minor' && r.consent === 'pending')?.id;
  const phone = () => window.matchMedia('(max-width: 767px)').matches;
  const back = async () => { if (star.current && current.current !== star.current.id) await openLead(star.current.id); };
  const tour = useTour(deskSteps({
    list: async () => { await back(); setDetailsOpen(false); if (phone()) setOpenId(null); },
    chat: async () => { await back(); setDetailsOpen(false); setOpenId(current.current); },
    details: async () => { await back(); setOpenId(current.current); if (window.matchMedia('(max-width: 1023px)').matches) setDetailsOpen(true); },
    child: child ? async () => { setDetailsOpen(false); if (current.current !== child) await openLead(child); } : undefined,
  }, star.current?.own), {
    part: 1, ready: Boolean(me && rows),
    before: async () => {
      const id = await findMine();
      if (id) await openLead(id);
      if (id && current.current === id) { star.current = { id, own: true }; }
      else {
        // WhatsApp students are the likeliest to have typed a number, which is the best thing to show.
        const able = rows?.filter((r) => r.consent === 'given' && r.ageBand !== 'minor') ?? [];
        const pick = able.find((r) => r.lastChannel === 'whatsapp') ?? able[0] ?? rows?.[0];
        star.current = pick ? { id: pick.id, own: false } : null;
        await back();
      }
      setNow(Date.now()); // draws the page again, so the steps know whose student this is
      await new Promise((r) => setTimeout(r, 60));
    },
    onEnd: () => { setDetailsOpen(false); setOpenId(current.current); },
  });

  if (fatal) return <Refusal error={fatal} />;
  if (!me) {
    return (
      <div className="h-dvh flex flex-col bg-[var(--bg)]" role="status" aria-label="Loading EduCRM">
        <div className="h-14 px-6 flex items-center gap-4">
          <div className="h-5 w-20 rounded-full bg-[var(--tint)]" />
          <div className="h-8 w-44 rounded-full bg-[var(--tint)]" />
        </div>
        <div className="flex-1 min-h-0 px-3 pb-3 grid gap-3 lg:grid-cols-[264px_minmax(0,1fr)_256px] xl:grid-cols-[304px_minmax(0,1fr)_296px]">
          <div className={`${panel}`} />
          <div className={`${panel}`} />
          <div className={`${panel} hidden lg:block`} />
        </div>
      </div>
    );
  }

  const lead = open?.lead, blocked = !options?.some((o) => o.allowed);
  const actions = { active: to?.id ?? null, disabled: blocked || busy, onPick: setTo, onCall: (c: Contact) => { setTo(c); call(c, undefined); } };
  const changeStage = (stage: Stage) => { const was = lead!.stage; void save({ stage }, `${lead!.displayName} moved to ${STAGE[stage]}.`, { stage: was }); };
  const showOverlay = Boolean(room || (lead && wrapUp === lead.id) || detailsOpen);

  return (
    <div className="relative h-dvh flex flex-col overflow-hidden bg-[var(--bg)]">
      <PerimeterStrip me={me} onTour={() => void tour()}>
        <StaffNav role={me.user.role} active="desk" />
      </PerimeterStrip>
      <TourOffer />

      <div className="flex-1 min-h-0 px-3 pb-3 grid gap-3 grid-cols-1 md:grid-cols-[264px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)_256px] xl:grid-cols-[304px_minmax(0,1fr)_296px]">
        <div className={`min-h-0 ${openId ? 'hidden md:block' : ''}`}>
          <Queue rows={rows} filters={filters} setFilters={setFilters} openId={openId} onOpen={(id) => void openLead(id)} more={cursor ? () => void loadQueue(cursor) : null} loading={loading} now={now} />
        </div>

        <main className={`${panel} relative min-h-0 flex flex-col overflow-hidden ${openId ? '' : 'hidden md:flex'}`}>
          {lead && open ? <>
            <Watermark me={me} />
            <div className="shrink-0 px-5 py-3.5 border-b border-[var(--line)] flex flex-wrap items-center gap-3">
              <button
                type="button"
                aria-label="Back to students"
                onClick={() => { current.current = null; setOpenId(null); setOpen(null); }}
                className="md:hidden -ml-2 size-10 grid place-items-center rounded-full hover:bg-[var(--tint)]"
              >
                <Icon name="back" className="size-5" />
              </button>
              <div className="min-w-0 mr-auto">
                <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold truncate">{lead.displayName}</h1>
                <p className="text-[13px] leading-[20px] text-[var(--muted)]">
                  {[lead.course === 'Not said yet' ? 'Course not known' : lead.course, lead.city, lead.language].filter(Boolean).join(', ')}
                  {lead.ageBand === 'minor' && <strong className="font-semibold text-[var(--ink)]">, under 18</strong>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label>
                  <span className="sr-only">Stage</span>
                  <select className={fieldSelect} value={lead.stage} disabled={busy} onChange={(e) => changeStage(e.target.value as Stage)}>
                    {STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}
                  </select>
                </label>
                <label>
                  <span className="sr-only">Follow up</span>
                  <select
                    className={fieldSelect}
                    value="now"
                    disabled={busy}
                    onChange={(e) => void save(
                      { nextActionAt: e.target.value || null },
                      e.target.value ? 'Follow-up set.' : 'Follow-up cleared.',
                      { nextActionAt: lead.nextActionAt && Date.parse(lead.nextActionAt) > Date.now() ? lead.nextActionAt : null }
                    )}
                  >
                    <option value="now">{lead.nextActionAt ? `${day(lead.nextActionAt)}, ${time(lead.nextActionAt)}` : 'Follow up'}</option>
                    {followUps().map((f) => <option key={f.label} value={f.at}>{f.label}</option>)}
                    {lead.nextActionAt && <option value="">Clear</option>}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(true)}
                  className={`${btnSecondary} lg:hidden`}
                >
                  Details
                </button>
              </div>
            </div>
            <Timeline events={open.timeline} contacts={open.contacts} actions={actions} />
            <Composer
              to={to}
              options={options}
              busy={busy}
              onSend={send}
              onCall={(r, v) => to && call(to, r, v)}
              onNote={(note) => save({ note }, 'Note saved.')}
              ask={blocked && lead.consent === 'pending' ? (
                <ConsentAction leadId={lead.id} onError={fail} onDone={(msg) => { setToast({ text: msg }); void openLead(lead.id); }} />
              ) : null}
            />
          </> : (
            <div className="flex-1 grid place-items-center text-[14px] text-[var(--muted)]" role="status">
              {openId ? 'Opening conversation...' : 'Choose a student to begin'}
            </div>
          )}
        </main>

        <aside
          aria-label="Student details"
          className={`${panel} ${
            showOverlay
              ? 'fixed inset-x-3 bottom-3 z-20 max-h-[82dvh] shadow-[var(--shadow-float)] lg:static lg:shadow-[var(--shadow-panel)] lg:max-h-none'
              : 'hidden lg:block'
          } overflow-y-auto p-5 space-y-5 min-h-0`}
        >
          {detailsOpen && (
            <div className="flex items-center justify-between lg:hidden pb-2 border-b border-[var(--line)]">
              <h2 className="text-[14px] font-semibold">Details</h2>
              <button type="button" onClick={() => setDetailsOpen(false)} className={btnSecondary}>Close</button>
            </div>
          )}
          {room && <CallRoom key={room.id} mode="host" kind={room.kind} roomId={room.id} autoStart onEnded={callEnded} />}
          {!room && lead && wrapUp === lead.id && (
            <AfterCall
              key={lead.id}
              stage={lead.stage}
              onSkip={() => setWrapUp(null)}
              onSave={async (p) => { const ok = await save(p, 'Saved. Next student is ready.', undefined); if (ok) setWrapUp(null); return ok; }}
            />
          )}
          {open && (
            <div className={`${room || wrapUp ? 'hidden lg:block' : ''} space-y-5`}>
              <section data-tour="contacts" className="space-y-3">
                <h2 className="text-[14px] font-semibold">Sealed contacts</h2>
                <div className="flex flex-col gap-2">
                  {open.contacts.map((c) => (
                    <SealedContact
                      key={c.id}
                      size="panel"
                      contact={c}
                      active={c.id === to?.id}
                      disabled={actions.disabled}
                      onPick={actions.onPick}
                      onCall={actions.onCall}
                    />
                  ))}
                </div>
                <p className="text-[13px] leading-[20px] text-[var(--muted)]">
                  You can call or write. Nobody here can see the number.
                </p>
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

              <section className="pt-5 border-t border-[var(--line)] space-y-2 text-[14px]">
                <h2 className="sr-only">Details</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 [&>dt]:text-[var(--muted)] [&>dd]:text-right [&>dd]:font-medium">
                  <dt>Counsellor</dt><dd className="truncate">{open.lead.ownerName ?? 'Not assigned'}</dd>
                  <dt>Consent</dt><dd>{{ given: 'Given', pending: open.lead.ageBand === 'minor' ? 'Waiting for a parent' : 'Not yet', withdrawn: 'Withdrawn' }[open.lead.consent]}</dd>
                  <dt>Views left</dt><dd className="tabular-nums">{open.viewsLeftThisHour} this hour</dd>
                </dl>
              </section>
            </div>
          )}
        </aside>
      </div>

      <div aria-live="polite" className="fixed left-1/2 -translate-x-1/2 top-16 z-30 w-max max-w-[calc(100vw-2rem)]">
        {toast && (
          <div
            className={`appear flex items-center gap-3 pl-5 pr-2 min-h-12 rounded-full text-[var(--on-action)] shadow-[var(--shadow-float)] ${
              toast.bad ? 'bg-[var(--blocked)]' : 'bg-[var(--ink)]'
            }`}
          >
            <span className="py-2 text-[14px]">{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={toast.undo}
                className="h-9 px-3 rounded-full font-semibold text-[var(--seal)] hover:bg-white/10"
              >
                Undo
              </button>
            )}
            <button
              type="button"
              aria-label="Close"
              onClick={() => setToast(null)}
              className="size-9 rounded-full hover:bg-white/10"
            >
              ×
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
