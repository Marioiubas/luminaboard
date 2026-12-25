/**
 * What a hurried hand types on a Greek keyboard or a phone: χ for x, υ for y, no accents, a capital at the start of
 * each line, numbered lines. Written the usual way before anything is read; `back` gives a line its own letters again.
 */

const WORDS = `μένει μένουν άρα οπότε επομένως συνεπώς δηλαδή τότε έτσι έστω θέτω θέτουμε θέτοντας έχω έχει έχουμε έχουν είναι ισχύει ισχύουν πρέπει προκύπτει προκύπτουν λύση λύσεις λύνω λύνουμε λυθεί βρεθεί βρεθούν
δεκτή δεκτό δεκτές δεκτά δεκτός απορρίπτεται απορρίπτονται απορρίπτω απορρίπτουμε αδύνατη αδύνατο αδύνατον αόριστη ταυτότητα διπλή ρίζα ρίζες εξίσωση εξίσωσης ανίσωση ανίσωσης ανισότητα περιορισμός περιορισμοί περιορισμό περιορισμού
αφού γιατί διότι επειδή όταν όπου ώστε ενώ όμως επίσης ότι όχι από κάθε για μία δύο μόνο μετά πάλι τελικά λόγω διά κατά ένα κανένα καμία πραγματικές πραγματική αρνητικό αρνητική αρνητικές θετικό θετική θετικές
διαιρώ πολλαπλασιάζω προσθέτω αφαιρώ υψώνω παίρνω παίρνουμε βρίσκω βρίσκουμε κάνω γράφω γράφεται γίνεται απλοποιώ παραγωγίζω παραγοντοποιώ αντικαθιστώ λογαριθμίζω απομονώνω μέλη μέλος μέλους τετράγωνο κοινό παράγοντα
διακρίνουσα τριώνυμο άθροισμα γινόμενο πηλίκο υπόλοιπο συνάρτηση παράγωγος παράγωγο συνεχής παραγωγίσιμη γνησίως αύξουσα φθίνουσα μέγιστο ελάχιστο ακρότατο ακρότατα τοπικό ολικό σημείο σημεία τιμή τιμές διάστημα πεδίο ορισμού
ευθεία εφαπτομένη κλίση κύκλος κύκλου κέντρο ακτίνα παραβολή έλλειψη υπερβολή εστία εστίες κορυφή άξονα άξονας κάθετη κάθετες παράλληλη παράλληλες απόσταση διάνυσμα διανύσματα γωνία γωνίας εμβαδόν μήκος ύψος πλευρά
όριο όρια μορφή ασύμπτωτη κατακόρυφη οριζόντια πλάγια ολοκλήρωμα μέση μέσος όρος όροι διάμεσος εύρος διακύμανση απόκλιση πιθανότητα αριθμητική γεωμετρική πρόοδος διαφορά λόγος σύστημα σχέση επαλήθευση έλεγχος περίπτωση αλλιώς άτοπο
δίνεται δίνονται υπολογιστεί υπολογιστούν υπάρχει υπάρχουν επαληθεύει επαληθεύουν συναληθεύουν συναληθεύουμε περνά περνάει διέρχεται τέμνει εφάπτεται ημίτονο συνημίτονο λογάριθμος βάση εκθέτες εκθέτης πράξεις παρονομαστές παρονομαστή αριθμητή απαλοιφή`.split(/\s+/);
const flat = (s: string) => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
const ACCENTED = new Map(WORDS.map((w) => [flat(w), w]));

/** One letter alone: not a letter of a Greek word, but 2χ, βχ, ημχ and χημχ count. */
const alone = (c: string) => new RegExp(`(?<=^|[^α-ωά-ώΑ-ΩΆ-Ώ]|(?:^|[^α-ωά-ώΑ-ΩΆ-Ώ])(?:ημ|συν|εφ|σφ|[αβγδκλμνφω])|[^α-ωά-ώΑ-ΩΆ-Ώ]χ(?:ημ|συν|εφ|σφ))${c}(?=[^α-ωά-ώ]|$|(?:ημ|συν|εφ|σφ)(?:[^α-ωά-ώ]|[χθωφα](?![α-ωά-ώ])))`, 'gu');
const CHI = alone('χ'), YPS = alone('υ');
const CAPITAL = /(?<=^|[^\p{L}\\_]|(?<!\p{L})(?:ημ|συν|εφ|σφ|\\(?:sin|cos|tan|ln|log)|[αβγδκλμd]))X(?![\p{Script=Latin}_]|[^\P{L}ησε])/gu;
const FUNCTION = /^(\s*(?:Άρα\s+|άρα\s+)?)(Ημ|Συν|Εφ|Σφ|Ln|Log|Sin|Cos|Tan)(?=\s*(?:[xωθφαtyx²(\d]|\^)(?![α-ωά-ώ]))/u;
const NUMBER = /^\s*(\d{1,2})\s*[).]\s+(?=\S)/;

/** An exercise in t, y, z or ω alone is an exercise in x with another name. */
function other(given: string[], whole: string): string | null {
  if (/x|χ|X/.test(whole.replace(/\\[a-z]+/g, ''))) return null;
  const first = given.find((s) => /[=<>≤≥]/.test(s));
  if (!first) return null;
  const alone_ = [...new Set(first.replace(/\\[a-z]+|ημ|συν|εφ|σφ|sin|cos|tan|ln|log|sqrt|lim/gi, ' ').match(/\p{L}+/gu)?.filter((w) => w.length === 1 && !/^[fghPQeπηΔ]$/.test(w)) ?? [])];
  return alone_.length === 1 && /^[tyzωuwθφ]$/.test(alone_[0]) && new RegExp(`(?:\\d|[(\\s]|ημ|συν|εφ|^)${alone_[0]}`, 'u').test(first) ? alone_[0] : null;
}

export interface Typed { text: string; /** The words of a line as they were typed. */ back: (line: number, text: string) => string; /** The one unknown, when it is not called x. */ name: string | null }

export function typed(text: string): Typed {
  const given = text.split('\n');
  const whole = given.join('\n'), latin = /(?<![\p{L}\\])x(?!\p{L})/u.test(whole);
  // χ = υ·t is physics; υ = 2χ + 1 is a line. A random variable stays X.
  const why = !/(?<!\p{L})y(?!\p{L})/u.test(whole) && !/(?<!\p{Script=Latin})t(?!\p{Script=Latin})/u.test(whole) && given.some((s) => s.search(CHI) >= 0 && s.search(YPS) >= 0);
  const capital = !/(?<!\p{L})P\s*[([]\s*X\s*[=<>≤≥]|\bX\s*~|X[LCc](?!\p{L})|[A-Z]\d?X|X\d?[A-Z]/u.test(whole) && (latin || /(?<!\p{L})X\s*(?:\^|²|³|[-+=<>≤≥])|\dX/u.test(whole));
  const order = given.map((s) => Number(NUMBER.exec(s)?.[1] ?? 0)).filter(Boolean);
  const numbered = order.length > 1 && order.every((n, i) => n === i + 1);
  const low = /log[2-9]\s*\(/.test(whole);
  const marks = new Map<number, { letter?: string; why?: boolean; number?: string; low?: boolean; zone?: boolean; root?: boolean; ends?: boolean }>();
  let zone = '';
  const lines = given.map((s, i) => {
    const mark: { letter?: string; why?: boolean; number?: string; low?: boolean; zone?: boolean; root?: boolean; ends?: boolean } = {};
    let t = s;
    // log2(x − 6), log₂x: the base, not a factor.
    if (/log\s*[₂-₉]/.test(t)) { t = t.replace(/log\s*([₂-₉])/g, (_m, d: string) => `log_${d.normalize('NFKC')}`); mark.low = true; }
    if (low) t = t.replace(/log([2-9])(?=\s*[(xX])/g, 'log_$1');
    // ∫[1,2] f(x)dx, and [F(x)] από 1 έως 2.
    t = t.replace(/∫\s*\[\s*([^[\],;]+)\s*[,;]\s*([^[\],;]+)\s*\]/g, (_m, a: string, b: string) => { mark.zone = true; return `∫_{${a.trim()}}^{${b.trim()}}`; });
    const z = /∫\s*_\s*(\{[^{}]*\}|\S)\s*\^\s*(\{[^{}]*\}|\S)/.exec(t);
    if (z) zone = `_${z[1]}^${z[2]}`;
    if (zone) t = t.replace(/(\[[^[\]]*[xχ][^[\]]*\])\s*(?:από|απο|from)\s+(\S+)\s+(?:έως|εως|ως|μέχρι|to)\s+(\S+)\s*$/iu, (_m, f: string, a: string, b: string) => { mark.ends = true; return `${f}_{${a}}^{${b}}`; });
    if (zone && mark.ends === undefined && /^\s*(?:[A-ZΑ-Ω]\s*)?=\s*\[[^[\]]*[xχ][^[\]]*\]\s*$/u.test(t)) { t = t.trimEnd() + zone; mark.ends = false; }
    // «ρίζα Δ = 5».
    t = t.replace(/(?<!\p{L})ρ[ίι]ζα\s+(?=(?:Δ|\d+)\s*=)/u, () => { mark.root = true; return '√'; });
    if (numbered && NUMBER.test(t)) { mark.number = NUMBER.exec(t)![0]; t = t.slice(mark.number.length); }
    const plain = /(?<![\p{Script=Latin}\\])x(?!\p{Script=Latin})/u.test(t);
    if (t.includes('χ')) { const u = t.replace(CHI, 'x'); if (u !== t && !plain) mark.letter = 'χ'; t = u; }
    if (why) { const u = t.replace(YPS, 'y'); mark.why = u !== t; t = u; }
    if (capital) { const u = t.replace(CAPITAL, 'x'); if (u !== t && !plain && !mark.letter) mark.letter = 'X'; t = u; }
    t = t.replace(FUNCTION, (_, a: string, f: string) => a + f.toLowerCase());
    t = t.replace(/[α-ωΑ-Ω]{3,}/gu, (w, at: number, all: string) => {
      if (/[ά-ώΆ-Ώ]/.test(all[at - 1] ?? '') || /[ά-ώΆ-Ώ]/.test(all[at + w.length] ?? '')) return w;
      const a = ACCENTED.get(w[0].toLowerCase() + w.slice(1));
      return a ? (w[0] === w[0].toLowerCase() ? a : a[0].toUpperCase() + a.slice(1)) : w;
    });
    // «x = 2 η x = −3».
    t = t.replace(/(?<=[=<>≤≥≈∈][^=<>≤≥≈∈\p{L}]*[\d)\]²³x∞]\s*)(\s)η(\s)(?=\s*(?:[-+−√(\d]|\p{L}{1,3}[₀-₉\d]?\s*(?:[=<>≤≥≈∈]|\()|[^\s\p{L}]*x))/gu, '$1ή$2');
    if (Object.keys(mark).length) marks.set(i + 1, mark);
    return t;
  });
  const seen = new Set<number>(), name = other(lines, lines.join('\n'));
  const mine = name ? new RegExp(`(?<=^|[^\\p{L}\\\\]|(?<!\\p{L})(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan)|\\\\(?:ln|log|sin|cos|tan)\\s?)${name}(?!\\p{L})`, 'gu') : null;
  // Two letters side by side, zw or tω, are for the reader of formulas.
  const use = mine && lines.every((s) => !s.replace(mine, ' ').split(/[^\p{L}]+/u).some((w) => w.length === 2 && w.includes(name!))) ? mine : null;
  const usual = use ? lines.map((s) => s.replace(use, 'x')) : lines;
  return {
    text: usual.join('\n'), name: use ? name : null,
    back: (line, t0) => {
      const t = use ? t0.replace(/(?<=^|[^\p{L}\\]|(?<!\p{L})(?:ημ|συν|εφ|σφ|ln|log|sin|cos|tan))x(?!\p{L})/gu, name!) : t0;
      const m = marks.get(line);
      if (!m) return low ? t.replace(/log_([2-9])/g, 'log$1') : t;
      let s = m.low ? t.replace(/log_([2-9])/g, (_m, d: string) => `log${String.fromCharCode(0x2080 + Number(d))}`) : low ? t.replace(/log_([2-9])/g, 'log$1') : t;
      if (m.letter && !/\\/.test(s)) s = s.replace(/(?<!\p{Script=Latin})x(?!\p{Script=Latin})|(?<=\bd)x(?!\p{L})/gu, m.letter);
      if (m.why && !/\\/.test(s)) s = s.replace(/(?<!\p{Script=Latin})y(?!\p{Script=Latin})/gu, 'υ');
      if (m.zone) s = s.replace(/∫_\{([^{}]*)\}\^\{([^{}]*)\}/g, '∫[$1,$2]');
      if (m.ends) s = s.replace(/\]_\{([^{}]*)\}\^\{([^{}]*)\}/g, '] από $1 έως $2');
      if (m.ends === false) s = s.replace(/\]_(?:\{[^{}]*\}|\S)\^(?:\{[^{}]*\}|\S)/g, ']');
      if (m.root) s = s.replace('√', 'ρίζα ');
      if (m.number && !seen.has(line)) { seen.add(line); s = m.number.trimStart() + s; }
      return s;
    },
  };
}
