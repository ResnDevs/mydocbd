/**
 * A phonetic key for a person's name, so the registry can propose that two
 * records are one patient when the name was typed two ways: Md / Mohammad /
 * মোঃ, Rahman / Rahaman / Rohman, Akter / Akhter, Salahuddin / Salah Uddin,
 * and the same name in Bangla and in English.
 *
 * It is blunt on purpose. Vowels are thrown away, so Hasan and Hossain share
 * a key, and so do Rahim and Rahima: the key only ever proposes a pair to a
 * person, with a second fact beside it (the phone, or sex and age). It never
 * merges anything.
 *
 * Steps: Bangla letters to Latin; titles dropped; the Mohammad and Mosammat
 * prefixes each folded to one token; then per token a consonant skeleton
 * (ch kept apart from k, ph as f, z as j, v as b, q as k, doubled letters once,
 * vowels and h, w, y dropped -- which also folds kh, gh, th, dh, bh and sh), joined without spaces. A name that begins with a vowel
 * keeps a mark for it, so Ali is not Li.
 */

const BANGLA: Record<string, string> = {
  ক: 'k', খ: 'kh', গ: 'g', ঘ: 'gh', ঙ: 'ng', চ: 'ch', ছ: 'ch', জ: 'j', ঝ: 'jh', ঞ: 'n',
  ট: 't', ঠ: 'th', ড: 'd', ঢ: 'dh', ণ: 'n', ত: 't', থ: 'th', দ: 'd', ধ: 'dh', ন: 'n',
  প: 'p', ফ: 'f', ব: 'b', ভ: 'bh', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 'sh', ষ: 'sh', স: 's', হ: 'h',
  ৎ: 't', 'ং': 'ng', 'ঃ': '', 'ঁ': '', '্': '',
  অ: 'o', আ: 'a', ই: 'i', ঈ: 'i', উ: 'u', ঊ: 'u', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou',
  'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou',
};

function toLatin(name: string): string {
  // য়, ড় and ঢ় are usually a letter and a nukta (two code points), whichever
  // way they were typed; read them as one letter before going letter by letter.
  const text = name.normalize('NFD').replace(/\u09AF\u09BC/g, 'y').replace(/[\u09A1\u09A2]\u09BC/g, 'r').replace(/\u09BC/g, '').normalize('NFC');
  let out = '';
  for (const ch of text) out += BANGLA[ch] ?? ch;
  return out;
}

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'eng', 'engr', 'adv', 'late', 'alhaj', 'haji', 'hazi']);
/** Mohammad written out: a vowel after the h, which Mahmud does not have. */
const MOHAMMAD = /^m[aou]?h[aeou]m+[aeou]?[dt]$/;
const MOHAMMAD_SHORT = new Set(['md', 'mohd', 'mhd', 'mo', 'mohammd', 'muhammd']);
const MOSAMMAT = new Set(['mst', 'most', 'mosa', 'mocha', 'mosammat', 'mosammad', 'mosammot', 'mossammat', 'musammat', 'mosamat', 'mosammt', 'mochammt', 'mosat']);

const VOWEL = /[aeiou]/;

/** One token's consonant skeleton. */
function skeleton(token: string): string {
  let t = token
    .replace(/chh|ch/g, 'C')
    .replace(/ck/g, 'k')
    .replace(/c/g, 'k')
    .replace(/C/g, 'c')
    // kh, gh, th, dh, bh, jh and sh need no rule of their own: the h is dropped below.
    .replace(/ph/g, 'f')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 'j')
    .replace(/v/g, 'b');
  // Doubled letters once, as written: Hossain, Mohammad, Uddin.
  t = t.replace(/(.)\1+/g, '$1');
  const first = t[0] === 'h' ? 'h' : '';
  return first + t.slice(first.length).replace(/[aeiouhwy]/g, '');
}

/** Case and spacing only: what "the same name" meant before the key. */
export function normalName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function nameKey(name: string): string {
  const tokens = toLatin(name)
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .filter((t) => !TITLES.has(t));
  if (tokens.length === 0) return '';
  const parts: string[] = [];
  let lead = '';
  tokens.forEach((t, i) => {
    if (MOHAMMAD.test(t) || MOHAMMAD_SHORT.has(t)) return void parts.push('MD');
    if (MOSAMMAT.has(t)) return void parts.push('MST');
    // The first real token's opening vowel is kept as a mark.
    if (parts.every((p) => p === 'MD' || p === 'MST') && lead === '' && VOWEL.test(t[0]!)) lead = 'A';
    void i;
    parts.push(skeleton(t));
  });
  const prefix = parts.filter((p) => p === 'MD' || p === 'MST').join('');
  const body = parts.filter((p) => p !== 'MD' && p !== 'MST').join('');
  return `${prefix}${prefix ? '.' : ''}${lead}${body}`;
}

/** The two columns every writer of a patient's name sets together. */
export function nameKeyFields(name: string): { nameKey: string; nameKeyFor: string } {
  return { nameKey: nameKey(name), nameKeyFor: name };
}
