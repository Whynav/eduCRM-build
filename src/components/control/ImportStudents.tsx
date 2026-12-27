'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { decodeSheet, readSheet, type SheetRow } from '@contracts/sheet';
import { apiFetch, ApiRequestError } from '@/client/api';
import { btnPrimary, btnSecondary, panel } from '@/components/ui';

const BATCH = 25, MOST = 5000;
type Done = { added: number; matched: number; skipped: { row: number; why: string }[]; to: Record<string, number> };
const empty = (): Done => ({ added: 0, matched: 0, skipped: [], to: {} });
const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;

export function ImportStudents({ onChanged }: { onChanged: () => void }) {
  const pick = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<{ name: string; rows: SheetRow[] } | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState('');

  async function choose(f: File | undefined) {
    setDone(null); setError(''); setFile(null); setSent(null);
    if (!f) return;
    if (/\.xlsx?$/i.test(f.name)) return setError('That is an Excel file. In Excel, choose Save As, then CSV, and pick that file.');
    if (f.size > 5_000_000) return setError('That file is too big. Split it into parts under 5 MB.');
    const { rows, missing } = readSheet(decodeSheet(new Uint8Array(await f.arrayBuffer())));
    if (missing) return setError(`The first row needs ${missing}.`);
    if (!rows.length) return setError('No students found in that file.');
    if (rows.length > MOST) return setError(`That file has ${rows.length} rows. Import up to ${MOST} at a time.`);
    setFile({ name: f.name, rows });
  }

  async function run() {
    if (!file) return;
    const sum = empty();
    setError(''); setSent(0);
    try {
      for (let i = 0; i < file.rows.length; i += BATCH) {
        const r = await apiFetch<Done>('/api/app/control/import', { method: 'POST', body: { rows: file.rows.slice(i, i + BATCH) } });
        sum.added += r.added; sum.matched += r.matched; sum.skipped.push(...r.skipped);
        for (const [who, n] of Object.entries(r.to)) sum.to[who] = (sum.to[who] ?? 0) + n;
        setSent(Math.min(i + BATCH, file.rows.length));
      }
      setFile(null);
      if (pick.current) pick.current.value = '';
    } catch (e) {
      setError(`${e instanceof ApiRequestError ? e.payload.message : 'The connection dropped.'} Press Import again: students already added are matched, not added twice.`);
    } finally { setDone(sum); setSent(null); onChanged(); }
  }

  return (
    <section id="import" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-[18px] leading-[28px] font-semibold">Import students</h2>
          <p className="text-[13px] text-[var(--muted)] max-w-[34rem]">From Excel, Google Sheets, an ad campaign or an education portal, saved as CSV. Numbers are sealed as they arrive, and students are shared out by course and language.</p>
        </div>
        <input ref={pick} type="file" accept=".csv,.tsv,.txt,text/csv" aria-label="Spreadsheet to import" className="sr-only" tabIndex={-1} onChange={(e) => void choose(e.target.files?.[0])} />
        <button type="button" disabled={sent !== null} onClick={() => pick.current?.click()} className={btnSecondary}>Choose a file</button>
      </div>
      {error && <p role="alert" className="text-[14px] text-[var(--blocked)]">{error}</p>}
      {file && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-[var(--r-block)] bg-[var(--bg)] text-[14px]">
          <p><span className="font-semibold">{file.name}</span>, {people(file.rows.length)}</p>
          <button type="button" disabled={sent !== null} onClick={() => void run()} className={btnPrimary}>{sent === null ? `Import ${people(file.rows.length)}` : `${sent} of ${file.rows.length}`}</button>
        </div>
      )}
      {done && (
        <div role="status" className="appear p-4 rounded-[var(--r-block)] bg-[var(--bg)] text-[14px] space-y-1">
          <p className="font-semibold">{people(done.added)} added, {done.matched} already here, {done.skipped.length} skipped.</p>
          {Object.keys(done.to).length > 0 && <p className="text-[var(--muted)]">{Object.entries(done.to).map(([n, c]) => `${n} got ${c}`).join(', ')}. First calls start tomorrow, 20 a day each. <Link href="/team" className="underline underline-offset-2 text-[var(--ink)]">See the pipeline</Link></p>}
          {done.skipped.slice(0, 5).map((s) => <p key={s.row} className="text-[var(--muted)]">Row {s.row}: {s.why}.</p>)}
          {done.skipped.length > 5 && <p className="text-[var(--muted)]">and {done.skipped.length - 5} more rows</p>}
          {done.added + done.matched > 0 && <p>Now delete the spreadsheet. It still has every number in it.</p>}
        </div>
      )}
    </section>
  );
}
