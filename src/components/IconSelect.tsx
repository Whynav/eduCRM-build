import { Icon, type IconName } from '@/components/icons';

/** A normal dropdown that shows only an icon, for places with no room for its text. */
export function IconSelect({ label, icon, value, onChange, children, className = '' }: {
  label: string; icon: IconName; value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string;
}) {
  return (
    <label title={label} className={`relative size-10 shrink-0 grid place-items-center rounded-full hover:bg-[var(--tint)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--action)] ${className}`}>
      <span className="sr-only">{label}</span>
      <Icon name={icon} />
      <select value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full opacity-0">{children}</select>
    </label>
  );
}
