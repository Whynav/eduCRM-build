'use client';

import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/client/api';
import { btnPrimary, btnSecondary, field, panel } from '@/components/ui';

type Row = { code: string | null; name: string | null; inquiries: number; counselled: number; enrolled: number };

/** A QR code as one path, so it stays sharp on a phone, a slide or a poster. */
function Qr({ text }: { text: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount(), cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) cells.push(`M${x} ${y}h1v1h-1z`);
  return <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} role="img" aria-label="QR code for this link" shapeRendering="crispEdges" className="size-44 shrink-0 bg-[var(--surface)] rounded-[var(--r-control)]"><path d={cells.join('')} fill="#0a0a0a" /></svg>;
}

/** Each ad, poster or fair gets its own link. The count that matters is how many of its students enrolled. */
export function Sources({ onError }: { onError: (e: unknown) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => apiFetch<{ sources: Row[] }>('/api/app/control/sources').then((r) => setRows(r.sources)).catch(onError), [onError]);
  useEffect(() => { void load(); }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      const made = await apiFetch<{ code: string }>('/api/app/control/sources', { method: 'POST', body: { name } });
      setName(''); await load(); setOpen(made.code); setCopied(false);
    } catch (err) { onError(err); }
  }
  const link = (code: string) => `${window.location.origin}/apply?from=${code}`;

  return (
    <section id="sources" className={`${panel} p-6 space-y-4 scroll-mt-20`}>
      <div>
        <h2 className="text-[18px] leading-[28px] font-semibold">Where students come from</h2>
        <p className="text-[13px] text-[var(--muted)]">Give each ad, poster or school fair its own link and QR code. Everyone who uses it is counted here, all the way to enrolled.</p>
      </div>
      {!rows ? <p className="text-[13px] text-[var(--muted)]">Loading</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-[14px] border-collapse">
            <thead><tr className="text-left text-[13px] text-[var(--muted)] border-b border-[var(--line)] [&>th]:py-2 [&>th]:font-normal">
              <th>Source</th><th className="text-right">Inquiries</th><th className="hidden sm:table-cell text-right pl-4">Counselled</th><th className="text-right pl-4">Enrolled</th><th><span className="sr-only">Link</span></th>
            </tr></thead>
            <tbody className="divide-y divide-[var(--line)] tabular-nums">
              {rows.map((r) => (
                <tr key={r.code ?? 'none'}>
                  <td className="py-2.5 font-semibold">{r.name ?? 'Wrote or walked in, no link'}</td>
                  <td className="py-2.5 text-right">{r.inquiries}</td>
                  <td className="hidden sm:table-cell py-2.5 text-right pl-4">{r.counselled}</td>
                  <td className="py-2.5 text-right pl-3 sm:pl-4 font-semibold">{r.enrolled}</td>
                  <td className="py-1.5 text-right pl-2 sm:pl-4">{r.code && <button type="button" aria-expanded={open === r.code} onClick={() => { setOpen(open === r.code ? null : r.code); setCopied(false); }} className={btnSecondary}>{open === r.code ? 'Close' : <span><span className="max-sm:sr-only">Link and </span>QR</span>}</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <div className="appear p-5 rounded-[var(--r-block)] bg-[var(--bg)] flex flex-wrap items-center gap-5">
          <Qr text={link(open)} />
          <div className="flex-1 min-w-56 space-y-3 text-[14px]">
            <p className="font-semibold">{rows?.find((r) => r.code === open)?.name}</p>
            <p className="break-all text-[var(--muted)]">{link(open)}</p>
            <p>Scan it with a phone and send the form. The student reaches a counsellor in seconds.</p>
            <button type="button" onClick={() => void navigator.clipboard.writeText(link(open)).then(() => setCopied(true)).catch(() => undefined)} className={`${btnSecondary} bg-[var(--surface)]`}>{copied ? 'Copied' : 'Copy the link'}</button>
          </div>
        </div>
      )}
      <form onSubmit={(e) => void add(e)} className="flex flex-wrap gap-2">
        <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Name of the ad, poster or fair" placeholder="New ad, poster or fair" className={`${field} flex-1 min-w-48`} />
        <button type="submit" className={btnPrimary}>Make a link</button>
      </form>
    </section>
  );
}
