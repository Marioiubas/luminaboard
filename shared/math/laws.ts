import type { Say } from './lines';
import { chains, givens, level, numeral, tokens, value, type Chain } from './formula';

/**
 * The laws of physics and chemistry a Λύκειο student writes from memory. «Q = I·R·t» puts the right letters together in
 * the wrong way: every sum after it comes out, and the answer is wrong. A line is compared with a law only when it
 * names the same quantity and uses exactly the same letters, each once; a formula with other letters is another formula,
 * and nothing is said about it. Where two laws share their letters (T = 2π√(l/g) and T = mg do not, s = υt and the area
 * ½υt under a graph do), each of them is accepted.
 */
export interface Law { is: RegExp; name: string; by: string; tex: string; when?: RegExp; not?: RegExp; quiet?: true }
const L = (names: string, by: string, tex: string, more: Pick<Law, 'when' | 'not' | 'quiet'> = {}): Law => ({ is: new RegExp(`^(?:${names})$`, 'u'), name: names, by, tex, ...more });
const N = String.raw`(?:max|min|αρχ|τελ|πρ|μετ|κ|k|[1-9]|[ABΓΔ])?'*`;
const GAS = /αερι|ισοβαρ|ισοθερμ|ισοχωρ|αδιαβατ|θερμοδυναμ/;
export const SLOW = /επιβραδ|φρεν|σταματ/, FASTER = /επιταχυν|ηρεμια/, FALLS = /πτωση|αφην|πεφτ/, ROLL = /κυλ|στερε|ραβδ|δισκ|τροχ/, LOSS = /κυλ|τριβ|ραβδ|τροχ|στερε|αντιστασ|απωλ|νημα|αρχικη/;
export const LAWS: readonly Law[] = [
  // Motion.
  L(`v${N}`, 'a t', 'υ=αt'), L(`v${N}`, 'v0+a t', 'υ=υ_0+αt', { not: SLOW }), L(`v${N}`, 'v0-a t', 'υ=υ_0-αt', { when: SLOW }), L(`v${N}`, 'g t', 'υ=gt'), L(`v${N}`, 'v0+g t', 'υ=υ_0+gt', { quiet: true }), L(`v${N}`, 'v0-g t', 'υ=υ_0-gt', { quiet: true }),
  L('s|x|Δx|d|S', 'a t^2/2', 's=\\frac12αt^2'), L('s|x|Δx|d|S', 'v0 t+a t^2/2', 'Δx=υ_0t+\\frac12αt^2', { not: SLOW }), L('s|x|Δx|d|S', 'v0 t-a t^2/2', 'Δx=υ_0t-\\frac12αt^2', { when: SLOW }), L('h|H|y|Δy|s', 'g t^2/2', 'h=\\frac12gt^2'),
  L('h|H|y|hmax', 'v0^2/(2 g)', 'h=\\frac{υ_0^2}{2g}'), L('h|H|hmax', 'v^2/(2 g)', 'h=\\frac{υ^2}{2g}'), L(`v${N}`, '√(2 g h)', 'υ=\\sqrt{2gh}', { when: FALLS, not: LOSS }), L(`v${N}`, '√(2 g H)', 'υ=\\sqrt{2gH}', { when: FALLS, not: LOSS }), L(`t${N}`, '√(2 h/g)', 't=\\sqrt{\\frac{2h}{g}}'), L(`t${N}`, '√(2 H/g)', 't=\\sqrt{\\frac{2H}{g}}'),
  L('s|x|Δx|d', 'v^2/(2 a)', 's=\\frac{υ^2}{2α}'), L('s|x|Δx|d', 'v0^2/(2 a)', 's=\\frac{υ_0^2}{2α}'), L(`v${N}`, '√(2 a s)', 'υ=\\sqrt{2αs}'),
  L('s|x|Δx|d|S', 'v t', 's=υt', { quiet: true }), L('s|x|Δx|d|S', 'v t/2', 's=\\frac12υt', { quiet: true }), L(`v${N}`, 's/t', 'υ=\\frac{s}{t}'), L(`v${N}`, 'x/t', 'υ=\\frac{x}{t}'), L(`t${N}`, 's/v', 't=\\frac{s}{υ}'), L(`t${N}`, 'v/a', 't=\\frac{υ}{α}'), L('a', 'v/t', 'α=\\frac{Δυ}{Δt}'), L('a', 'Δv/Δt', 'α=\\frac{Δυ}{Δt}'),
  L('v|vολ|vτελ', '√(v0^2+vy^2)', 'υ=\\sqrt{υ_0^2+υ_y^2}', { when: /βολ|ριχν|εκτοξ/ }), L('v|vολ|vτελ', '√(vx^2+vy^2)', 'υ=\\sqrt{υ_x^2+υ_y^2}'), L('v|vολ|vτελ', '√(v0^2+2 g h)', 'υ=\\sqrt{υ_0^2+2gh}'),
  // Turns and time.
  L('T', 't/N', 'T=\\frac{t}{N}'), L('f', 'N/t', 'f=\\frac{N}{t}'), L('Vεν|Vrms', 'V/√(2)', 'V_{εν}=\\frac{V}{\\sqrt2}'), L('Iεν|Irms', 'I/√(2)', 'I_{εν}=\\frac{I}{\\sqrt2}'),
  // Forces, energy, power, momentum.
  L('F|ΣF|Fολ', 'm a', 'ΣF=mα'), L('a', 'F/m', 'α=\\frac{F}{m}'), L('w|B|W', 'm g', 'w=mg'), L('T|Tολ|Tρ|Fτρ|Tτρ', 'μ N', 'T=μN'), L('T|Tολ|Tρ|Fτρ|Tτρ', 'μ m g', 'T=μmg', { not: /κεκλιμεν/ }),
  L('K|K[12]|Kαρχ|Kτελ|Kmax|Eκιν|Eκ', 'm v^2/2', 'K=\\frac12mυ^2', { not: ROLL }), L('K|K[12]|Kστρ|Kγων', 'I ω^2/2', 'K=\\frac12Iω^2'), L('U|U[12]|Uαρχ|Uβ', 'm g h', 'U=mgh'), L('U|Uελ|Uαρχ|Uτελ|Uταλ', 'k x^2/2', 'U=\\frac12kx^2'), L('U|Uταλ', 'D x^2/2', 'U=\\frac12Dx^2'),
  L('F|Fελ', 'k x', 'F=kx'), L('W|WF|P?', 'F s', 'W=Fs', { quiet: true }), L('P', 'F v', 'P=Fυ'), L('P', 'W/t', 'P=\\frac{W}{t}'), L('P', 'E/t', 'P=\\frac{E}{t}'), L('P', 'm g h/t', 'P=\\frac{mgh}{t}'), L(`p${N}|pολ`, 'm v', 'p=mυ'), L(`P${N}`, 'm v', 'p=mυ', { quiet: true }),
  L('K|K[12]', 'p^2/(2 m)', 'K=\\frac{p^2}{2m}'),
  // Circular motion, gravity.
  L('aκ|ak|a', 'v^2/R', 'α_κ=\\frac{υ^2}{R}'), L('aκ|ak|a', 'v^2/r', 'α_κ=\\frac{υ^2}{r}'), L('aκ|ak|a', 'ω^2 R', 'α_κ=ω^2R'), L('aκ|ak|a', 'ω^2 r', 'α_κ=ω^2r'),
  L('F|Fκ|Fk|Fc|T|N|ΣF|ΣFκ|ΣFR', 'm v^2/R', 'F_κ=\\frac{mυ^2}{R}'), L('F|Fκ|Fk|Fc|T|N|ΣF|ΣFκ|ΣFR', 'm v^2/r', 'F_κ=\\frac{mυ^2}{r}'), L('F|Fκ|Fk|Fc|T|ΣF|ΣFκ', 'm ω^2 R', 'F_κ=mω^2R'), L('F|Fκ|Fk|Fc|T|ΣF|ΣFκ', 'm ω^2 r', 'F_κ=mω^2r'),
  L('F|Fκ|Fk|Fc|T', 'm v^2/l', 'F_κ=\\frac{mυ^2}{l}'), L('ω', 'v/R', 'ω=\\frac{υ}{R}'), L('ω', 'v/r', 'ω=\\frac{υ}{r}'), L(`v${N}`, 'ω R', 'υ=ωR'), L(`v${N}`, 'ω r', 'υ=ωr'), L('ω', '2π/T', 'ω=\\frac{2π}{T}'), L('ω', '2π f', 'ω=2πf'), L('T', '2π/ω', 'T=\\frac{2π}{ω}'), L('T', '1/f', 'T=\\frac1f'), L('f', '1/T', 'f=\\frac1T'), L('f', 'ω/(2π)', 'f=\\frac{ω}{2π}'),
  L(`v${N}`, '2π R/T', 'υ=\\frac{2πR}{T}'), L(`v${N}`, '2π r/T', 'υ=\\frac{2πr}{T}'), L('T', '2π R/v', 'T=\\frac{2πR}{υ}'), L('T', '2π r/v', 'T=\\frac{2πr}{υ}'),
  L('F|Fg|Fβ', 'G M m/r^2', 'F=G\\frac{Mm}{r^2}'), L('F|Fg|Fβ', 'G m1 m2/r^2', 'F=G\\frac{m_1m_2}{r^2}'), L("g'?|g0|gh", 'G M/r^2', 'g=\\frac{GM}{r^2}'), L("g'?|g0", 'G M/R^2', 'g_0=\\frac{GM}{R^2}'), L("g'?|gh", 'G M/(R+h)^2', 'g=\\frac{GM}{(R+h)^2}'), L(`v${N}`, '√(G M/r)', 'υ=\\sqrt{\\frac{GM}{r}}'), L('U', '-G M m/r', 'U=-G\\frac{Mm}{r}'),
  // Electricity and magnetism.
  L('F|Fηλ|Fc|FC', 'k q1 q2/r^2', 'F=k\\frac{|q_1q_2|}{r^2}'), L('F|Fηλ|Fc|FC', 'k Q q/r^2', 'F=k\\frac{|Qq|}{r^2}'), L('F|Fηλ|Fc|FC', 'k q^2/r^2', 'F=k\\frac{q^2}{r^2}'), L('E|E[12]', 'k Q/r^2', 'E=k\\frac{|Q|}{r^2}'), L('E|E[12]', 'k q/r^2', 'E=k\\frac{|q|}{r^2}'), L('V|V[12ABΓ]', 'k Q/r', 'V=k\\frac{Q}{r}'), L('V|V[12ABΓ]', 'k q/r', 'V=k\\frac{q}{r}'), L('U', 'k q1 q2/r', 'U=k\\frac{q_1q_2}{r}'),
  L('F|Fηλ', 'q E', 'F=qE'), L('E', 'F/q', 'E=\\frac{F}{q}'), L('W', 'q V', 'W=qV'), L('I|i', 'V/R', 'I=\\frac{V}{R}'), L('V', 'I R', 'V=IR'), L('R', 'V/I', 'R=\\frac{V}{I}'), L('I|i', 'q/t', 'I=\\frac{q}{t}'), L('I|i', 'Q/t', 'I=\\frac{Q}{t}'), L('q|Q', 'I t', 'q=It'),
  L('R', 'ρ l/S', 'R=ρ\\frac{l}{S}'), L('R', 'ρ l/A', 'R=ρ\\frac{l}{A}'), L('R', 'ρ L/S', 'R=ρ\\frac{L}{S}'), L('P|PR', 'I^2 R', 'P=I^2R'), L('P', 'V^2/R', 'P=\\frac{V^2}{R}'), L('P', 'V I', 'P=VI'), L('Q|QR|W|Wηλ|E', 'I^2 R t', 'Q=I^2Rt'), L('Q|W|Wηλ|E', 'V I t', 'W=VIt'), L('Q|W', 'V^2 t/R', 'Q=\\frac{V^2}{R}t'), L('W|E|Q', 'P t', 'W=Pt'),
  L('I|i|Iολ', 'E/(R+r)', 'I=\\frac{E}{R+r}'), L('V|Vπ|Vπολ', 'E-I r', 'V_π=E-Ir'), L('V|Vπ', 'E-i r', 'V_π=E-ir', { quiet: true }), L('q|Q', 'C V', 'Q=CV'), L('C', 'Q/V', 'C=\\frac{Q}{V}'), L('C', 'q/V', 'C=\\frac{q}{V}'), L('U|E|W', 'C V^2/2', 'U=\\frac12CV^2'), L('U|E|W', 'Q V/2', 'U=\\frac12QV'), L('U|E|W', 'Q^2/(2 C)', 'U=\\frac{Q^2}{2C}'), L('E', 'V/l', 'E=\\frac{V}{l}'), L('E', 'V/d', 'E=\\frac{V}{d}'),
  L('F|FL|Fl', 'B I l', 'F=BIl'), L('F|FL|Fl', 'B I L', 'F=BIL'), L('F|FL|Fl', 'B I l sinφ', 'F=BIl\\,ημφ'), L('F|FL|Fl', 'B I l sinθ', 'F=BIl\\,ημθ'), L('F|FB|FL', 'B q v', 'F=Bqυ'), L('F|FB|FL', 'B v q sinφ', 'F=Bυq\\,ημφ'), L('R|r', 'm v/(q B)', 'R=\\frac{mυ}{qB}'), L('T', '2π m/(q B)', 'T=\\frac{2πm}{qB}'),
  L('E|Eεπ|EΕΠ', 'B v l', 'E=Bυl'), L('E|Eεπ', 'B v L', 'E=BυL'), L('Φ|Φ[12]', 'B S', 'Φ=BS'), L('Φ|Φ[12]', 'B A', 'Φ=BA'), L('Φ', 'B S cosα', 'Φ=BS\\,συνα'), L('Φ', 'B S cosφ', 'Φ=BS\\,συνφ'), L('B', 'μ0 n I', 'B=μ_0nI'), L('B', 'μ0 N I/l', 'B=μ_0\\frac{N}{l}I'), L('B', 'μ0 N I/L', 'B=μ_0\\frac{N}{L}I'), L('B', 'μ0 I/(2π r)', 'B=\\frac{μ_0I}{2πr}'), L('B', 'μ0 I/(2 r)', 'B=\\frac{μ_0I}{2r}'), L('B', '2 k I/r', 'B=\\frac{μ_0}{4π}\\frac{2I}{r}', { quiet: true }),
  // Oscillations and waves.
  L('T', '2π √(m/k)', 'T=2π\\sqrt{\\frac{m}{k}}'), L('T', '2π √(m/D)', 'T=2π\\sqrt{\\frac{m}{D}}'), L('T', '2π √(l/g)', 'T=2π\\sqrt{\\frac{l}{g}}'), L('T', '2π √(L/g)', 'T=2π\\sqrt{\\frac{L}{g}}'), L('ω', '√(k/m)', 'ω=\\sqrt{\\frac{k}{m}}'), L('ω', '√(D/m)', 'ω=\\sqrt{\\frac{D}{m}}'), L('D|k', 'm ω^2', 'D=mω^2'), L('E|Eολ|Eταλ|ET|Eτ', 'D A^2/2', 'E=\\frac12DA^2'), L('E|Eολ|Eταλ|ET|Eτ', 'k A^2/2', 'E=\\frac12kA^2'), L('E|Eολ|Eταλ', 'm ω^2 A^2/2', 'E=\\frac12mω^2A^2'),
  L('vmax|v0', 'ω A', 'υ_{max}=ωA'), L('amax|a0', 'ω^2 A', 'α_{max}=ω^2A'), L('v|vδ|c', 'λ f', 'υ=λf'), L('λ', 'v/f', 'λ=\\frac{υ}{f}'), L('f', 'v/λ', 'f=\\frac{υ}{λ}'), L('λ', 'v T', 'λ=υT'), L('v|vδ|c', 'λ/T', 'υ=\\frac{λ}{T}'), L('c', 'λ f', 'c=λf'), L('λ', 'c/f', 'λ=\\frac{c}{f}'), L('f', 'c/λ', 'f=\\frac{c}{λ}'), L('Δφ', '2π Δx/λ', 'Δφ=\\frac{2πΔx}{λ}'), L('Δφ', '2π Δt/T', 'Δφ=\\frac{2πΔt}{T}'),
  // Rigid bodies, fluids.
  L('L', 'I ω', 'L=Iω'), L('L', 'm v r', 'L=mυr'), L('L', 'm v R', 'L=mυR'), L('L', 'm ω r^2', 'L=mωr^2'), L('τ|Στ', 'F d', 'τ=Fd'), L('τ|Στ', 'F l', 'τ=Fl'), L('τ|Στ', 'F R', 'τ=FR'), L('p|pυδρ', 'ρ g h', 'p=ρgh'), L('A|FA', 'ρ g V', 'A=ρgV'), L('Π', 'A v', 'Π=Aυ'), L('Π', 'V/t', 'Π=\\frac{V}{t}'), L('m', 'ρ V', 'm=ρV'), L('V', 'm/ρ', 'V=\\frac{m}{ρ}'), L('ρ', 'm/V', 'ρ=\\frac{m}{V}'),
  // Heat and gases.
  L('Q', 'm c Δθ', 'Q=mcΔθ'), L('Q', 'm c ΔT', 'Q=mcΔT'), L('p|P', 'n R T/V', 'p=\\frac{nRT}{V}'), L('V', 'n R T/p', 'V=\\frac{nRT}{p}'), L('V', 'n R T/P', 'V=\\frac{nRT}{P}'), L('T', 'p V/(n R)', 'T=\\frac{pV}{nR}'), L('n', 'p V/(R T)', 'n=\\frac{pV}{RT}'), L('n', 'P V/(R T)', 'n=\\frac{PV}{RT}'), L('W', 'p ΔV', 'W=pΔV'), L('W', 'P ΔV', 'W=PΔV'), L('Q', 'ΔU+W', 'Q=ΔU+W', { when: GAS }), L('ΔU', 'Q-W', 'ΔU=Q-W', { when: GAS }), L('W', '(p2 V2-p1 V1)/(1-γ)', 'W=\\frac{p_2V_2-p_1V_1}{1-γ}'), L('e|eC|ec', '1-Tc/Th', 'e=1-\\frac{T_c}{T_h}'), L('e', 'W/Qh', 'e=\\frac{W}{Q_h}'),
  // Light and atoms.
  L('E|Eφ', 'h f', 'E=hf'), L('E|Eφ', 'h c/λ', 'E=\\frac{hc}{λ}'), L('K|Kmax|Ek', 'h f-φ', 'K=hf-φ'), L('K|Kmax', 'E-φ', 'K=E-φ'), L('λ', 'h/p', 'λ=\\frac{h}{p}'), L('λ', 'h/(m v)', 'λ=\\frac{h}{mυ}'), L('E', 'm c^2', 'E=mc^2'), L('n', 'c/v', 'n=\\frac{c}{υ}'),
  // Chemistry.
  L('n', 'm/Mr', 'n=\\frac{m}{M_r}'), L('m', 'n Mr', 'm=n\\,M_r'), L('n', 'V/Vm', 'n=\\frac{V}{V_m}'), L('V', 'n Vm', 'V=n\\,V_m'), L('c|C', 'n/V', 'c=\\frac{n}{V}'), L('n', 'c V', 'n=cV'), L('n', 'C V', 'n=CV'), L('V', 'n/c', 'V=\\frac{n}{c}'), L('Ka|Kb', 'a^2 c', 'K_a=α^2c'), L('Ka|Kb', 'x^2/(c-x)', 'K_a=\\frac{x^2}{c-x}'), L('Ka|Kb', 'a^2 c/(1-a)', 'K_a=\\frac{α^2c}{1-α}'), L('Ka|Kb', 'x^2/c', 'K_a=\\frac{x^2}{c}'), L('a', 'x/c', 'α=\\frac{x}{c}'), L('x', '√(Ka c)', 'x=\\sqrt{K_ac}'), L('x', '√(Kb c)', 'x=\\sqrt{K_bc}'), L('a', '√(Ka/c)', 'α=\\sqrt{\\frac{K_a}{c}}'), L('a', '√(Kb/c)', 'α=\\sqrt{\\frac{K_b}{c}}'), L('pH', '14-pOH', 'pH=14-pOH'), L('pOH', '14-pH', 'pOH=14-pH'),
];
/** The letters of each law, and its right side taken apart. */
export const lawLetters = LAWS.map((l) => [...new Set((l.by.replace(/√|sin|cos|2π|π/g, ' ').match(/\p{L}+\d?/gu) ?? []))]);
export const lawRight = LAWS.map((l, i) => tokens(l.by.replace(/(?<=[\p{L}\d)])\s+(?=[\p{L}(√\d])/gu, '*'), lawLetters[i])!.list);
const letters = lawLetters, right = lawRight;

const POINTS = [1.3, 0.7, 2.1, 1.7, 0.9, 2.9, 1.1];
/** What a line says about laws: a law told wrongly, or one told rightly with values that fit. */
export function lawful(raw: string[]): { bad: Map<number, Say>; good: Set<number> } {
  const bad = new Map<number, Say>(), good = new Set<number>(), q = raw[0].normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC').toLowerCase();
  const env = new Map<string, number>();
  for (const g of givens(raw[0])) if (g.name && !env.has(g.name)) env.set(g.name, g.si);
  // Which of the two masses belongs in it, the letters do not say.
  const crowd = givens(raw[0]).filter((g) => g.kind === 'm').length > 1;
  // Heights h and 9h: the law for the second body has another number in it.
  const several = /(?<![\d.,\p{L}])\d+\s?[hHRrdxmMqQFLl](?![\p{L}\d])/u.test(raw[0]) || /λογο|ποσες\s+φορες/.test(q);
  // A negative acceleration goes with the plus.
  const minus = raw.some((t) => /(?<!\p{L})[αa]\s*=\s*(?:[^=,;]*=\s*)*[-−]\s*\d/u.test(t));
  const judge = (c: Chain, i: number): boolean => {
    const name = c.name.replace(/\^2$/, ''), power = c.name.endsWith('^2') ? 2 : 1;
    let proven = false, want = NaN, all = true, changed = false;
    // ½DA² = ½D·A₀²/64: after the law, the same quantity in other letters.
    const written = new Set<string>();
    // V = V₁ + V₂ = kq/r − kq/r: two of them put together, each by its own law.
    const shared_ = c.sides.findIndex((z) => /^\s*(\p{L})\p{L}?1'?\s*[-+]\s*\1\p{L}?2'?/u.test(z));
    for (const [k, s] of c.sides.entries()) {
      if (!k || shared_ > 0 && k > shared_ && /[-+]/.test(s.trim().slice(1))) continue;
      let tried: Law | null = null, fits: number | null = null;
      // ½·(I₁/2)·4ω₁² = I₁ω₁²: after the numbers have gone in and come out, the law no longer looks like itself.
      if (/\(\s*\d[\d./]*\s*\*?\s*\p{L}\d?\s*\)|\(\s*\p{L}\d?\s*\/\s*\d+\s*\)/u.test(s)) changed = true;
      const v = numeral(s);
      // «3π cm²» is a number with its unit, and not mc².
      if (v) { if (!proven || !Number.isFinite(want) || ![v.raw, v.tight, v.si].some((x) => Math.abs(x - want) <= 0.012 * Math.abs(want))) all = false; continue; }
      for (const [j, l] of LAWS.entries()) {
        if (!l.is.test(name)) continue;
        const t = tokens(s, letters[j]);
        if (!t || t.used.size !== letters[j].length) continue;
        // Whether it speeds up or slows down is known only from the exercise: without a word of it both signs are right.
        const signs = l.when === SLOW || l.not === SLOW, apart = SLOW.test(q) !== FASTER.test(q);
        if (signs ? apart && !minus && (l.when ? !SLOW.test(q) : SLOW.test(q)) : l.when && !l.when.test(q) || l.not?.test(q)) continue;
        if (proven && [...t.used.values()].some((w) => !written.has(w))) continue;
        const same = [true, false].some((tight) => POINTS.slice(0, 5).every((_, r) => { const p = Object.fromEntries(letters[j].map((z, y) => [z, POINTS[(y * 3 + r) % 7] + r / 9])), [a, b] = [value(t.list, p, tight), value(right[j], p, true) ** power]; return Number.isFinite(a) && Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(b)); }));
        if (same) { fits = j; for (const w of t.used.values()) written.add(w); const vs = Object.fromEntries([...t.used].map(([z, w]) => [z, env.get(w) ?? (z === 'g' ? 10 : NaN)])); want = value(right[j], vs, true) ** power; break; }
        // Twice the distance, half the charge: only the number in front is another. That is a mistake where the number is part of the law.
        const trig = t.list.some((z) => 'f' in z && /sin|cos|tan/.test(z.f)), own = /sin|cos/.test(l.by), scaled = /\(\s*\d[\d./]*\s*\*?\s*\p{L}\d?\s*\)|\(\s*\p{L}\d?\s*\/\s*\d+\s*\)/u.test(s);
        const ratio = POINTS.slice(0, 5).map((_, r) => { const p = Object.fromEntries(letters[j].map((z, y) => [z, POINTS[(y * 3 + r) % 7] + r / 9])); return value(t.list, p, true) / value(right[j], p, true) ** power; });
        const number = ratio.every((z) => Math.abs(z - ratio[0]) < 1e-9 * Math.abs(ratio[0]));
        if (number && several && (/(?:[2-9]|')$/.test(name) || /\d$/.test(name) && raw.some((z) => /(?<!\p{L})[hH]\s*\/\s*\d/u.test(z)))) continue;
        if (!l.quiet && !(trig && !own) && !scaled && ratio.every(Number.isFinite) && (!number || /\/2|\/\(2|2π|√\(2|14/.test(l.by))) tried ??= l;
      }
      if (fits !== null) { proven = true; if (crowd && letters[fits].some((z) => /^m/.test(z))) all = false; continue; }
      if (tried && !changed) { bad.set(i, [`Ο νόμος δεν είναι έτσι: $${tried.tex}$. Δείτε εκθέτες, πρόσημα και αριθμητικούς συντελεστές.`, `This is not the law: $${tried.tex}$. Look at the powers, the signs and the numbers in front.`]); return false; }
      all = false;
    }
    if (proven && Number.isFinite(want) && !env.has(name) && power === 1) env.set(name, want);
    return proven && all;
  };
  let over: { name: string; v: number } | null = null;
  raw.forEach((t, i) => {
    if (!i) return;
    // 1/Rολ = 1/2, άρα Rολ = 1/2: turned over on one side only.
    for (const m of level(t).matchAll(/(1\s*\/\s*)?(?<![\p{L}\d/*])(\p{Lu}(?:ολ|εξ|ισ|\d{1,2})?|x|T|f|p')\s*=\s*((?:[^=;,⇔⇒→<>≤≥]|=(?!>))+?)(?=\s*(?:$|[;,⇔⇒→]|=>|\s(?:άρα|αρα|οπότε|οποτε|και|δηλαδή)\s|\s\p{L}{3,}))/gu)) {
      const v = numeral(m[3].split('=').pop()!)?.raw ?? NaN;
      if (m[1]) over = Number.isFinite(v) ? { name: m[2], v } : null;
      else if (over?.name === m[2] && Number.isFinite(v)) { if (Math.abs(v - over.v) < 0.01 * over.v && Math.abs(v - 1) > 0.02) bad.set(i, [`Βρήκατε το $\\frac{1}{${m[2]}}$. Για το ${m[2]} πρέπει να **αντιστρέψετε** το κλάσμα.`, `That is $\\frac{1}{${m[2]}}$. To get ${m[2]} the fraction has to be **turned over**.`]); over = null; }
    }
    const cs = chains(level(t)), all = cs.map((c) => judge(c, i));
    if (cs.length && all.every(Boolean) && !bad.has(i)) good.add(i);
    // A value found some other way is known too: T = 300 K.
    for (const [k, c] of cs.entries()) { const v = numeral(c.sides[c.sides.length - 1]); if (!all[k] && v && c.name && !c.name.endsWith('^2')) env.set(c.name, v.si); }
  });
  return { bad, good };
}
