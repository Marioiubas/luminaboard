import { STUDY_START, askOf, isTask, lettersOf, type StudySettings } from '../math/ask';
import { asTyped } from '../math/asTyped';
import type { Answer } from '../math/study';
import type { Lang } from './exercises';

/**
 * Exercises for the function study. Only the function and what is asked are kept: the words of the
 * exercise are written from the settings of the studio, so they follow whatever function the teacher
 * puts in its place, and its solution is the study itself.
 */
export type Grade = 'A' | 'B' | 'C';
export interface StudyExercise { id: string; grade: Grade; v: Partial<StudySettings> }

const signs = (f: string, from = '', to = ''): Partial<StudySettings> => ({ mode: 'signs', f, from, to });
const study = (f: string, letters = ''): Partial<StudySettings> => ({ mode: 'study', f, letters });
const at = (f: string, x: string): Partial<StudySettings> => ({ mode: 'tangent', f, how: 'at', at: x });
const slope = (f: string, m: string): Partial<StudySettings> => ({ mode: 'tangent', f, how: 'slope', slope: m });
const through = (f: string, px: string, py: string): Partial<StudySettings> => ({ mode: 'tangent', f, how: 'point', px, py });
const area = (f: string, g = '', from = '', to = ''): Partial<StudySettings> => ({ mode: 'area', f, g, from, to });
const limit = (f: string, x: string): Partial<StudySettings> => ({ mode: 'limit', f, at: x });

const LIST: Record<Grade, Array<Partial<StudySettings>>> = {
  A: [
    signs('x^2-5x+6 = 0'), signs('2x^2-3x-2 = 0'), signs('x^2-x-6 < 0'), signs('-x^2+4x-3 >= 0'), signs('x^2+2x+5 > 0'),
    signs('x^2-6x+9 <= 0'), signs('(x-1)(x^2-4) > 0'), signs('(x+3)/(x-2) >= 0'),
  ],
  B: [
    signs('x^3-4x^2+x+6 = 0'), signs('x^3-3x+2 >= 0'), signs('x^4-5x^2+4 < 0'), signs('(x^2-x-2)/(x-3) <= 0'),
    signs('sqrt(x+3) = x-3'), signs('4^x-5*2^x+4 = 0'), signs('ln(x)+ln(x-1) = ln(6)'), signs('2sin(x) = 1', '0', '2π'), signs('e^(2x)-3e^x+2 > 0'),
  ],
  C: [
    study('x^3-3x+2'), study('x ln(x)'), study('ln(x)/x'), study('x e^(-x)'), study('(x^2+3)/(x-1)'), study('e^x-x'), study('x^4-2x^2'), study('x^3-3λx+1', 'λ=1'),
    at('x^2 e^x', '1'), at('ln(x)', '1'), slope('x^3-3x', '9'), through('ln(x)', '0', '0'), through('x^2', '1', '-3'),
    area('x+2', 'x^2'), area('x^2-4x+3', '', '0', '3'), area('ln(x)', '', '1', 'e'), area('x e^x', '', '0', '1'),
    limit('(x^2-4)/(x-2)', '2'), limit('(e^x-1-x)/x^2', '0'), limit('x ln(x)', '0+'), limit('(sqrt(x+3)-2)/(x-1)', '1'), limit('(2x^3-x)/(x^3+1)', '+oo'),
  ],
};
export const STUDY_EXERCISES: StudyExercise[] = (Object.keys(LIST) as Grade[]).flatMap((grade) => LIST[grade].map((v, i) => ({ id: `${grade}${i + 1}`, grade, v })));

/** The settings of an exercise: the class answers each step before it is shown. */
export const startStudy = (e: StudyExercise): StudySettings => ({ ...STUDY_START, ...e.v, mine: true, task: true });

const ASKS: Record<string, [string, string]> = {
  domain: ['Να βρείτε το πεδίο ορισμού της $f$.', 'Find the domain of $f$.'],
  symmetry: ['Να εξετάσετε αν η $f$ είναι άρτια ή περιττή.', 'Examine whether $f$ is even or odd.'],
  zeros: ['Να βρείτε τα σημεία τομής της $C_f$ με τους άξονες και το πρόσημο της $f$.', 'Find where the graph of $f$ meets the axes, and the sign of $f$.'],
  monotony: ['Να μελετήσετε την $f$ ως προς τη μονοτονία και τα ακρότατα.', 'Study the monotonicity and the extrema of $f$.'],
  limits: ['Να υπολογίσετε τα όρια της $f$ στα άκρα του πεδίου ορισμού της.', 'Work out the limits of $f$ at the ends of its domain.'],
  range: ['Να βρείτε το σύνολο τιμών της $f$.', 'Find the range of $f$.'],
  convexity: ['Να μελετήσετε την $f$ ως προς την κυρτότητα και τα σημεία καμπής.', 'Study the convexity and the points of inflection of $f$.'],
  asymptotes: ['Να βρείτε τις ασύμπτωτες της $C_f$.', 'Find the asymptotes of the graph of $f$.'],
};
const MARKS: [string[], string[]] = [['α', 'β', 'γ', 'δ', 'ε', 'στ', 'ζ', 'η'], ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']];
const SIGN: Record<string, string> = { '<=': '\\le', '≤': '\\le', '>=': '\\ge', '≥': '\\ge' };

/**
 * What the settings of the studio ask for, in the words of an exercise; none when there is nothing to
 * ask. A study has a question for each part its solution has; without the solution, one line for all.
 */
export function studyText(v: StudySettings, lang: Lang, answer?: Answer): string[] {
  const k = lang === 'el' ? 0 : 1;
  const t = (el: string, en: string) => [el, en][k];
  if (typeof askOf(v) === 'string' || answer?.trouble) return [];
  const tex = (src: string) => asTyped(src) ?? src;
  const letters = Object.entries(lettersOf(v)).map(([l, x]) => `$${tex(l)} = ${tex(String(x))}$`).join(', ');
  const where = letters && t(`, όπου ${letters}`, `, where ${letters}`);
  const mode = isTask(v.mode) ? v.mode : 'study';
  const ends = v.from.trim() && v.to.trim() ? [tex(v.from), tex(v.to)] : null;
  const span = ends && `\\left[${ends[0]},\\ ${ends[1]}\\right]`;
  if (mode === 'signs') {
    const m = /^(.*?)(<=|>=|≤|≥|<|>|=)(.*)$/.exec(v.f);
    const inside = span ? t(` στο $${span}$`, ` on $${span}$`) : '';
    if (!m) return [`${t('Να βρείτε το πρόσημο της παράστασης', 'Find the sign of the expression')}${inside}: $${tex(v.f)}$${where}.`];
    const what = m[2] === '=' ? t('Να λύσετε την εξίσωση', 'Solve the equation') : t('Να λύσετε την ανίσωση', 'Solve the inequality');
    return [`${what}${inside}: $${tex(m[1])} ${SIGN[m[2]] ?? m[2]} ${tex(m[3])}$${where}.`];
  }
  const f = `$f(x) = ${tex(v.f)}$`;
  const given = t(`Δίνεται η συνάρτηση ${f}${where}`, `Let ${f}${where}`);
  if (mode === 'limit') {
    const far = /^([+-]?)(oo|∞|inf\w*|άπειρο)$/i.exec(v.at.trim());
    const side = /^(.*[^+-])([+-])$/.exec(v.at.trim());
    const to = far ? `${far[1] === '-' ? '-' : '+'}\\infty` : side ? `${tex(side[1])}^{${side[2]}}` : tex(v.at);
    return [`${given}.`, `${t('Να βρείτε το', 'Find')} $\\lim_{x \\to ${to}} f(x)$.`];
  }
  if (mode === 'tangent') {
    const point = `$A\\left(${tex(v.px)},\\ ${tex(v.py)}\\right)$`;
    const what = v.how === 'slope' ? t(`Να βρείτε τις εφαπτομένες της $C_f$ που έχουν συντελεστή διεύθυνσης $\\lambda = ${tex(v.slope)}$.`, `Find the tangents of the graph of $f$ with slope $${tex(v.slope)}$.`)
      : v.how === 'point' ? t(`Να βρείτε τις εφαπτομένες της $C_f$ που διέρχονται από το σημείο ${point}.`, `Find the tangents of the graph of $f$ that pass through ${point}.`)
        : t(`Να βρείτε την εφαπτομένη της $C_f$ στο σημείο της με τετμημένη $x_0 = ${tex(v.at)}$.`, `Find the tangent of the graph of $f$ at the point with $x_0 = ${tex(v.at)}$.`);
    return [`${given}.`, what];
  }
  if (mode === 'area') {
    const two = v.g.trim() && v.g.trim() !== '0' ? `$g(x) = ${tex(v.g)}$` : '';
    const lines = ends ? `$x = ${ends[0]}$ ${t('και', 'and')} $x = ${ends[1]}$` : '';
    if (two) return [t(`Δίνονται οι συναρτήσεις ${f} και ${two}${where}.`, `Let ${f} and ${two}${where}.`), t(`Να βρείτε το εμβαδόν του χωρίου που περικλείεται από τις $C_f$ και $C_g$${lines && ` και τις ευθείες ${lines}`}.`, `Find the area enclosed by the graphs of $f$ and $g$${lines && ` and the lines ${lines}`}.`)];
    return [`${given}.`, lines ? t(`Να βρείτε το εμβαδόν του χωρίου που περικλείεται από τη $C_f$, τον άξονα των $x$ και τις ευθείες ${lines}.`, `Find the area enclosed by the graph of $f$, the $x$ axis and the lines ${lines}.`) : t('Να βρείτε το εμβαδόν του χωρίου που περικλείεται από τη $C_f$ και τον άξονα των $x$.', 'Find the area enclosed by the graph of $f$ and the $x$ axis.')];
  }
  const all = `${given}${span ? t(`, με $x \\in ${span}$`, `, with $x \\in ${span}$`) : ''}.`;
  if (!answer) return [all, t('Να κάνετε πλήρη μελέτη της $f$.', 'Make a full study of $f$.')];
  return [all, ...answer.blocks.filter((b) => b.ok && ASKS[b.id]).map((b, i) => `${MARKS[k][i]}) ${ASKS[b.id][k]}`)];
}

/** The whole solution, one step after the other. */
export const studySolution = (answer: Answer): string[] => answer.blocks.flatMap((b, i) => [`${i + 1}. ${b.title}`, ...b.lines]);
