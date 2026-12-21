/**
 * Offline marking of written answers by key words, for when no AI marks them.
 * Works for Greek as well as English: letters of any script count, and accents (τόνοι) and
 * case are ignored, so «Ταχύτητα» matches «ταχυτητα».
 */

/** Lower case, accents removed, anything that is not a letter or digit turned into a space. */
export function normalizeForMatch(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Short everyday words that say nothing about the subject. */
const STOP_WORDS = new Set([
  'that', 'this', 'with', 'from', 'have', 'they', 'their', 'there', 'which', 'when', 'what', 'will',
  'would', 'into', 'than', 'then', 'them', 'these', 'those', 'because', 'about', 'also', 'each',
  'only', 'same', 'some', 'such', 'very', 'more', 'most', 'other', 'were', 'been', 'being', 'does',
  'answer', 'student', 'students', 'should', 'using', 'used',
  'οποιο', 'οποια', 'οποιος', 'επειδη', 'οπως', 'αλλα', 'αυτο', 'αυτη', 'αυτος', 'αυτα', 'αυτες',
  'αυτους', 'ειναι', 'εχει', 'εχουν', 'οταν', 'οπου', 'μεσα', 'μετα', 'πριν', 'επισης', 'ομως',
  'δηλαδη', 'καθε', 'πολυ', 'λιγο', 'οπως', 'πρεπει', 'μπορει', 'γινεται', 'αρα', 'στην', 'στον',
  'στους', 'στις', 'στα', 'απο', 'προς', 'χωρις', 'μαθητης', 'μαθητες', 'απαντηση',
]);

/** The words of a reference answer worth looking for, at most `max`. */
export function answerKeywords(reference: string, max = 12): string[] {
  const out: string[] = [];
  for (const word of normalizeForMatch(reference).split(' ')) {
    if (word.length < 4 || STOP_WORDS.has(word) || /^\d+$/.test(word)) continue;
    if (!out.includes(word)) out.push(word);
    if (out.length >= max) break;
  }
  return out;
}

/** A key word counts as found when the answer holds it, or a word sharing its first 5 letters (Greek endings vary). */
function hasKeyword(answerWords: string[], answerText: string, kw: string): boolean {
  if (answerText.includes(kw)) return true;
  if (kw.length < 6) return false;
  const stem = kw.slice(0, 5);
  return answerWords.some((w) => w.length >= 5 && w.startsWith(stem));
}

export type ShortAnswerVerdict =
  /** Nothing (or almost nothing) written. */
  | 'blank'
  /** Enough of the key ideas. */
  | 'full'
  /** Some of the key ideas. */
  | 'partial'
  /** None of the key ideas. */
  | 'none'
  /** No reference words to check against: the teacher has to look at it. */
  | 'unchecked';

export interface ShortAnswerMark {
  verdict: ShortAnswerVerdict;
  /** Points earned, out of `max`; partial marks may be fractions of a point (one decimal). */
  points: number;
  hits: string[];
  keywords: string[];
}

/**
 * Marks a written answer against a reference. Full marks need at least two key words (or the
 * only one there is); some key words earn half; an answer with nothing to check it against
 * earns nothing until the teacher marks it, rather than full marks for writing anything.
 */
export function gradeShortAnswer(answer: unknown, reference: string, max = 1): ShortAnswerMark {
  const keywords = answerKeywords(reference);
  const text = normalizeForMatch(typeof answer === 'string' ? answer : '');
  if (text.replace(/\s/g, '').length < 4) return { verdict: 'blank', points: 0, hits: [], keywords };
  if (keywords.length === 0) return { verdict: 'unchecked', points: 0, hits: [], keywords };
  const words = text.split(' ');
  const hits = keywords.filter((kw) => hasKeyword(words, text, kw));
  const needed = Math.min(2, keywords.length);
  if (hits.length >= needed) return { verdict: 'full', points: max, hits, keywords };
  if (hits.length > 0) return { verdict: 'partial', points: Math.round((max / 2) * 10) / 10, hits, keywords };
  return { verdict: 'none', points: 0, hits, keywords };
}
