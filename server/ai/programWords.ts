/** Informatics said in words: «i παίρνει την τιμή i συν 1» as i ← i + 1, «7 div 2 συν 3» worked out, an example of each command. */
import type { VoiceAction } from '../../shared/types';
import { runProgram } from '../../shared/lab/program';
import { foldedWithDigits } from './spokenNumbers';
import { foldGreek } from './voiceRulesEl';

const SIGNS: Array<[RegExp, string]> = [
  [/(?<= )(?:μεγαλυτερ(?:ο|οσ|η) η ισ(?:ο|οσ|η))(?: (?:του|απο|με|τησ))?(?= )/g, '>='], [/(?<= )(?:μικροτερ(?:ο|οσ|η) η ισ(?:ο|οσ|η))(?: (?:του|απο|με|τησ))?(?= )/g, '<='],
  [/(?<= )(?:μεγαλυτερ(?:ο|οσ|η)) (?:του|απο|τησ)(?= )/g, '>'], [/(?<= )(?:μικροτερ(?:ο|οσ|η)) (?:του|απο|τησ)(?= )/g, '<'],
  [/(?<= )διαφορ(?:ο|οσ|ετικο)(?: (?:του|απο|τησ))?(?= )/g, '<>'], [/(?<= )(?:ισον|ισ(?:ο|οσ|η) με)(?= )/g, '='],
  [/(?<= )(?:συν)(?= )/g, '+'], [/(?<= )(?:μειον|πλην)(?= )/g, '-'], [/(?<= )(?:επι)(?= )/g, '*'], [/(?<= )(?:δια)(?= )/g, '/'],
  [/(?<= )(?:ντιβ|div)(?= )/g, 'div'], [/(?<= )(?:μοντ|mod)(?= )/g, 'mod'], [/(?<= )σιγμα(?= )/g, 'Σ'],
];
const OPERATOR = /(?:^| )(?:[-+*/=^]|<>|[<>]=?|div|mod|και|ή|η|όχι|οχι)(?= |$)/iu;

/** Words of an expression as they are typed in a program, or null when they are something else. */
export function spokenCode(raw: string): string | null {
  let s = ` ${raw.replace(/[;!?·«»"“”]+|[.,]+(?=\s|$)/g, ' ').replace(/([<>]=?|<>|[+*/=^()])/g, ' $1 ').replace(/< >/g, '<>').replace(/\s+/g, ' ').trim()} `;
  // Same length folded, so what is found there is changed in the words as they were said.
  for (const [re, to] of SIGNS) {
    const found = [...foldGreek(s).matchAll(re)];
    for (const m of found.reverse()) s = s.slice(0, m.index) + to + s.slice(m.index! + m[0].length);
  }
  const parts = s.trim().split(' ').map((w) => { const d = /^[\p{L}]{2,}$/u.test(w) && !/^(?:div|mod|και)$/i.test(w) ? foldedWithDigits(w) : ''; return /^\d+(?:\.\d+)?$/.test(d) ? d : w; });
  const out = parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')');
  if (out.length > 60 || !parts.every((p) => /^(?:-?\d+(?:[.,]\d+)?|[\p{L}_][\p{L}\p{N}_]{0,14}(?:\[[^\]\s]{1,8}\])?|'[^']*'|[-+*/=^()]|<>|[<>]=?)$/u.test(p))) return null;
  // Two names side by side are a sentence.
  return parts.some((p, i) => i > 0 && [p, parts[i - 1]].every((x) => /^[\p{L}\p{N}_'[\]]+$/u.test(x) && !OPERATOR.test(x))) ? null : out;
}

/** «Γράψε i παίρνει την τιμή i συν 1», «γράψε χ mod 2 ίσον 0». */
export function commandInWords(raw: string, asked: boolean): VoiceAction | null {
  const words = raw.trim().replace(/[.;!]+$/, ''), f = foldGreek(words), verb = /^(?:γραψε|σημειωσε|βαλε)(?: (?:μου|οτι))? /.exec(f);
  if (!verb) return null;
  const rest = words.slice(verb[0].length), set = /^(?:το |η |ο |την? )?([\p{L}_][\p{L}\p{N}_]{0,14}(?:\[[^\]\s]+\])?) (?:παιρνει|γινεται|ισουται με|<-|←)( (?:την )?τιμη)? /u.exec(foldGreek(rest));
  if (set) {
    const at = set[0].indexOf(set[1]), name = foldGreek(set[1]) === 'σιγμα' ? 'Σ' : rest.slice(at, at + set[1].length), value = spokenCode(rest.slice(set[0].length));
    return value && (set[2] || /^-?\d+(?:\.\d+)?$/.test(value) || OPERATOR.test(value)) ? { kind: 'write_on_board', text: `${name} ← ${value}`, code: 'glossa' } : null;
  }
  if (!asked || !/ (?:div|mod|ντιβ|μοντ) /.test(f)) return null;
  const code = spokenCode(rest);
  return code && OPERATOR.test(code) ? { kind: 'write_on_board', text: code, code: 'glossa' } : null;
}

const VALUE = /^(?:ποσο κανει|ποσο βγαινει|τι τιμη εχει|τι (?:δινει|κανει|βγαζει)|ποια (?:ειναι η|η) τιμη|υπολογισε(?: την τιμη)?|βρεσ (?:την τιμη|ποσο κανει))(?: (?:η|τησ|την|ειναι))?(?: (?:λογικη(?:σ)?|αριθμητικη(?:σ)?))?( (?:παραστασησ?|εκφρασησ?|συνθηκησ?))? /;
/** «Πόσο κάνει 7 div 2 συν 3», «τι τιμή έχει η παράσταση 5 > 3 και 2 = 4»: by the rules of ΓΛΩΣΣΑ. */
export function valueOfWords(raw: string): VoiceAction | null {
  const m = VALUE.exec(foldGreek(raw.trim()));
  if (!m) return null;
  const code = spokenCode(raw.trim().slice(m[0].length));
  if (!code || !/(?:^| )(?:div|mod|και|ή|όχι|οχι|<>|[<>]=?)(?= )/iu.test(code)) return null;
  const run = runProgram(`Αλγόριθμος Τιμή\nΕμφάνισε ${code.replace(/(?<=\d),(?=\d)/g, '.')}\nΤέλος Τιμή`);
  return run && !run.result.error && run.result.output.length === 1 ? { kind: 'answer', reply: `${code} → ${run.result.output[0]}` } : null;
}

const EXAMPLES: Array<[RegExp, string]> = [
  [/^(?:αν|αν τοτε|αν αλλιωσ|επιλογησ?|(?:απλησ?|συνθετησ?) επιλογησ?|if)$/, 'αν ειναι αρτιοσ'],
  [/^(?:για|επαναληψησ?|for)$/, 'το αθροισμα απο το 1 ωσ το 10'],
  [/^(?:οσο|οσο επαναλαβε|while)$/, 'ευκλειδη'],
  [/^(?:πινακ(?:α|εσ|ων)|(?:μονοδιαστατ(?:ο|ου|ουσ|ων) )πινακ(?:α|εσ|ων))$/, 'μεγιστο πινακα'],
];
/** The ready program that shows a command at work: «ένα παράδειγμα με την Όσο». */
export function exampleOf(what: string): string | null {
  const m = /^(?:ενα )?(?:απλο |μικρο |συντομο )?παραδειγμα (?:(?:με|για|χρησησ|απο) )?(?:χρησησ )?(?:την? |το |τον |τη |εναν? |τησ |του |των )?(?:εντολησ? |δομησ? |βροχου? )?(?:τησ )?(.+)$/.exec(what);
  return (m && EXAMPLES.find(([re]) => re.test(m[1]))?.[1]) || null;
}
/** The command a piece of syntax on the slide is about, for «γράψε ένα παράδειγμα». */
export const commandOf = (code: string): string => foldGreek(code).trim().split(/\s/)[0];
