'use client';

import type { SealedContact as Contact } from '@contracts/edu-crm';
import { Icon, Seal } from '@/components/icons';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * A contact nobody can read but everybody can use. Identical inside a message and in the side panel:
 * press the chip to write to them, press the handset to call.
 */
export function SealedContact({ contact, active, disabled, onPick, onCall }: {
  contact?: Contact; active?: boolean; disabled?: boolean; onPick?: (c: Contact) => void; onCall?: (c: Contact) => void;
}) {
  if (!contact) return <span className="inline-flex items-center gap-1.5 px-2 h-7 align-middle rounded-[6px] border border-[var(--line)] text-xs text-[var(--muted)]"><Seal />Sealed</span>;
  const who = `${cap(contact.relation)}, ${contact.kind} ${contact.masked}`;
  return (
    <span className={`inline-flex items-stretch max-w-full align-middle my-0.5 rounded-[6px] border bg-[var(--surface)] text-[var(--ink)] overflow-hidden ${active ? 'border-[var(--action)] ring-1 ring-[var(--action)]' : 'border-[var(--ink)]'}`}>
      <button type="button" onClick={() => onPick?.(contact)} aria-pressed={active} aria-label={`Write to ${who}`} title="Number sealed. You can write or call without seeing it."
        className="flex items-center gap-1.5 min-w-0 pl-2 pr-2.5 h-8 text-[13px] hover:bg-[var(--tint)] transition-colors duration-150">
        <Seal className="size-[18px] text-[var(--action)]" />
        <span className="font-medium">{cap(contact.relation)}</span>
        <span className="font-mono-tabular truncate">{contact.masked}</span>
      </button>
      {contact.kind === 'phone' && (
        <button type="button" disabled={disabled} onClick={() => onCall?.(contact)} aria-label={`Call ${who}`}
          className="grid place-items-center w-9 bg-[var(--ink)] text-white hover:bg-[var(--action)] disabled:opacity-40 transition-colors duration-150"><Icon name="phone" /></button>
      )}
    </span>
  );
}
