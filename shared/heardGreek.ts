import { EL_COMMANDS, foldText, overheardCandidate } from './addressee';

/**
 * What speech recognition makes of Greek commands. A recogniser that doesn't know Lumina writes her
 * name as the nearest words it knows («Λόμινα», «Λούμι να», «Λόγου μίνα») and gives a command the
 * ending it meets most («γράψει» for «γράψε»). Both are compared here by how they sound.
 */

const SOUNDS: Array<[RegExp, string]> = [
  [/ου|ού|oo/g, 'u'], [/ει|οι|υι|η|ι|υ|y/g, 'i'], [/αι|ε/g, 'e'], [/ο|ω/g, 'o'], [/α/g, 'a'],
  [/μπ/g, 'b'], [/ντ/g, 'd'], [/γκ|γγ/g, 'g'], [/τζ/g, 'j'], [/τσ/g, 'c'],
  [/β/g, 'v'], [/γ/g, 'y'], [/δ/g, 'D'], [/ζ/g, 'z'], [/θ/g, 'T'], [/κ/g, 'k'], [/λ/g, 'l'], [/μ/g, 'm'], [/ν/g, 'n'],
  [/ξ/g, 'ks'], [/π/g, 'p'], [/ρ/g, 'r'], [/σ(?=[bdgvyDzlmnr])/g, 'z'], [/σ|ς/g, 's'], [/τ/g, 't'], [/φ/g, 'f'], [/χ/g, 'x'], [/ψ/g, 'ps'],
];
/** One letter for one sound: «διαφάνεια» and «διαφάνια» come out the same. */
export function soundsOf(text: string): string {
  let s = foldText(text).replace(/[^\p{L}]/gu, '');
  for (const [re, to] of SOUNDS) s = s.replace(re, to);
  return s.replace(/(.)\1+/g, '$1');
}

/** Sounds often taken for each other cost half a mistake. */
const NEAR = new Set(['uo', 'ie', 'iu', 'mb', 'mn', 'vf', 'sz', 'dt', 'Dd', 'Tf', 'Ts', 'yg', 'yD', 'kg', 'pb', 'ea']);
const near = (a: string, b: string) => NEAR.has(a + b) || NEAR.has(b + a);
/** How far apart two words sound: 1 for each sound added, lost or changed. */
export function soundDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 1] ? 0 : near(a[i - 1], b[j - 1]) ? 0.5 : 1;
      next[j] = Math.min(row[j - 1] + swap, row[j] + 1, next[j - 1] + 1);
    }
    row = next;
  }
  return row[b.length];
}

const NAME = 'lumina';
/** Greek first names that sound close: a student, not Lumina. */
const NAMES = new Set(['ρωμινα', 'ρομινα', 'μινα', 'λινα', 'λενα', 'μαρινα', 'αλινα', 'σεμινα', 'ντομινα', 'δομινα', 'λουκια', 'λουιζα', 'λυμενα', 'λουμενα']);

/**
 * How many of the first words are Lumina's name misheard, and how far off they sound. Null when
 * nothing at the start is close.
 */
export function nameAtStart(words: string[]): { used: number; off: number } | null {
  let best: { used: number; off: number } | null = null;
  for (let used = 1; used <= Math.min(3, words.length); used++) {
    const part = words.slice(0, used);
    if (used === 1 && NAMES.has(foldText(part[0]).replace(/[^\p{L}]/gu, ''))) return null;
    // «Λούμι να», «Λόγου μίνα»: only words that end the way she does.
    if (used > 1 && !/^(?:να|μ[ιηυ]να|μινασ?|νασ?|α)$/.test(foldText(part[used - 1]).replace(/[^\p{L}]/gu, ''))) continue;
    // «λόγου» is «λου» said slowly.
    const heard = soundsOf(part.join('')).replace(/^loyu/, 'lou').replace(/[sn]$/, '');
    const off = soundDistance(heard, NAME);
    // «τιμή να πάρει» is as close as some of her spellings: that far off, it has to start as she does.
    if (off > 1 && !heard.startsWith('l')) continue;
    if (!best || off < best.off) best = { used, off };
  }
  return best && best.off <= 1.5 ? best : null;
}

const COMMANDS = new Set(EL_COMMANDS);
/** Verbs a misheard first word is compared with: long enough to be told apart by sound. */
const VERBS = [
  'γράψε', 'σβήσε', 'σχεδίασε', 'διέγραψε', 'αντέγραψε', 'πρόσθεσε', 'φτιάξε', 'δείξε', 'άνοιξε', 'κλείσε', 'άλλαξε', 'πήγαινε', 'μεγάλωσε', 'μίκρυνε',
  'καθάρισε', 'κύκλωσε', 'υπογράμμισε', 'ξεκίνησε', 'σταμάτησε', 'υπολόγισε', 'μετακίνησε', 'ζωγράφισε', 'κλείδωσε', 'ξεκλείδωσε', 'σημείωσε', 'χρωμάτισε',
  'μετάφρασε', 'μετάτρεψε', 'χώρισε', 'ομαδοποίησε', 'μοίρασε', 'στείλε', 'διόρθωσε', 'συμμάζεψε', 'μεγέθυνε', 'ακύρωσε', 'αναίρεσε', 'διάλεξε', 'προχώρα', 'εμφάνισε',
  'μετονόμασε', 'ένωσε',
].map((said) => ({ said, v: foldText(said), s: soundsOf(said) }));
/** Shorter ones, only ever put right by their ending. */
const SHORT = ['κάνε', 'βάλε', 'λύσε', 'βγάλε', 'κρύψε', 'δώσε', 'πάρε', 'φέρε', 'βρες', 'ρώτα', 'γύρνα', 'παύσε', 'συνέχισε', 'εξήγησε', 'ετοίμασε', 'αφαίρεσε'];
/** The command as it is written, accents and all: some rules look for them. */
const WRITTEN = new Map([...VERBS.map((x) => x.said), ...SHORT].map((said) => [foldText(said), said]));
/** Real words that sound like a command and are not one. */
const NOT_VERBS = new Set(['προσεξε', 'προσεξτε', 'εγραψε', 'εσβησε', 'εδειξε', 'κλισεισ', 'κλιση', 'στηλη', 'στηλεσ', 'αλλαξει', 'γραψουμε', 'ενωση', 'ενωσεισ', 'χωρισ', 'μοιρα', 'δειξη', 'αλλα', 'σχεδιο', 'σχεδια', 'προσθεση', 'ακυρωση', 'αναιρεση', 'επομενη', 'προηγουμενη', 'σημειωσεισ', 'σημειωση']);

/** «γράψει», «γράψεις», «γράψω», «σβήστε», «κάνει», «δείξα» for «γράψε», «σβήσε», «κάνε», «δείξε». */
function commandEnding(word: string): string | null {
  for (const [re, to] of [
    [/(?:ει|εισ|ω|α|εσ|η|ετε)$/, 'ε'],
    [/ω$/, 'α'],
    [/στε$/, 'σε'],
    [/ψτε$/, 'ψε'],
    [/ξτε$/, 'ξε'],
  ] as Array<[RegExp, string]>) {
    if (!re.test(word)) continue;
    const verb = word.replace(re, to);
    if (COMMANDS.has(verb) || WRITTEN.has(verb)) return WRITTEN.get(verb) ?? verb;
  }
  return null;
}

/**
 * A command's first word put back as the command it sounds like. `null` when it already is one, or
 * nothing is close enough. Meant for words said to Lumina: in a lecture «γράψει» is just a verb.
 */
export function repairCommand(text: string): string | null {
  const words = text.trim().split(/\s+/);
  const bare = (w: string | undefined) => foldText(w || '').replace(/[^\p{L}]/gu, '');
  const first = bare(words[0]);
  if (!first || COMMANDS.has(first) || WRITTEN.has(first)) return null;
  const back = (verb: string, used: number) => [verb, ...words.slice(used)].join(' ');
  // «πρόσθεση μια σελίδα» is a command, «ένωση δύο συνόλων» a noun: the noun is not followed by an object.
  const noun = /ση$/.test(first) && !/^(?:μια|ενα|εναν|το|τον|τη|την|τα|αυτο|αυτη|μου)$/.test(bare(words[1]));
  const ending = noun ? null : commandEnding(first);
  if (ending) return back(ending, 1);
  // «σχέδια σε έναν κύκλο»: one word heard as two.
  const two = bare(words[1]) ? soundsOf(first + bare(words[1])) : '';
  const joined = two && first.length > 1 ? VERBS.find((x) => x.s === two) : undefined;
  if (joined) return back(joined.said, 2);
  if (first.length < 4 || NOT_VERBS.has(first) || !/(?:ε|ει|α|εσ|εισ)$/.test(first)) return null;
  const s = soundsOf(first);
  const close = VERBS.map((x) => ({ ...x, off: soundDistance(s, x.s) })).sort((a, b) => a.off - b.off);
  // One clear winner, no more than one sound off.
  return close[0].off <= 1 && close[1].off - close[0].off >= 0.5 ? back(close[0].said, 1) : null;
}

/** Words of a formula read aloud, and words that ask for one. */
const FORMULA_WORDS = ['ίσον', 'ημίτονο', 'συνημίτονο', 'εφαπτομένη', 'λογάριθμος', 'τετράγωνο', 'παράγωγος', 'ολοκλήρωμα', 'εξίσωση', 'τύπο', 'αντίδραση', 'σύστημα'].map(soundsOf);
/** «γράψε λογάριθμος του ατου», «… χείσων ύψεων …»: maths, even where the words came out wrong. */
export function soundsLikeFormula(text: string): boolean {
  return text.split(/\s+/).some((w) => {
    const s = soundsOf(w);
    // «χείσων», «έθισον», «συμψιήσω»: «ίσον» stuck to the letter before it.
    if (/.is[ou]n?(?:[ae]n?a?)?$/.test(s) && s.length <= 9) return true;
    return s.length >= 4 && FORMULA_WORDS.some((x) => soundDistance(s, x) <= (x.length >= 7 ? 2 : x.length >= 5 ? 0.5 : 0));
  });
}

/**
 * Who a sentence without her name is for, when its first word came out with the wrong ending:
 * nobody starts a sentence with «φτιάξει» or «προχώρω», so those were «φτιάξε» and «προχώρα».
 */
export function overheardAsHeard(text: string, opts?: Parameters<typeof overheardCandidate>[1]): ReturnType<typeof overheardCandidate> {
  const check = overheardCandidate(text, opts);
  if (check.candidate || !/^\s*\p{L}+(?:ει|ω|ώ)\s/u.test(text)) return check;
  const said = repairCommand(text);
  const again = said ? overheardCandidate(said, opts) : check;
  return again.candidate ? again : check;
}

/** Lumina's own nouns, put right by sound («διαφάνια», «παράκατ»). Only for matching set phrases, never for words to write. */
const NOUNS = ['διαφανεια', 'σελιδα', 'χρονομετρο', 'πινακα', 'παρακατω', 'επομενη', 'προηγουμενη', 'καινουργια', 'δευτερολεπτα', 'μικροφωνο', 'απαντησεισ', 'σημειωσεισ', 'αυτοκολλητα', 'προσομοιωση', 'φυλλαδιο', 'τελευταια', 'ερωτησεισ'].map((v) => ({ v, s: soundsOf(v) }));
export function repairNouns(text: string): string {
  return text.split(/\s+/).map((w) => {
    const b = foldText(w).replace(/[^\p{L}]/gu, '');
    if (b.length < 5 || NOUNS.some((x) => x.v === b)) return w;
    const s = soundsOf(b);
    const hit = NOUNS.find((x) => soundDistance(s, x.s) <= (x.s.length >= 7 ? 1 : 0.5));
    return hit ? hit.v : w;
  }).join(' ');
}

/** «διαφήμιση», «πείραγμα», «χρόνο μέτρο»: what comes out for Lumina's own words, known by the words around them. */
const HEARD: Array<[RegExp, string]> = [
  [/(?<=(?:^|\s)(?:νεα|καινουργια|καινουρια|αλλη|επομεν[ηο]|προηγουμεν[ηο]|πισω|πηγαινε στην?|παμε στην?|γυρνα στην?|αντιγραψε την?|διπλασιασε την?|διεγραψε την?) )(?:διαφημια|διαφημισ(?:η|εισ|ησ)|διαφορα(?: νεα)?|διαφορεσ|διαφανη|διαφανεσ|διαφωνια|διαφθορα|διαφυγη|διαφανειασ|διαφοροι|διαφορετικη|διασ? φανεια|για φανεια)(?= \d| σε | και |$)/g, 'διαφάνεια'],
  [/(?<=(?:^|\s)(?:το|τα|στο|ενα|αυτο το|δυο|αλλο|νεο) )(?:περαμα|πειραγμα|πειρασμα|πειρα μα|πειρ αμα|πηραμα|πυραμα|πειραμμα|πειρασμο|πειρασμοσ|πυραμιδα μα|περα μα|περασμα|πειραματ)(?=\s|$)(?! (?:του|τησ|των) )/g, 'πείραμα'],
  [/(?<=(?:^|\s)τα )(?:περαματα|πειραγματα|περασματα|πειρα ματα|πηραματα)(?=\s|$)/g, 'πειράματα'],
  [/(?<=^|\s)(?:χρονο|χωρο|χορο|χρωμο|χρονου|χρονια|χωρο το) ?(?:μετρο|μετρα|μετροσ|μετρησε)(?=\s|$)/g, 'χρονόμετρο'],
  [/(?<=^|\s)(?:αριθμο|αριθμοι|αριθμου|αρειθμο) ?μηχαν(?:η|εσ|ησ)(?=\s|$)/g, 'αριθμομηχανή'],
  [/(?<=(?:^|\s)(?:τον|το|στον|απο τον|ολο τον) )πινακ(?:ασ|εσ|ακι)(?=\s|$)/g, 'πίνακα'],
  [/(?<=(?:^|\s)τον )τυποσ(?=\s|$)/g, 'τύπο'],
  [/(?<=ελευθερη(?:σ)? )(?:τωση|πτωσει|πτωσεισ|δοση|πτοση|τοση|πωση)(?=\s|$)/g, 'πτώση'],
  [/(?<=(?:πλαγια|οριζοντια|κατακορυφη) )(?:φωλια|βολει|πολη|βολια|βουλη|βολησ|φορη)(?=\s|$)/g, 'βολή'],
  [/(?<=^|\s)(?:εκκρεμησ|εκρεμεσ|εκρεμησ|εκκρεμεισ|εκρεμμεσ|εκ κρεμεσ|εκκρεμμεσ|κρεμεσ|εκκρεμει)(?=\s|$)/g, 'εκκρεμές'],
  [/(?<=(?:πρωτη|δευτερη|τριτη|τεταρτη|τελευταια) )(?:γραμμησ|γραμμεσ|γραμμα|γραμμαι|γραμη)(?=\s|$)/g, 'γραμμή'],
  [/^(?:κυκλοσ|κυκλουσ|κυκλω σε|κυκλωσα)(?= (?:την?|το|τον|τα|τισ) )/g, 'κύκλωσε'],
  [/^(?:καθαρισμα|καθαρισμοσ|καθαρισα|καθαριση|καθαρη σε|καθαρο|καθαρισμο)(?= (?:τον?|την?|τα|ολα) )/g, 'καθάρισε'],
  [/^(?:αναιρεσαι|αναιρεσα|αναιρουσε|αν αιρεση|αναιρεσια)$/g, 'αναίρεσε'],
  [/(?<=^κανε )(?:ζουν|ζουμε|σουμ|ζουμι|ζωμ|ζουλ)(?=\s|$)/g, 'ζουμ'],
  [/(?<=με )ακτινεσ(?= \d)/g, 'ακτίνα'],
  [/(?<=κυκλο του )νερο$/g, 'νερού'],
  [/(?<=(?:του|το) )(?:νευτωνασ|νιουτον|νευτονα|νεφτωνα|νευτωνεσ)(?=\s|$)/g, 'Νεύτωνα'],
  [/(?<=τροφ)η και αλυσιδα(?=\s|$)/g, 'ική αλυσίδα'],
  [/(?<=περιοδικο )πινακασ(?=\s|$)/g, 'πίνακα'],
];
/** The words above put right, everything else left as it was heard. */
export const repairPhrases = (text: string): string => putRight(text, HEARD);

/** Each pattern is matched on folded text (no accents, σ for ς) and replaced in the words themselves. */
export function putRight(text: string, table: Array<[RegExp, string]>): string {
  let out = text;
  for (const [re, to] of table) {
    // Same length as the text, so that a place in one is a place in the other.
    const folded = [...out].map((c) => { const f = foldText(c); return f.length === c.length ? f : c.toLowerCase(); }).join('');
    let shift = 0;
    for (const m of folded.matchAll(re)) {
      out = out.slice(0, m.index! + shift) + to + out.slice(m.index! + shift + m[0].length);
      shift += to.length - m[0].length;
    }
  }
  return out;
}
