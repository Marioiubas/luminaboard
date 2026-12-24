/** A teacher's own files: what is kept, and how their words are compared. */

export interface LibraryFile {
  id: string;
  title: string;
  /** The file's name, to find the original again. */
  name: string;
  /** `image`: photographs or scans, a page each. */
  kind: 'pdf' | 'text' | 'image';
  pages: number;
  /** Pages with no text that can be searched (scans, broken fonts). */
  silent: number;
  /** Pages that are pictures and were read by the app: `read` waits for the teacher to compare it with the page. */
  scan?: Record<number, 'read' | 'checked'>;
  /** The students' tutor may quote it. */
  students: boolean;
  createdAt: number;
}
export interface LibraryHit { fileId: string; title: string; kind: LibraryFile['kind']; page: number; text: string; /** Read by the app from a scan, and nobody has compared it yet. */ unchecked?: true }
export interface LibraryView { files: LibraryFile[]; limits: typeof LIBRARY_LIMITS; used: number; account: boolean }
export interface LibraryRef { title: string; page: number | null }

export const LIBRARY_LIMITS = { files: 40, pages: 600, pageChars: 8000, chars: 3_000_000 } as const;

export const foldText = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').normalize('NFC');

/** Longest first. Enough to bring the forms of one word together; not a grammar. */
const ENDINGS = ['ουμενοσ', 'ουμενη', 'ουμενο', 'ομαστε', 'ουνται', 'ιουνται', 'εισαι', 'ονται', 'εται', 'ουμε', 'ουσα', 'εισ', 'εων', 'εωσ', 'ησ', 'ων', 'ουσ', 'ουν', 'οσ', 'οι', 'ου', 'ασ', 'εσ', 'ει', 'ισ', 'α', 'η', 'ο', 'ι', 'ω', 'ε', 'υ'].sort((a, b) => b.length - a.length);
export function stemWord(w: string): string {
  if (/^[a-z]/.test(w)) return w.length > 4 ? w.replace(/(?:ing|ed|es|s)$/, '') : w;
  if (/.μα(τοσ|των|τα)?$/.test(w)) return w.replace(/τ(οσ|ων|α)$/, '');
  if (w.length < 5) return w;
  const end = ENDINGS.find((e) => w.endsWith(e) && w.length - e.length >= 4);
  return end ? w.slice(0, -end.length) : w;
}
const STOP = new Set('ο η το οι τα του τησ των τον την τουσ τισ ενα ενασ ενοσ ενου μια μιασ και κι ή να θα δε δεν μη μην με σε στο στη στην στον στα στουσ στισ απο για προσ ωσ αν οτι που πωσ ποιο ποια ποιοσ ποιοι τι ειναι ηταν εχει εχουν εχουμε αυτο αυτη αυτοσ αυτα εκεινο οταν οπωσ επισησ γιατι λεει λενε βρεσ βρειτε δειξε δωσε πεσ μου μασ σασ σου κατα μετα πριν χωρισ παρα αλλα ομωσ ολα ολεσ ολοι καθε κατι κανει γινεται σελιδα αρχειο αρχεια σημειωσεισ σημειωσεων the a an of to in on for and or is are was what which how do does with from by at it this that my your file files page notes'.split(' '));
export const wordsOf = (text: string): string[] => foldText(text).match(/[\p{L}\p{N}]+/gu) ?? [];
/** The words that count, by stem. */
export const keysOf = (text: string): string[] => wordsOf(text).filter((w) => !STOP.has(w) && (w.length > 1 || /\p{N}/u.test(w))).map(stemWord);

/** Text that came out of a PDF as rubbish (old fonts with their own codes) is not worth keeping. */
export function readableText(text: string): boolean {
  const t = text.replace(/\s+/g, '');
  if (t.length < 12) return false;
  const letters = t.match(/[A-Za-zΑ-Ωα-ωΆ-ώἀ-ῼ]/g)?.length ?? 0;
  const odd = t.match(/[\u0080-\u00a0\u00a1-\u00b0\u00b4\u00b6\u00b8-\u00d6\u00d8-\u00f6\u00f8-\u024f\ue000-\uf8ff\ufffd]/g)?.length ?? 0;
  return odd < t.length * 0.12 && letters > t.length * 0.25;
}
/** Lines of a page as one text: words cut at the end of a line are joined again. */
export const tidyPage = (text: string): string =>
  text.normalize('NFC').replace(/\u00ad/g, '').replace(/(\p{Ll})[-‐]\s*\n\s*(\p{Ll})/gu, '$1$2').replace(/[ \t\f\r]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, LIBRARY_LIMITS.pageChars);

/** A text file has no pages of its own: parts of about a page, cut between paragraphs. */
export function partsOfText(text: string, size = 2500): string[] {
  const out: string[] = [];
  let now = '';
  for (const para of text.replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    for (let rest = para; rest;) {
      const bit = rest.slice(0, size);
      rest = rest.slice(size);
      if (now && now.length + bit.length > size) { out.push(now); now = ''; }
      now += (now ? '\n\n' : '') + bit;
    }
  }
  if (now.trim()) out.push(now);
  return out.slice(0, LIBRARY_LIMITS.pages);
}
