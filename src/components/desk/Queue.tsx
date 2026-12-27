'use client';

import { useEffect, useRef } from 'react';
import type { LeadRow } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';
import { IconSelect } from '@/components/IconSelect';
import { btnSecondary, panel, tabDarkActive, tabDarkIdle } from '@/components/ui';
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
    <nav data-tour="queue" aria-label="Students" className={`${panel} flex flex-col min-h-0 h-full overflow-hidden`}>
      <div className="p-3 space-y-2.5 shrink-0">
        <div className="flex items-center gap-1">
        <label className="relative block flex-1 min-w-0">
          <span className="sr-only">Search students by name</span>
          <Icon name="search" className="size-4 absolute left-3.5 top-3 text-[var(--muted)]" />
          <input
            ref={search}
            type="search"
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            placeholder="Search by name"
            className="w-full h-10 pl-10 pr-3.5 rounded-full bg-[var(--bg)] text-[14px] text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </label>
        <IconSelect label="Show one stage" icon="filter" value={filters.stage} onChange={(stage) => setFilters({ ...filters, stage })}>
          <option value="">Every stage</option>
          {STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}
        </IconSelect>
        </div>
        <div className="flex items-center gap-0.5" role="group" aria-label="Show">
          {DUE.map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={filters.due === v}
              onClick={() => setFilters({ ...filters, due: v })}
              className={filters.due === v ? tabDarkActive : tabDarkIdle}
            >
              {label}
            </button>
          ))}
        </div>
        {filters.stage && (
          <label className="block">
            <span className="sr-only">Stage</span>
            <select
              value={filters.stage}
              onChange={(e) => setFilters({ ...filters, stage: e.target.value })}
              className="w-full h-10 px-3 rounded-full border border-[var(--line)] bg-[var(--surface)] text-[13px]"
            >
              <option value="">Every stage</option>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}
            </select>
          </label>
        )}
      </div>
      <ul className="relative flex-1 overflow-y-auto overscroll-contain px-2 pb-2 space-y-0.5" aria-busy={loading}>
        {rows === null && Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="h-[64px] px-3 py-3 rounded-[var(--r-block)] space-y-2">
            <div className="h-3.5 w-2/5 bg-[var(--bg)] rounded-full" />
            <div className="h-3 w-3/5 bg-[var(--bg)] rounded-full" />
          </li>
        ))}
        {rows?.map((l) => {
          const need = needLabel(l, now), open = l.id === openId;
          return (
            <li key={l.id}>
              <button
                type="button"
                onClick={() => onOpen(l.id)}
                aria-current={open ? 'true' : undefined}
                className={`w-full min-h-[64px] px-3 py-2.5 text-left rounded-[var(--r-block)] transition-colors duration-150 ${
                  open ? 'bg-[var(--bg)]' : 'hover:bg-[var(--note)]'
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[14px] leading-[20px] truncate">{l.displayName}</span>
                  <span className={`text-[13px] tabular-nums whitespace-nowrap shrink-0 ${need.tone}`}>{need.text}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-[13px] leading-[20px] text-[var(--muted)]">
                  {l.lastChannel && (
                    <>
                      <Icon name={l.lastChannel === 'call' ? 'phone' : l.lastChannel} className="size-3.5" />
                      <span className="sr-only">{CHANNEL[l.lastChannel]}, </span>
                    </>
                  )}
                  <span className="truncate">
                    {l.course === 'Not said yet' ? 'Course not known' : l.course}, {l.language}
                  </span>
                  {l.ageBand === 'minor' && <span className="ml-auto whitespace-nowrap">Under 18</span>}
                </span>
              </button>
            </li>
          );
        })}
        {rows?.length === 0 && (
          <li className="p-6 text-center text-[14px] text-[var(--muted)]">
            {/\d|@/.test(filters.q)
              ? 'Search by name. Numbers and emails are sealed.'
              : filters.q || filters.stage || filters.due
                ? 'No student matches this.'
                : 'No students yet. New ones appear here by themselves.'}
            {(filters.q || filters.stage || filters.due) && (
              <button
                type="button"
                onClick={() => setFilters({ q: '', stage: '', due: '' })}
                className={`${btnSecondary} mx-auto mt-3`}
              >
                Clear filters
              </button>
            )}
          </li>
        )}
        {more && (
          <li className="p-2">
            <button type="button" disabled={loading} onClick={more} className={`${btnSecondary} w-full`}>
              Show more
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}
