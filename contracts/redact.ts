// Finds phone numbers and emails in free text, including Devanagari digits and spelled-out English/Hinglish digits.
// Errs towards hiding: ten spaced digits that merely look like a mobile number are hidden too.
export type FoundContact = { kind: 'phone' | 'email'; value: string };
const WORDS: Record<string, number> = { zero:0, oh:0, shunya:0, one:1, ek:1, two:2, do:2, three:3, teen:3, four:4, char:4, chaar:4,
  five:5, paanch:5, panch:5, six:6, chhe:6, che:6, chhah:6, seven:7, saat:7, sat:7, eight:8, aath:8, nine:9, nau:9 };
// The last part stops me at riya dot sharma at gmail dot com from being read as me@riya.sharma.
const EMAIL = /[\w.+-]+(?:\s+dot\s+[\w.+-]+)*\s*(?:@|\(at\)|\[at\]|\sat\s)\s*[\w-]+(?:\s*(?:\.|\sdot\s)\s*[a-z]{2,})+(?![a-z])(?!\s+at\s)/gi;
type Part = { s: string; d: string };

export function redact(text: string, place: (c: FoundContact) => string): string {
  let t = text.normalize('NFKC').replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d)));
  t = t.replace(EMAIL, m => place({ kind: 'email', value: m.replace(/\s*(\(at\)|\[at\]|\sat\s)\s*/i, '@').replace(/\s+dot\s+/gi, '.').replace(/\s/g, '').toLowerCase() }));
  let run: Part[] = [], out = '', repeat = 1;
  const flush = () => {
    const digits = run.map(r => r.d).join('').replace(/^(?:0091|91|0)(?=[6-9]\d{9}$)/, '');
    if (/^[6-9]\d{9}$/.test(digits)) {
      const first = run.findIndex(r => r.d); let end = run.length; while (!run[end - 1].d) end--;
      out += run.slice(0, first).map(r => r.s).join('').replace(/\+$/, '') + place({ kind: 'phone', value: '+91' + digits }) + run.slice(end).map(r => r.s).join('');
    } else out += run.map(r => r.s).join('');
    run = []; repeat = 1;
  };
  for (const s of t.split(/(\{\{contact:[^}]+\}\}|[a-z]+|\d+)/i).filter(Boolean)) {
    const w = s.toLowerCase();
    if (s.startsWith('{{')) { flush(); out += s; }
    else if (/^\d+$/.test(s)) { run.push({ s, d: s.repeat(repeat) }); repeat = 1; }
    else if (w === 'double' || w === 'triple') { repeat = w === 'double' ? 2 : 3; run.push({ s, d: '' }); }
    else if (Object.hasOwn(WORDS, w)) { run.push({ s, d: String(WORDS[w]).repeat(repeat) }); repeat = 1; }
    else if (/^[\s\-+().,]+$/.test(s)) run.push({ s, d: '' });
    else { flush(); out += s; }
  }
  flush();
  return out;
}
