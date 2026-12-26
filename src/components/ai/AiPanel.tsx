'use client';

import { useState } from 'react';
import { apiFetch } from '@/client/api';
import type { AiNote } from '@contracts/edu-crm';

export function AiPanel({
  leadId,
  initial,
  onUseDraft,
  onError,
}: {
  leadId: string;
  initial: AiNote | null;
  onUseDraft: (text: string) => void;
  onError: (err: unknown) => void;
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
    <section className="space-y-2 border-t border-[var(--line)] pt-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold">
          {note ? (note.model === 'rules' ? 'Summary (without AI)' : 'Summary by AI') : 'Summary'}
        </h2>
        <button
          type="button"
          disabled={busy}
          onClick={() => void summarise()}
          className="h-9 px-3 rounded-[6px] border border-[var(--line)] text-[13px] font-medium hover:bg-[var(--bg)] disabled:opacity-50"
        >
          {busy ? 'Summarising...' : note ? 'Refresh' : 'Summarise'}
        </button>
      </div>

      {!note ? (
        <p className="text-[13px] text-[var(--muted)]">
          Click Summarise to read a short summary and draft reply. Runs only when asked.
        </p>
      ) : (
        <div className="space-y-2.5 text-[13px]">
          <p className="whitespace-pre-line leading-relaxed">{note.summary}</p>
          <p>
            <span className="text-[var(--muted)]">Next step:</span> {note.nextAction}
          </p>

          {note.draftReply && (
            <div className="space-y-1.5 pt-1">
              <p className="p-2.5 rounded-[6px] bg-[var(--bg)] border border-[var(--line)] text-[13px]">
                {note.draftReply}
              </p>
              <button
                type="button"
                onClick={() => onUseDraft(note.draftReply!)}
                className="h-9 px-3 rounded-[6px] bg-[var(--action)] text-white text-[13px] font-medium"
              >
                Use this reply
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowSeen(!showSeen)}
            className="text-[12px] text-[var(--muted)] underline hover:text-[var(--ink)]"
          >
            {showSeen ? 'Hide' : note.model === 'rules' ? 'What the AI would see' : 'What the AI saw'}
          </button>

          {showSeen && (
            <pre className="p-2.5 rounded-[6px] bg-[var(--bg)] border border-[var(--line)] text-[11px] font-mono-tabular whitespace-pre-wrap break-words max-h-48 overflow-y-auto">
              {note.inputSeen}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
