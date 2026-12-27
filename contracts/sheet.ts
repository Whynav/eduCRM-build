// Reads a leads spreadsheet saved as CSV, in the browser. Works with exports from Excel, Google Sheets and Meta lead ads.
export type SheetRow = { row: number; name: string; phone: string; email: string; parentPhone: string; course: string; city: string; language: string; note: string };

/** UTF-8, or the UTF-16 that Meta and some Excel exports use. */
export function decodeSheet(bytes: Uint8Array): string {
  const kind = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(kind).decode(bytes).replace(/^\ufeff/, '');
}

export function parseCsv(text: string): string[][] {
  const head = text.slice(0, text.search(/\r?\n|$/)), count = (c: string) => head.split(c).length;
  const sep = [',', '\t', ';'].sort((a, b) => count(b) - count(a))[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Checked in this order, so "Father's mobile" is a parent's number and not the student's.
const COLUMNS: [keyof Omit<SheetRow, 'row'>, RegExp][] = [
  ['parentPhone', /(parent|father|mother|guardian|papa|mummy).*(phone|mobile|number|contact|no\b|whatsapp)|(phone|mobile|number|contact).*(parent|father|mother|guardian)/],
  ['email', /e-?mail/],
  ['phone', /phone|mobile|whatsapp|contact|\bcell\b/],
  ['course', /course|program|stream|interested in/],
  ['city', /city|town|location|district/],
  ['language', /language/],
  ['note', /note|remark|comment|message|query|question/],
  ['name', /^(full |student |applicant |candidate |lead )?name$|^student$|^(first name)$/],
];

export function readSheet(text: string): { rows: SheetRow[]; missing: string | null } {
  const [head = [], ...body] = parseCsv(text);
  const at = new Map<string, number>();
  head.forEach((h, i) => {
    const label = h.trim().toLowerCase().replace(/[_./'’]+/g, ' ').replace(/\s+/g, ' ').trim();
    const hit = COLUMNS.find(([, re]) => re.test(label));
    if (hit && !at.has(hit[0])) at.set(hit[0], i);
  });
  const missing = !at.has('name') ? 'a column called Name' : !at.has('phone') && !at.has('email') ? 'a column called Phone or Email' : null;
  const get = (r: string[], k: string) => (at.has(k) ? (r[at.get(k)!] ?? '').trim() : '');
  const rows = missing ? [] : body.map((r, i) => ({ row: i + 2, name: get(r, 'name'), phone: get(r, 'phone'), email: get(r, 'email'), parentPhone: get(r, 'parentPhone'), course: get(r, 'course'), city: get(r, 'city'), language: get(r, 'language'), note: get(r, 'note') }))
    .filter((r) => r.name || r.phone || r.email);
  return { rows, missing };
}
