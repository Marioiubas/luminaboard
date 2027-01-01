import { foldWord, parseGlossa, runGlossa, type GlossaResult } from './glossa';

/**
 * A program written on the board: its lines set in with their structure, its words coloured, and,
 * for ΓΛΩΣΣΑ and the free «Αλγόριθμος … Τέλος», what it writes and its «πίνακας τιμών», worked
 * out by running it.
 */
export type ProgramLang = 'glossa' | 'python';

const STEP = '   ';

/** Words people say with a space and the language writes with a line under. */
const JOINED: Array<[RegExp, string]> = [
  [/(τέλος|τελος)[ _](αν|επανάληψης|επαναληψης|επιλογών|επιλογων|προγράμματος|προγραμματος|συνάρτησης|συναρτησης|διαδικασίας|διαδικασιας)(?![\p{L}\p{N}_])/giu, '$1_$2'],
  [/(μέχρις|μεχρις)[ _](ότου|οτου)(?![\p{L}\p{N}_])/giu, '$1_$2'],
  [/(αρχή|αρχη)[ _](επανάληψης|επαναληψης)(?![\p{L}\p{N}_])/giu, '$1_$2'],
  [/(αλλιώς|αλλιως)[ _](αν)(?![\p{L}\p{N}_])/giu, '$1_$2'],
  [/(με)[ _](βήμα|βημα)(?![\p{L}\p{N}_])/giu, '$1_$2'],
];

const wordsOf = (line: string): string[] => (line.replace(/'[^']*'|"[^"]*"|«[^»]*»|!.*$|\/\/.*$/gu, ' ').match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? []).map(foldWord);

type Opens = 'unit' | 'part' | 'block' | 'select' | 'case';

/** ΓΛΩΣΣΑ set in as in the book, whatever the spaces it came with. A piece of a program is fine too. */
export function tidyGlossa(source: string): string {
  const open: Opens[] = [];
  const shut = (...kinds: Opens[]) => { while (open.length && kinds.includes(open[open.length - 1])) open.pop(); };
  return source.replace(/\r/g, '').replace(/\t/g, ' ').split('\n').map((raw) => {
    let line = raw.trim().replace(/<\s?[-–—](?=\s|[^\s>=-])/g, '←').replace(/\s*←\s*/g, ' ← ');
    // Not inside what is written between quotes.
    line = line.split(/('[^']*'|"[^"]*"|«[^»]*»)/).map((p, i) => (i % 2 ? p : JOINED.reduce((s, [was, is]) => s.replace(was, is), p))).join('');
    if (!line) return '';
    const words = wordsOf(line), first = words[0] ?? '', last = words[words.length - 1] ?? '';
    let at: number | null = null;
    if (/^(?:ΑΛΓΟΡΙΘΜΟΣ|ΠΡΟΓΡΑΜΜΑ|ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(first)) { open.length = 0; at = 0; open.push('unit'); }
    else if (/^(?:ΣΤΑΘΕΡΕΣ|ΜΕΤΑΒΛΗΤΕΣ|ΑΡΧΗ)$/.test(first)) { shut('part', 'unit'); at = open.length; open.push('part'); }
    else if (/^ΤΕΛΟΣ(?:_ΠΡΟΓΡΑΜΜΑΤΟΣ|_ΣΥΝΑΡΤΗΣΗΣ|_ΔΙΑΔΙΚΑΣΙΑΣ)?$/.test(first) && !line.includes('←')) { open.length = 0; at = 0; }
    else if (/^(?:ΤΕΛΟΣ_ΑΝ|ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ|ΜΕΧΡΙΣ_ΟΤΟΥ)$/.test(first)) { if (open[open.length - 1] === 'block') open.pop(); }
    else if (first === 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ') { shut('case'); shut('select'); }
    else if (/^ΑΛΛΙΩΣ(?:_ΑΝ)?$/.test(first)) { if (open[open.length - 1] === 'block') open.pop(); at = open.length; open.push('block'); }
    else if (first === 'ΠΕΡΙΠΤΩΣΗ') { shut('case'); at = open.length; open.push('case'); }
    const deep = at ?? open.length;
    if ((first === 'ΑΝ' && last === 'ΤΟΤΕ') || first === 'ΟΣΟ' || first === 'ΓΙΑ' || first === 'ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ') open.push('block');
    else if (first === 'ΕΠΙΛΕΞΕ') open.push('select');
    return STEP.repeat(deep) + line;
  }).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const KIND = '(?:ΑΚΕΡΑΙΕΣ|ΠΡΑΓΜΑΤΙΚΕΣ|ΧΑΡΑΚΤΗΡΕΣ|ΛΟΓΙΚΕΣ|Ακέραιες|Πραγματικές|Χαρακτήρες|Λογικές)';
/** Small slips of a program written by the AI, put right before it is run: a title over it, a name in two words, declarations on one line. */
const NAME = '[\\p{L}_][\\p{L}\\p{N}_]*';
/** What is written in another language's way inside one line. Text in quotes is left alone. */
function mendLine(line: string, first: string): string {
  // «Δεδομένα // Α[1..10], Ν //»: the array by its name.
  if (/^(?:ΔΕΔΟΜΕΝΑ|ΑΠΟΤΕΛΕΣΜΑΤΑ)$/.test(first)) return line.replace(/\s*\[[^\]]*\.\.[^\]]*\]/g, '');
  if (/^\/(?!\/)[^*]/.test(line)) return `! ${line.replace(/^\/\s*|\s*\/$/g, '')}`;
  return line.split(/('[^']*')/).map((p, i) => (i % 2 ? p : p
    .replace(/\/\*\s*(.*?)\s*\*\/|\/\/\s*(.*?)\s*(?:\/\/)?$/g, (_, a?: string, b?: string) => `! ${a ?? b}`)
    .replace(new RegExp(`^(Για\\s+${NAME})\\s*(?:←|<-|=)\\s*`, 'iu'), (_, a: string) => `${a} ${/^ΓΙΑ/u.test(a) ? 'ΑΠΟ' : 'από'} `)
    // A function is used by its name alone, inside an expression.
    .replace(new RegExp(`((?:←|<-|,|\\(|[-+*/^=<>]|(?:ΓΡΑΨΕ|Γράψε|Εμφάνισε|ΕΜΦΑΝΙΣΕ)\\s)\\s*)(?:κάλεσε|συνάρτηση|ΚΑΛΕΣΕ|ΣΥΝΑΡΤΗΣΗ|Κάλεσε|Συνάρτηση)\\s+(?=${NAME}\\s*\\()`, 'gu'), '$1'))).join('')
    .replace(new RegExp(`^(ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ|Συνάρτηση|Διαδικασία)(\\s+${NAME}\\s*)\\(([^()]*)\\)`, 'u'), (_, w: string, n: string, p: string) => `${w}${n}(${p.replace(/\s*:\s*[\p{L}]+(?:\s*\[[^\]]*\])?/gu, '').replace(/;/g, ',')})`)
    // «ΓΡΑΨΕ 'Εμβαδόν: ' Ε»: the comma between what is written.
    .replace(/^((?:ΓΡΑΨΕ|Γράψε|Εμφάνισε|ΕΜΦΑΝΙΣΕ)\s.*)$/u, (w) => w.replace(/('[^']*')(\s*(?=[\p{L}_\d(]))?/gu, (_, q: string, gap?: string) => (gap === undefined ? q : `${q}, `)));
}

export function mendGlossa(source: string): string {
  const given = source.replace(/\r/g, '').split('\n').map((l) => l.trim()), isStart = (l: string) => /^(?:ΑΛΓΟΡΙΘΜΟΣ|ΠΡΟΓΡΑΜΜΑ)$/.test(wordsOf(l)[0] ?? '');
  const begin = given.findIndex(isStart), part = given.findIndex((l) => /^(?:ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(wordsOf(l)[0] ?? ''));
  if (begin < 0) return source;
  // Functions written over the program go under it, where they belong.
  const lines = part >= 0 && part < begin ? [...given.slice(begin), ...given.slice(part, begin)] : given, start = part >= 0 && part < begin ? 0 : begin;
  const joined = (l: string) => l.replace(/^(\S+)\s+([\p{L}_][\p{L}\p{N}_]*(?:[ -]+[\p{L}\p{N}_]+)+)\s*$/u, (_, word: string, name: string) => `${word} ${name.trim().replace(/[ -]+/g, '_')}`);
  return lines.slice(start).flatMap((line, i) => {
    if (i === 0) return [joined(line)];
    const first = wordsOf(line)[0] ?? '', l = mendLine(line, first);
    if (/^(?:ΤΕΛΟΣ|ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(first) && !/[(←]/.test(l)) return [joined(l)];
    if (first === 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ') return [l.split(/\s/)[0]];
    if (first === 'ΓΙΑ') return [l.replace(/\s+(?:επανάλαβε|επαναλαβε|ΕΠΑΝΑΛΑΒΕ|ΕΠΑΝΆΛΑΒΕ)\s*$/u, '')];
    if (first !== 'ΜΕΤΑΒΛΗΤΕΣ' && !new RegExp(`^${KIND}(?![\\p{L}_])`, 'u').test(l)) return [l];
    return l.replace(/^(ΜΕΤΑΒΛΗΤΕΣ|Μεταβλητές)\s*:?\s*(?=\S)/u, '$1\n').replace(new RegExp(`[;,]?\\s+(?=${KIND}\\s*:)`, 'gu'), '\n')
      .replace(new RegExp(`^(${KIND})\\s*:?\\s*(?=[\\p{L}_])`, 'gmu'), '$1: ').replace(/\[\s*1\s*\.\.\.?\s*(\d+)\s*\]/g, '[$1]').split('\n');
  }).join('\n');
}

/** «μέγιστος ← 0» and then «Αν χ > μέγιστος»: wrong the day every value is negative. The name, or null. */
export function startsFromZero(source: string): string | null {
  const lines = source.split('\n').map((l) => l.replace(/!.*$/, '').trim());
  for (const [i, line] of lines.entries()) {
    const zero = /^([\p{L}_][\p{L}\p{N}_]*)\s*←\s*0(?:\.0)?$/u.exec(line)?.[1];
    if (!zero) continue;
    for (let j = i + 1; j < lines.length - 1; j++) {
      const m = /^(?:αν|ΑΝ|Αν)\s+(.+?)\s*([<>])=?\s*(.+?)\s+(?:τότε|ΤΟΤΕ|τοτε)$/u.exec(lines[j]), value = m && (m[3] === zero ? m[1] : m[1] === zero ? m[3] : null);
      if (value && lines[j + 1].replace(/\s/g, '') === `${zero}←${value.replace(/\s/g, '')}`) return zero;
    }
  }
  return null;
}

/** Python keeps its own spaces: they are its structure. */
export function tidyPython(source: string): string {
  const lines = source.replace(/\r/g, '').replace(/\t/g, '    ').split('\n').map((l) => l.trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const out = Math.min(...lines.filter((l) => l.trim()).map((l) => /^ */.exec(l)![0].length));
  return lines.map((l) => l.slice(Number.isFinite(out) ? out : 0)).join('\n').replace(/\n{3,}/g, '\n\n');
}

export const tidyProgram = (source: string, lang: ProgramLang): string => (lang === 'python' ? tidyPython(source) : tidyGlossa(source));

/* ---------- Colours ---------- */

const GLOSSA_WORDS = new Set([
  'ΑΛΓΟΡΙΘΜΟΣ', 'ΠΡΟΓΡΑΜΜΑ', 'ΣΥΝΑΡΤΗΣΗ', 'ΔΙΑΔΙΚΑΣΙΑ', 'ΣΤΑΘΕΡΕΣ', 'ΜΕΤΑΒΛΗΤΕΣ', 'ΑΡΧΗ', 'ΤΕΛΟΣ', 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ', 'ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ', 'ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ',
  'ΑΚΕΡΑΙΕΣ', 'ΑΚΕΡΑΙΑ', 'ΠΡΑΓΜΑΤΙΚΕΣ', 'ΠΡΑΓΜΑΤΙΚΗ', 'ΧΑΡΑΚΤΗΡΕΣ', 'ΧΑΡΑΚΤΗΡΑΣ', 'ΛΟΓΙΚΕΣ', 'ΛΟΓΙΚΗ', 'ΔΕΔΟΜΕΝΑ', 'ΑΠΟΤΕΛΕΣΜΑΤΑ', 'ΑΝΤΙΜΕΤΑΘΕΣΕ',
  'ΔΙΑΒΑΣΕ', 'ΓΡΑΨΕ', 'ΕΜΦΑΝΙΣΕ', 'ΕΚΤΥΠΩΣΕ', 'ΑΝ', 'ΤΟΤΕ', 'ΑΛΛΙΩΣ', 'ΑΛΛΙΩΣ_ΑΝ', 'ΤΕΛΟΣ_ΑΝ', 'ΕΠΙΛΕΞΕ', 'ΠΕΡΙΠΤΩΣΗ', 'ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ',
  'ΟΣΟ', 'ΕΠΑΝΑΛΑΒΕ', 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ', 'ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ', 'ΜΕΧΡΙΣ_ΟΤΟΥ', 'ΓΙΑ', 'ΑΠΟ', 'ΜΕΧΡΙ', 'ΜΕ_ΒΗΜΑ', 'ΚΑΛΕΣΕ', 'ΚΑΙ', 'Η', 'ΟΧΙ', 'DIV', 'MOD', 'ΑΛΗΘΗΣ', 'ΨΕΥΔΗΣ',
]);
const PYTHON_WORDS = new Set('and as assert break class continue def del elif else except False finally for from global if import in is lambda None not or pass raise return True try while with yield print input range len int float str list'.split(' '));

export interface Piece { s: string; as?: 'key' | 'text' | 'note' }

/** One line cut into its words of the language, its texts and its remarks. */
export function piecesOf(line: string, lang: ProgramLang): Piece[] {
  const cut = lang === 'python' ? /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(#.*$)|([\p{L}_][\p{L}\p{N}_]*)/gu : /('[^']*'|"[^"]*"|«[^»]*»)|(!.*$)|([\p{L}_][\p{L}\p{N}_]*)/gu;
  const out: Piece[] = [];
  const add = (s: string, as?: Piece['as']) => {
    const last = out[out.length - 1];
    if (last && last.as === as) last.s += s;
    else if (s) out.push(as ? { s, as } : { s });
  };
  let at = 0;
  for (const m of line.matchAll(cut)) {
    add(line.slice(at, m.index));
    const word = m[3];
    // A lone «η» is the word OR only when it is written with its accent or as a capital: a variable η stays one.
    const key = word && (lang === 'python' ? PYTHON_WORDS.has(word) : GLOSSA_WORDS.has(foldWord(word)) && !/^[ηhH]$/.test(word));
    add(m[0], m[1] ? 'text' : m[2] ? 'note' : key ? 'key' : undefined);
    at = m.index! + m[0].length;
  }
  add(line.slice(at));
  return out;
}

/** A word of the language, which no variable can have as its name. */
export const isKeyword = (word: string): boolean => GLOSSA_WORDS.has(foldWord(word)) && foldWord(word) !== 'Η';

/** The words of the language in capitals, as ΓΛΩΣΣΑ is written, everything else as it is. */
export const loud = (line: string): string =>
  piecesOf(line, 'glossa').map((p) => (p.as === 'key' ? p.s.replace(/[\p{L}_]+/gu, (w) => { const f = foldWord(w); return f === 'Η' ? 'Ή' : f; }) : p.s)).join('');

/* ---------- Running ---------- */

/** Text on the board that is a whole program, also when it was typed by hand. */
export function isProgram(text: string): boolean {
  // A remark may stand over its first line.
  const lines = text.trim().split('\n').filter((l, i, all) => l.trim() && !(/^\s*(?:!|\/\/)/.test(l) && all.slice(0, i).every((b) => !b.trim() || /^\s*(?:!|\/\/)/.test(b))));
  if (lines.length < 3 || !/^(?:ΑΛΓΟΡΙΘΜΟΣ|ΠΡΟΓΡΑΜΜΑ)$/.test(wordsOf(lines[0])[0] ?? '')) return false;
  try { parseGlossa(plainForm(text, {}).source); return true; } catch { return false; }
}

const SHUTS: Record<string, RegExp> = {
  ΣΥΝΑΡΤΗΣΗ: /^ΤΕΛΟΣ_ΣΥΝΑΡΤΗΣΗΣ$/, ΔΙΑΔΙΚΑΣΙΑ: /^ΤΕΛΟΣ_ΔΙΑΔΙΚΑΣΙΑΣ$/, ΠΡΟΓΡΑΜΜΑ: /^ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ$/, ΑΛΓΟΡΙΘΜΟΣ: /^ΤΕΛΟΣ$/,
  ΓΙΑ: /^ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ$/, ΟΣΟ: /^ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ$/, ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ: /^ΜΕΧΡΙΣ_ΟΤΟΥ$/, ΑΝ: /^ΤΕΛΟΣ_ΑΝ$/, ΕΠΙΛΕΞΕ: /^ΤΕΛΟΣ_ΕΠΙΛΟΓΩΝ$/,
};

/** «Πρόγραμμα Χ», «ΑΚΕΡΑΙΕΣ: i, j», «ΑΡΧΗ», «ΤΕΛΟΣ»: what stands around the commands of a program. */
const CELLS = `${NAME}(?:\\s*\\[[^\\]]*\\])?`;
const DECLARES = new RegExp(`^${KIND}\\s*:?\\s*${CELLS}(?:\\s*,\\s*${CELLS})*$`, 'u');
const FRAME = new RegExp(`^(?:(?:ΠΡΟΓΡΑΜΜΑ|Πρόγραμμα|ΑΛΓΟΡΙΘΜΟΣ|Αλγόριθμος)\\s+${NAME}|(?:ΤΕΛΟΣ|Τέλος)(?:_ΠΡΟΓΡΑΜΜΑΤΟΣ|_προγράμματος)?(?:\\s+${NAME})?|ΓΛΩΣΣΑ|(?:ΜΕΤΑΒΛΗΤΕΣ|Μεταβλητές)\\s*:?|ΑΡΧΗ|Αρχή)$`, 'u');
/** A command that stands on a line of its own; a sentence that begins with «Γράψε» is none. */
const ITEM = `(?:'[^']*'|"[^"]*"|«[^»]*»|${CELLS}(?:\\s*\\([^()]*\\))?|\\d+(?:[.,]\\d+)?)`;
const COMMAND = new RegExp(`^(?:${CELLS}\\s*(?:←|<-)\\s*(?:[^.;:«»]|\\.(?=\\d)|«[^»]*»)+|(?:διάβασε|διαβασε|γράψε|γραψε|εμφάνισε|εμφανισε|εκτύπωσε|εκτυπωσε)\\s+${ITEM}(?:\\s*(?:[-+*/^,·]|(?:div|mod)(?![\\p{L}]))\\s*${ITEM})*|κάλεσε\\s+${NAME}\\s*\\(.*\\))$`, 'iu');

/** A text with lines of a program in it, in its parts: the words as they are, the program with its indentation. */
export function programsIn(text: string): { code: boolean; s: string }[] {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => !/^\s*```/.test(l)).map((l) => JOINED.reduce((was, [from, to]) => was.replace(new RegExp(`^(\\s*)${from.source}`, 'iu'), (all) => all.replace(from, to)), l)), out: { code: boolean; s: string }[] = [];
  let words: string[] = [], run: string[] = [], blocks = 0;
  const flush = () => { const s = words.join('\n').trim(); if (s) out.push({ code: false, s }); words = []; };
  const close = () => {
    if (!run.length) return;
    const s = run.join('\n'), frame = run.some((l) => FRAME.test(l.trim())), commands = run.some((l) => COMMAND.test(l.trim()));
    // A few commands without a frame are shown as a program when they are one; else they stay words.
    if (blocks || (run.length > 1 && commands && (frame || inGlossa(s)))) { flush(); out.push({ code: true, s: tidyGlossa(s) }); } else words.push(...run);
    run = []; blocks = 0;
  };
  /** Whether what was opened with «Πρόγραμμα» or «ΑΡΧΗ» is not closed yet: an empty line in it does not end it. */
  const within = () => run.some((l) => FRAME.test(l.trim())) && !/^ΤΕΛΟΣ(?:_ΠΡΟΓΡΑΜΜΑΤΟΣ)?$/.test(wordsOf(run[run.length - 1])[0] ?? '');
  for (let i = 0; i < lines.length; i++) {
    const first = wordsOf(lines[i])[0] ?? '', shut = SHUTS[first];
    let end = -1;
    if (shut) for (let j = i + 1, deep = 1; j < lines.length && end < 0; j++) {
      const w = wordsOf(lines[j])[0] ?? '';
      if (w !== 'ΣΥΝΑΡΤΗΣΗ' && SHUTS[w] && String(SHUTS[w]) === String(shut)) deep++;
      else if (shut.test(w) && --deep === 0) end = j;
    }
    if (end >= i + 2) {
      run.push(...lines.slice(i, end + 1).filter((l) => l.trim())); blocks++;
      i = end;
    } else if (FRAME.test(lines[i].trim()) || DECLARES.test(lines[i].trim()) || COMMAND.test(lines[i].trim())) run.push(lines[i]);
    else if (lines[i].trim() || !within()) { close(); words.push(lines[i]); }
  }
  close();
  flush();
  return out;
}

/** Lines that only show the form of a command: «εντολές», «<συνθήκη>», «…». */
const FORM = /^\s*(?:<[^<>]+>|\.{3}|…|(?:εντολ|δηλώσ|ομάδα|τμήμα)[^←]*)\s*$/imu;

/** Whether a program, a subprogram or a piece of one is really written in ΓΛΩΣΣΑ (or shows the form of its commands). */
export function isGlossa(code: string): boolean {
  if (/(?<![\p{L}\p{N}_])[\p{L}_][\p{L}\p{N}_]*\.\p{L}/u.test(code.replace(/'[^']*'/g, ''))) return false; // «κόμβος.δεδομένα»: it has no records
  if (FORM.test(code)) return true;
  const first = wordsOf(code.split('\n')[0])[0] ?? '';
  if (first === 'ΑΛΓΟΡΙΘΜΟΣ' || first === 'ΠΡΟΓΡΑΜΜΑ') return isProgram(code) || isProgram(mendGlossa(code));
  return first === 'ΣΥΝΑΡΤΗΣΗ' || first === 'ΔΙΑΔΙΚΑΣΙΑ' ? isProgram(`ΠΡΟΓΡΑΜΜΑ Κύριο\nΑΡΧΗ\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ\n\n${code}`) : isProgram(`Αλγόριθμος Κύριος\n${code}\nΤέλος Κύριος`);
}

/** The same program as ΓΛΩΣΣΑ writes it, its small slips put right and its frame made whole. Null: it is not ΓΛΩΣΣΑ. */
export function inGlossa(code: string): string | null {
  const spoken = code.split('\n').map((raw) => {
    const line = raw.trim().replace(/«([^»']*)»/g, "'$1'"), first = wordsOf(line)[0] ?? '';
    return line.split(/('[^']*')/).map((p, i) => (i % 2 ? p : p.replace(/\s*[·×]\s*/g, ' * ')
      .replace(/^((?:Για)\s.*?)\s(?:έως|εως|ως)\s/iu, (_, a: string) => `${a} ${/^ΓΙΑ/u.test(a) ? 'ΜΕΧΡΙ' : 'μέχρι'} `)
      .replace(/^((?:τέλος|τελος)[ _](?:επανάληψης|επαναληψης|αν|επιλογών))\s+.+$/iu, '$1'))).join('')
      .replace(/^((?:Για)\s.+?)\s+επανάλαβε$/iu, '$1')
      .replace(/^\p{Ll}/u, (c) => (GLOSSA_WORDS.has(first) ? c.toUpperCase() : c));
  }).join('\n');
  const good = (s: string | null) => (s && isGlossa(s) ? tidyGlossa(s) : null);
  const begins = wordsOf(spoken)[0] ?? '', whole = /^(?:ΑΛΓΟΡΙΘΜΟΣ|ΠΡΟΓΡΑΜΜΑ|ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ)$/.test(begins);
  const lines = spoken.split('\n').map((l) => l.trim()).filter(Boolean), framed = lines.some((l) => FRAME.test(l) || DECLARES.test(l));
  const rebuilt = (): string | null => {
    if (!framed || /^(?:ΣΥΝΑΡΤΗΣΗ|ΔΙΑΔΙΚΑΣΙΑ|ΣΤΑΘΕΡΕΣ|Συνάρτηση|Διαδικασία|Σταθερές)(?![\p{L}_])/mu.test(spoken)) return null;
    const declared = lines.filter((l) => DECLARES.test(l)), body = lines.filter((l) => !DECLARES.test(l) && !FRAME.test(l));
    if (!body.length) return null;
    if (!declared.length) return body.join('\n');
    const name = lines.map((l) => /^(?:ΠΡΟΓΡΑΜΜΑ|Πρόγραμμα|ΑΛΓΟΡΙΘΜΟΣ|Αλγόριθμος)\s+(\S+)$/u.exec(l)?.[1]).find(Boolean) ?? 'Παράδειγμα';
    return [`ΠΡΟΓΡΑΜΜΑ ${name}`, 'ΜΕΤΑΒΛΗΤΕΣ', ...declared.map((l) => l.replace(new RegExp(`^(${KIND})\\s*:?\\s*`, 'u'), '$1: ')), 'ΑΡΧΗ', ...body, 'ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ'].map(loud).join('\n');
  };
  const mended = () => (whole ? mendGlossa(tidyGlossa(spoken)) : mendGlossa(`Αλγόριθμος Κύριος\n${tidyGlossa(spoken)}\nΤέλος Κύριος`).split('\n').slice(1, -1).join('\n'));
  return good(spoken) ?? good(mended()) ?? good(rebuilt());
}

const NUMBERS = [5, 8, 3, 12, 7, 10, 4, 9, 6, 2, 15, 11, 14, 1, 13];
/** As many values as a class types in: 20 names with a mark in 5 lessons each. */
const MOST_INPUT = 130;
const WORDS = ['Άννα', 'Νίκος', 'Ελένη', 'Γιώργος', 'Μαρία', 'Πέτρος'];
const HELPER = 'βοηθητική_τιμή';
/** What a whole array is filled with when nothing is said; in order for a binary search, which needs it so. */
const rising = (list: number[]) => [...list].sort((a, b) => a - b);
const filled = (text: string) => (/δυαδικ|συγχ[ωώ]ν/iu.test(text) ? rising(NUMBERS.slice(0, 5)) : NUMBERS);
/** What it reads one by one: in order where the algorithm needs it so, and for a search one that is there. */
const readIn = (text: string) => (/συγχ[ωώ]ν/iu.test(text) ? rising(NUMBERS) : /δυαδικ/iu.test(text) ? [...filled(text), filled(text)[2], ...NUMBERS.slice(5)] : NUMBERS);
const QUOTED = `(?:'([^']*)'|"([^"]*)")`;
/** Names of a free algorithm that hold words: compared with a word, given one, or called «όνομα». And the words they are compared with. */
function wordy(text: string): { names: Set<string>; ends: string[] } {
  const names = new Set<string>(), ends: string[] = [], declared = /^\s*(?:ΑΚΕΡΑΙΕΣ|ΠΡΑΓΜΑΤΙΚΕΣ|ΛΟΓΙΚΕΣ)/imu.test(text);
  const found = (name: string, a?: string, b?: string, compared = true) => { names.add(foldWord(name)); const w = a ?? b; if (compared && w && !ends.includes(w)) ends.push(w); };
  for (const m of text.matchAll(new RegExp(`(${NAME})\\s*(?:\\[[^\\]]*\\])?\\s*(=|<>|≠|←|<-)\\s*${QUOTED}`, 'gu'))) found(m[1], m[3], m[4], !/←|<-/.test(m[2]));
  for (const m of text.matchAll(new RegExp(`${QUOTED}\\s*(?:=|<>|≠)\\s*(${NAME})`, 'gu'))) found(m[3], m[1], m[2]);
  if (!declared) for (const m of text.matchAll(new RegExp(NAME, 'gu'))) { const w = foldWord(m[0]); if (/^(?:ΟΝΟΜΑ|ΟΝΟΜΑΤΑ|ΕΠΩΝΥΜΟ|ΛΕΞΗ|ΠΟΛΗ|ΧΩΡΑ|ΤΙΤΛΟΣ)(?:_|$)/.test(w)) names.add(w); }
  return { names, ends };
}

/** What a program is given: single values and whole arrays, by their names as written. */
export interface Given { numbers?: string[]; list?: string[] }

/**
 * «Δεδομένα // Α, Ν //», «Αποτελέσματα // … //» and «Αντιμετάθεσε χ, ψ» are the free algorithms'
 * own; the interpreter gets them as plain commands on the same line of the program.
 */
function plainForm(text: string, given: Given): { source: string; lineOf: number[]; data: string[] } {
  const arrays = new Map<string, number>();
  for (const m of text.matchAll(/([\p{L}_][\p{L}\p{N}_]*)\s*\[([^\]]*)\]/gu)) arrays.set(foldWord(m[1]), m[2].includes(',') ? 2 : 1);
  const list = given.list?.length ? given.list : null, size = list?.length ?? 5;
  const lines: string[] = [], lineOf: number[] = [], data: string[] = [], own = filled(text);
  const put = (line: string, from: number) => { lines.push(line); lineOf.push(from); };
  const said = [...(given.numbers ?? [])];
  text.split('\n').forEach((line, i) => {
    const names = /^\s*(?:Δεδομ[έε]να|Αποτελ[έε]σματα)\s*(?:\/\/|:)?\s*(.*?)\s*(?:\/\/)?\s*$/iu.exec(line)?.[1].split(/\s*,\s*/).filter(Boolean);
    const swap = /^\s*Αντιμετ[άα]θεσε\s+(.+?\]|[^\s,]+)\s*,\s*(.+?)\s*$/iu.exec(line);
    if (swap) {
      put(`${HELPER} <- ${swap[1]}`, i + 1); put(`${swap[1]} <- ${swap[2]}`, i + 1); put(`${swap[2]} <- ${HELPER}`, i + 1);
    } else if (names && /^\s*Δεδ/iu.test(line)) {
      names.forEach((name, k) => {
        const dims = arrays.get(foldWord(name));
        if (dims === 2) for (let r = 1; r <= 3; r++) for (let c = 1; c <= 3; c++) put(`${name}[${r}, ${c}] <- ${NUMBERS[(r - 1) * 3 + c - 1]}`, i + 1);
        // Of two arrays to be merged, the second has values of its own.
        else if (dims) { const these = k && /συγχ[ωώ]ν/iu.test(text) ? rising(NUMBERS.slice(5, 10)) : null; for (let r = 1; r <= size; r++) put(`${name}[${r}] <- ${these?.[r - 1] ?? list?.[r - 1] ?? own[r - 1]}`, i + 1); }
        // How many there are, or what is looked for: one that is there.
        else put(`${name} <- ${arrays.size && /^[NnΝνMmΜμ]$|πλ[ήη]θος/u.test(name) ? ([...arrays.values()].includes(2) ? 3 : size) : said.shift() ?? (arrays.size ? list?.[Math.min(2, size - 1)] ?? own[2] : NUMBERS[k])}`, i + 1);
        data.push(name);
      });
    } else if (names) {
      const all = names.flatMap((name) => { const d = arrays.get(foldWord(name)); return d === 1 ? Array.from({ length: /συγχ[ωώ]ν/iu.test(text) ? size * 2 : size }, (_, r) => `${name}[${r + 1}]`) : d ? [] : [name]; });
      put(all.length ? `Εμφάνισε ${all.join(', ')}` : '', i + 1);
    } else put(line, i + 1);
  });
  return { source: lines.join('\n'), lineOf, data };
}

/** What is run for it, in plain ΓΛΩΣΣΑ: «Δεδομένα» given their values. */
export const plainProgram = (text: string): string => plainForm(text, {}).source;

export interface ProgramRun { result: GlossaResult; /** What it read, in order. */ input: string[]; /** Names of «Δεδομένα». */ data: string[]; source: string; lineOf: number[] }

/** Runs it with the values given; when it asks for more, with values of our own. Null: it is not a program. */
export function runProgram(text: string, given: Given = {}): ProgramRun | null {
  const made = plainForm(text, given), typed = [...(given.numbers ?? []), ...(given.list ?? [])];
  let words = new Set<string>();
  const { names: spoken, ends } = wordy(text), pool = given.list?.length ? NUMBERS : readIn(text);
  try { words = new Set([...(parseGlossa(made.source).find((u) => u.kind === 'program')?.vars ?? [])].filter(([, d]) => d.type === 'ΧΑΡΑΚΤΗΡΑΣ').map(([n]) => n)); } catch (err) {
    const result = runGlossa(made.source);
    return result.error ? { result, input: [], ...made } : null;
  }
  for (const name of spoken) words.add(name);
  const lines = made.source.split('\n');
  let best: ProgramRun | null = null;
  // A loop that waits for a last value (0, a negative number) gets one after a few others.
  for (const last of [null, ...ends, '0', '-1', 'ΤΕΛΟΣ']) {
    const input = [...typed];
    let result = runGlossa(made.source, input);
    for (let n = 0; result.needsInput && n < MOST_INPUT; n++) {
      const waits = lines[(result.events[result.events.length - 1]?.line ?? 1) - 1] ?? '', name = foldWord(/^\s*\S+\s+([\p{L}\p{N}_]+)/u.exec(waits)?.[1] ?? '');
      const extra = input.length - typed.length;
      input.push(last !== null && extra >= Math.max(0, 4 - typed.length) ? last : words.has(name) ? WORDS[extra % WORDS.length] : String(pool[extra % pool.length]));
      result = runGlossa(made.source, input);
      // «Διάβασε όνομα, βαθμός»: the second of the line is a number.
      if (result.error && !result.needsInput && /δεν είναι αριθμός/.test(result.error.message) && WORDS.includes(input[input.length - 1])) { input[input.length - 1] = String(pool[extra % pool.length]); result = runGlossa(made.source, input); }
    }
    const run = { result, input: input.slice(0, result.taken), ...made };
    if (!result.needsInput && !result.error) return run;
    best ??= run;
  }
  return best;
}

/** The same program for the ΓΛΩΣΣΑ workbench, with the values it is tried with here. */
export function labForm(text: string): { code: string; input: string } {
  return { code: tidyGlossa(plainForm(text, {}).source), input: runProgram(text)?.input.join('\n') || ' ' };
}

/** The values are told as a Greek or an English class writes them. */
const number = (v: string, el: boolean) => (el && /^-?\d+\.\d+$/.test(v) ? v.replace('.', ',') : v);

export interface ValueTable { columns: string[]; rows: string[][]; /** What it was given and never changed: «Ν = 5». */ given: string[]; /** Rows left out in the middle. */ skipped: number }

/** «Πίνακας τιμών»: a row for each turn, every value in the order it was given. An array is one column. */
export function valueTable(run: ProgramRun, el = true, most = 12, columnsMost = 8): ValueTable | null {
  const written = new Map<string, string>();
  for (const m of run.source.matchAll(/[\p{L}_][\p{L}\p{N}_]*/gu)) if (!written.has(foldWord(m[0]))) written.set(foldWord(m[0]), m[0]);
  const steps: Array<{ name: string; v: string }> = [], arrays = new Map<string, Map<string, string>>();
  let out = 0, setUp = true;
  for (const e of run.result.events) {
    if (e.depth !== 1) { out = Math.max(out, e.out); continue; }
    for (const [key, v] of Object.entries(e.set)) {
      const cell = /^(.+)\[(.+)\]$/.exec(key);
      if (cell) {
        const a = arrays.get(cell[1]) ?? arrays.set(cell[1], new Map()).get(cell[1])!;
        a.set(cell[2], number(v, el));
        const row = [...a].sort(([p], [q]) => { const [x, y] = [p, q].map((s) => s.split(',').map(Number)); return x[0] - y[0] || (x[1] ?? 0) - (y[1] ?? 0); }).map(([, x]) => x), list = row.join(row.some((x) => x.includes(',')) ? '; ' : ', ');
        const last = steps[steps.length - 1];
        // The array being filled, or two cells changing places, is one step of it.
        if (last?.name === cell[1]) last.v = list; else steps.push({ name: cell[1], v: list });
      } else if (key !== foldWord(HELPER)) steps.push({ name: key, v: number(v, el) });
    }
    if (Object.keys(e.set).length) setUp = false;
    for (; out < e.out; out++) steps.push({ name: '', v: run.result.output[out].split(/ +/).map((v) => number(v, el)).join(' ').trim().replace(/(\d) (?=\p{L})/gu, '$1\u2002') });
  }
  if (setUp && !steps.length) return null;
  const writes = steps.some((s) => !s.name), once = (n: string) => steps.filter((s) => s.name === n).length === 1;
  let names = [...new Set(steps.map((s) => s.name))].filter(Boolean);
  const given: string[] = [], tell = (n: string) => { const i = steps.findIndex((s) => s.name === n); given.push(`${written.get(n) ?? n} = ${steps[i].v}`); steps.splice(i, 1); names = names.filter((x) => x !== n); };
  // What stays as it was given needs no column of its own.
  for (const n of run.data.map(foldWord)) if (names.length > 1 && names.includes(n) && once(n)) tell(n);
  if (!names.length || names.length + (writes ? 1 : 0) > columnsMost) return null;
  const laid = (order: string[]): string[][] => {
    const rows: string[][] = [];
    let at = Infinity;
    for (const s of steps) {
      const col = s.name ? order.indexOf(s.name) : order.length;
      if (col <= at) rows.push(Array(order.length + (writes ? 1 : 0)).fill(''));
      rows[rows.length - 1][col] = s.v;
      at = col;
    }
    return rows;
  };
  // The order of the columns that leaves a turn of the loop on one row, what «Για» counts with in front as in the book.
  const counts = [...new Set([...run.source.matchAll(/^\s*Για\s+([\p{L}\p{N}_]+)/gimu)].map((m) => foldWord(m[1])))].filter((n) => names.includes(n));
  let best = names, rows = laid(names), least = Infinity;
  if (names.length <= 6) for (const order of orders(names)) { const r = laid(order), cost = r.length + (counts.every((n, i) => order[i] === n) ? 0 : 1.5); if (cost < least) { rows = r; best = order; least = cost; } }
  const skipped = Math.max(0, rows.length - most), first = most - 3;
  const shown = skipped ? [...rows.slice(0, first), Array(rows[0].length).fill('…') as string[], ...rows.slice(-2)] : rows;
  return { columns: [...best.map((n) => written.get(n) ?? n), ...(writes ? [el ? 'Έξοδος' : 'Output'] : [])], rows: shown, given, skipped };
}

function orders(names: string[]): string[][] {
  return names.length < 2 ? [names] : names.flatMap((n, i) => orders([...names.slice(0, i), ...names.slice(i + 1)]).map((rest) => [n, ...rest]));
}

/* ---------- One loop written as another ---------- */

const FOR = /^(\s*)(?:Για)\s+(\S+)\s+(?:από|απο)\s+(.+?)\s+(?:μέχρι|μεχρι)\s+(.+?)(?:\s+με[_ ]β[ήη]μα\s+(.+?))?\s*$/iu;
const WHILE = /^(\s*)(?:Όσο|Οσο)\s+(.+?)\s+(?:επανάλαβε|επαναλαβε)\s*$/iu;

/** The line that closes what opens at `from`. */
function endOf(lines: string[], from: number): number {
  let deep = 0;
  for (let i = from; i < lines.length; i++) {
    const first = wordsOf(lines[i])[0];
    if (first === 'ΟΣΟ' || first === 'ΓΙΑ' || first === 'ΑΡΧΗ_ΕΠΑΝΑΛΗΨΗΣ') deep++;
    if ((first === 'ΤΕΛΟΣ_ΕΠΑΝΑΛΗΨΗΣ' || first === 'ΜΕΧΡΙΣ_ΟΤΟΥ') && --deep === 0) return i;
  }
  return -1;
}

const AGAINST: Record<string, string> = { '<': '>=', '<=': '>', '≤': '>', '>': '<=', '>=': '<', '≥': '<', '=': '<>', '<>': '=', '≠': '=' };
/** The opposite of a condition: a plain comparison turned round, anything else with όχι in front. */
const opposite = (c: string): string => {
  const m = /^([^<>=≤≥≠]+?)\s*(<=|>=|<>|[<>=≤≥≠])\s*([^<>=≤≥≠]+)$/u.exec(c.trim());
  return m && !/(?<![\p{L}_])(?:και|ή|η|όχι|οχι)(?![\p{L}_])/iu.test(c) ? `${m[1]} ${AGAINST[m[2]]} ${m[3]}` : `όχι (${c.trim()})`;
};

/** Every «Για» as «Όσο» (`while`), or every «Για» and «Όσο» as «Αρχή_επανάληψης … Μέχρις_ότου» (`until`). Null: there is none. */
export function withLoop(source: string, as: 'while' | 'until'): string | null {
  const capitals = /^\s*ΠΡΟΓΡΑΜΜΑ/u.test(source), out = source.split('\n');
  let done = false;
  for (let i = 0; i < out.length; i++) {
    const f = FOR.exec(out[i]);
    if (!f) continue;
    const end = endOf(out, i), step = f[5] ?? '1';
    // The step says which way it counts; one that is not a number does not.
    if (end < 0 || !/^-?\d+(?:\.\d+)?$/.test(step)) return null;
    const down = step.startsWith('-');
    out.splice(end, 1, `${f[2]} ← ${f[2]} ${down ? '-' : '+'} ${step.replace('-', '')}`, 'Τέλος_επανάληψης');
    out.splice(i, 1, `${f[2]} ← ${f[3]}`, `Όσο ${f[2]} ${down ? '>=' : '<='} ${f[4]} επανάλαβε`);
    done = true;
  }
  if (as === 'until') {
    for (let i = 0; i < out.length; i++) {
      const w = WHILE.exec(out[i]);
      if (!w) continue;
      const end = endOf(out, i);
      if (end < 0) return null;
      // It starts from a number the condition holds for: the first turn is sure, and no «Αν» is needed around it.
      const c = /^([\p{L}\p{N}_]+)\s*(<=|>=|<|>)\s*(-?\d+)$/u.exec(w[2]), from = c && new RegExp(`^\\s*${c[1]} ← (-?\\d+)\\s*$`, 'u').exec(out[i - 1] ?? '')?.[1];
      const sure = c && from !== undefined && from !== null && (c[2] === '<=' ? +from <= +c[3] : c[2] === '>=' ? +from >= +c[3] : c[2] === '<' ? +from < +c[3] : +from > +c[3]);
      out.splice(end, 1, `Μέχρις_ότου ${opposite(w[2])}`, ...(sure ? [] : ['Τέλος_αν']));
      out.splice(i, 1, ...(sure ? [] : [`Αν ${w[2]} τότε`]), 'Αρχή_επανάληψης');
      done = true;
    }
  }
  return done ? tidyGlossa((capitals ? out.map(loud) : out).join('\n')) : null;
}
