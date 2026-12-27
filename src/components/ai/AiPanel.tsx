'use client';

import { useState } from 'react';
import { apiFetch } from '@/client/api';
import { Icon } from '@/components/icons';
import { btnSecondary } from '@/components/ui';
import type { AiNote } from '@contracts/edu-crm';

export function AiPanel({
  leadId,
  initial,
  onUseDraft,
  onError,
  sample,
}: {
  leadId: string;
  initial: AiNote | null;
  onUseDraft: (text: string) => void;
  onError: (err: unknown) => void;
  /** The public tour has a ready summary and no server behind it. */
  sample?: boolean;
}) {
  const [note, setNote] = useState<AiNote | null>(initial);
  const [busy, setBusy] = useState(false);
  const [showSeen, setShowSeen] = useState(false);

  async function summarise() {
    setBusy(true);
    try {
      const res = await apiFetch<AiNote>(`/api/app/ai/${leadId}`, { method: 'POST' });
      setNote(res);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section data-tour="ai" className="space-y-3 border-t border-[var(--line)] pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[14px] font-semibold">
          {note ? (note.model === 'rules' ? 'Summary (without AI)' : 'Summary') : 'Summary'}
        </h2>
        {!sample && <button
          type="button"
          disabled={busy}
          onClick={() => void summarise()}
          className="text-[13px] font-medium text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-45"
        >
          {busy ? 'Summarising...' : note ? 'Refresh' : 'Summarise'}
        </button>}
      </div>

      {!note ? (
        <p className="text-[13px] leading-[20px] text-[var(--muted)]">
          Click Summarise for a short summary and suggested reply. Runs only when asked.
        </p>
      ) : (
        <div data-tour="ai-note" className="space-y-3 text-[14px] leading-[20px]">
          <p className="whitespace-pre-line text-[var(--ink)]">{note.summary}</p>
          <p className="text-[13px] text-[var(--muted)]">
            Next step: <span className="text-[var(--ink)]">{note.nextAction}</span>
          </p>

          {note.draftReply && <p className="p-3 rounded-[var(--r-block)] bg-[var(--note)] border border-[var(--line)] whitespace-pre-line"><span className="block text-[13px] text-[var(--muted)]">Suggested reply</span>{note.draftReply}</p>}
          {note.draftReply && (
            <button
              type="button"
              onClick={() => onUseDraft(note.draftReply!)}
              className={`${btnSecondary} w-full`}
            >
              <Icon name="sparkle" className="size-4" />
              Use suggested reply
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSeen(!showSeen)}
            className="text-[13px] text-[var(--muted)] underline hover:text-[var(--ink)]"
          >
            {showSeen ? 'Hide' : note.model === 'rules' ? 'What the AI would see' : 'What the AI saw'}
          </button>

          {showSeen && (
            <pre className="p-3 rounded-[var(--r-block)] bg-[var(--bg)] text-[13px] leading-[20px] tabular-nums whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
              {note.inputSeen}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
