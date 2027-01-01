import { loud } from '../../shared/lab/program';
import type { ProgramLang } from '../../shared/lab/program';
import { written, type ProgramForm, type Ready } from './readyPrograms';

/** What is asked of arrays in Γ΄ Λυκείου: sums by rows and columns, the diagonal, counting, turning round. All are run by tests/arraysAndLists.test.ts. */
interface Made { name: string; ints: string; reals?: string; logic?: string; core: string; python: string; more?: string; gives?: string }
interface Size { r: number | null; c: number | null }

const PY2 = 'a = [[5, 8, 3, 1], [12, 7, 10, 2], [4, 9, 6, 11]]\n', PY3 = 'a = [[5, 8, 3], [12, 7, 10], [4, 9, 6]]\n', PY1 = 'a = [5, 8, 3, 12, 7]\n';
type By = 'sum' | 'mean' | 'max' | 'min';
/** For each row, or for each column. */
const each = (by: By, rows: boolean): Made => {
  const [out, inn, N, M] = rows ? ['i', 'j', 'Ν', 'Μ'] : ['j', 'i', 'Μ', 'Ν'], first = rows ? 'Α[i, 1]' : 'Α[1, j]', most = by === 'max' ? 'μέγιστος' : 'ελάχιστος', op = by === 'max' ? '>' : '<', add = by === 'sum' || by === 'mean';
  const name = `${{ sum: 'Άθροισμα', mean: 'Μέσος_όρος', max: 'Μέγιστο', min: 'Ελάχιστο' }[by]}_${rows ? 'γραμμών' : 'στηλών'}`;
  const inner = add ? `Σ ← 0\nΓια ${inn} από 1 μέχρι ${M}\nΣ ← Σ + Α[i, j]\nΤέλος_επανάληψης\n${by === 'mean' ? `ΜΟ ← Σ / ${M}\nΕμφάνισε ΜΟ` : 'Εμφάνισε Σ'}`
    : `${most} ← ${first}\nΓια ${inn} από 2 μέχρι ${M}\nΑν Α[i, j] ${op} ${most} τότε\n${most} ← Α[i, j]\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε ${most}`;
  const over = rows ? 'for row in a:\n' : 'for j in range(len(a[0])):\n    column = [row[j] for row in a]\n', it = rows ? 'row' : 'column';
  return { name, ints: add ? 'i, j, Σ' : `i, j, ${most}`, ...(by === 'mean' ? { reals: 'ΜΟ' } : {}), core: `Για ${out} από 1 μέχρι ${N}\n${inner}\nΤέλος_επανάληψης`, python: `${PY2}${over}    print(${by === 'mean' ? `sum(${it}) / len(${it})` : `${by}(${it})`})` };
};
const whole = (by: By): Made => {
  const most = by === 'max' ? 'μέγιστος' : 'ελάχιστος', op = by === 'max' ? '>' : '<', add = by === 'sum' || by === 'mean';
  return add
    ? { name: by === 'mean' ? 'Μέσος_όρος_πίνακα' : 'Άθροισμα_πίνακα', ints: 'i, j, Σ', ...(by === 'mean' ? { reals: 'ΜΟ' } : {}), core: `Σ ← 0\nΓια i από 1 μέχρι Ν\nΓια j από 1 μέχρι Μ\nΣ ← Σ + Α[i, j]\nΤέλος_επανάληψης\nΤέλος_επανάληψης\n${by === 'mean' ? 'ΜΟ ← Σ / (Ν * Μ)\nΕμφάνισε ΜΟ' : 'Εμφάνισε Σ'}`, python: `${PY2}total = 0\nfor row in a:\n    for x in row:\n        total = total + x\nprint(${by === 'mean' ? 'total / (len(a) * len(a[0]))' : 'total'})` }
    : { name: by === 'max' ? 'Μέγιστο_πίνακα' : 'Ελάχιστο_πίνακα', ints: `i, j, ${most}, γραμμή, στήλη`, core: `${most} ← Α[1, 1]\nγραμμή ← 1\nστήλη ← 1\nΓια i από 1 μέχρι Ν\nΓια j από 1 μέχρι Μ\nΑν Α[i, j] ${op} ${most} τότε\n${most} ← Α[i, j]\nγραμμή ← i\nστήλη ← j\nΤέλος_αν\nΤέλος_επανάληψης\nΤέλος_επανάληψης\nΕμφάνισε ${most}, γραμμή, στήλη`, python: `${PY2}m = a[0][0]\nfor row in a:\n    for x in row:\n        if x ${op} m:\n            m = x\nprint(m)` };
};
const diagonal = (main: boolean): Made => ({
  name: main ? 'Κύρια_διαγώνιος' : 'Δευτερεύουσα_διαγώνιος', ints: 'i, Σ', core: `Σ ← 0\nΓια i από 1 μέχρι Ν\nΣ ← Σ + Α[i, ${main ? 'i' : 'Ν + 1 - i'}]\nΤέλος_επανάληψης\nΕμφάνισε Σ`,
  python: `${PY3}total = 0\nfor i in range(len(a)):\n    total = total + a[i][${main ? 'i' : 'len(a) - 1 - i'}]\nprint(total)`,
});
const aboveMean = (above: boolean): Made => ({
  name: above ? 'Πάνω_από_τον_μέσο_όρο' : 'Κάτω_από_τον_μέσο_όρο', ints: 'i, Σ, πλήθος', reals: 'ΜΟ',
  core: `Σ ← 0\nΓια i από 1 μέχρι Ν\nΣ ← Σ + Α[i]\nΤέλος_επανάληψης\nΜΟ ← Σ / Ν\nπλήθος ← 0\nΓια i από 1 μέχρι Ν\nΑν Α[i] ${above ? '>' : '<'} ΜΟ τότε\nπλήθος ← πλήθος + 1\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε πλήθος`,
  python: `${PY1}mean = sum(a) / len(a)\ncount = 0\nfor x in a:\n    if x ${above ? '>' : '<'} mean:\n        count = count + 1\nprint(count)`,
});
const counted = (name: string, test: string, py: string, more?: string): Made => ({
  name, ints: `i, ${more ? `${more}, ` : ''}πλήθος`, ...(more ? { more } : {}), core: `πλήθος ← 0\nΓια i από 1 μέχρι Ν\nΑν ${test} τότε\nπλήθος ← πλήθος + 1\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε πλήθος`,
  python: `${PY1}${more ? 'key = int(input())\n' : ''}count = 0\nfor x in a:\n    if ${py}:\n        count = count + 1\nprint(count)`,
});
const TIMES_IN = counted('Πλήθος_εμφανίσεων', 'Α[i] = key', 'x == key', 'key');
const KINDS: Record<string, Made> = {
  αρτι: counted('Πλήθος_άρτιων', 'Α[i] mod 2 = 0', 'x % 2 == 0'), περιττ: counted('Πλήθος_περιττών', 'Α[i] mod 2 = 1', 'x % 2 == 1'),
  θετικ: counted('Πλήθος_θετικών', 'Α[i] > 0', 'x > 0'), αρνητικ: counted('Πλήθος_αρνητικών', 'Α[i] < 0', 'x < 0'), μηδεν: counted('Πλήθος_μηδενικών', 'Α[i] = 0', 'x == 0'),
};
const REVERSE: Made = {
  name: 'Αντιστροφή_πίνακα', ints: 'i, temp', gives: 'Α', core: 'Για i από 1 μέχρι Ν div 2\ntemp ← Α[i]\nΑ[i] ← Α[Ν + 1 - i]\nΑ[Ν + 1 - i] ← temp\nΤέλος_επανάληψης', python: `${PY1}n = len(a)\nfor i in range(n // 2):\n    a[i], a[n - 1 - i] = a[n - 1 - i], a[i]\nprint(a)`,
};
const IS_SORTED: Made = {
  name: 'Έλεγχος_ταξινόμησης', ints: 'i', logic: 'ταξινομημένος', core: "ταξινομημένος ← αληθής\ni ← 1\nΌσο i < Ν και ταξινομημένος = αληθής επανάλαβε\nΑν Α[i] > Α[i + 1] τότε\nταξινομημένος ← ψευδής\nΤέλος_αν\ni ← i + 1\nΤέλος_επανάληψης\nΑν ταξινομημένος = αληθής τότε\nΕμφάνισε 'Ταξινομημένος'\nΑλλιώς\nΕμφάνισε 'Όχι ταξινομημένος'\nΤέλος_αν",
  python: `${PY1}is_sorted = True\nfor i in range(len(a) - 1):\n    if a[i] > a[i + 1]:\n        is_sorted = False\nprint(is_sorted)`,
};

/** Of an array with one dimension. */
const single = (by: By): Made => {
  const most = by === 'max' ? 'μέγιστος' : 'ελάχιστος', op = by === 'max' ? '>' : '<';
  return by === 'sum' || by === 'mean'
    ? { name: by === 'mean' ? 'Μέσος_όρος_πίνακα' : 'Άθροισμα_πίνακα', ints: 'i, Σ', ...(by === 'mean' ? { reals: 'ΜΟ' } : {}), core: `Σ ← 0\nΓια i από 1 μέχρι Ν\nΣ ← Σ + Α[i]\nΤέλος_επανάληψης\n${by === 'mean' ? 'ΜΟ ← Σ / Ν\nΕμφάνισε ΜΟ' : 'Εμφάνισε Σ'}`, python: `${PY1}total = 0\nfor x in a:\n    total = total + x\nprint(${by === 'mean' ? 'total / len(a)' : 'total'})` }
    : { name: by === 'max' ? 'Μέγιστος_πίνακα' : 'Ελάχιστος_πίνακα', ints: `i, θέση, ${most}`, core: `${most} ← Α[1]\nθέση ← 1\nΓια i από 2 μέχρι Ν\nΑν Α[i] ${op} ${most} τότε\n${most} ← Α[i]\nθέση ← i\nΤέλος_αν\nΤέλος_επανάληψης\nΕμφάνισε ${most}, θέση`, python: `${PY1}m = a[0]\nposition = 0\nfor i in range(1, len(a)):\n    if a[i] ${op} m:\n        m = a[i]\n        position = i\nprint(m, position)` };
};

/** As an algorithm it is given whole; in ΓΛΩΣΣΑ it is declared with its size and read one by one. */
function ready(m: Made, size: Size, read: boolean): Ready {
  const two = /Α\[[^\]]*, /.test(m.core), square = two && !m.core.includes('Μ'), set = (r: number | null, c: number | null) => (s: string) => s.replace(/(?<![\p{L}_])([ΝΜ])(?![\p{L}_])/gu, (_, x: string) => String((x === 'Ν' ? r : c) ?? x)).replace(/(?<![\d, \]])(\d+) \+ 1 - i/g, (_, n: string) => `${Number(n) + 1} - i`);
  const reading = two ? `Για i από 1 μέχρι Ν\nΓια j από 1 μέχρι ${square ? 'Ν' : 'Μ'}\nΔιάβασε Α[i, j]\nΤέλος_επανάληψης\nΤέλος_επανάληψης\n` : 'Για i από 1 μέχρι Ν\nΔιάβασε Α[i]\nΤέλος_επανάληψης\n';
  const r = size.r ?? (two ? 3 : 5), c = square ? r : size.c ?? 4, shape = two ? `Α[${r}, ${c}]` : `Α[${r}]`, asks = m.more ? `Διάβασε ${m.more}\n` : '', shows = m.gives ? '\nΓια i από 1 μέχρι Ν\nΕμφάνισε Α[i]\nΤέλος_επανάληψης' : '';
  const ints = square && !/(?:^|, )j(?:,|$)/.test(m.ints) ? m.ints.replace(/^i/, 'i, j') : m.ints;
  const program = `ΠΡΟΓΡΑΜΜΑ ${m.name}\nΜΕΤΑΒΛΗΤΕΣ\nΑΚΕΡΑΙΕΣ: ${shape}, ${ints}\n${m.reals ? `ΠΡΑΓΜΑΤΙΚΕΣ: ${m.reals}\n` : ''}${m.logic ? `ΛΟΓΙΚΕΣ: ${m.logic}\n` : ''}ΑΡΧΗ\n${set(r, c)(reading + asks + m.core + shows).replace(/Εμφάνισε/g, 'Γράψε').split('\n').map(loud).join('\n')}\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;
  // Said with its size, the algorithm has the numbers; read by itself, it needs no «Δεδομένα».
  const its = size.r ? set(r, c) : (s: string) => s;
  return read && size.r
    ? { name: m.name, vars: {}, body: its(reading + asks + m.core + shows), program, python: m.python }
    : { name: m.name, vars: {}, arrays: { given: 'Α', ...(two && !square ? { more: ['Μ', m.more].filter(Boolean).join(', ') } : m.more ? { more: m.more } : {}), ...(m.gives ? { gives: m.gives } : {}) }, body: m.core, program, python: m.python };
}

const FIND = '(?:βρισκει|βρει|βρισκουμε|υπολογιζει|υπολογισει|υπολογιζουμε|εμφανιζει|εμφανισει|τυπωνει|γραφει|μετρα(?:ει)?|μετρησει|δινει|λεει|ελεγχει|ελεγξει|δειχνει)', OF_ARRAY = '(?: (?:του|ενοσ|σε|στον|απο|μεσα σε)(?: εναν?| καθε)?(?: (?:δισδιαστατου?|διδιαστατου?|τετραγωνικου?|μονοδιαστατου?|αριθμητικου))?(?: πινακα)(?: ακεραιων| αριθμων| πραγματικων)?(?: [α-ωa-z])?)?';
const EACH = '(?: (?:των )?(?:στοιχειων|αριθμων|τιμων))?(?: (?:για|κατα|ανα|τησ|των|σε|απο))?(?: (?:την|τη|καθε|τισ|ολων των))?';
const BYS: Array<[RegExp, By]> = [[/^αθροισμα(?:τα|τοσ)?$/, 'sum'], [/^(?:μεσο(?:υσ|υ|ι|σ)? ορο(?:υσ|υ|ι|σ)?|μεση τιμη)$/, 'mean'], [/^(?:μεγιστ\S*|μεγαλυτερ\S*)(?: (?:στοιχειο|τιμη|αριθμο))?$/, 'max'], [/^(?:ελαχιστ\S*|μικροτερ\S*)(?: (?:στοιχειο|τιμη|αριθμο))?$/, 'min']];

/** «Το άθροισμα κάθε γραμμής ενός πίνακα 3 επί 4», «πόσα στοιχεία είναι πάνω από τον μέσο όρο»: folded, numbers as digits. */
export function arrayProgram(said: string, form: ProgramForm): { text: string; code: ProgramLang } | null {
  const m = madeFor(said);
  return m && written(ready(m.made, m.size, m.read), form);
}
function madeFor(said: string): { made: Made; size: Size; read: boolean } | null {
  let t = ` ${said} `.replace(/ (?:διπλα|απο κατω|σε γλωσσα|στη γλωσσα) $/, ' ');
  const dims = / (\d+) ?(?:επι|x|χ|×) ?(\d+)(?= )/.exec(t) ?? / (?:με )?(\d+) γραμμεσ και (\d+) στηλεσ(?= )/.exec(t), one = dims ? null : / (?:με )?(\d+) (?:θεσεων|θεσεισ|στοιχειων|στοιχεια)(?= )/.exec(t);
  const size: Size = { r: dims ? Number(dims[1]) : one ? Number(one[1]) : null, c: dims ? Number(dims[2]) : null };
  if ([size.r, size.c].some((n) => n !== null && (n < 2 || n > 100))) return null;
  const cut = dims ?? one;
  if (cut) t = t.replace(cut[0], ' ');
  const two = Boolean(dims) || /δι[σδ]?διαστατ|τετραγωνικ/.test(t);
  t = t.replace(/\s+/g, ' ').trim().replace(/^(?:που (?:να |θα )?|το οποιο (?:να )?|ο οποιοσ (?:να )?|για να |για |πωσ |να )/, '');
  const gets = /^(?:διαβαζει|δεχεται|παιρνει|διαβασει)(?: (?:τα στοιχεια|τισ τιμεσ))?(?: (?:εναν?|ενοσ|του|τον))?(?: (?:δισδιαστατου?|διδιαστατου?|τετραγωνικου?|μονοδιαστατου?))? πινακα(?: ακεραιων| αριθμων| πραγματικων)?(?: [α-ωa-z])?,? και (?:να |μετα )?/.exec(t);
  if (gets) t = t.slice(gets[0].length);
  t = t.replace(new RegExp(`^${FIND} (?:αν (?=ειναι|ενασ|ο ))?`), '').replace(/^(?:την |τη )?(?:ευρεσησ?|υπολογισμου?|εμφανισησ?|καταμετρησησ?) /, '').replace(/^(?:το |τον |τη |την |τα |τουσ |τησ |του |των |τισ )/, '');
  const make = (made: Made) => ({ made, size, read: Boolean(gets) });
  const by = new RegExp(`^(.+?)(?: στοιχειου)?${EACH} (γραμμ|στηλ)(?:η|ησ|εσ|ων)(?: ξεχωριστα)?${OF_ARRAY}$`).exec(t), what = by && BYS.find(([re]) => re.test(by[1]))?.[1];
  if (by) return what ? make(each(what, by[2] === 'γραμμ')) : null;
  const square = !dims || dims[1] === dims[2];
  const dia = new RegExp(`^αθροισμα(?:τοσ)?(?: των στοιχειων)? (?:τησ |στην? )?(?:(κυριασ?|πρωτευουσασ?|δευτερευουσασ?) )?διαγωνιο[συ]?${OF_ARRAY}$`).exec(t);
  if (dia) return square ? make(diagonal(!/^δευτ/.test(dia[1] ?? ''))) : null;
  if (!/πινακ/.test(t) && !gets && !/στοιχει/.test(t)) return null;
  const all = new RegExp(`^(.+?)(?: (?:ολων )?(?:των )?(?:στοιχειων|τιμων|αριθμων))?${OF_ARRAY}$`).exec(t), over = all && BYS.find(([re]) => re.test(all[1]))?.[1];
  if (over) return /πινακ/.test(t) || gets ? make(two ? whole(over) : single(over)) : null;
  if (two) return null;
  const above = new RegExp(`^(?:ποσα|ποσοι|ποσεσ|(?:το )?πληθοσ)(?: (?:των |απο τα )?(?:στοιχει(?:α|ων)|αριθμοι|τιμεσ))?(?: που)?(?: (?:του|ενοσ) πινακα)? (?:ειναι|εχουν|ξεπερνουν) (πανω|μεγαλυτερ\\S+|κατω|μικροτερ\\S+|τον|τη)(?: απο)?(?: (?:τον|τη))? ?(?:μεσο ορο|μεση τιμη)(?: τουσ| του)?${OF_ARRAY}$`).exec(t);
  if (above) return make(aboveMean(!/^(?:κατω|μικρ)/.test(above[1])));
  if (new RegExp(`^(?:ποσεσ φορεσ (?:υπαρχει|εμφανιζεται|βρισκεται)|πληθοσ (?:των )?εμφανισεων|συχνοτητα) ?(?:ενασ αριθμοσ|ενοσ αριθμου|μια τιμη|μιασ τιμησ|ενα στοιχειο|ενοσ στοιχειου|ο αριθμοσ)?${OF_ARRAY}$`).test(t)) return make(TIMES_IN);
  const kind = new RegExp(`^(?:ποσ(?:α|οι|ουσ)|πληθοσ)(?: (?:των |στοιχει(?:α|ων) |αριθμ(?:οι|ων) |ειναι ))*(αρτι|περιττ|θετικ|αρνητικ|μηδεν)\\p{L}*(?: (?:ειναι|εχει|υπαρχουν|στοιχει(?:α|ων)|αριθμ(?:οι|ων|ουσ)))*${OF_ARRAY}$`, 'u').exec(t);
  if (kind) return make(KINDS[kind[1]]);
  if (/^(?:αντιστροφησ?|αντιστρεφει|αντιστρεψει|αντιστρεφουμε)(?: (?:των |τα |τη σειρα των |τισ θεσεισ των )?(?:στοιχειων|στοιχεια))?(?: (?:του|ενοσ|εναν?|τον))?(?: μονοδιαστατου?)? πινακα$/.test(t)) return make(REVERSE);
  if (/^(?:αν )?(?:ενασ |ο |εναν? )?πινακασ? (?:ειναι )?ταξινομημενοσ?$/.test(t) || /^ελεγχο(?:σ|υ)? (?:για το )?αν (?:ενασ |ο )?πινακασ ειναι ταξινομημενοσ$/.test(t)) return make(IS_SORTED);
  return null;
}
const MADE: Made[] = [...(['sum', 'mean', 'max', 'min'] as const).flatMap((b) => [each(b, true), each(b, false), whole(b), single(b)]), diagonal(true), diagonal(false), aboveMean(true), aboveMean(false), TIMES_IN, ...Object.values(KINDS), REVERSE, IS_SORTED];
export const everyArray = (): Ready[] => MADE.map((m) => ready(m, { r: null, c: null }, false));
/** The same ones, told to read an array of a size that was said. */
export const everyArrayRead = (): Ready[] => MADE.map((m) => ready(m, { r: 4, c: 4 }, true));
