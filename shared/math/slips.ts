import { parseMath, variablesIn, type Node } from './equivalence';
import { alike, limitAsked, plainly, type Tools } from './fair';
import type { StepCheck, StepLine } from './steps';
import { at, attempt } from './truth';

/**
 * Mistakes no other part reads: a sum of angles with the wrong sign (every side is a number), a function that does
 * not take the value the exercise gives, and factors that do not multiply out to the equation.
 */
const parse = (s: string): Node | null => attempt(() => parseMath(s));
const EQUATION = /(?:εξίσωσης?|εξισωσης?|equation)\s*:?\s*([^=<>]*=[^=<>]*?)(?=$|[.;,]|\s+(?:με|στο|αν|by|in|if)\s)/iu;
const NAMES = /\\\p{L}+|arcsin|arccos|arctan|sqrt|frac|sin|cos|tan|cot|συν|ημ|εφ|σφ|abs|exp|log|ln/giu;
const words = (t: string): boolean => /\p{L}{3,}/u.test(t.replace(NAMES, ' '));

export function plainSlips(check: StepCheck, text: string, { read, tidy, lang }: Tools): StepCheck {
  const given = text.split('\n').map((t) => tidy(plainly(t)));
  const L = (el: string, en: string) => (lang === 'el' ? el : en);

  /** cos(45° − 30°) = cos45°cos30° − sin45°sin30° */
  const angles = (t: string): string | null => {
    if (!t.includes('*π/180') || /[<>≈⇔]|\d[.,]\d/.test(t)) return null;
    const ns = t.split('=').filter((s) => s.trim()).map((s) => parse(s.trim()));
    if (ns.length < 2 || !ns.every((n) => n && !variablesIn(n).size)) return null;
    const v = ns.map((n) => at(n!, {}));
    return v.every(Number.isFinite) && v.some((z) => Math.abs(z - v[0]) > 1e-6) ? L('Τα δύο μέλη δεν είναι ίσα: δείτε ξανά τον τριγωνομετρικό τύπο και τα πρόσημα.', 'The two sides are not equal: look again at the formula and its signs.') : null;
  };

  /** f(1) = 3 is given, and f(x) = 2x³ − 4x makes it −2. */
  const value = (t: string, i: number): string | null => {
    const made = /(?<!\p{L})([fghF])\s*\(\s*x\s*\)\s*=\s*([^=<>⇔,;:]+?)\.?\s*$/u.exec(t);
    if (!made || /(?<!\p{L})(?:αν|για|όταν|έστω|if|for|when)(?!\p{L})/iu.test(t)) return null;
    // Known already, or part of a relation: then the value may be of something else.
    if (new RegExp(String.raw`(?<!\p{L})${made[1]}\s*\(\s*x\s*\)`, 'u').test(given.slice(0, i).join('\n'))) return null;
    const f = parse(made[2]), vs = f ? [...variablesIn(f)] : [];
    if (!f || vs.length !== 1 || vs[0] !== 'x') return null;
    for (const m of given[0].matchAll(new RegExp(String.raw`(?<!\p{L})${made[1]}\s*\(\s*(-?\d+(?:[.,]\d+)?)\s*\)\s*=\s*(-?\d+(?:[.,/]\d+)?)(?![\p{L}\d(^*·])`, 'gu'))) {
      const [x, y] = [m[1], m[2]].map((s) => { const n = parse(s); return n ? at(n, {}) : NaN; }), v = at(f, { x });
      if ([x, y, v].every(Number.isFinite) && Math.abs(v - y) > 1e-6) return L(`Με αυτόν τον τύπο δεν βγαίνει $${made[1]}(${m[1]})=${m[2]}$, που δίνει η άσκηση. Δύο συναρτήσεις με ίδια παράγωγο διαφέρουν κατά μια σταθερά.`, `This formula does not give $${made[1]}(${m[1]})=${m[2]}$, as the exercise says. Two functions with the same derivative differ by a constant.`);
    }
    return null;
  };

  /** «Άρα το όριο είναι 1/(2 + 1) = 1/3», when it is 1/4. */
  const limit = (t: string, i: number): string | null => {
    const said = /(?<!\p{L})(?:το\s+(?:ζητούμενο\s+)?όριο\s+(?:είναι|ισούται\s+με|βγαίνει)|the\s+limit\s+is)\s*:?\s*([^<>≈⇔,;:]+?)\.?\s*$/iu.exec(t);
    if (!said) return null;
    const v = said[1].split('=').map((z) => parse(z.trim())), all = given.slice(0, i).filter((z) => /lim(?![\p{L}])|όρι/iu.test(z)).map((z) => limitAsked([z])), is = all[0] ?? null;
    // Two limits, or one of them unread: this could be about either.
    if (is === null || all.some((z) => z === null || Math.abs(z - is) > 1e-6) || (given.slice(0, i).join(' ').match(/lim\s*(?:_|\(|x)/gu) ?? []).length > all.length || !v.length || !v.every((n) => n && !variablesIn(n).size)) return null;
    const last = at(v[v.length - 1]!, {});
    return Number.isFinite(last) && Math.abs(last - is) > 0.02 * Math.max(1, Math.abs(is)) ? L('Το όριο που ζητά η άσκηση δεν βγαίνει τόσο. Βάλτε στη θέση του x τον αριθμό όπου τείνει και κάντε ξανά τις πράξεις.', 'The limit the exercise asks for does not come to this. Put in the number x tends to and work it out again.') : null;
  };

  const FACTORS = L('Αυτή η παραγοντοποίηση δεν είναι σωστή: κάντε τον πολλαπλασιασμό για να το δείτε.', 'These factors are not right: multiply them out to see it.');
  /** x³ − 64 = 0, and then x³ − 4³ = (x − 4)(x² − 4x + 16). */
  const factors = (t: string, i: number): string | null => {
    // 2x³ − … = (x − 3)(2x² + 3x − 2), and then 2x² + 3x − 2 = (2x + 1)(x − 2): a factor of the line above.
    const two = t.split('='), tight = (z: string) => z.replace(/\s/g, '');
    if (two.length === 2 && /\)\s*[*·]?\s*\(/.test(two[1]) && /x.*[-+]/.test(two[0]) && given.slice(Math.max(0, i - 2), i).some((z) => tight(z).includes(`(${tight(two[0])})`))) {
      const [p, q] = two.map((z) => parse(z.trim()));
      if (p && q && variablesIn(q, variablesIn(p)).size === 1 && !alike([p, q])) return FACTORS;
    }
    const asked = i <= 2 ? given.slice(0, i).map((z) => EQUATION.exec(z)?.[1]).find(Boolean) : undefined;
    if (!asked || words(t)) return null;
    const c = read(t)?.any ?? [], e = read(asked)?.any ?? [];
    if (c.length !== 1 || e.length !== 1 || c[0].sides.length !== 2 || e[0].sides.length !== 2 || c[0].rels[0] !== '=' || !/\)\s*[*·]?\s*\(/.test(c[0].sides[1])) return null;
    const [p, q] = c[0].sides.map(parse), [a, b] = e[0].sides.map(parse);
    if (!p || !q || !a || !b || variablesIn(q).size !== 1 || variablesIn(b).size || at(b, {}) !== 0) return null;
    return alike([a, p]) && !alike([p, q]) ? FACTORS : null;
  };

  for (let i = 0; i < given.length && i < 40; i++) {
    const line = i + 1;
    if (check.first !== null && check.first <= line) break;
    const open = check.lines.findIndex((l) => l.line === line && l.text.includes('=') && /^(?:note|start|unsure|care)$/.test(l.status));
    // These two are false even when each sum in the line is right.
    const k = open >= 0 ? open : check.lines.findIndex((l) => l.line === line);
    const say = k < 0 ? null : attempt(() => (open >= 0 ? angles(given[i]) ?? (i ? value(given[i], i) : null) : null) ?? (i ? factors(given[i], i) ?? limit(given[i], i) : null));
    if (!say) continue;
    const lines = check.lines.map((l, j): StepLine => {
      if (j === k) return { line: l.line, text: l.text, status: 'wrong', say };
      return j > k && /^(?:ok|wrong)$/.test(l.status) ? { line: l.line, text: l.text, status: 'follows' } : l;
    });
    return { ...check, lines, first: line, end: 'wrong' };
  }
  return check;
}
