'use client';

import { useState } from 'react';
import { redact, type FoundContact } from '@contracts/redact.ts';
import { SealedContact } from '@/components/sealed-contact/SealedContact';
import { panel, tabDarkActive, tabDarkIdle } from '@/components/ui';

const EXAMPLES = ['Papa se baat kar lo, unka number nau aath saat che paanch char teen do ek zero hai', 'Mera number 98765 43210 hai, shaam ko call karna', 'मेरा नंबर ९८७६५४३२१० है', 'Mail me at riya dot sharma at gmail dot com'];
const mask = (c: FoundContact) => (c.kind === 'phone' ? `••••${c.value.slice(-4)}` : `${c.value[0]}•••@${c.value.split('@')[1]}`);

/** Runs the CRM's own sealing rules in the visitor's browser. Nothing typed here is sent anywhere. */
export function TrySealing() {
  const [text, setText] = useState(EXAMPLES[0]);
  const found: FoundContact[] = [];
  const parts = redact(text.replace(/[\u0001\u0002]/g, ''), (c) => `\u0001${found.push(c) - 1}\u0002`).split(/\u0001(\d+)\u0002/);
  return (
    <section aria-label="Try it" className={`${panel} overflow-hidden`}>
      <label className="block p-5 space-y-2">
        <span className="text-[14px] font-semibold">A student writes</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 300))}
          rows={2}
          spellCheck={false}
          className="block w-full resize-none rounded-[var(--r-control)] border border-[var(--field)] bg-[var(--surface)] p-3.5 text-[16px] leading-[24px]"
        />
      </label>
      <div className="px-5 pb-4 flex flex-wrap gap-1.5">
        {['Number in words', 'In digits', 'In Hindi', 'An email'].map((l, i) => (
          <button
            key={l}
            type="button"
            onClick={() => setText(EXAMPLES[i])}
            aria-pressed={text === EXAMPLES[i]}
            className={text === EXAMPLES[i] ? tabDarkActive : tabDarkIdle}
          >
            {l}
          </button>
        ))}
      </div>
      <div className="p-5 border-t border-[var(--line)] bg-[var(--bg)] space-y-2">
        <p className="text-[14px] font-semibold">The counsellor sees</p>
        <p aria-live="polite" className="min-h-14 text-[16px] leading-[34px] break-words">
          {parts.map((p, i) => (
            i % 2
              ? <SealedContact key={i} size="inline" contact={{ id: String(i), kind: found[Number(p)].kind, relation: 'sealed', masked: mask(found[Number(p)]) }} />
              : <span key={i}>{p}</span>
          ))}
        </p>
        <p className="text-[13px] leading-[20px] text-[var(--muted)]">
          {found.length ? 'They can still write or call. The full number never reaches their screen.' : 'No number or email here, so nothing needs sealing.'} This box runs in your browser and sends nothing.
        </p>
      </div>
    </section>
  );
}
