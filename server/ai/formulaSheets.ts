import { clean } from './exactWords';

/**
 * «Γράψε τις ταυτότητες», «τους κανόνες παραγώγισης», "write the laws of logarithms": the short lists every class copies.
 * They are the same each time, so they are written here once and checked by a test, not made up by an AI.
 */
interface Sheet { id: string; words: RegExp; el: string; en: string; lines: string[]; linesEn?: string[] }
export const SHEETS: Sheet[] = [
  { id: 'identities', el: 'Αξιοσημείωτες ταυτότητες', en: 'Algebraic identities',
    words: /^(?:(?:βασικ|αξιοσημειωτ|αλγεβρικ|γνωστ)(?:εσ|α) )*(?:αλγεβρικεσ )?ταυτοτητεσ$|^(?:(?:basic|common|algebraic|special) )*(?:identities|products)$/,
    lines: ['(a + b)^2 &= a^2 + 2ab + b^2', '(a - b)^2 &= a^2 - 2ab + b^2', 'a^2 - b^2 &= (a - b)(a + b)', '(a + b)^3 &= a^3 + 3a^2b + 3ab^2 + b^3', '(a - b)^3 &= a^3 - 3a^2b + 3ab^2 - b^3', 'a^3 + b^3 &= (a + b)(a^2 - ab + b^2)', 'a^3 - b^3 &= (a - b)(a^2 + ab + b^2)'] },
  { id: 'trig', el: 'Τριγωνομετρικές ταυτότητες', en: 'Trigonometric identities',
    words: /^(?:βασικεσ )?τριγωνομετρικ(?:εσ ταυτοτητεσ|ουσ τυπουσ)$|^(?:basic )?trig(?:onometric|onometry)? (?:identities|formulas)$/,
    lines: ['\\sin^2 x + \\cos^2 x &= 1', '\\tan x &= \\frac{\\sin x}{\\cos x},\\quad \\cot x = \\frac{\\cos x}{\\sin x}', '\\tan x \\cdot \\cot x &= 1', '\\cos^2 x &= \\frac{1}{1 + \\tan^2 x},\\quad \\sin^2 x = \\frac{\\tan^2 x}{1 + \\tan^2 x}'] },
  { id: 'double', el: 'Τύποι διπλασίου τόξου', en: 'Double-angle formulas',
    words: /^(?:τριγωνομετρικ\S+ )?(?:αριθμουσ|τυπουσ) (?:του )?(?:διπλασιου τοξου|τησ διπλασιασ γωνιασ|τησ γωνιασ 2 ?[aα])$|^double[- ]angle (?:formulas|identities)$/,
    lines: ['\\sin 2a &= 2\\sin a \\cos a', '\\cos 2a &= \\cos^2 a - \\sin^2 a', '&= 2\\cos^2 a - 1 = 1 - 2\\sin^2 a', '\\tan 2a &= \\frac{2\\tan a}{1 - \\tan^2 a}'] },
  { id: 'sums', el: 'Άθροισμα και διαφορά γωνιών', en: 'Sum and difference of angles',
    words: /^(?:τριγωνομετρικ\S+ )?(?:αριθμουσ|τυπουσ) (?:του )?αθροισματοσ(?: (?:και )?(?:τησ )?(?:διαφορασ))?(?: (?:των )?(?:δυο |2 )?γωνιων)?$|^(?:angle )?(?:sum|addition)(?: and difference)? (?:formulas|identities)$/,
    lines: ['\\sin(a \\pm b) &= \\sin a \\cos b \\pm \\cos a \\sin b', '\\cos(a \\pm b) &= \\cos a \\cos b \\mp \\sin a \\sin b', '\\tan(a \\pm b) &= \\frac{\\tan a \\pm \\tan b}{1 \\mp \\tan a \\tan b}'] },
  { id: 'rules', el: 'Κανόνες παραγώγισης', en: 'Rules of differentiation',
    words: /^(?:βασικουσ )?κανονεσ παραγωγισησ$|^(?:basic )?(?:rules of differentiation|differentiation rules|derivative rules)$/,
    lines: ["(f + g)' &= f' + g'", "(c \\cdot f)' &= c \\cdot f'", "(f \\cdot g)' &= f' g + f g'", "\\left(\\frac{f}{g}\\right)' &= \\frac{f' g - f g'}{g^2}", "\\big(f(g(x))\\big)' &= f'(g(x)) \\cdot g'(x)"] },
  { id: 'derivatives', el: 'Παράγωγοι βασικών συναρτήσεων', en: 'Derivatives of basic functions',
    words: /^(?:βασικεσ )?παραγωγουσ (?:των )?(?:βασικων |στοιχειωδων |γνωστων )?συναρτησεων$|^βασικεσ παραγωγουσ$|^(?:πινακα|τυπουσ) (?:των )?(?:βασικων )?παραγωγων$|^(?:basic|standard|common) derivatives$|^derivatives of (?:the )?(?:basic|standard|common|elementary) functions$/,
    lines: ["(c)' &= 0, & (x^{\\nu})' &= \\nu x^{\\nu - 1}", "(\\sqrt{x})' &= \\frac{1}{2\\sqrt{x}}, & \\left(\\frac{1}{x}\\right)' &= -\\frac{1}{x^2}", "(\\sin x)' &= \\cos x, & (\\cos x)' &= -\\sin x", "(\\tan x)' &= \\frac{1}{\\cos^2 x}, & (\\cot x)' &= -\\frac{1}{\\sin^2 x}", "(e^x)' &= e^x, & (a^x)' &= a^x \\ln a", "(\\ln x)' &= \\frac{1}{x}, & (\\ln |x|)' &= \\frac{1}{x}"] },
  { id: 'integrals', el: 'Βασικά ολοκληρώματα', en: 'Basic integrals',
    words: /^(?:τυπουσ (?:των )?)?βασικ(?:α|ων) ολοκληρωματ(?:α|ων)$|^ολοκληρωματα (?:των )?βασικων συναρτησεων$|^(?:πινακα|τυπουσ) (?:των )?(?:βασικων )?ολοκληρωματων$|^(?:basic|standard|common) integrals$/,
    lines: ['\\int x^a\\,dx &= \\frac{x^{a+1}}{a+1} + c,\\quad a \\ne -1', '\\int \\frac{1}{x}\\,dx &= \\ln|x| + c', '\\int e^x\\,dx &= e^x + c', '\\int \\sin x\\,dx &= -\\cos x + c', '\\int \\cos x\\,dx &= \\sin x + c', '\\int \\frac{1}{\\cos^2 x}\\,dx &= \\tan x + c'] },
  { id: 'logs', el: 'Ιδιότητες λογαρίθμων', en: 'Laws of logarithms',
    words: /^(?:βασικεσ )?ιδιοτητεσ (?:των )?λογαριθμων$|^(?:laws|rules|properties) of (?:the )?logarithms$|^log(?:arithm)? (?:laws|rules)$/,
    lines: ['\\ln(a \\cdot b) &= \\ln a + \\ln b', '\\ln\\frac{a}{b} &= \\ln a - \\ln b', '\\ln a^k &= k \\ln a', '\\ln e &= 1,\\quad \\ln 1 = 0', 'e^{\\ln a} &= a,\\quad \\ln e^x = x,\\quad a, b > 0'] },
  { id: 'powers', el: 'Ιδιότητες δυνάμεων', en: 'Laws of powers',
    words: /^(?:βασικεσ )?ιδιοτητεσ (?:των )?δυναμεων$|^(?:laws|rules|properties) of (?:the )?(?:powers|exponents|indices)$|^(?:exponent|index) (?:laws|rules)$/,
    lines: ['a^{\\mu} \\cdot a^{\\nu} &= a^{\\mu + \\nu}', '\\frac{a^{\\mu}}{a^{\\nu}} &= a^{\\mu - \\nu}', '(a^{\\mu})^{\\nu} &= a^{\\mu\\nu}', '(ab)^{\\nu} &= a^{\\nu} b^{\\nu}', '\\left(\\frac{a}{b}\\right)^{\\nu} &= \\frac{a^{\\nu}}{b^{\\nu}}', 'a^0 &= 1,\\quad a^{-\\nu} = \\frac{1}{a^{\\nu}},\\quad a \\ne 0'],
    linesEn: ['a^m \\cdot a^n &= a^{m + n}', '\\frac{a^m}{a^n} &= a^{m - n}', '(a^m)^n &= a^{mn}', '(ab)^n &= a^n b^n', '\\left(\\frac{a}{b}\\right)^n &= \\frac{a^n}{b^n}', 'a^0 &= 1,\\quad a^{-n} = \\frac{1}{a^n},\\quad a \\ne 0'] },
  { id: 'arithmetic', el: 'Αριθμητική πρόοδος', en: 'Arithmetic sequence',
    words: /^τυπουσ (?:τησ |για την )?αριθμητικησ? προοδου?$|^(?:formulas (?:of|for) (?:the |an )?)?arithmetic (?:sequence|progression) formulas$/,
    lines: ['a_{\\nu + 1} &= a_{\\nu} + \\omega', 'a_{\\nu} &= a_1 + (\\nu - 1)\\omega', 'S_{\\nu} &= \\frac{\\nu}{2}(a_1 + a_{\\nu}) = \\frac{\\nu}{2}\\left[2a_1 + (\\nu - 1)\\omega\\right]'],
    linesEn: ['a_{n + 1} &= a_n + d', 'a_n &= a_1 + (n - 1)d', 'S_n &= \\frac{n}{2}(a_1 + a_n) = \\frac{n}{2}\\left[2a_1 + (n - 1)d\\right]'] },
  { id: 'geometric', el: 'Γεωμετρική πρόοδος', en: 'Geometric sequence',
    words: /^τυπουσ (?:τησ |για την )?γεωμετρικησ? προοδου?$|^geometric (?:sequence|progression) formulas$/,
    lines: ['a_{\\nu + 1} &= a_{\\nu} \\cdot \\lambda', 'a_{\\nu} &= a_1 \\cdot \\lambda^{\\nu - 1}', 'S_{\\nu} &= a_1 \\frac{\\lambda^{\\nu} - 1}{\\lambda - 1},\\quad \\lambda \\ne 1'],
    linesEn: ['a_{n + 1} &= a_n \\cdot r', 'a_n &= a_1 \\cdot r^{n - 1}', 'S_n &= a_1 \\frac{r^n - 1}{r - 1},\\quad r \\ne 1'] },
  { id: 'motion', el: 'Ευθύγραμμη ομαλά επιταχυνόμενη κίνηση', en: 'Motion with constant acceleration',
    words: /^(?:εξισωσεισ|τυπουσ) (?:τησ )?(?:ευθυγραμμησ )?ομαλα επιταχυνομενησ(?: κινησησ)?$|^(?:equations of motion|suvat equations|kinematic equations)$/,
    lines: ['\\upsilon &= \\upsilon_0 + a\\,t', '\\Delta x &= \\upsilon_0 t + \\tfrac{1}{2} a\\,t^2', '\\upsilon^2 &= \\upsilon_0^2 + 2a\\,\\Delta x'],
    linesEn: ['v &= v_0 + a\\,t', '\\Delta x &= v_0 t + \\tfrac{1}{2} a\\,t^2', 'v^2 &= v_0^2 + 2a\\,\\Delta x'] },
];
const ASKS = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )*(?:γραψ(?:ε|εισ|τε)|βαλ(?:ε|τε)|δειξ(?:ε|τε)|θυμισε|υπενθυμισε|δωσε|σημειωσε|write|put|show|give|list|remind)(?: (?:μου|μασ|τουσ|me|us|them))?(?: (?:up|down))? (?:ολεσ |ολουσ |ολα |all )?(?:(?:τισ|τουσ|τα|τον|the) )?/;

/** The list by its name, as the AI or the teacher says it. */
export function sheetNamed(name: string, el: boolean): { latex: string; label: string } | null {
  const t = clean(name).replace(/(?: (?:στον πινακα|στη διαφανεια|on the board|on the slide))+$/, '').replace(/^(?:τισ|τουσ|τα|τον|οι|η|the) /, '');
  const s = SHEETS.find((x) => x.words.test(t));
  if (!s) return null;
  const letters = (x: string) => (el ? x.replace(/\\[a-zA-Z]+|[ab]/g, (m) => (m === 'a' ? '\\alpha ' : m === 'b' ? '\\beta ' : m)).replace(/ (?=[}^_)])/g, '') : x);
  return { latex: `\\begin{aligned} ${((!el && s.linesEn) || s.lines).map(letters).join(' \\\\ ')} \\end{aligned}`, label: el ? s.el : s.en };
}
export function sheetSaid(raw: string, el: boolean): { latex: string; label: string } | null {
  const t = clean(raw), m = ASKS.exec(t);
  return m ? sheetNamed(t.slice(m[0].length), el) : null;
}
