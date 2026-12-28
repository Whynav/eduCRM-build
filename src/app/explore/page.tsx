import Link from 'next/link';
import { OpenDesk } from '@/components/front/OpenDesk';
import { btnSecondary, panel, tabIdle } from '@/components/ui';

export const metadata = { title: 'Try to break it, EduCRM' };

const go = `${btnSecondary} mt-auto self-start`;
const TRY: { title: string; how: string; why: string; go: React.ReactNode }[] = [
  { title: 'Hide a number another way', how: 'Pick Tamil, Bengali or an email in words. Or invent your own.', why: 'Eight Indian languages, English, and any mix of them.', go: <Link href="/try" className={go}>Write as a student</Link> },
  { title: 'Put a number in your name', how: 'Fill in the form as “Riya 98765 43210”, then look at the desk.', why: 'People hide numbers in every box, not only in messages.', go: <Link href="/apply" className={go}>Open the inquiry form</Link> },
  { title: 'Say stop', how: 'Send any message as a student, then write STOP. On the desk, every way to reply is gone.', why: 'A student who says no is left alone, on every channel.', go: <Link href="/try" className={go}>Write, then say STOP</Link> },
  { title: 'Call yourself', how: 'Write as a student on your phone and keep the page open. On this computer, open that student and press the video button.', why: 'A real video call, free, and neither side sees a number.', go: <OpenDesk label="Open the desk" className={go} /> },
  { title: 'Switch chairs', how: 'On the desk, choose “See it as Counsellor” at the top. Then try to open the Control page.', why: 'You get one person’s students and nothing else. The server checks it every time.', go: <OpenDesk label="Open the desk" className={go} /> },
  { title: 'Get in from outside', how: 'See what anyone gets without an office computer on the office network.', why: 'It’s a real refusal, and it is logged.', go: <Link href="/outsider" className={go}>Try the door</Link> },
];
const QUIET: [string, string][] = [
  ['30 students an hour', 'After that a counsellor is stopped and the manager is told.'],
  ['Looking, not working', 'Someone who opens many students and contacts few sets off an alert.'],
  ['A name on every screen', 'A photo of the desk shows who took it.'],
  ['Fair clocks', 'Late means late in office hours, not at 3 am.'],
  ['Old lists come along', 'A spreadsheet goes in with every number sealed. Nothing exports.'],
  ['Privacy notice in Hindi and English', 'Students can read what is kept, and why.'],
];

/** Where the tour ends: things to try by hand, then what works in the background. */
export default function ExplorePage() {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--ink)]">
      <header className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
        <Link href="/" className="text-[16px] font-semibold tracking-[-0.02em]">EduCRM</Link>
        <Link href="/" className={tabIdle}>Front page</Link>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16 space-y-10">
        <div className="space-y-2 max-w-[38rem]">
          <h1 className="text-[34px] leading-[1.1] tracking-[-0.03em] font-semibold">Now try to break it</h1>
          <p className="text-[16px] leading-[24px] text-[var(--muted)]">Six things to try by hand. Every student here is a sample, so go as far as you like.</p>
        </div>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {TRY.map((t) => (
            <li key={t.title} className={`${panel} p-6 flex flex-col gap-3`}>
              <h2 className="text-[18px] leading-[24px] font-semibold">{t.title}</h2>
              <p className="text-[14px] leading-[22px] text-[var(--muted)]">{t.how}</p>
              <p className="text-[14px] leading-[22px] font-medium">{t.why}</p>
              {t.go}
            </li>
          ))}
        </ul>
        <section className="space-y-4">
          <h2 className="text-[24px] leading-[30px] tracking-[-0.6px] font-semibold">Working in the background</h2>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-5">
            {QUIET.map(([t, d]) => <div key={t}><dt className="text-[14px] leading-[22px] font-semibold">{t}</dt><dd className="text-[14px] leading-[22px] text-[var(--muted)]">{d}</dd></div>)}
          </dl>
        </section>
      </main>
    </div>
  );
}
