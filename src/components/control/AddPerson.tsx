'use client';

import { useState } from 'react';
import { apiFetch, ApiRequestError } from '@/client/api';
import { btnPrimary, btnSecondary, field } from '@/components/ui';

const COURSES = ['BBA', 'BCA', 'B.Tech CS', 'MBA', 'B.Com Hons', 'B.Des'], LANGUAGES = ['English', 'Hindi', 'Marathi', 'Gujarati'];
type Made = { message: string; email: string; password: string };

export function AddPerson({ teams, onAdded }: { teams: { id: string; name: string }[]; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [teamId, setTeamId] = useState('');
  const [picked, setPicked] = useState<string[]>(['English']);
  const [made, setMade] = useState<Made | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      setMade(await apiFetch<Made>('/api/app/control/people', { method: 'POST', body: { action: 'add', name, email, teamId: teamId || teams[0]?.id, courses: picked.filter((p) => COURSES.includes(p)), languages: picked.filter((p) => LANGUAGES.includes(p)) } }));
      setOpen(false); setName(''); setEmail(''); setPicked(['English']); onAdded();
    } catch (x) { setError(x instanceof ApiRequestError ? x.payload.message : 'That did not work. Try again.'); } finally { setBusy(false); }
  }
  const choices = (title: string, list: string[]) => (
    <fieldset>
      <legend className="font-medium mb-2">{title}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1">
        {list.map((c) => <label key={c} className="flex items-center gap-2 min-h-9"><input type="checkbox" className="size-4 accent-[var(--action)]" checked={picked.includes(c)} onChange={() => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))} />{c}</label>)}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-3 text-[14px]">
      {!open && <button type="button" onClick={() => { setOpen(true); setMade(null); }} className={btnSecondary}>Add a counsellor</button>}
      {made && (
        <div role="status" className="appear p-4 rounded-[var(--r-block)] bg-[var(--bg)] space-y-1">
          <p className="font-semibold">{made.message}</p>
          <p>Email {made.email}, password <code className="font-[inherit] font-semibold select-all">{made.password}</code></p>
          <p className="text-[var(--muted)]">Copy it now. It is not shown again.</p>
        </div>
      )}
      {open && (
        <form onSubmit={add} className="appear p-4 rounded-[var(--r-block)] bg-[var(--bg)] space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block"><span className="font-medium mb-2">Name</span><input required value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-full`} /></label>
            <label className="block"><span className="font-medium mb-2">Email</span><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} w-full`} /></label>
            <label className="block"><span className="font-medium mb-2">Team</span><select value={teamId || teams[0]?.id} onChange={(e) => setTeamId(e.target.value)} className={`${field} w-full`}>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          </div>
          {choices('Courses', COURSES)}
          {choices('Languages', LANGUAGES)}
          {error && <p role="alert" className="text-[var(--blocked)]">{error}</p>}
          <div className="flex gap-2"><button disabled={busy} className={btnPrimary}>{busy ? 'Adding' : 'Add counsellor'}</button><button type="button" onClick={() => setOpen(false)} className={`${btnSecondary} bg-[var(--surface)]`}>Cancel</button></div>
        </form>
      )}
    </div>
  );
}
