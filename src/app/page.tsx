import Link from 'next/link';
import { TrySealing } from '@/components/front/TrySealing';

const main = 'h-11 px-5 inline-flex items-center justify-center rounded-[6px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.97]';

export default function HomePage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <header className="bg-[var(--ink)] text-white">
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between">
          <span className="text-base font-semibold">EduCRM</span>
          <Link href="/login" className="h-10 px-3 inline-flex items-center rounded-[6px] font-medium hover:bg-white/10">Staff sign in</Link>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10 lg:py-20 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] gap-10 lg:gap-16 items-start">
        <div className="space-y-6 lg:pt-4">
          <h1 className="text-[34px] sm:text-5xl leading-[1.1] font-semibold tracking-[-0.02em]">Help every student. Never see a phone number.</h1>
          <p className="text-base sm:text-lg text-[var(--muted)] max-w-[34rem] leading-relaxed">
            One admissions desk for calls, WhatsApp, SMS, email, web chat, video and walk-ins. Student data opens only on the college’s own computers, on its own network.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/try" className={`${main} bg-[var(--action)] text-white hover:bg-[var(--action-hover)]`}>Write as a student</Link>
            <Link href="/apply" className={`${main} border border-[var(--ink)] hover:bg-[var(--surface)]`}>Send an inquiry</Link>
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
