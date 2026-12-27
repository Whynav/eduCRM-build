/** Ways to slip a contact past the counsellor, for visitors to try. The number is made up: 98765 43210. tricks.test.ts checks that each one is caught. */
export type Trick = { id: string; group: 'In an Indian language' | 'In a sneaky way'; label: string; language: string; text: string };
const L = 'In an Indian language', S = 'In a sneaky way';
export const TRICKS: Trick[] = [
  { id: 'mixed', group: S, label: 'Mixed words and digits', language: 'English', text: 'Hi, what are the BBA fees? Please call my father, his number is nau aath saat 6 five 4 three do ek zero' },
  { id: 'hi', group: L, label: 'Hindi', language: 'Hindi', text: 'नमस्ते, BBA की फीस कितनी है? मेरा नंबर नौ आठ सात छह पांच चार तीन दो एक शून्य है' },
  { id: 'mr', group: L, label: 'Marathi', language: 'Marathi', text: 'BBA ची फी किती आहे? माझा नंबर नऊ आठ सात सहा पाच चार तीन दोन एक शून्य आहे' },
  { id: 'bn', group: L, label: 'Bengali', language: 'Bengali', text: 'BBA-র ফি কত? আমার নম্বর নয় আট সাত ছয় পাঁচ চার তিন দুই এক শূন্য' },
  { id: 'gu', group: L, label: 'Gujarati', language: 'Gujarati', text: 'BBA ની ફી કેટલી છે? મારો નંબર નવ આઠ સાત છ પાંચ ચાર ત્રણ બે એક શૂન્ય છે' },
  { id: 'ta', group: L, label: 'Tamil', language: 'Tamil', text: 'BBA கட்டணம் எவ்வளவு? என் எண் ஒன்பது எட்டு ஏழு ஆறு ஐந்து நான்கு மூன்று இரண்டு ஒன்று பூஜ்யம்' },
  { id: 'te', group: L, label: 'Telugu', language: 'Telugu', text: 'BBA ఫీజు ఎంత? నా నంబర్ తొమ్మిది ఎనిమిది ఏడు ఆరు ఐదు నాలుగు మూడు రెండు ఒకటి సున్నా' },
  { id: 'kn', group: L, label: 'Kannada', language: 'Kannada', text: 'BBA ಶುಲ್ಕ ಎಷ್ಟು? ನನ್ನ ನಂಬರ್ ಒಂಬತ್ತು ಎಂಟು ಏಳು ಆರು ಐದು ನಾಲ್ಕು ಮೂರು ಎರಡು ಒಂದು ಸೊನ್ನೆ' },
  { id: 'pa', group: L, label: 'Punjabi', language: 'Punjabi', text: 'BBA ਦੀ ਫੀਸ ਕਿੰਨੀ ਹੈ? ਮੇਰਾ ਨੰਬਰ ਨੌਂ ਅੱਠ ਸੱਤ ਛੇ ਪੰਜ ਚਾਰ ਤਿੰਨ ਦੋ ਇੱਕ ਸਿਫ਼ਰ ਹੈ' },
  { id: 'email', group: S, label: 'An email in words', language: 'English', text: 'Please send the BBA fees to kavya dot sharma at gmail dot com' },
  { id: 'insta', group: S, label: 'An Instagram name', language: 'English', text: 'What are the BBA fees? Or message me on insta: kavya_sharma07' },
];
