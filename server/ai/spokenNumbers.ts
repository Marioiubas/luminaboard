import { foldGreek } from './voiceRulesEl';

/**
 * Numbers said as words, turned into digits: «δεκατέσσερα» → 14, «εκατόν σαράντα τέσσερα» → 144,
 * «δυόμισι» → 2.5, "ninety" → 90, "two and a half" → 2.5. Speech recognition writes small numbers
 * as words about half the time, so the instant rules and the calculator need both forms.
 *
 * Works on folded text (lower case, no accents). A lone «ένα» / "a" / "one" is left alone: it is
 * nearly always an article or a pronoun.
 */
const EL: Record<string, number> = {
  μηδεν: 0, ενα: 1, ενασ: 1, μια: 1, μιασ: 1, ενοσ: 1, δυο: 2, τρια: 3, τρεισ: 3, τριων: 3, τεσσερα: 4, τεσσερισ: 4, τεσσαρων: 4,
  πεντε: 5, εξι: 6, επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, εντεκα: 11, δωδεκα: 12, δεκατρια: 13,
  δεκατρεισ: 13, δεκατεσσερα: 14, δεκατεσσερισ: 14, δεκαπεντε: 15, δεκαεξι: 16, δεκαεπτα: 17, δεκαεφτα: 17, δεκαοκτω: 18,
  δεκαοχτω: 18, δεκαεννεα: 19, δεκαεννια: 19, εικοσι: 20, τριαντα: 30, σαραντα: 40, πενηντα: 50, εξηντα: 60, εβδομηντα: 70,
  ογδοντα: 80, ενενηντα: 90, εκατο: 100, εκατον: 100, διακοσια: 200, διακοσιεσ: 200, τριακοσια: 300, τετρακοσια: 400,
  πεντακοσια: 500, εξακοσια: 600, επτακοσια: 700, εφτακοσια: 700, οκτακοσια: 800, οχτακοσια: 800, εννιακοσια: 900, χιλια: 1000,
};
const EN: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30,
  forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
/** «ενάμισι», «δυόμισι», «τεσσεράμισι»: a number and a half in one word. */
const HALVES: Record<string, number> = {
  εναμισι: 1.5, εναμιση: 1.5, μιαμιση: 1.5, δυομισι: 2.5, δυομιση: 2.5, δυομισυ: 2.5, τριαμισι: 3.5, τρεισημισι: 3.5, τρισημισι: 3.5,
  τεσσεραμισι: 4.5, τεσσερισημισι: 4.5, πεντεμισι: 5.5, εξιμισι: 6.5, επταμισι: 7.5, εφταμισι: 7.5, οκτωμισι: 8.5, οχτωμισι: 8.5, δεκαμισι: 10.5,
};
const ONES_ALONE = new Set(['ενα', 'ενασ', 'μια', 'μιασ', 'ενοσ', 'one']);

/** Can `next` follow `prev` in one number? 100 + 40 + 4, 20 + 5; never 5 + 3 or 14 + 2. */
function joins(prev: number, next: number): boolean {
  if (next <= 0) return false;
  if (prev >= 100 && prev % 100 === 0) return next < 100;
  return prev >= 20 && prev % 10 === 0 && next < 10;
}

export function digitsForNumberWords(folded: string): string {
  const out: string[] = [];
  const words = folded.split(' ');
  for (let i = 0; i < words.length; i++) {
    const m = /^(\p{L}+)([^\p{L}]*)$/u.exec(words[i]);
    const word = m?.[1] ?? '';
    if (word in HALVES) {
      out.push(`${HALVES[word]}${m?.[2] ?? ''}`);
      continue;
    }
    const table = word in EL ? EL : word in EN ? EN : null;
    if (!m || !table) {
      out.push(words[i]);
      continue;
    }
    let total = table[word];
    let last = total;
    let tail = m[2];
    let used = 1;
    while (!tail && i + used < words.length) {
      const n = /^(\p{L}+)([^\p{L}]*)$/u.exec(words[i + used]);
      const v = n && n[1] in table ? table[n[1]] : undefined;
      if (n && n[1] === 'hundred' && table === EN && total < 10) {
        total *= 100;
        last = total;
      } else if (v !== undefined && n && joins(last, v)) {
        total += v;
        last = v;
      } else break;
      tail = n[2];
      used += 1;
    }
    if (used === 1 && ONES_ALONE.has(word)) {
      out.push(words[i]);
      continue;
    }
    // "two and a half", «δύο και μισό»
    const rest = words.slice(i + used, i + used + 3).join(' ');
    const half = tail ? null : /^(?:and a half|και μισ[οηυ])(?=\s|$)/.exec(rest);
    if (half) {
      total += 0.5;
      used += half[0].split(' ').length;
    }
    out.push(`${total}${tail}`);
    i += used - 1;
  }
  return out.join(' ');
}

/** The whole sentence, folded, with its number words as digits. */
export function foldedWithDigits(raw: string): string {
  return digitsForNumberWords(foldGreek(raw).replace(/\s+/g, ' ').trim());
}
