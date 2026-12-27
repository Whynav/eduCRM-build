import Link from 'next/link';
import { TrySealing } from '@/components/front/TrySealing';
import { btnPrimary, btnSecondary, tabIdle } from '@/components/ui';

export default function HomePage() {
  return (
    <div className="min-h-dvh flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <header className="bg-[var(--bg)]">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
          <span className="text-[16px] font-semibold tracking-[-0.02em]">EduCRM</span>
          <Link href="/login" className={tabIdle}>Staff sign in</Link>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-20 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] gap-10 lg:gap-16 items-start lg:items-center lg:pt-6">
        <div className="space-y-6">
          <h1 className="text-[34px] sm:text-5xl lg:text-[44px] leading-[1.08] font-semibold tracking-[-0.03em]">
            Help every student.<br />Never see a phone number.
          </h1>
          <p className="text-[16px] sm:text-[18px] text-[var(--muted)] max-w-[34rem] leading-relaxed">
            One admissions desk for calls, WhatsApp, SMS, email, web chat, video and walk-ins. Student data opens only on the college’s own computers, on its own network.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/tour" className={`${btnPrimary} h-11 px-5`}>Take the tour</Link>
            <Link href="/try" className={`${btnSecondary} h-11 px-5 bg-[var(--surface)] border border-[var(--line)]`}>Write as a student</Link>
            <Link href="/apply" className={`${tabIdle} h-11`}>Send an inquiry</Link>
          </div>
          <p className="text-[13px] text-[var(--muted)]">
            Staff: <Link href="/desk" className="underline underline-offset-2 text-[var(--ink)]">try to open the desk</Link> from here. Outside the office, it refuses and logs you.
          </p>
        </div>
        <TrySealing />
      </main>
    </div>
  );
}
