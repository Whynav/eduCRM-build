'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch, ApiRequestError } from '@/client/api';
import type { LeadDetail, LeadPage, LeadRow, PerimeterStatus, SealedContact } from '@contracts/edu-crm';

type MeResponse = {
  user: { id: string; name: string; role: string };
  perimeter: PerimeterStatus;
};

function renderSafeText(text: string, contacts: SealedContact[]) {
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const parts = text.split(/(\{\{contact:[^}]+\}\})/g);
  return parts.map((part, idx) => {
    const m = /^\{\{contact:([^}]+)\}\}$/.exec(part);
    if (!m) return <span key={idx}>{part}</span>;
    const c = byId.get(m[1]);
    return (
      <span
        key={idx}
        className="inline-flex items-center gap-1 px-2 py-0.5 mx-0.5 rounded-[4px] border border-[var(--ink)] bg-[var(--surface)] text-xs font-mono-tabular"
      >
        <span>{c ? c.relation : 'Sealed'}</span>
        <span>{c ? c.masked : '••••'}</span>
      </span>
    );
  });
}

export default function DeskPage() {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [selected, setSelected] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<{ message: string; auditSeq?: number } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [meData, leadPage] = await Promise.all([
          apiFetch<MeResponse>('/api/app/me'),
          apiFetch<LeadPage>('/api/app/leads'),
        ]);
        if (!active) return;
        setMe(meData);
        setLeads(leadPage.rows);
        if (leadPage.rows[0]) {
          await openLead(leadPage.rows[0].id);
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiRequestError) {
          setError({ message: err.payload.message, auditSeq: err.payload.auditSeq });
        } else {
          setError({ message: 'Unable to load desk.' });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function openLead(id: string) {
    setDetailLoading(true);
    try {
      const detail = await apiFetch<LeadDetail>(`/api/app/leads/${id}`);
      setSelected(detail);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError({ message: err.payload.message, auditSeq: err.payload.auditSeq });
      }
    } finally {
      setDetailLoading(false);
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6 text-sm text-[var(--muted)]">
        Checking office network, device and session...
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--blocked)] rounded-[6px] p-6 space-y-3">
          <h1 className="text-base font-semibold text-[var(--blocked)]">Access blocked</h1>
          <p className="text-sm text-[var(--ink)]">{error.message}</p>
          {error.auditSeq && (
            <p className="text-xs text-[var(--muted)] font-mono-tabular">Audit #{error.auditSeq}</p>
          )}
          <div className="flex gap-3 pt-2">
            <Link href="/login" className="h-10 px-4 inline-flex items-center rounded-[6px] bg-[var(--action)] text-white text-sm font-medium">
              Sign in
            </Link>
            <Link href="/enrol" className="h-10 px-4 inline-flex items-center rounded-[6px] border border-[var(--line)] text-sm font-medium">
              Enrol device
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Perimeter strip */}
      <header className="h-11 px-4 bg-[var(--surface)] border-b border-[var(--line)] flex items-center justify-between text-xs">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-sm text-[var(--ink)]">EduCRM</span>
          <span className="text-[var(--muted)]">
            Network: <strong className="text-[var(--action)]">{me?.perimeter.siteLabel}</strong>
          </span>
          <span className="text-[var(--muted)]">
            Device: <strong className="text-[var(--action)]">{me?.perimeter.deviceLabel}</strong>
          </span>
          <span className="text-[var(--muted)]">
            Session: <strong className="text-[var(--action)]">{me?.user.name}</strong> ({me?.user.role})
          </span>
        </div>
        <Link href="/login" className="text-[var(--muted)] hover:text-[var(--ink)]">
          Switch account
        </Link>
      </header>

      <main className="flex-1 grid grid-cols-[320px_1fr] min-h-0">
        {/* Queue */}
        <section className="border-r border-[var(--line)] bg-[var(--surface)] overflow-y-auto">
          <div className="px-4 py-3 border-b border-[var(--line)] text-xs font-medium text-[var(--muted)]">
            Up next ({leads.length})
          </div>
          {leads.length === 0 ? (
            <div className="p-4 text-sm text-[var(--muted)]">No leads assigned yet.</div>
          ) : (
            <ul>
              {leads.map((lead) => {
                const isActive = selected?.lead.id === lead.id;
                return (
                  <li key={lead.id} className="border-b border-[var(--line)]">
                    <button
                      type="button"
                      onClick={() => openLead(lead.id)}
                      className={`w-full text-left px-4 py-3 min-h-[40px] ${
                        isActive ? 'bg-[var(--bg)]' : 'bg-[var(--surface)] hover:bg-[var(--bg)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm text-[var(--ink)] truncate">{lead.displayName}</span>
                        <span className="text-xs text-[var(--muted)] font-mono-tabular">{lead.stage}</span>
                      </div>
                      <div className="text-xs text-[var(--muted)] mt-0.5">
                        {lead.course} · {lead.language}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Timeline */}
        <section className="p-6 overflow-y-auto space-y-6">
          {detailLoading ? (
            <div className="text-sm text-[var(--muted)]">Loading timeline...</div>
          ) : !selected ? (
            <div className="text-sm text-[var(--muted)]">Select a student to view their timeline.</div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[var(--line)]">
                <div>
                  <h1 className="text-lg font-semibold text-[var(--ink)]">{selected.lead.displayName}</h1>
                  <p className="text-sm text-[var(--muted)]">
                    {selected.lead.course} · {selected.lead.city ?? '—'} · {selected.lead.language} · Stage:{' '}
                    <span className="font-mono-tabular">{selected.lead.stage}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.contacts.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] border border-[var(--ink)] bg-[var(--surface)] text-xs font-mono-tabular"
                    >
                      <span className="capitalize">{c.relation}</span>
                      <span>{c.masked}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {selected.timeline.length === 0 ? (
                  <p className="text-sm text-[var(--muted)]">No messages yet.</p>
                ) : (
                  selected.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                        <span className="font-medium text-[var(--ink)]">
                          {ev.channel} · {ev.direction}
                          {ev.meta.simulated ? ' (simulated)' : ''}
                        </span>
                        <span className="font-mono-tabular">
                          {new Date(ev.occurredAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--ink)] leading-relaxed">
                        {renderSafeText(ev.safeText, selected.contacts)}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
