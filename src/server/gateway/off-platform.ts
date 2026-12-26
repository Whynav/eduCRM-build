import { redact } from '@contracts/redact.ts';

/** Rules decide the block. A counsellor may not hand out a contact, or ask to move to a private number or account. */
const OWN = /\b(?:my|mera|mere|meri|apna|apne)\s+(?:(?:own|personal|private|other)\s+)*(?:number|no\.?|mobile|phone|whats\s?app|insta(?:gram)?|telegram|gmail|e-?mail|id)\b/i;
const MOVE = /\b(?:message|msg|text|call|contact|dm|ping|reach)\s+me\s+(?:on|at|over|through)\b/i;
const OWN_HI = /मेरा\s+(?:नंबर|व्हाट्सएप|फोन|मोबाइल)|मेरे\s+(?:नंबर|व्हाट्सएप|फोन)/u;

export function offPlatform(text: string): boolean {
  let found = false;
  redact(text, () => { found = true; return ''; });
  return found || OWN.test(text) || MOVE.test(text) || OWN_HI.test(text);
}
