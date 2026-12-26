'use client';

import { useState } from 'react';
import { btnPrimary, field, panel } from '@/components/ui';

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
    <main className="min-h-dvh p-4 sm:p-6 bg-[var(--bg)] flex items-start justify-center">
      <div className={`${panel} w-full max-w-md p-6 sm:p-8 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Walk-in check-in</h1>
          <p className="text-[14px] text-[var(--muted)]">For visitors at the front desk.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-full h-11 text-[16px]`} />
          </label>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Phone</span>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className={`${field} w-full h-11 text-[16px] tabular-nums`} />
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Course</span>
              <select value={course} onChange={(e) => setCourse(e.target.value)} className={`${field} w-full h-11 text-[16px]`}>
                {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={`${field} w-full h-11 text-[16px]`}>
                <option value="Hindi">Hindi</option>
                <option value="English">English</option>
                <option value="Marathi">Marathi</option>
                <option value="Gujarati">Gujarati</option>
              </select>
            </label>
          </div>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Date of birth</span>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className={`${field} w-full h-11 text-[16px] tabular-nums`} />
          </label>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Note</span>
            <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full p-3.5 rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] text-[16px] leading-[24px]" />
          </label>
          <label className="flex gap-3 items-start text-[14px] leading-[20px]">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--action)] shrink-0" />
            <span>The visitor agrees that we may store these details and contact them about admissions.</span>
          </label>
          <button type="submit" disabled={status === 'submitting'} className={`${btnPrimary} w-full h-11`}>
            {status === 'submitting' ? 'Checking in...' : 'Check in'}
          </button>
        </form>

        {feedback && (
          <div role="status" className={`px-4 py-3 rounded-[var(--r-block)] text-[14px] ${status === 'error' ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]' : 'bg-[var(--bg)] text-[var(--ink)]'}`}>
            {feedback}
          </div>
        )}
      </div>
    </main>
  );
}
