'use client';

import { useState } from 'react';
import { OtherSide } from '@/components/tour/OtherSide';
import { setMyStudent } from '@/components/tour/parts';
import { btnPrimary, field, panel } from '@/components/ui';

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
        body: JSON.stringify({ name, phone, email, course, city, language, dob, message, consent, source: 'inquiry', from: new URLSearchParams(window.location.search).get('from') ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus('error');
        setFeedback(data.message || 'Submission failed.');
        return;
      }
      setStatus('done');
      setMyStudent({ name });
      setFeedback(data.message);
      setMessage('');
    } catch {
      setStatus('error');
      setFeedback('Could not submit right now.');
    }
  }

  return (
    <main className="min-h-dvh p-4 sm:p-6 bg-[var(--bg)] flex items-start justify-center">
      <div className={`${panel} w-full max-w-lg p-6 sm:p-8 space-y-5`}>
        <div className="space-y-1">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Admissions inquiry</h1>
          <p className="text-[14px] text-[var(--muted)]">
            Tell us what you want to study. A counsellor will contact you.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Full name</span>
            <input required value={name} onChange={(e) => setName(e.target.value)} className={`${field} w-full h-11 text-[16px]`} />
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Phone</span>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98..." className={`${field} w-full h-11 text-[16px] tabular-nums`} />
            </label>
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} w-full h-11 text-[16px]`} />
            </label>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Course</span>
              <select value={course} onChange={(e) => setCourse(e.target.value)} className={`${field} w-full h-11 text-[16px]`}>
                {COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">Language</span>
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={`${field} w-full h-11 text-[16px]`}>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
            <label className="block space-y-2 text-[14px]">
              <span className="font-medium">City</span>
              <input value={city} onChange={(e) => setCity(e.target.value)} className={`${field} w-full h-11 text-[16px]`} />
            </label>
          </div>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Date of birth (we keep only whether you are 18 or over)</span>
            <input required type="date" value={dob} onChange={(e) => setDob(e.target.value)} className={`${field} w-full h-11 text-[16px] tabular-nums`} />
          </label>
          <label className="block space-y-2 text-[14px]">
            <span className="font-medium">Question or note</span>
            <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} className="w-full p-3.5 rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] text-[16px] leading-[24px]" />
          </label>

          <div className="p-4 rounded-[var(--r-block)] bg-[var(--bg)] text-[13px] leading-[20px] text-[var(--muted)] space-y-2">
            <p><strong className="font-semibold text-[var(--ink)]">What we keep and why:</strong> your name, phone, email, course, city and language, only to guide you through admission. You can ask us to stop or delete it at any time. If you are under 18, a parent must agree before we contact you.</p>
            <p lang="hi"><strong className="font-semibold text-[var(--ink)]">गोपनीयता सूचना:</strong> हम आपका नाम, फोन, ईमेल, कोर्स, शहर और भाषा केवल प्रवेश में मदद के लिए रखते हैं। आप कभी भी इसे रोकने या हटाने को कह सकते हैं। 18 वर्ष से कम आयु होने पर, संपर्क से पहले अभिभावक की सहमति ज़रूरी है।</p>
          </div>

          <label className="flex gap-3 items-start text-[14px] leading-[20px]">
            <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 accent-[var(--action)] shrink-0" />
            <span>I agree. You can store these details and contact me about admissions. <span lang="hi">मैं सहमत हूँ।</span></span>
          </label>
          <button type="submit" disabled={status === 'submitting'} className={`${btnPrimary} w-full h-11`}>
            {status === 'submitting' ? 'Submitting...' : 'Submit inquiry'}
          </button>
        </form>

        {feedback && (
          <div role="status" className={`px-4 py-3 rounded-[var(--r-block)] text-[14px] ${status === 'error' ? 'bg-[var(--blocked-bg)] text-[var(--blocked)]' : 'bg-[var(--bg)] text-[var(--ink)]'}`}>
            {feedback}
          </div>
        )}
        {status === 'done' && <div className="[&>button]:w-full"><OtherSide /></div>}
      </div>
    </main>
  );
}
