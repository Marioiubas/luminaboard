/**
 * Formulas Λύκειο teachers ask for most, in Greek school notation and in English notation.
 * Used by the formula editor's templates and to answer "Lumina, write the formula for …"
 * instantly, without AI. `keys` are folded (lower case, no accents, ς → σ) words to match.
 */

export interface CommonFormula {
  id: string;
  name: { en: string; el: string };
  latex: { en: string; el: string };
  keys: string[];
}

export const COMMON_FORMULAS: CommonFormula[] = [
  {
    id: 'uniform-motion',
    name: { en: 'Uniform motion', el: 'Ευθύγραμμη ομαλή κίνηση' },
    latex: { en: 'x = v\\cdot t', el: 'x = υ\\cdot t' },
    keys: ['uniform motion', 'constant velocity', 'ευθυγραμμη ομαλη', 'ομαλη κινηση', 'ομαλησ κινησησ'],
  },
  {
    id: 'accelerated-motion',
    name: { en: 'Constant acceleration', el: 'Ομαλά επιταχυνόμενη κίνηση' },
    latex: {
      en: '\\begin{aligned} v &= v_0 + a t \\\\ x &= v_0 t + \\tfrac{1}{2} a t^2 \\end{aligned}',
      el: '\\begin{aligned} υ &= υ_0 + α t \\\\ x &= υ_0 t + \\tfrac{1}{2} α t^2 \\end{aligned}',
    },
    keys: ['constant acceleration', 'equations of motion', 'suvat', 'επιταχυνομενη', 'επιταχυνομενησ', 'εξισωσεισ κινησησ', 'εξισωση κινησησ', 'κινησησ', 'motion'],
  },
  {
    id: 'newton-2',
    name: { en: 'Newton’s second law', el: '2ος νόμος του Νεύτωνα' },
    latex: { en: '\\Sigma \\vec{F} = m\\vec{a}', el: '\\Sigma \\vec{F} = m\\vec{α}' },
    keys: ['newton s second', 'newtons second', 'second law', 'θεμελιωδησ νομοσ', 'θεμελιωδη νομο', '2οσ νομοσ', 'δευτεροσ νομοσ', 'δευτερο νομο', '2ο νομο', 'νευτωνα'],
  },
  {
    id: 'kinetic-energy',
    name: { en: 'Kinetic energy', el: 'Κινητική ενέργεια' },
    latex: { en: 'E_k = \\tfrac{1}{2} m v^2', el: 'K = \\tfrac{1}{2} m υ^2' },
    keys: ['kinetic energy', 'κινητικη ενεργεια', 'κινητικησ ενεργειασ'],
  },
  {
    id: 'potential-energy',
    name: { en: 'Gravitational potential energy', el: 'Βαρυτική δυναμική ενέργεια' },
    latex: { en: 'E_p = m g h', el: 'U = m g h' },
    keys: ['potential energy', 'δυναμικη ενεργεια', 'δυναμικησ ενεργειασ'],
  },
  {
    id: 'momentum',
    name: { en: 'Momentum', el: 'Ορμή' },
    latex: { en: '\\vec{p} = m\\vec{v}', el: '\\vec{p} = m\\vec{υ}' },
    keys: ['momentum', 'ορμη', 'ορμησ'],
  },
  {
    id: 'work',
    name: { en: 'Work of a constant force', el: 'Έργο σταθερής δύναμης' },
    latex: { en: 'W = F\\,x\\cos\\theta', el: 'W = F\\,x\\,\\συν θ' },
    keys: ['work done', 'work of a force', 'εργο', 'εργου'],
  },
  {
    id: 'horizontal-range',
    name: { en: 'Range of a horizontal launch', el: 'Βεληνεκές οριζόντιας βολής' },
    latex: { en: 'R = v_0\\sqrt{\\frac{2h}{g}}', el: 'R = υ_0\\sqrt{\\frac{2h}{g}}' },
    keys: ['horizontal range', 'projectile range', 'horizontal launch', 'horizontal projectile', 'βεληνεκεσ', 'οριζοντια βολη', 'οριζοντιασ βολησ'],
  },
  {
    id: 'free-fall',
    name: { en: 'Free fall', el: 'Ελεύθερη πτώση' },
    latex: { en: '\\begin{aligned} v &= g t \\\\ h &= \\tfrac{1}{2} g t^2 \\end{aligned}', el: '\\begin{aligned} υ &= g t \\\\ h &= \\tfrac{1}{2} g t^2 \\end{aligned}' },
    keys: ['free fall', 'ελευθερη πτωση', 'ελευθερησ πτωσησ'],
  },
  {
    id: 'circular',
    name: { en: 'Centripetal force', el: 'Κεντρομόλος δύναμη' },
    latex: { en: 'F_c = \\frac{m v^2}{R}', el: 'F_κ = \\frac{m υ^2}{R}' },
    keys: ['centripetal', 'κεντρομολο', 'κεντρομολοσ', 'κεντρομολου'],
  },
  {
    id: 'coulomb',
    name: { en: 'Coulomb’s law', el: 'Νόμος του Coulomb' },
    latex: { en: 'F = k\\frac{|q_1 q_2|}{r^2}', el: 'F = k\\frac{|q_1 q_2|}{r^2}' },
    keys: ['coulomb', 'κουλομπ'],
  },
  {
    id: 'ohm',
    name: { en: 'Ohm’s law', el: 'Νόμος του Ohm' },
    latex: { en: 'I = \\frac{V}{R}', el: 'I = \\frac{V}{R}' },
    keys: ['ohm', 'ωμ', 'ομ'],
  },
  {
    id: 'quadratic',
    name: { en: 'Quadratic formula', el: 'Λύσεις δευτεροβάθμιας' },
    latex: {
      en: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      el: 'x_{1,2} = \\frac{-β \\pm \\sqrt{Δ}}{2α}, \\quad Δ = β^2 - 4αγ',
    },
    keys: ['quadratic', 'δευτεροβαθμια', 'δευτεροβαθμιασ', 'διακρινουσα', 'διακρινουσασ'],
  },
  {
    id: 'pythagoras',
    name: { en: 'Pythagorean theorem', el: 'Πυθαγόρειο θεώρημα' },
    latex: { en: 'a^2 + b^2 = c^2', el: 'α^2 = β^2 + γ^2' },
    keys: ['pythagor', 'πυθαγορειο', 'πυθαγορειου'],
  },
  {
    id: 'law-of-cosines',
    name: { en: 'Law of cosines', el: 'Νόμος των συνημιτόνων' },
    latex: { en: 'c^2 = a^2 + b^2 - 2ab\\cos C', el: 'α^2 = β^2 + γ^2 - 2βγ\\,\\συν Α' },
    keys: ['law of cosines', 'cosines', 'cosine rule', 'cosine law', 'συνημιτονων'],
  },
  {
    id: 'law-of-sines',
    name: { en: 'Law of sines', el: 'Νόμος των ημιτόνων' },
    latex: { en: '\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2R', el: '\\frac{α}{\\ημ Α} = \\frac{β}{\\ημ Β} = \\frac{γ}{\\ημ Γ} = 2R' },
    keys: ['law of sines', 'sines', 'sine rule', 'sine law', 'ημιτονων'],
  },
  {
    id: 'distance',
    name: { en: 'Distance between two points', el: 'Απόσταση δύο σημείων' },
    latex: { en: 'd = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}', el: '(ΑΒ) = \\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}' },
    keys: ['distance formula', 'distance between two points', 'αποσταση δυο σημειων', 'αποστασησ δυο σημειων'],
  },
  {
    id: 'ideal-gas',
    name: { en: 'Ideal gas law', el: 'Καταστατική εξίσωση των αερίων' },
    latex: { en: 'P V = n R T', el: 'P V = n R T' },
    keys: ['ideal gas', 'ideal gases', 'καταστατικη', 'καταστατικησ', 'ιδανικων αεριων'],
  },
  {
    id: 'snell',
    name: { en: 'Snell’s law', el: 'Νόμος του Snell' },
    latex: { en: 'n_1\\sin\\theta_1 = n_2\\sin\\theta_2', el: 'n_1\\,\\ημ θ_1 = n_2\\,\\ημ θ_2' },
    keys: ['snell', 'σνελ'],
  },
  {
    id: 'wave-equation',
    name: { en: 'Wave equation', el: 'Θεμελιώδης εξίσωση της κυματικής' },
    latex: { en: 'v = \\lambda f', el: 'υ = λ f' },
    keys: ['wave equation', 'κυματικησ'],
  },
  {
    id: 'trig-identity',
    name: { en: 'Trigonometric identity', el: 'Τριγωνομετρική ταυτότητα' },
    latex: { en: '\\sin^2 x + \\cos^2 x = 1', el: '\\ημ^2 x + \\συν^2 x = 1' },
    keys: ['trigonometric identity', 'pythagorean identity', 'sin squared', 'τριγωνομετρικη ταυτοτητα', 'τριγωνομετρικησ ταυτοτητασ', 'βασικη ταυτοτητα'],
  },
  {
    id: 'derivative',
    name: { en: 'Derivative', el: 'Παράγωγος' },
    latex: { en: "f'(x) = \\lim_{h \\to 0}\\frac{f(x+h) - f(x)}{h}", el: "f'(x) = \\lim_{h \\to 0}\\frac{f(x+h) - f(x)}{h}" },
    keys: ['derivative', 'παραγωγοσ', 'παραγωγου'],
  },
];

/** Lower case, no accents, ς → σ, punctuation as spaces. */
export function foldForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ς/g, 'σ')
    .replace(/[’'`]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Words that only say "the formula of …", in either language. */
const JUST_NAMING =
  /^(?:τ(?:ο|ον|ου|ησ|ην|η|α|ων|ουσ|ισ)|η|ο|οι|για|απο|τυπο\S*|εξισωση\S*|σχεση|σχεσησ|νομο\S*|θεωρημα\S*|ορισμο\S*|στον|στο|πινακα|μασ|μου|ενοσ|μιασ|σωματοσ|the|a|an|of|for|in|on|board|formula|equation|law|theorem|rule|identity|definition|expression|s|object|body)$/;

/**
 * The common formula a short request names ("κινητικής ενέργειας", "the quadratic formula"), if it
 * asks for nothing more. `loose`: also when it says more, for when there is no AI to ask.
 */
export function findCommonFormula(request: string, opts: { loose?: boolean } = {}): CommonFormula | null {
  const q = ` ${foldForMatch(request)} `;
  if (!q.trim() || q.length > 90) return null;
  let best: { f: CommonFormula; len: number } | null = null;
  for (const f of COMMON_FORMULAS) {
    for (const key of f.keys) {
      // Short keys must match a whole word; longer ones may start a word ("pythagor…").
      const hit = key.length <= 3 ? q.includes(` ${key} `) : q.includes(` ${key}`);
      if (hit && (!best || key.length > best.len)) best = { f, len: key.length };
    }
  }
  if (!best) return null;
  if (opts.loose) return best.f;
  // Something more was asked for («παράγωγος ΤΟΥ ΗΜΙΤΟΝΟΥ», «ΣΧΕΣΗ ορμής ΚΑΙ ΔΥΝΑΜΗΣ», "CHANGE IN
  // momentum"): that is another formula, and a wrong one on the board is worse than a short wait.
  const words = new Set([...best.f.keys, foldForMatch(best.f.name.en), foldForMatch(best.f.name.el)].flatMap((k) => k.split(' ')));
  const extra = q
    .trim()
    .split(' ')
    .filter((w) => !JUST_NAMING.test(w) && ![...words].some((k) => w === k || (k.length > 3 && w.startsWith(k)) || (k.length > 5 && w.startsWith(k.slice(0, -2)))));
  return extra.length ? null : best.f;
}
