import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[var(--surface)] border border-[var(--line)] rounded-[6px] p-6 space-y-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[var(--ink)]">EduCRM</h1>
          <p className="text-sm text-[var(--muted)]">Office-bound admissions workspace.</p>
        </div>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="flex-1 h-10 inline-flex items-center justify-center rounded-[6px] bg-[var(--action)] text-white font-medium text-sm"
          >
            Sign in
          </Link>
          <Link
            href="/enrol"
            className="flex-1 h-10 inline-flex items-center justify-center rounded-[6px] border border-[var(--line)] text-[var(--ink)] font-medium text-sm bg-[var(--surface)]"
          >
            Enrol device
          </Link>
        </div>
      </div>
    </main>
  );
}
