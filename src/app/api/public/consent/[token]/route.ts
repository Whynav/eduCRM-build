import { getDb, type DbClient } from '@/server/db.ts';
import { blindIndex, maskContact, sealContact } from '@/server/vault/index.ts';
import { ageBandFrom } from '@/server/gateway/age.ts';
import { systemEvent } from '@/server/gateway/inbound.ts';
import { badInput, parseContact, parseObject, readBody, reply, slowDown, str, tooMany } from '@/server/gateway/input.ts';
import { sendConsentLink, verifyConsentToken } from '@/server/consent/index.ts';
import type { AgeBand, Consent } from '@contracts/edu-crm.ts';

type Params = { params: Promise<{ token: string }> };
const gone = () => reply({ error: 'not_found', message: 'This link has expired. Ask the college for a new one.' }, 404);
const load = async (tx: Pick<DbClient, 'query'>, id: string) =>
  (await tx.query<{ age_band: AgeBand; consent: Consent }>(`SELECT age_band, consent FROM leads WHERE id = $1 AND erasure_requested_at IS NULL`, [id])).rows[0];

export async function GET(req: Request, { params }: Params) {
  if (tooMany(req, 'consent', 60)) return slowDown();
  const link = verifyConsentToken((await params).token);
  const lead = link && (await load(await getDb(), link.leadId));
  return lead ? reply({ role: link.role, consent: lead.consent }) : gone();
}

export async function POST(req: Request, { params }: Params) {
  if (tooMany(req, 'consent', 30)) return slowDown();
  const link = verifyConsentToken((await params).token);
  const b = parseObject(await readBody(req)) ?? {};
  if (!link) return gone();
  const { leadId } = link;
  const db = await getDb();
  return db.withTransaction(async (tx) => {
    const lead = await load(tx, leadId);
    if (!lead) return gone();
    if (b.action === 'withdraw') {
      await tx.query(`UPDATE leads SET consent = 'withdrawn', consent_by = NULL WHERE id = $1`, [leadId]);
      await systemEvent(tx, leadId, 'Asked us to stop. No one can contact this student now.');
      return reply({ ok: true, message: 'Done. We will not contact you again.' });
    }
    if (link.role === 'parent') {
      if (b.agree !== true) return badInput('Please tick the box to give permission.');
      await tx.query(`UPDATE leads SET consent = 'given', consent_by = 'parent' WHERE id = $1`, [leadId]);
      await systemEvent(tx, leadId, 'A parent gave permission. Identity check is simulated.', { simulated: true });
      return reply({ ok: true, message: 'Thank you. We can now help your child with admission.' });
    }
    const band = ageBandFrom(str(b.dob, 10));
    if (band === 'unknown') return badInput('Please enter your date of birth.');
    // Someone we know is under 18 can't become an adult by typing another date.
    if (band === 'adult' && lead.age_band !== 'minor') {
      if (b.agree !== true) return badInput('Please tick the box so we can contact you.');
      await tx.query(`UPDATE leads SET age_band = 'adult', consent = 'given', consent_by = 'self' WHERE id = $1`, [leadId]);
      await systemEvent(tx, leadId, 'Confirmed being 18 or over, and agreed to be contacted.');
      return reply({ ok: true, message: 'Thank you. A counsellor will write to you soon.' });
    }
    const phone = parseContact('phone', str(b.parentPhone, 30));
    if (!phone) return badInput('You are under 18, so please enter a parent’s 10-digit mobile number.');
    // The number we already know as the student's can't also be the parent who approves them. Families do share phones, but then a person must check.
    const own = await tx.query(`SELECT 1 AS x FROM contacts WHERE lead_id = $1 AND relation = 'student' AND blind_index = $2`, [leadId, blindIndex('phone', phone)]);
    if (own.rows[0]) {
      await systemEvent(tx, leadId, 'Gave their own number as the parent’s. Permission was not asked for. Speak to a parent in person.');
      return badInput('That is your own number. Please enter a parent’s number, or visit the admissions office with a parent.');
    }
    await tx.query(`UPDATE leads SET age_band = 'minor', consent = 'pending', consent_by = NULL WHERE id = $1`, [leadId]);
    const asked = await tx.query(`SELECT 1 AS x FROM timeline_events WHERE lead_id = $1 AND meta->>'linkFor' = 'parent' AND occurred_at > now() - interval '24 hours'`, [leadId]);
    if (!asked.rows[0]) {
      const contactId = await sealContact(tx, leadId, { kind: 'phone', value: phone, relation: 'parent' });
      // To the parent's phone only. The child is never given the parent's link.
      await sendConsentLink(tx, leadId, null, 'parent', { route: 'whatsapp', masked: maskContact('phone', phone), contactId });
    }
    return reply({ ok: true, message: 'Thank you. We have sent your parent a message. We will write once they agree.' });
  });
}
