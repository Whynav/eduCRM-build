'use client';

import type { SealedContact as Contact } from '@contracts/edu-crm';
import { Icon } from '@/components/icons';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The sealed contact pill: yellow means sealed, and nothing else.
 * Identical look inside a message (30px high) and in the side panel (44px high, full width).
 */
export function SealedContact({
  contact,
  active,
  disabled,
  size = 'inline',
  onPick,
  onCall,
}: {
  contact?: Contact;
  active?: boolean;
  disabled?: boolean;
  size?: 'inline' | 'panel';
  onPick?: (c: Contact) => void;
  onCall?: (c: Contact) => void;
}) {
  if (!contact) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 h-[30px] align-middle rounded-full bg-[var(--seal)] text-[var(--ink)] text-[13px] font-medium">
        <Icon name="lock" className="size-3.5" />
        Sealed
      </span>
    );
  }

  const who = `${cap(contact.relation)}, ${contact.kind} ${contact.masked}`;
  const isPanel = size === 'panel';

  return (
    <span
      data-tour={isPanel ? undefined : 'sealed'}
      className={`inline-flex items-center align-middle rounded-full bg-[var(--seal)] text-[var(--ink)] transition-colors duration-150 ${
        isPanel ? 'w-full h-[44px] pl-3.5 pr-1' : 'max-w-full h-[30px] pl-2.5 pr-0.5 my-0.5'
      } ${active ? 'ring-2 ring-[var(--ink)] ring-offset-1 ring-offset-[var(--surface)]' : ''}`}
    >
      <button
        type="button"
        onClick={() => onPick?.(contact)}
        aria-pressed={active}
        aria-label={`Write to ${who}`}
        title="Number sealed. You can write or call without seeing it."
        className={`flex items-center gap-2 min-w-0 flex-1 text-left rounded-full hover:bg-[var(--seal-hover)] transition-colors duration-150 ${
          isPanel ? 'h-[36px] px-1 text-[14px]' : 'h-[26px] pr-2 text-[13px]'
        }`}
      >
        <Icon name="lock" className={isPanel ? 'size-4' : 'size-3.5'} />
        <span className="font-semibold shrink-0">{cap(contact.relation)}</span>
        <span className={`tabular-nums truncate ${isPanel ? 'ml-auto mr-2 font-medium' : 'font-medium'}`}>
          {contact.masked}
        </span>
      </button>
      {contact.kind === 'phone' && (
        <button
          type="button"
          disabled={disabled}
          onClick={() => onCall?.(contact)}
          aria-label={`Call ${who}`}
          className={`relative grid place-items-center shrink-0 rounded-full bg-[var(--ink)] text-[var(--seal)] hover:bg-[var(--action-hover)] disabled:opacity-40 transition-[background-color,opacity,transform] duration-150 active:scale-[0.96] ${
            isPanel
              ? 'size-[36px]'
              : 'size-[26px] before:content-[""] before:absolute before:-inset-[7px]'
          }`}
        >
          <Icon name="phone" className={isPanel ? 'size-4' : 'size-3.5'} />
        </button>
      )}
    </span>
  );
}
