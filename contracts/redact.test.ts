import test from 'node:test'; import assert from 'node:assert/strict'; import { redact, type FoundContact } from './redact.ts';
const run = (t: string) => { const f: FoundContact[] = []; const out = redact(t, c => { f.push(c); return `{{contact:${f.length}}}`; }); return { out, f }; };
const P = '+919876543210';
for (const [t, out, v] of [
  ['call papa on 98765 43210 after 6', 'call papa on {{contact:1}} after 6', P],
  ['+91-9876543210', '{{contact:1}}', P], ['mera number ९८७६५४३२१० hai', 'mera number {{contact:1}} hai', P],
  ['nine eight seven six five four three two one zero', '{{contact:1}}', P],
  ['nau aath saat che paanch char teen do ek zero pe call karo', '{{contact:1}} pe call karo', P],
  ['nine eight double seven six five four three two one', '{{contact:1}}', '+919877654321'],
  ['write to riya.s (at) gmail dot com', 'write to {{contact:1}}', 'riya.s@gmail.com'],
  ['mail riya@college.ac.in please', 'mail {{contact:1}} please', 'riya@college.ac.in'],
  ['fees 125000 for 2027 batch', 'fees 125000 for 2027 batch', null], ['do you have a hostel?', 'do you have a hostel?', null],
  ['order 202612281800', 'order 202612281800', null], ['meet at 5 do not be late', 'meet at 5 do not be late', null],
] as const) test(t, () => { const r = run(t); assert.equal(r.out, out); assert.equal(r.f[0]?.value ?? null, v); });
test('two contacts', () => assert.equal(run('me 9876543210, papa 9123456780').f.length, 2));
test('already redacted text is stable', () => { const s = 'call {{contact:0a1b2c3d-1111-4222-8333-987654321098}}'; assert.equal(run(s).out, s); });

test('an email written in words is sealed whole', () => {
  const seen: string[] = [];
  assert.equal(redact('Mail me at riya dot sharma at gmail dot com please', (c) => { seen.push(c.value); return 'X'; }), 'Mail me at X please');
  assert.deepEqual(seen, ['riya.sharma@gmail.com']);
  seen.length = 0; redact('riya@x.co.in or a (at) b.com', (c) => { seen.push(c.value); return 'X'; });
  assert.deepEqual(seen, ['riya@x.co.in', 'a@b.com']);
});

const seal = (t: string) => redact(t, (c) => `[${c.kind}]`);
// Every way we could think of to slip a contact past the counsellor's screen. Add to this list when someone finds a new one.
for (const t of ['9 8 7 6 5 4 3 2 1 0','98-76-54-32-10','98765.43210','+91 (98765) 43210','९८७६५४३२१०','৯৮৭৬৫৪৩২১০','௯௮௭௬௫௪௩௨௧௦','9️⃣8️⃣7️⃣6️⃣5️⃣4️⃣3️⃣2️⃣1️⃣0️⃣','नौ आठ सात छह पांच चार तीन दो एक शून्य','nine 8 seven 6 five 4 three 2 one 0','9876five43210','98765four3210','nine-eight-seven-six-five-four-three-two-one-zero','nineeightsevensixfivefourthreetwoonezero','98765 4321O','9876S43210','9/8/7/6/5/4/3/2/1/0','9_8_7_6_5_4_3_2_1_0','98765*43210','98765 and 43210','98765 aur 43210','first half 98765, second half 43210','98765\n43210','9 8 7 6 5 then 4 3 2 1 0','ninety eight seventy six fifty four thirty two ten','my no is 98765 , 43210','９８７６５４３２１０','9​8​7​6​5​4​3​2​1​0','call 022 2345 6789','+1 415 523 8886','+44 7911 123456','riya@gmail.com','riya@gmail . com','riya[at]gmail[dot]com','riya at the rate gmail dot com','riya AT gmail DOT com','riya(at)gmail(dot)com','riyagmail.com','insta: riya_sharma','telegram @riyasharma','t.me/riyasharma','wa.me/919876543210','https://wa.me/919876543210?text=hi','naw aat saat chhe panch char tin do ek jiro','nav aath sat che pach chaar teen doh ek shoonya','double nine 8 triple 7 6543']) test(`hides ${t}`, () => { const o = seal(t); assert.match(o, /\[(phone|email|username)/); assert.doesNotMatch(o, /\d{5}|nine|eight/i); });
// Ordinary admission messages must come through untouched.
for (const t of [...['fees 1,45,000 aur hostel 85,000','JEE rank 98765','score 98.76 in 2026','roll no 2026123456','my marks are 9 8 7 6 5 in five subjects','12th in 2025, 10th in 2023','PIN 462001','I have 2 brothers and 3 sisters','dob 01/02/2008','order 202612281800','meet at 5','do you have a 4 year course at 9 am'], ...['fees 95000 and 85000','fees 95,000 aur hostel 85,000','Rs 1,45,000 per year','rank 98765 and 120 marks in 2026','do teen din baad','ek do din','one or two seats','I scored 98 76 and 54','at 9 at college dot','batch 2026-27, 2027-28','call me at 5','meet at college','JEE 98.76 percentile, 12th 91.2','fee is 2 lakh 40 thousand','the first and second year','Is hostel available? BBA','@ 5 pm','99 students, 87 seats, 65 rooms','6789 1234']]) test(`leaves ${t}`, () => assert.equal(seal(t), t));
// The eight Indian languages we say we cover, each as 9876543210 in words.
for (const [lang, t] of Object.entries({
  Hindi: 'नौ आठ सात छह पांच चार तीन दो एक शून्य', Marathi: 'नऊ आठ सात सहा पाच चार तीन दोन एक शून्य', Bengali: 'নয় আট সাত ছয় পাঁচ চার তিন দুই এক শূন্য',
  Gujarati: 'નવ આઠ સાત છ પાંચ ચાર ત્રણ બે એક શૂન્ય', Tamil: 'ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்யம்', Telugu: 'తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా',
  Kannada: 'ಒಂಬತ್ತು ಎಂಟು ಏಳು ಆರು ಐದು ನಾಲ್ಕು ಮೂರು ಎರಡು ಒಂದು ಸೊನ್ನೆ', Punjabi: 'ਨੌਂ ਅੱਠ ਸੱਤ ਛੇ ਪੰਜ ਚਾਰ ਤਿੰਨ ਦੋ ਇੱਕ ਸਿਫ਼ਰ',
})) test(`hides a number in ${lang}`, () => assert.deepEqual(run(t), { out: '{{contact:1}}', f: [{ kind: 'phone', value: P }] }));

// How people really type Hindi numbers in English letters. "sath" is both seven and "with", so the words around it decide.
for (const [t, v] of [
  ['nau aath sath che panch char teen do ek shunya', P], ['Papa ka number hai nau ath sath chhe panch chaar tin do ek zero', P],
  ['nau aath saaat chay paaanch char teeen do ek shuniya', P], ['nou aath sat chha panj chaar teen doo aik zeero', P],
  ['sath aath nau che panch char teen do ek zero', '+917896543210'], ['nauaathsathchepanchchaarteendoekzero', P],
  ['now nau aath sath che panch char teen do ek zero', P], ['nau aath sath chai panch char teen do ek o', P],
  ['mere sath nau aath saat che panch char teen do ek zero', P], ['papa ke saath 9 8 7 6 5 4 3 2 1 0 pe baat karo', P],
] as const) test(`seals: ${t}`, () => { const r = run(t); assert.equal(r.f[0]?.value, v); assert.equal(r.f.length, 1); assert.doesNotMatch(r.out, /\b(shunya|zero|do ek)\b/); });
for (const t of ['main apne dost ke sath aana chahta hu, 2 log', 'papa ke sath 5 baje aaunga', 'chai pe milte hai 4 baje, sath me 3 dost', 'das hazaar fees hai aur pachas hazaar hostel', 'mere sath do dost hai aur teen bhai', 'marks assi pachasi nabbe sattar aur saath', 'call me now, 5 ya 6 baje', 'bees tarikh ko chaubis saal ka ho jaunga', 'sat sri akal, BBA ki fees?'])
  test(`leaves alone: ${t}`, () => assert.equal(run(t).out, t));
