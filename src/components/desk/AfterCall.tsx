'use client';

import { useState } from 'react';
import type { LeadPatch, Stage } from '@contracts/edu-crm';
import { followUps, STAGE, STAGES } from './format';

/** Pick what happened, save. Stage and follow-up are already filled in and can be changed. */
export function AfterCall({ stage, onSave, onSkip }: { stage: Stage; onSave: (p: LeadPatch) => Promise<boolean>; onSkip: () => void }) {
  const [times] = useState(followUps);
  const ahead = (s: Stage): Stage => (STAGES.indexOf(stage) < STAGES.indexOf(s) ? s : stage);
  const outcomes: { label: string; stage: Stage; at: string }[] = [
    { label: 'Interested', stage: ahead('counselled'), at: times[1].at },
    { label: 'Call back later', stage: ahead('contacted'), at: times[0].at },
    { label: 'No answer', stage, at: times[0].at },
    { label: 'Not interested', stage: 'dropped', at: '' },
  ];
  const [outcome, setOutcome] = useState('');
  const [form, setForm] = useState<{ stage: Stage; at: string }>({ stage, at: times[1].at });
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const field = 'mt-1 w-full h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] text-sm';
  return (
    <section aria-label="After the call" className="appear bg-[var(--surface)] border border-[var(--action)] rounded-[6px] p-4 space-y-3">
      <h2 className="font-semibold">How did the call go?</h2>
      <div className="grid grid-cols-2 gap-2">
        {outcomes.map((o) => (
          <button key={o.label} type="button" aria-pressed={outcome === o.label} onClick={() => { setOutcome(o.label); setForm({ stage: o.stage, at: o.at }); }}
            className={`h-10 px-2 rounded-[6px] border text-[13px] transition-colors duration-150 ${outcome === o.label ? 'bg-[var(--ink)] border-[var(--ink)] text-white font-medium' : 'border-[var(--line)] hover:bg-[var(--bg)]'}`}>{o.label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 text-[13px] text-[var(--muted)]">
        <label>Follow up<select className={field} value={form.at} onChange={(e) => setForm({ ...form, at: e.target.value })}>{times.map((t) => <option key={t.label} value={t.at}>{t.label}</option>)}<option value="">None</option></select></label>
        <label>Stage<select className={field} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value as Stage })}>{STAGES.map((s) => <option key={s} value={s}>{STAGE[s]}</option>)}</select></label>
      </div>
      <input aria-label="Note (optional)" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={`${field} mt-0`} />
      <div className="flex gap-2">
        <button type="button" disabled={!outcome || busy} onClick={async () => { setBusy(true); if (!(await onSave({ stage: form.stage, nextActionAt: form.at || null, note: `${outcome}.${note.trim() ? ` ${note.trim()}` : ''}` }))) setBusy(false); }}
          className="flex-1 h-10 rounded-[6px] bg-[var(--action)] text-white font-medium disabled:opacity-50">Save</button>
        <button type="button" onClick={onSkip} className="h-10 px-4 rounded-[6px] text-[var(--muted)] hover:bg-[var(--bg)]">Skip</button>
      </div>
    </section>
  );
}
