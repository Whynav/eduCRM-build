// Finds phone numbers, emails and usernames in free text, however they are written: digits in any Indian script, words in English,
// Hinglish, Hindi and six more languages, mixed, spaced out, glued together or disguised. Errs towards hiding.
export type FoundContact = { kind: 'phone' | 'email'; value: string };
export type Span = { start: number; end: number; contact: FoundContact | null }; // null: a username, hidden but not callable

const WORDS: Record<string, string> = {};
const add = (list: string) => list.trim().split(/\s*\|\s*/).forEach((words, d) => words.split(/\s+/).forEach((w) => { WORDS[w.normalize('NFKC')] = String(d); }));
add('zero oh shunya shoonya sunya shuniya suniya shunye jiro ziro jero zeero | one ek won aik eak | two do doh doo dho | three teen tin tien | four char chaar chaur chaer | five paanch panch pach paach fiv panj paunch paanc paanchh panchh pnach | six chhe che chhah chah chhai chhe siks chha chhey chey cheh chhay chay chheh | seven saat sat saath sath satt saatt | eight aath aat ath eit aatth aathh aanth aht | nine nau naw nav nao nain nou noh nauh');
add('शून्य ज़ीरो जीरो सिफर | एक वन | दो दोन टू | तीन थ्री | चार फोर | पांच पाँच पाच फाइव | छह छः छ: छे छ सहा सिक्स | सात सेवन | आठ एट | नौ नऊ नाइन');
add('শূন্য | এক | দুই | তিন | চার | পাঁচ | ছয় | সাত | আট | নয়');
add('શૂન્ય | એક | બે | ત્રણ | ચાર | પાંચ | છ | સાત | આઠ | નવ');
add('பூஜ்யம் பூஜ்ஜியம் | ஒன்று | இரண்டு | மூன்று | நான்கு | ஐந்து | ஆறு | ஏழு | எட்டு | ஒன்பது');
add('సున్నా | ఒకటి | రెండు | మూడు | నాలుగు | ఐదు | ఆరు | ఏడు | ఎనిమిది | తొమ్మిది');
add('ಸೊನ್ನೆ | ಒಂದು | ಎರಡು | ಮೂರು | ನಾಲ್ಕು | ಐದು | ಆರು | ಏಳು | ಎಂಟು | ಒಂಬತ್ತು');
add('ਸਿਫ਼ਰ | ਇੱਕ | ਦੋ | ਤਿੰਨ | ਚਾਰ | ਪੰਜ | ਛੇ | ਸੱਤ | ਅੱਠ | ਨੌਂ');
const TENS: Record<string, string> = { twenty: '2', thirty: '3', forty: '4', fourty: '4', fifty: '5', sixty: '6', seventy: '7', eighty: '8', ninety: '9' };
const TEENS: Record<string, string> = { ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19' };
/** Ordinary words that are digits only in the middle of a number: "saat chai panch". */
const INSIDE: Record<string, string> = { chai: '6', cha: '6', now: '9', o: '0' };
/** "mere sath", "papa ke saath": after these, sath means "with" and not seven. */
const WITH = /(?:^|[^\p{L}])(?:mere|meri|mera|tere|uske|unke|iske|inke|apne|apke|aapke|hamare|humare|tumhare|sabke|sab|ke|k)\s+$/iu;
const TIMES: Record<string, number> = { double: 2, dabal: 2, triple: 3, tripple: 3, 'डबल': 2, 'ट्रिपल': 3 };
/** Words people put between the two halves of a number. Anything else ends the number. */
const JOIN = new Set('and aur then phir fir uske baad ke comma dash hyphen space dot point next first second half part pehla dusra doosra plus star slash और फिर उसके बाद के'.split(' ').map((w) => w.normalize('NFKC')));
const GLUED = new RegExp(`^(?:${Object.keys(WORDS).filter((w) => /^[a-z]{2,}$/.test(w)).sort((a, b) => b.length - a.length).join('|')})+$`);
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66];
const LOOKS: Record<string, string> = { o: '0', q: '0', i: '1', l: '1', z: '2', s: '5', b: '8' };

/** One plain form for every way of drawing a digit. Everything after this works on, and returns, this form. */
export function plain(text: string): string {
  return text.normalize('NFKC').replace(/[\u200b\u2060\ufeff\ufe0f\u20e3]/g, '').replace(/\p{Nd}/gu, (d) => {
    const c = d.codePointAt(0)!, zero = ZEROS.find((z) => c >= z && c < z + 10);
    return zero === undefined ? d : String(c - zero);
  });
}

type Token = { start: number; end: number; digits: string; times?: number; stop?: boolean; word?: boolean; round?: boolean };
function tokens(t: string): Token[] {
  const out: Token[] = [];
  for (const m of t.matchAll(/\{\{contact:[^}]+\}\}|\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,])|[\p{L}\p{M}\u200c\u200d\d]+(?::(?=\s|$))?/gu)) {
    const s = m[0], start = m.index, end = start + s.length, raw = s.toLowerCase().replace(/[\u200c\u200d]/g, ''), w = raw.replace(/([a-z])\1{2,}/g, (_, c) => (WORDS[raw.replace(/([a-z])\1{2,}/g, '$1$1')] ? c + c : c)); // paaanch is paanch
    const push = (digits: string, more: Partial<Token> = {}) => out.push({ start, end, digits, ...more });
    if (s.startsWith('{{') || /^[\d,]*,\d{3}$/.test(s)) push('', { stop: true }); // already sealed, or an amount like 1,45,000
    else if (/^\d+$/.test(w)) push(w, { round: /\d{2,}00$/.test(w) });
    else if (/^sa+t+h$/.test(w) && WITH.test(t.slice(Math.max(0, start - 12), start))) push('', { stop: true });
    else if (WORDS[w]) push(WORDS[w]);
    else if (INSIDE[w] && out.at(-1)?.digits) push(INSIDE[w]);
    else if (TENS[w]) push(TENS[w], { word: true });
    else if (TEENS[w]) push(TEENS[w]);
    else if (TIMES[w]) push('', { times: TIMES[w] });
    else if (JOIN.has(w)) push('');
    else if (w.length > 5 && w.length < 60 && GLUED.test(w)) push(glued(w));
    else if (/\d/.test(w) && w.length < 60) {
      // Digits mixed with letters: 9876five43210, or O and S standing in for 0 and 5.
      const parts = w.match(/\d+|\D+/g)!, read = parts.map((p) => (/\d/.test(p) ? p : WORDS[p] ?? (GLUED.test(p) ? glued(p) : [...p].every((c) => LOOKS[c]) && w.replace(/\D/g, '').length >= 4 ? [...p].map((c) => LOOKS[c]).join('') : null)));
      if (read.every((r) => r !== null)) push(read.join('')); else push('', { stop: true });
    } else push('', { stop: true });
  }
  // "ninety eight" is 98, "ninety" alone is 90; "double nine" is 99.
  out.forEach((a, i) => { const b = out[i + 1]; if (a.word) a.digits += b && b.digits.length === 1 && !b.word ? '' : '0'; if (a.times && b?.digits) b.digits = b.digits[0].repeat(a.times) + b.digits.slice(1); });
  return out;
}
function glued(w: string): string {
  const names = Object.keys(WORDS).filter((k) => /^[a-z]{2,}$/.test(k)).sort((a, b) => b.length - a.length);
  const go = (rest: string): string | null => { if (!rest) return ''; for (const n of names) if (rest.startsWith(n)) { const r = go(rest.slice(n.length)); if (r !== null) return WORDS[n] + r; } return null; };
  return go(w) ?? '';
}

function phones(t: string): Span[] {
  const all = tokens(t), found: Span[] = [];
  let from = 0;
  while (from < all.length) {
    let hit: Span | null = null, next = from + 1;
    if (all[from].digits && !all[from].stop) {
      const before = t.slice(Math.max(0, all[from].start - 3), all[from].start), abroad = /(?:\+|\b00)\s*\(?$/.test(before);
      let digits = '', joined = false, round = false;
      for (let i = from; i < all.length && digits.length <= 15; i++) {
        const k = all[i];
        if (k.stop || (i > from && t.slice(all[i - 1].end, k.start).length > 12)) break;
        if (!k.digits) { joined ||= !k.times; continue; }
        // "95000 and 85000" are two fees, not one phone number.
        if (joined && round && k.round) break;
        digits += k.digits; round = Boolean(k.round);
        const local = digits.replace(/^(?:0091|91|0)(?=[6-9]\d{9}$)/, '');
        const start = abroad ? all[from].start - (/\+\s*\(?$/.exec(before)?.[0].length ?? 0) : all[from].start;
        if (/^[6-9]\d{9}$/.test(local)) { hit = { start, end: k.end, contact: { kind: 'phone', value: `+91${local}` } }; next = i + 1; break; }
        if (abroad && /^[1-9]\d{8,14}$/.test(digits)) { hit = { start, end: k.end, contact: { kind: 'phone', value: `+${digits}` } }; next = i + 1; continue; } // keep the longest
        if (/^0[1-8]\d{9}$/.test(digits)) { hit = { start, end: k.end, contact: { kind: 'phone', value: `+91${digits.slice(1)}` } }; next = i + 1; break; } // landline with its city code
      }
    }
    if (hit) { found.push(hit); from = next; } else from++;
  }
  return found;
}

const AT = String.raw`\s*(?:@|[(\[{<]\s*at\s*[)\]}>]|\bat\s+the\s+rate(?:\s+of)?\b)\s*`, WORD_AT = String.raw`\s+at\s+`;
const DOT = String.raw`\s*(?:\.|[(\[{<]\s*dot\s*[)\]}>]|\s(?:dot|डॉट)\s)\s*`;
const NAME = String.raw`[\w+-]+(?:(?:\.|\s+dot\s+|\s*[(\[{<]\s*dot\s*[)\]}>]\s*)[\w+-]+)*`, TLD = String.raw`(?:${DOT}[a-z]{2,})+(?![a-z])(?!\s+at\s)`;
const EMAIL = new RegExp(`${NAME}(?:${AT}|${WORD_AT})[\\w-]+${TLD}`, 'gi');
const NO_AT = /\b[\w.+-]{3,}?(?=(?:gmail|yahoo|outlook|hotmail|icloud|rediffmail)\s*(?:\.|\sdot\s)\s*com\b)(?:gmail|yahoo|outlook|hotmail|icloud|rediffmail)\s*(?:\.|\sdot\s)\s*com\b/gi;
const clean = (m: string) => m.replace(/\s*[(\[{<]\s*(at|dot)\s*[)\]}>]\s*/gi, ' $1 ').replace(/\s+at\s+the\s+rate(\s+of)?\s*/i, '@').replace(/\s+(?:dot|डॉट)\s+/gi, '.').replace(/\s+at\s+/i, '@').replace(/\s/g, '').toLowerCase();
const USERNAME = /(?<![\w@/])@[a-z_][\w.]{2,}|\b(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me|instagram\.com|facebook\.com|fb\.com|snapchat\.com\/add|linkedin\.com\/in|discord\.gg|x\.com|twitter\.com)\/[\w.@-]+|(?<=\b(?:insta(?:gram)?|telegram|snap(?:chat)?|discord)(?:\s+(?:id|handle|username|user\s?name))?\s*(?:[:=-]|\bis\b|\bpe\b|\bhai\b)\s*)@?[a-z_][\w.]{3,}/gi;

/** Everything to hide in text that has already been through `plain`, in order and never overlapping. */
export function findContacts(t: string): Span[] {
  const spans: Span[] = [];
  const take = (s: Span) => { if (!spans.some((o) => s.start < o.end && o.start < s.end)) spans.push(s); };
  for (const m of t.matchAll(/\{\{contact:[^}]+\}\}/g)) spans.push({ start: m.index, end: m.index + m[0].length, contact: null });
  const kept = spans.length;
  for (const m of t.matchAll(EMAIL)) take({ start: m.index, end: m.index + m[0].length, contact: { kind: 'email', value: clean(m[0]) } });
  for (const m of t.matchAll(NO_AT)) take({ start: m.index, end: m.index + m[0].length, contact: null });
  phones(t).forEach(take);
  for (const m of t.matchAll(USERNAME)) take({ start: m.index, end: m.index + m[0].length, contact: null });
  return spans.slice(kept).sort((a, b) => a.start - b.start);
}

export const HIDDEN = '[username sealed]';
export function redact(text: string, place: (c: FoundContact) => string): string {
  const t = plain(text);
  let out = '', at = 0;
  for (const s of findContacts(t)) { out += t.slice(at, s.start) + (s.contact ? place(s.contact) : HIDDEN); at = s.end; }
  return out + t.slice(at);
}
