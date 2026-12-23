/** A typed answer in words: what can be counted in it, and remarks tied to the student's own words. */

/** The four criteria the examination decision names, in its order. */
export const CRITERIA = ['quality', 'quantity', 'relevance', 'clarity'] as const;
export type RemarkCriterion = (typeof CRITERIA)[number];
export const CRITERIA_EL: Record<RemarkCriterion, [name: string, means: string]> = {
  quality: ['Ποιότητα', 'αλήθεια και ακρίβεια των δεδομένων'],
  quantity: ['Ποσότητα', 'επάρκεια των στοιχείων'],
  relevance: ['Συνάφεια', 'το περιεχόμενο ταιριάζει με τον επικοινωνιακό στόχο'],
  clarity: ['Σαφήνεια', 'έκφραση και διατύπωση'],
};
/** `quote` is always in the text, word for word. */
export interface Remark { criterion: RemarkCriterion; kind: 'good' | 'fix'; quote: string; note: string }
export const MAX_REMARKS = 20;

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/ς/g, 'σ');
const WORD = /[\p{L}\p{M}\d]+(?:[’'΄᾽-][\p{L}\p{M}\d]+)*/gu;
export const wordsOf = (text: string): string[] => text.match(WORD) ?? [];

export type LinkKind = 'adds' | 'opposes' | 'explains' | 'concludes' | 'example' | 'order';
const LINKS: Record<LinkKind, string[]> = {
  adds: ['επίσης', 'επιπλέον', 'επιπρόσθετα', 'επιπροσθέτως', 'ακόμη', 'ακόμα', 'παράλληλα', 'εξίσου', 'μάλιστα', 'όχι μόνο', 'πέρα από'],
  opposes: ['όμως', 'ωστόσο', 'αλλά', 'αντίθετα', 'αντιθέτως', 'εντούτοις', 'παρ’ όλα αυτά', 'παρόλο που', 'αν και', 'ενώ', 'από την άλλη', 'μολονότι', 'ενάντια'],
  explains: ['επειδή', 'διότι', 'γιατί', 'καθώς', 'εφόσον', 'αφού', 'λόγω', 'εξαιτίας', 'χάρη σε', 'δηλαδή'],
  concludes: ['επομένως', 'συνεπώς', 'άρα', 'έτσι', 'λοιπόν', 'ώστε', 'γι’ αυτό', 'κατά συνέπεια', 'με αποτέλεσμα', 'συμπερασματικά', 'συνοψίζοντας'],
  example: ['για παράδειγμα', 'παραδείγματος χάρη', 'λόγου χάρη', 'π.χ.', 'όπως', 'συγκεκριμένα', 'ειδικότερα'],
  order: ['αρχικά', 'καταρχάς', 'πρώτα', 'πρώτον', 'δεύτερον', 'έπειτα', 'στη συνέχεια', 'τέλος', 'τελικά', 'από τη μία', 'αφενός', 'αφετέρου'],
};
/** Words too common to count as repeated. */
const COMMON = new Set(['είναι', 'ήταν', 'έχουν', 'έχει', 'έχουμε', 'μπορεί', 'μπορούν', 'μπορούμε', 'πρέπει', 'αυτό', 'αυτά', 'αυτή', 'αυτός', 'αυτοί', 'αυτές', 'αυτού', 'αυτών', 'αυτόν', 'αυτήν', 'όλοι', 'όλες', 'όλα', 'κάθε', 'πολύ', 'πολλά', 'πολλές', 'πολλοί', 'μέσα', 'όταν', 'ακόμη', 'ακόμα', 'κάποιος', 'κάποιοι', 'κάποια', 'κάποιες', 'άλλοι', 'άλλες', 'άλλα', 'άλλο', 'στους', 'στον', 'στην', 'στις', 'όπως', 'επίσης', 'όμως', 'αλλά', 'γιατί', 'επειδή', 'ώστε', 'χωρίς', 'οποία', 'οποίο', 'οποίος', 'οποίοι', 'οποίες', 'ένας', 'έναν', 'μιας', 'ενός', 'τους', 'πάντα', 'τόσο', 'όσο', 'πριν', 'μετά', 'κατά', 'προς', 'μόνο', 'εμείς', 'εσείς', 'δικά', 'έτσι', 'όσοι', 'όσα'].map(plain));

export interface TextFacts {
  words: number;
  paragraphs: number;
  sentences: number;
  /** Words in the longest sentence. */
  longest: number;
  links: Array<{ kind: LinkKind; found: string[] }>;
  /** Content words used many times, the commonest first. */
  repeated: Array<[word: string, times: number]>;
}

/** Forms of one word are close enough when they differ only in the ending. */
const stem = (w: string) => (w.length >= 8 ? w.slice(0, -3) : w.length >= 6 ? w.slice(0, -2) : w.slice(0, -1));

/** Counted by rule; it says nothing about how good the text is. */
export function factsOf(text: string): TextFacts {
  const words = wordsOf(text);
  const paragraphs = text.split(/\n\s*\n|\n/).filter((p) => wordsOf(p).length).length;
  // «π.χ.» and «κ.λπ.» do not end a sentence.
  const sentences = text.replace(/\b(?:π\.χ|κ\.λπ|κ\.ά|κ\.α|δηλ)\./gu, 'χ').replace(/(?:π\.χ|κ\.λπ|κ\.ά|δηλ)\./gu, 'χ').split(/[.!;…]+(?=\s|$|[»”"])|\n+/).map((s) => wordsOf(s).length).filter(Boolean);
  const flat = ` ${plain(text).replace(/['΄᾽]/g, '’').replace(/π\.χ\./g, '§').replace(/[^\p{L}\d’§]+/gu, ' ').trim()} `;
  const has = (l: string) => flat.includes(` ${l === 'π.χ.' ? '§' : plain(l)} `);
  const count = new Map<string, { n: number; forms: Map<string, number> }>();
  for (const w of words) {
    const p = plain(w);
    if (p.length < 5 || COMMON.has(p) || /\d/.test(p)) continue;
    const c = count.get(stem(p)) ?? { n: 0, forms: new Map() };
    c.n += 1;
    c.forms.set(w.toLowerCase(), (c.forms.get(w.toLowerCase()) ?? 0) + 1);
    count.set(stem(p), c);
  }
  // In a longer text a word may come back more often.
  const often = Math.max(4, Math.ceil(words.length / 80));
  return {
    words: words.length, paragraphs, sentences: sentences.length, longest: Math.max(0, ...sentences),
    links: (Object.keys(LINKS) as LinkKind[]).map((kind) => ({ kind, found: LINKS[kind].filter(has) })),
    repeated: [...count.values()].filter((c) => c.n >= often).sort((a, b) => b.n - a.n).slice(0, 5).map((c) => [[...c.forms].sort((a, b) => b[1] - a[1])[0][0], c.n]),
  };
}

const same = (c: string) => (/[«»“”„"]/.test(c) ? '"' : /[’‘'΄᾽`]/.test(c) ? "'" : /[–—−]/.test(c) ? '-' : c);
/** Where the quote is, or null. Spaces and the shape of quotation marks may differ; letters and accents may not. */
export function quoteAt(text: string, quote: string): [from: number, to: number] | null {
  const squeeze = (s: string) => {
    let out = '';
    const at: number[] = [];
    for (let i = 0; i < s.length; i++) {
      const c = /\s/.test(s[i]) ? ' ' : same(s[i]);
      if (c === ' ' && (!out || out.endsWith(' '))) continue;
      out += c;
      at.push(i);
    }
    return { out, at };
  };
  const t = squeeze(text), q = squeeze(quote.trim()).out.trim();
  if (!/\p{L}/u.test(q)) return null;
  const i = t.out.indexOf(q);
  return i < 0 ? null : [t.at[i], t.at[i + q.length - 1] + 1];
}

/** Only remarks that hold: a known criterion, a quote that is in the text, and a note. */
export function cleanRemarks(raw: unknown, text: string): Remark[] {
  if (!Array.isArray(raw)) return [];
  const out: Remark[] = [];
  for (const x of raw.slice(0, 60) as Array<Record<string, unknown> | null>) {
    if (!x || typeof x !== 'object' || out.length >= MAX_REMARKS) continue;
    const note = typeof x.note === 'string' ? x.note.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
    const at = typeof x.quote === 'string' && x.quote.length <= 600 ? quoteAt(text, x.quote) : null;
    if (!at || !note || !CRITERIA.includes(x.criterion as RemarkCriterion)) continue;
    const quote = text.slice(at[0], at[1]);
    if (out.some((r) => r.quote === quote && r.note === note)) continue;
    out.push({ criterion: x.criterion as RemarkCriterion, kind: x.kind === 'good' ? 'good' : 'fix', quote, note });
  }
  return out;
}

/** The text in pieces. A piece carries the numbers of the remarks on it (they may overlap) and of those that end with it. */
export function pieces(text: string, remarks: Remark[]): Array<{ text: string; on: number[]; ends: number[] }> {
  const spans = remarks.map((r) => quoteAt(text, r.quote));
  const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => s ?? [])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => ({ text: text.slice(from, cuts[i + 1]), on: spans.flatMap((s, k) => (s && s[0] <= from && s[1] >= cuts[i + 1] ? [k] : [])), ends: spans.flatMap((s, k) => (s?.[1] === cuts[i + 1] ? [k] : [])) }));
}
