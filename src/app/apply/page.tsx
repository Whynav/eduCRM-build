'use client';

import { useState } from 'react';

const COURSES = ['BBA', 'BCA', 'B.Tech CS', 'MBA', 'B.Com Hons', 'B.Des'];
const LANGUAGES = ['English', 'Hindi', 'Marathi', 'Gujarati'];

export default function ApplyPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [course, setCourse] = useState('BBA');
  const [city, setCity] = useState('');
  const [language, setLanguage] = useState('English');
  const [dob, setDob] = useState('');
  const [message, setMessage] = useState('');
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
        body: JSON.stringify({ name, phone, email, course, city, language, dob, message, source: 'inquiry' }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setFeedback(data.message || 'Submission failed.');
        return;
      }
      setStatus('done');
      setFeedback(data.message);
      setMessage('');
    } catch {
      setStatus('error');
      setFeedback('Could not submit right now.');
    }
  }

  return (
    <main className="min-h-screen p-6 flex items-start justify-center">
      <div className="w-full max-w-lg bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">Admissions inquiry</h1>
          <p className="text-xs text-[var(--muted)]">
            Synthetic demo form. Your contact details are encrypted and sealed before storage.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Full name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Phone</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm font-mono-tabular" />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Course</span>
              <select value={course} onChange={(e) => setCourse(e.target.value)} className="w-full h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm">
                {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className="w-full h-10 px-2 rounded-[6px] border border-[var(--line)] bg-[var(--surface)] text-sm">
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">City</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm" />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Date of birth (only age band is stored)</span>
            <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="w-full h-10 px-3 rounded-[6px] border border-[var(--line)] text-sm font-mono-tabular" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">Question or note</span>
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full p-3 rounded-[6px] border border-[var(--line)] text-sm" />
          </label>

          <div className="p-3 rounded-[6px] border border-[var(--line)] bg-[var(--bg)] text-xs text-[var(--muted)] space-y-1">
            <p><strong>Privacy notice (Rule 3):</strong> We store your course interest, language, and sealed contact solely for admissions counselling. If you are under 18, parental consent is required before outreach.</p>
            <p><strong>गोपनीयता सूचना:</strong> हम आपकी जानकारी केवल प्रवेश परामर्श के लिए सुरक्षित रूप से रखते हैं। 18 वर्ष से कम आयु के आवेदकों से संपर्क से पहले अभिभावक की सहमति आवश्यक है।</p>
          </div>

          <button type="submit" disabled={status === 'submitting'} className="w-full h-10 rounded-[6px] bg-[var(--action)] text-white text-sm font-medium disabled:opacity-60">
            {status === 'submitting' ? 'Submitting...' : 'Submit inquiry'}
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
