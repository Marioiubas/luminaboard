import type { BoardElement, TextElement } from './types';

/** Finding one word of a text on the board, as it is said: other endings, accents and capitals count as the same word. */
const fold = (s: string) => [...s].map((c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace('ς', 'σ').slice(0, 1) || ' ').join('');
export interface WordPlace { line: number; start: number; end: number }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Every place of the word: as it was said when it is there so, else with another ending («όριο» in «ορίου»). */
export function wordPlaces(text: string, said: string): WordPlace[] {
  const word = fold([...said].join('')).replace(/[«»"“”.,;:!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!word) return [];
  const words = word.split(' '), exact = words.map(esc).join('\\s+');
  const loose = words.map((w) => (w.length >= 5 ? `${esc(w.slice(0, Math.max(4, w.length - 2)))}\\p{L}{0,4}` : esc(w))).join('\\s+');
  for (const p of exact === loose ? [exact] : [exact, loose]) {
    const re = new RegExp(`(?<![\\p{L}\\d])${p}(?![\\p{L}\\d])`, 'gu');
    // Indexed by letter as the text is: folding keeps one letter for one.
    const found = text.split('\n').flatMap((l, line) => [...fold(l).matchAll(re)].filter((m) => !insideMaths(l, m.index)).map((m) => ({ line, start: m.index, end: m.index + m[0].length })));
    if (found.length) return found;
  }
  return [];
}
/** Between two $ signs a word is part of a formula, and its place cannot be measured. */
const insideMaths = (line: string, at: number) => (line.slice(0, at).match(/(?<!\\)\$/g)?.length ?? 0) % 2 === 1;

/** The text of the slide that has the word: the one pointed at, else the first from the top. */
export function textWithWord(elements: BoardElement[], said: string, pointed: string[] = []): TextElement | null {
  const has = elements.filter((el): el is TextElement => el.kind === 'text' && wordPlaces(el.text, said).length > 0);
  return has.find((el) => pointed.includes(el.id)) ?? has.sort((a, b) => a.y - b.y || a.x - b.x)[0] ?? null;
}

/** «… και βάλε δίπλα το πείραμα», "notes next to it": both are wanted on the same slide. */
export const saysBeside = (said: string): boolean => /(?<!\p{L})(?:δίπλα|διπλα|πλάι|πλαι)(?!\p{L})|\b(?:beside|next to|alongside|side by side)\b/iu.test(said);
/** «Γράψε δίπλα …»: beside what is there, without saying what. */
export const justBeside = (said: string): boolean => /^\P{L}*(?:(?:λο[υύ]μινα|lumina)\P{L}+)?\p{L}+ (?:(?:μου|μας|τους|me|us|down) )?(?:(?:ακριβώς|από|right|just) )?(?:(?:στο )?(?:δίπλα|διπλα|πλάι|πλαι)(?!\p{L})(?! (?:στ|σε |από |απο |με ))|(?:next to|beside|alongside) (?:it|this|that)\b)|(?<!\p{L})(?:δίπλα|διπλα|στο πλάι|στο πλαι)\P{L}*$|\b(?:next to|beside|alongside) (?:it|this|that)\W*$/iu.test(said);
/** Notes that belong beside the open experiment: «… δίπλα …», or about that experiment. */
export const besideOrAboutIt = (said: string): boolean => saysBeside(said) || /πε[ιί]ρ[αά]μα|προσομο[ιί]ωσ|\b(?:experiment|simulation)\b/iu.test(said);
/** What the notes are about, without where they go: «το εκκρεμές δίπλα στο πείραμα» → «το εκκρεμές». */
export const withoutBeside = (topic: string): string =>
  topic.replace(/[\s,]*(?:(?<!\p{L})(?:ακριβώς )?(?:δίπλα|διπλα|στο πλάι|στο πλαι|πλάι|πλαι)(?!\p{L})(?:\s+(?:στο|στη|στην|στον|από|με)\s+\p{L}+(?:\s+του βιβλίου)?)?|\b(?:right )?(?:beside|next to|alongside)(?:\s+(?:the|it)\b)?(?:\s+(?:experiment|page|book|card|simulation|calculator)\b)*)\s*$/iu, '').trim() || topic;
