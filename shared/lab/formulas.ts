/**
 * The formulas behind each experiment, the main one first: «γράψε τους τύπους του πειράματος», "write the formula of the
 * experiment". They follow the models the experiments run on (models.ts, models2.ts, the economics specs), with the letters of
 * the school books. Written once and checked by a test, not made up by an AI. An experiment without formulas is not here.
 */
type Line = string | { el: string; en: string };
const both = (el: string, en: string): Line => ({ el, en });

export const LAB_FORMULAS: Record<string, Line[]> = {
  motion: ['x &= x_0 + v_0 t + \\tfrac{1}{2} a t^2', 'v &= v_0 + a t', '\\Delta x &= x - x_0'],
  projectile: ['x &= v_0 \\cos\\theta \\cdot t', 'y &= h + v_0 \\sin\\theta \\cdot t - \\tfrac{1}{2} g t^2', 'v_x &= v_0 \\cos\\theta', 'v_y &= v_0 \\sin\\theta - g t'],
  freefall: ['y &= h + v_0 t - \\tfrac{1}{2} g t^2', 'v &= v_0 - g t', 'E &= m g y + \\tfrac{1}{2} m v^2'],
  incline: [both('B_x &= B \\sin\\varphi,\\quad B_y = B \\cos\\varphi', 'W_x &= W \\sin\\theta,\\quad W_y = W \\cos\\theta'), both('N &= B_y = m g \\cos\\varphi', 'N &= W_y = m g \\cos\\theta'), both('T_{\\text{στ,max}} &= \\mu_{\\text{σ}} N', 'f_{s,\\text{max}} &= \\mu_s N'), both('T_{\\text{ολ}} &= \\mu N', 'f_k &= \\mu_k N')],
  'circuit-builder': ['I &= \\frac{V}{R}', both('\\sum I_{\\text{εισ}} &= \\sum I_{\\text{εξ}}', '\\sum I_{\\text{in}} &= \\sum I_{\\text{out}}'), 'P &= V \\cdot I = I^2 R'],
  circuit: [both('I &= \\frac{E}{R_{\\text{ολ}} + r}', 'I &= \\frac{E}{R + r}'), both('R_{\\text{ολ}} &= R_1 + R_2 \\quad \\text{(σειρά)}', 'R &= R_1 + R_2 \\quad \\text{(series)}'), both('\\frac{1}{R_{\\text{ολ}}} &= \\frac{1}{R_1} + \\frac{1}{R_2} \\quad \\text{(παράλληλα)}', '\\frac{1}{R} &= \\frac{1}{R_1} + \\frac{1}{R_2} \\quad \\text{(parallel)}'), 'P &= I^2 R'],
  circular: [both('F_{\\text{κ}} &= \\frac{m v^2}{R}', 'F_c &= \\frac{m v^2}{R}'), 'v &= \\frac{2\\pi R}{T} = \\omega R', '\\omega &= \\frac{2\\pi}{T} = 2\\pi f'],
  orbit: ['v &= \\sqrt{\\frac{G M}{r}}', both('v_{\\text{δ}} &= \\sqrt{\\frac{2 G M}{r}}', 'v_{\\text{esc}} &= \\sqrt{\\frac{2 G M}{r}}'), 'T &= 2\\pi \\sqrt{\\frac{r^3}{G M}}'],
  gas: ['p V &= n R T', 'p &= \\frac{1}{3} \\frac{N m \\overline{v^2}}{V}', '\\tfrac{1}{2} m \\overline{v^2} &= \\tfrac{3}{2} k T'],
  charges: ['F &= k \\frac{|q_1 q_2|}{r^2}', 'E &= k \\frac{|q|}{r^2}', 'V &= k \\frac{q}{r}'],
  magnetic: ['F &= B |q| v \\sin\\varphi', 'R &= \\frac{m v}{B |q|}', 'T &= \\frac{2\\pi m}{B |q|}'],
  induction: ['\\Phi &= B A \\cos \\omega t', 'V &= N \\omega B A \\sin \\omega t', both('V_{\\text{εν}} &= \\frac{V_0}{\\sqrt{2}},\\quad V_0 = N \\omega B A', 'V_{\\text{rms}} &= \\frac{V_0}{\\sqrt{2}},\\quad V_0 = N \\omega B A')],
  carnot: ['e &= 1 - \\frac{T_c}{T_h}', 'e &= \\frac{W}{Q_h}', 'W &= Q_h - |Q_c|'],
  collision: ["m_1 v_1 + m_2 v_2 &= m_1 v_1' + m_2 v_2'", both("v_1' &= \\frac{m_1 - m_2}{m_1 + m_2} v_1 + \\frac{2 m_2}{m_1 + m_2} v_2 \\quad \\text{(ελαστική)}", "v_1' &= \\frac{m_1 - m_2}{m_1 + m_2} v_1 + \\frac{2 m_2}{m_1 + m_2} v_2 \\quad \\text{(elastic)}"), both('V &= \\frac{m_1 v_1 + m_2 v_2}{m_1 + m_2} \\quad \\text{(πλαστική)}', 'V &= \\frac{m_1 v_1 + m_2 v_2}{m_1 + m_2} \\quad \\text{(they stick)}')],
  oscillation: ['T &= 2\\pi \\sqrt{\\frac{m}{D}}', both('x &= A \\sin(\\omega t + \\varphi_0)', 'x &= A \\cos(\\omega t)'), 'E &= \\tfrac{1}{2} D A^2 = \\tfrac{1}{2} D x^2 + \\tfrac{1}{2} m v^2'],
  pendulum: ['T &= 2\\pi \\sqrt{\\frac{L}{g}}', 'f &= \\frac{1}{T}', 'v_{\\text{max}} &= \\sqrt{2 g L (1 - \\cos\\theta_0)}'],
  doppler: ['f_A &= \\frac{v \\pm v_A}{v \\mp v_S} \\, f_S', 'v &= \\lambda f'],
  rolling: [both('\\alpha_{\\text{cm}} &= \\frac{g \\sin\\varphi}{1 + \\lambda},\\quad I = \\lambda m R^2', 'a &= \\frac{g \\sin\\theta}{1 + k},\\quad I = k m R^2'), both('v_{\\text{cm}} &= \\omega R', 'v &= \\omega R'), both('K &= \\tfrac{1}{2} m v_{\\text{cm}}^2 + \\tfrac{1}{2} I \\omega^2', 'K &= \\tfrac{1}{2} m v^2 + \\tfrac{1}{2} I \\omega^2')],
  photoelectric: ['K_{\\text{max}} &= h f - \\phi', 'E &= h f = \\frac{h c}{\\lambda}', 'e V_0 &= K_{\\text{max}}'],
  waves: ['v &= \\lambda f', 'y &= A \\sin 2\\pi \\left( \\frac{t}{T} - \\frac{x}{\\lambda} \\right)', both('y &= 2A \\cos \\frac{2\\pi x}{\\lambda} \\, \\sin \\frac{2\\pi t}{T} \\quad \\text{(στάσιμο)}', 'y &= 2A \\cos \\frac{2\\pi x}{\\lambda} \\, \\sin \\frac{2\\pi t}{T} \\quad \\text{(standing)}')],
  refraction: ['n_1 \\sin\\theta_1 &= n_2 \\sin\\theta_2', '\\sin\\theta_{\\text{crit}} &= \\frac{n_2}{n_1},\\quad n_1 > n_2', 'n &= \\frac{c}{v}'],
  quadratic: [both('x_{1,2} &= \\frac{-\\beta \\pm \\sqrt{\\Delta}}{2\\alpha}', 'x_{1,2} &= \\frac{-b \\pm \\sqrt{\\Delta}}{2a}'), both('\\Delta &= \\beta^2 - 4\\alpha\\gamma', '\\Delta &= b^2 - 4ac'), both('K &\\left( -\\frac{\\beta}{2\\alpha},\\ -\\frac{\\Delta}{4\\alpha} \\right)', 'V &\\left( -\\frac{b}{2a},\\ -\\frac{\\Delta}{4a} \\right)')],
  transform: [both('g(x) &= \\alpha \\cdot f\\big(\\beta (x - \\gamma)\\big) + \\delta', 'g(x) &= a \\cdot f\\big(b (x - c)\\big) + d')],
  'unit-circle': ['\\sin^2 \\omega + \\cos^2 \\omega &= 1', '\\tan \\omega &= \\frac{\\sin \\omega}{\\cos \\omega}', '\\cot \\omega &= \\frac{\\cos \\omega}{\\sin \\omega}'],
  'linear-system': ['x &= \\frac{D_x}{D},\\quad y = \\frac{D_y}{D},\\quad D \\ne 0', both('D &= \\alpha_1 \\beta_2 - \\alpha_2 \\beta_1', 'D &= a_1 b_2 - a_2 b_1'), both('D_x &= \\gamma_1 \\beta_2 - \\gamma_2 \\beta_1', 'D_x &= c_1 b_2 - c_2 b_1'), both('D_y &= \\alpha_1 \\gamma_2 - \\alpha_2 \\gamma_1', 'D_y &= a_1 c_2 - a_2 c_1')],
  vectors: [both('\\vec{\\alpha} \\cdot \\vec{\\beta} &= |\\vec{\\alpha}| |\\vec{\\beta}| \\cos\\theta = x_1 x_2 + y_1 y_2', '\\vec{a} \\cdot \\vec{b} &= |\\vec{a}| |\\vec{b}| \\cos\\theta = x_1 x_2 + y_1 y_2'), both('|\\vec{\\alpha}| &= \\sqrt{x_1^2 + y_1^2}', '|\\vec{a}| &= \\sqrt{x_1^2 + y_1^2}'), both('\\vec{\\alpha} + \\vec{\\beta} &= (x_1 + x_2,\\ y_1 + y_2)', '\\vec{a} + \\vec{b} &= (x_1 + x_2,\\ y_1 + y_2)')],
  progressions: [both('\\alpha_{\\nu} &= \\alpha_1 + (\\nu - 1)\\omega,\\quad S_{\\nu} = \\frac{\\nu}{2}(\\alpha_1 + \\alpha_{\\nu})', 'a_n &= a_1 + (n - 1)d,\\quad S_n = \\frac{n}{2}(a_1 + a_n)'), both('\\alpha_{\\nu} &= \\alpha_1 \\lambda^{\\nu - 1},\\quad S_{\\nu} = \\alpha_1 \\frac{\\lambda^{\\nu} - 1}{\\lambda - 1}', 'a_n &= a_1 r^{n - 1},\\quad S_n = a_1 \\frac{r^n - 1}{r - 1}'), both('S_{\\infty} &= \\frac{\\alpha_1}{1 - \\lambda},\\quad |\\lambda| < 1', 'S_{\\infty} &= \\frac{a_1}{1 - r},\\quad |r| < 1')],
  conics: [both('x^2 + y^2 &= \\rho^2 \\quad \\text{(κύκλος)}', 'x^2 + y^2 &= r^2 \\quad \\text{(circle)}'), both('\\frac{x^2}{\\alpha^2} + \\frac{y^2}{\\beta^2} &= 1 \\quad \\text{(έλλειψη)}', '\\frac{x^2}{a^2} + \\frac{y^2}{b^2} &= 1 \\quad \\text{(ellipse)}'), both('y^2 &= 2px \\quad \\text{(παραβολή)}', 'y^2 &= 2px \\quad \\text{(parabola)}'), both('\\frac{x^2}{\\alpha^2} - \\frac{y^2}{\\beta^2} &= 1 \\quad \\text{(υπερβολή)}', '\\frac{x^2}{a^2} - \\frac{y^2}{b^2} &= 1 \\quad \\text{(hyperbola)}')],
  probability: ['P(A) &= \\frac{N(A)}{N(\\Omega)}', both('f_A &= \\frac{\\kappa}{\\nu}', 'f_A &= \\frac{k}{n}')],
  statistics: [both('\\bar{x} &= \\frac{x_1 + x_2 + \\dots + x_{\\nu}}{\\nu}', '\\bar{x} &= \\frac{x_1 + x_2 + \\dots + x_n}{n}'), both('s^2 &= \\frac{1}{\\nu} \\sum_{i=1}^{\\nu} (x_i - \\bar{x})^2', 's^2 &= \\frac{1}{n} \\sum_{i=1}^{n} (x_i - \\bar{x})^2'), 'CV &= \\frac{s}{|\\bar{x}|}'],
  derivative: ["f'(x_0) &= \\lim_{h \\to 0} \\frac{f(x_0 + h) - f(x_0)}{h}", "y - f(x_0) &= f'(x_0)(x - x_0)"],
  integral: [both("\\int_{\\alpha}^{\\beta} f(x)\\,dx &= F(\\beta) - F(\\alpha),\\quad F' = f", "\\int_{a}^{b} f(x)\\,dx &= F(b) - F(a),\\quad F' = f"), both('\\int_{\\alpha}^{\\beta} f(x)\\,dx &= \\lim_{\\nu \\to \\infty} \\sum_{\\kappa=1}^{\\nu} f(\\xi_{\\kappa})\\,\\Delta x,\\quad \\Delta x = \\frac{\\beta - \\alpha}{\\nu}', '\\int_{a}^{b} f(x)\\,dx &= \\lim_{n \\to \\infty} \\sum_{k=1}^{n} f(\\xi_k)\\,\\Delta x,\\quad \\Delta x = \\frac{b - a}{n}')],
  atom: ['A &= Z + N'],
  calorimetry: ['q &= m c \\, \\Delta T', '\\Delta H &= -\\frac{q}{n}', 'n &= \\frac{m}{M_r}'],
  solution: [both('C_1 V_1 &= C_2 V_2 \\quad \\text{(αραίωση)}', 'c_1 V_1 &= c_2 V_2 \\quad \\text{(dilution)}'), both('C_1 V_1 + C_2 V_2 &= C_{\\text{τ}} (V_1 + V_2) \\quad \\text{(ανάμειξη)}', 'c_1 V_1 + c_2 V_2 &= c (V_1 + V_2) \\quad \\text{(mixing)}'), both('C &= \\frac{n}{V}', 'c &= \\frac{n}{V}')],
  rate: ['v &= k [A]', '\\bar{v} &= -\\frac{\\Delta [A]}{\\Delta t}'],
  equilibrium: ['K_c &= \\frac{[\\mathrm{NO_2}]^2}{[\\mathrm{N_2O_4}]}'],
  'equilibrium-table': [both('K_c &= \\frac{[\\Gamma]^{\\gamma} [\\Delta]^{\\delta}}{[A]^{\\alpha} [B]^{\\beta}}', 'K_c &= \\frac{[C]^{c} [D]^{d}}{[A]^{a} [B]^{b}}')],
  'acid-table': ['K_a &= \\frac{[\\mathrm{H_3O^+}][\\mathrm{A^-}]}{[\\mathrm{HA}]}', 'K_a \\cdot K_b &= K_w', '\\mathrm{pH} &= -\\log [\\mathrm{H_3O^+}],\\quad \\mathrm{pH} + \\mathrm{pOH} = 14'],
  buffer: [both('\\mathrm{pH} &= \\mathrm{p}K_a + \\log \\frac{C_{\\text{βάσης}}}{C_{\\text{οξέος}}}', '\\mathrm{pH} &= \\mathrm{p}K_a + \\log \\frac{c_{\\text{base}}}{c_{\\text{acid}}}')],
  titration: [both('C_{\\text{οξ}} V_{\\text{οξ}} &= C_{\\text{β}} V_{\\text{β}}', 'c_a V_a &= c_b V_b'), '\\mathrm{pH} &= -\\log [\\mathrm{H_3O^+}]'],
  enzyme: ['v &= \\frac{v_{\\text{max}} [S]}{K_m + [S]}'],
  binary: [both('\\text{αριθμός} &= b_7 \\cdot 2^7 + b_6 \\cdot 2^6 + \\dots + b_1 \\cdot 2^1 + b_0 \\cdot 2^0', '\\text{number} &= b_7 \\cdot 2^7 + b_6 \\cdot 2^6 + \\dots + b_1 \\cdot 2^1 + b_0 \\cdot 2^0')],
  ppf: [both('\\text{ΚΕ}_{\\text{Χ}} &= \\left| \\frac{\\Delta\\text{Ψ}}{\\Delta\\text{Χ}} \\right|', '\\text{OC}_X &= \\left| \\frac{\\Delta Y}{\\Delta X} \\right|')],
  elasticity: ['E_D &= \\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P_1}{Q_1}', both('E_D &= \\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P_1 + P_2}{Q_1 + Q_2} \\quad \\text{(τόξου)}', 'E_D &= \\frac{\\Delta Q}{\\Delta P} \\cdot \\frac{P_1 + P_2}{Q_1 + Q_2} \\quad \\text{(arc)}'), both('\\Sigma\\Delta &= P \\cdot Q', '\\text{spending} &= P \\cdot Q')],
  demand: [both('Q_D &= \\alpha - \\beta P,\\quad \\alpha, \\beta > 0', 'Q_D &= a - b P,\\quad a, b > 0')],
  production: ['MP &= \\frac{\\Delta TP}{\\Delta L}', 'AP &= \\frac{TP}{L}'],
  costs: ['MC &= \\frac{\\Delta TC}{\\Delta Q}', 'AVC &= \\frac{VC}{Q},\\quad ATC = \\frac{TC}{Q}', 'TC &= FC + VC'],
  market: ['Q_D &= Q_S', both('\\text{έλλειμμα} &= Q_D - Q_S,\\quad \\text{πλεόνασμα} = Q_S - Q_D', '\\text{shortage} &= Q_D - Q_S,\\quad \\text{surplus} = Q_S - Q_D')],
  gdp: [both('\\text{πραγματικό ΑΕΠ} &= \\frac{\\text{ονομαστικό ΑΕΠ}}{\\text{δείκτης τιμών}} \\cdot 100', '\\text{real GDP} &= \\frac{\\text{nominal GDP}}{\\text{price index}} \\cdot 100')],
  labour: [both('\\text{πληθωρισμός} &= \\frac{\\Delta\\text{(δείκτης τιμών)}}{\\text{αρχικός δείκτης}} \\cdot 100\\%', '\\text{inflation} &= \\frac{\\Delta\\text{(price index)}}{\\text{first index}} \\cdot 100\\%'), both('\\text{ανεργία} &= \\frac{\\text{άνεργοι}}{\\text{εργατικό δυναμικό}} \\cdot 100\\%', '\\text{unemployment} &= \\frac{\\text{unemployed}}{\\text{labour force}} \\cdot 100\\%')],
};

/** One formula of the experiment, or all of them in even rows. Null: this experiment has none. */
/** The same for the ready simulations of the studio (`shared/sim/examples.ts`), with the letters on their sliders. */
export const STUDIO_FORMULAS: Record<string, Line[]> = {
  damped: [both("F_{\\text{αντ}} &= -b v", 'F_d &= -b v'), 'x &\\approx A_0 e^{-bt/2m} \\cos \\omega t', 'E &= \\tfrac{1}{2} k x^2 + \\tfrac{1}{2} m v^2'],
  drag: [both('m g - c v^2 &= m \\alpha', 'm g - c v^2 &= m a'), both('v_{\\text{ορ}} &= \\sqrt{\\frac{m g}{c}} \\quad (\\alpha = 0)', 'v_t &= \\sqrt{\\frac{m g}{c}} \\quad (a = 0)')],
  cooling: [both('\\theta &= \\theta_{\\text{δωμ}} + (\\theta_0 - \\theta_{\\text{δωμ}})\\, e^{-t/\\tau}', 'T &= T_a + (T_0 - T_a)\\, e^{-t/\\tau}'), both('t_{1/2} &= \\tau \\ln 2', 't_{1/2} &= \\tau \\ln 2')],
  capacitor: ['V_C &= E \\left( 1 - e^{-t/RC} \\right)', 'i &= \\frac{E}{R}\\, e^{-t/RC}', 'q &= C V_C'],
};

/** What each quantity is called (folded), the letter its formula starts with, and the experiments that have it: the same letter is another thing elsewhere. */
const QUANTITIES: Array<[RegExp, RegExp, string]> = [
  [/^(?:περιοδου|period)$/, /^T /, 'orbit magnetic oscillation pendulum'],
  [/^(?:συχνοτητασ|frequency)$/, /^f(?:_A)? /, 'pendulum doppler'],
  [/^(?:γωνιακησ (?:ταχυτητασ|συχνοτητασ)|κυκλικησ συχνοτητασ|angular (?:velocity|frequency|speed))$/, /^\\omega /, 'circular'],
  [/^(?:μεγιστησ ταχυτητασ|(?:maximum|max|top) (?:speed|velocity))$/, /^v_\{\\text\{max/, 'pendulum'],
  [/^(?:ταχυτητασ διαφυγησ|escape (?:speed|velocity))$/, /^v_\{\\text\{(?:δ|esc)/, 'orbit'],
  [/^(?:ταχυτητασ|speed|velocity)$/, /^v /, 'motion freefall circular orbit waves rate'],
  [/^(?:επιταχυνσησ|acceleration)$/, /^(?:a|\\alpha_)/, 'rolling'],
  [/^(?:κεντρομολου(?: δυναμησ)?|centripetal force)$/, /^F_/, 'circular'],
  [/^(?:δυναμησ|force)$/, /^F /, 'charges magnetic'],
  [/^(?:κινητικησ ενεργειασ|kinetic energy)$/, /^K/, 'rolling photoelectric'],
  [/^(?:(?:μηχανικησ |ολικησ )?ενεργειασ|(?:total |mechanical )?energy)$/, /^E /, 'freefall oscillation photoelectric'],
  [/^(?:ισχυοσ|power)$/, /^P /, 'circuit-builder circuit'],
  [/^(?:εντασησ(?: του ρευματοσ)?|ρευματοσ|current)$/, /^I /, 'circuit-builder circuit'],
  [/^(?:εντασησ(?: του(?: ηλεκτρικου)? πεδιου)?|(?:electric )?field(?: strength)?)$/, /^E /, 'charges'],
  [/^(?:δυναμικου|(?:electric )?potential)$/, /^V /, 'charges'],
  [/^(?:αποδοσησ|efficiency)$/, /^e /, 'carnot'],
  [/^(?:διακρινουσασ|discriminant)$/, /^\\Delta /, 'quadratic'],
  [/^(?:(?:μαγνητικησ )?ροησ|(?:magnetic )?flux)$/, /^\\Phi /, 'induction'],
  [/^(?:τασησ|voltage)$/, /^V /, 'induction'],
  [/^(?:ακτινασ|radius)$/, /^R /, 'magnetic'],
  [/^(?:μετατοπισησ|displacement)$/, /^\\Delta x/, 'motion'],
  [/^(?:θεσησ|απομακρυνσησ|position)$/, /^x /, 'motion oscillation'],
];

/** «Ο τύπος της περιόδου» while the pendulum is open: that one of the experiment's own formulas. null: it has none for it. */
export function formulaFor(labId: string, el: boolean, quantity: string): string | null {
  // «Για την περίοδο» like «της περιόδου».
  const of = quantity.split(' ').map((w) => w.replace(/(?<=[αη])$/, 'σ').replace(/ο$/, 'ου')).join(' ');
  const starts = QUANTITIES.find(([name, , labs]) => labs.split(' ').includes(labId) && (name.test(quantity) || name.test(of)))?.[1], all = starts && formulasOf(labId, el, true);
  if (!all) return null;
  const line = all.replace(/^\\begin\{aligned\} | \\end\{aligned\}$/g, '').split(' \\\\ ').find((l) => l.includes('&=') && starts.test(l));
  return line ? line.replace('&', '') : null;
}

export function formulasOf(labId: string, el: boolean, all: boolean): string | null {
  const lines = (labId.startsWith('studio:') ? STUDIO_FORMULAS[labId.slice(7)] ?? [] : Object.hasOwn(LAB_FORMULAS, labId) ? LAB_FORMULAS[labId] : []).map((l) => (typeof l === 'string' ? l : el ? l.el : l.en));
  if (!lines.length) return null;
  return all && lines.length > 1 ? `\\begin{aligned} ${lines.join(' \\\\ ')} \\end{aligned}` : lines[0].replace('&', '');
}
