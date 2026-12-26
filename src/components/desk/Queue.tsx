'use client';

import { useEffect, useRef } from 'react';
import type { LeadRow } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';
import { CHANNEL, needLabel, STAGE, STAGES } from './format';

export type Filters = { q: string; stage: string; due: string };
const DUE = [['', 'Up next'], ['recent', 'Recent'], ['overdue', 'Late'], ['today', 'Today']] as const;

export function Queue({ rows, filters, setFilters, openId, onOpen, more, loading, now }: {
  rows: LeadRow[] | null; filters: Filters; setFilters: (f: Filters) => void; openId: string | null; onOpen: (id: string) => void; more: (() => void) | null; loading: boolean; now: number;
}) {
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement).closest('input,textarea,select')) { e.preventDefault(); search.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <nav aria-label="Students" className="flex flex-col min-h-0 h-full bg-[var(--surface)] border-r border-[var(--line)]">
      <div className="p-3 space-y-2 border-b border-[var(--line)]">
        <label className="relative block">
          <span className="sr-only">Search students by name</span>
          <Icon name="search" className="size-4 absolute left-3 top-3 text-[var(--muted)]" />
          <input ref={search} type="search" value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Search by name"
            className="w-full h-10 pl-9 pr-3 rounded-[6px] border border-[var(--line)] bg-[var(--bg)]" />
        </label>
        <div className="flex gap-1" role="group" aria-label="Show">
          {DUE.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={filters.due === v} onClick={() => setFilters({ ...filters, due: v })}
              className={`flex-1 h-9 rounded-[6px] text-[13px] transition-colors duration-150 ${filters.due === v ? 'bg-[var(--ink)] text-white font-medium' : 'text-[var(--muted)] hover:bg-[var(--bg)]'}`}>{label}</button>
          ))}
        </div>
        <label className="block"><span className="sr-only">Stage</span>
          <select value={filters.stage} onChange={(e) => setFilters({ ...filters, stage: e.target.value })} className="w-full h-9 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[13px]">
            <option value="">Every stage</option>{STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}
          </select></label>
      </div>
      <ul className="flex-1 overflow-y-auto overscroll-contain" aria-busy={loading}>
        {rows === null && Array.from({ length: 8 }, (_, i) => <li key={i} className="h-[68px] px-4 py-3 border-b border-[var(--line)] space-y-2"><div className="h-3.5 w-2/5 bg-[var(--bg)] rounded" /><div className="h-3 w-3/5 bg-[var(--bg)] rounded" /></li>)}
        {rows?.map((l) => {
          const need = needLabel(l, now), open = l.id === openId;
          return (
            <li key={l.id} className="border-b border-[var(--line)]">
              <button type="button" onClick={() => onOpen(l.id)} aria-current={open ? 'true' : undefined}
                className={`w-full min-h-[68px] px-4 py-2.5 text-left transition-colors duration-150 ${open ? 'bg-[var(--tint)]' : 'hover:bg-[var(--bg)]'}`}>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold truncate">{l.displayName}</span>
                  <span className={`text-xs tabular-nums whitespace-nowrap ${need.tone} ${l.needs === 'reply' || l.needs === 'overdue' ? 'font-medium' : ''}`}>{need.text}</span>
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-[13px] text-[var(--muted)]">
                  {l.lastChannel && <><Icon name={l.lastChannel === 'call' ? 'phone' : l.lastChannel} className="size-3.5" /><span className="sr-only">{CHANNEL[l.lastChannel]}, </span></>}
                  <span className="truncate">{l.course === 'Not said yet' ? 'Course not known' : l.course}, {l.language}</span>
                  <span className="ml-auto whitespace-nowrap">{l.ageBand === 'minor' ? 'Under 18' : l.needs === 'closed' ? '' : STAGE[l.stage]}</span>
                </span>
              </button>
            </li>
          );
        })}
        {rows?.length === 0 && (
          <li className="p-6 text-center text-[var(--muted)]">
            {/\d|@/.test(filters.q) ? 'Search by name. Numbers and emails are sealed.' : filters.q || filters.stage || filters.due ? 'No student matches this.' : 'No students yet. New ones appear here by themselves.'}
            {(filters.q || filters.stage || filters.due) && <button type="button" onClick={() => setFilters({ q: '', stage: '', due: '' })} className="block mx-auto mt-3 h-10 px-4 rounded-[6px] border border-[var(--line)] text-[var(--ink)]">Clear filters</button>}
          </li>
        )}
        {more && <li className="p-3"><button type="button" disabled={loading} onClick={more} className="w-full h-10 rounded-[6px] border border-[var(--line)] disabled:opacity-60">Show more</button></li>}
      </ul>
    </nav>
  );
}
