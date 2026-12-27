import { importLead, type ImportRow } from '@/server/gateway/inbound.ts';
import { badInput, parseContact, parseObject, str } from '@/server/gateway/input.ts';
import { guarded } from '@/server/guard/index.ts';

export const maxDuration = 60;
const BATCH = 25;

/** A few rows of a spreadsheet at a time. The answer has counts and row numbers only: no contact ever comes back. */
export const POST = guarded({ roles: ['manager'], action: 'control.leads.import' }, async (ctx) => {
  const b = ctx.bodyText.length > 200_000 ? null : parseObject(ctx.bodyText);
  if (!b || !Array.isArray(b.rows) || !b.rows.length || b.rows.length > BATCH) return badInput(`Send up to ${BATCH} rows at a time.`);
  const skipped: { row: number; why: string }[] = [], ready: ImportRow[] = [];
  for (const raw of b.rows as Record<string, unknown>[]) {
    const r = raw && typeof raw === 'object' ? raw : {}, row = Math.floor(Number(r.row)) || 0;
    const name = str(r.name, 80), phoneText = str(r.phone, 40), emailText = str(r.email, 200);
    const phone = phoneText ? parseContact('phone', phoneText) : null, email = emailText ? parseContact('email', emailText) : null;
    if (!name) skipped.push({ row, why: 'no name' });
    else if (/\de\+?\d/i.test(phoneText)) skipped.push({ row, why: 'Excel shortened the number. Format that column as text and save again' });
    else if (!phone && !email) skipped.push({ row, why: phoneText || emailText ? 'number or email is not valid' : 'no number or email' });
    else ready.push({ name, phone, email, parentPhone: parseContact('phone', str(r.parentPhone, 40)), course: str(r.course, 60), city: str(r.city, 60), language: str(r.language, 30), note: str(r.note, 1000) });
  }
  const to: Record<string, number> = {};
  let added = 0, matched = 0;
  await ctx.asOwner(async (tx) => {
    for (const r of ready) {
      const done = await importLead(tx, r);
      if (done.isNew) { added++; if (done.ownerName) to[done.ownerName] = (to[done.ownerName] ?? 0) + 1; } else matched++;
      if (!ctx.leadIds.includes(done.leadId)) ctx.leadIds.push(done.leadId);
    }
  });
  ctx.detail = { added, matched, skipped: skipped.length };
  return { added, matched, skipped, to };
});
