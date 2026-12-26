'use client';

import { useState } from 'react';

const COURSES = ['BBA', 'BCA', 'B.Tech CS', 'MBA', 'B.Com Hons', 'B.Des'];

export default function WalkinPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [course, setCourse] = useState('BBA');
  const [language, setLanguage] = useState('Hindi');
  const [dob, setDob] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<'idle' | 'submitting' | 'done' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus('submitting');
    setFeedback('');
    try {
      const res = await fetch('/api/public/inquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, course, language, dob, message: note, consent, source: 'walkin' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setFeedback(data.message || 'Check-in failed.');
        return;
      }
      setStatus('done');
      setFeedback(data.message);
      setName('');
      setPhone('');
      setNote('');
      setDob('');
      setConsent(false);
    } catch {
      setStatus('error');
      setFeedback('Could not check in right now.');
    }
  }

  return (
    <main className="min-h-screen p-6 flex items-start justify-center">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Walk-in check-in</h1>
          <p className="text-xs text-[var(--muted)]">For visitors at the front desk.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Phone</span>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm font-mono-tabular" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Course</span>
              <select value={course} onChange={(e) => setCourse(e.target.value)} className="w-full h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm">
                {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm">
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
                <option value="Marathi">Marathi</option>
                <option value="Gujarati">Gujarati</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Date of birth</span>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm font-mono-tabular" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Note</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full p-3 rounded-[6px] border border-[var(--line)] text-sm" />
          </label>
          <label className="flex gap-3 items-start text-sm">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--action)]" />
            <span>The visitor agrees that we may store these details and contact them about admissions.</span>
          </label>
          <button type="submit" disabled={status === 'submitting'} className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60">
            {status === 'submitting' ? 'Checking in...' : 'Check in'}
          </button>
        </form>

        {feedback && (
          <div className={`p-3 rounded-[6px] border text-sm ${status === 'error' ? 'border-[var(--blocked)] text-[var(--blocked)]' : 'border-[var(--action)] text-[var(--ink)]'}`}>
            {feedback}
          </div>
        )}
      </div>
    </main>
  );
}
