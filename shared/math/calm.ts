import { variablesIn } from './equivalence';
import { chains, level, numeral } from './formula';
import { close, parse } from './lines';
import type { StepCheck, StepLine } from './steps';
import { at, attempt } from './truth';

/**
 * A caution that has nothing to stand on. «Something here does not fit» is said of a line that says many things at once;
 * here each of its parts is looked at by itself. When the part is a true sum («για x = 9: |15| = |15|»), what the exercise
 * itself says («Κ = 2»), or one case of a family («κ = 1: x = 4π/3»), there is nothing to ask the student.
 */
const VAGUE = /^(?:Κάτι εδώ δεν μου ταιριάζει|Something here does not fit|Δεν βλέπω πώς προκύπτει|I cannot see how this line follows)/;
const POSITIVE = /^(?:Κρατήθηκε μόνο η θετική|Only the positive value was kept)/;
const CARRIED = /^(?:Πιο πάνω βρήκατε|Above you found)/, UNIT = /^(?:Η μονάδα |The unit )/, LOST = /^(?:Εδώ χάνονται λύσεις|Solutions of the line)/, FRONT = /^(?:Τα γράμματα ταιριάζουν με τους προηγούμενους|The letters fit the formulas before)/;
/** Quantities that are positive by what they are, named where they are asked for. */
const LENGTHS = /δι[άα]μεσ|[έεΈ]λλειψ|υπερβολ|παραβολ|πλευρ|ακτ[ίι]ν|απ[όο]στασ|μ[ήη]κος|[ύυ]ψος|εμβαδ|τρ[ίι]γων|τυπικ[ήη]\s+απ[όο]κλισ|μ[έε]τρο\s+του\s+διαν|\|\s*\p{L}\s*\|/iu;

const squeezed = (t: string) => t.normalize('NFD').replace(/[\u0301$\s]/g, '').normalize('NFC').replace(/[−–]/g, '-').toLowerCase();
const worth = (s: string): number => { const n = attempt(() => parse(s.trim())); return n && !variablesIn(n).size ? at(n, {}) : numeral(level(s))?.raw ?? NaN; };
/** Every equality of the line is one of plain numbers, and holds. «για x = 9» in front only says what was put in. */
export function trueAlone(t: string): boolean {
  let seen = 0;
  const bare = t.replace(/\$/g, '').replace(/^\s*(?:επαλ[ήη]θευση|[έε]λεγχος|δοκιμ[ήη])\s*:?\s*/iu, '');
  for (const p of bare.split(/[;:]|,(?=\s|\p{L})|⇒|⇔|→|=>|\s(?:και|and|[άα]ρα|οπ[όο]τε)\s/iu)) {
    const s = p.replace(/^\s*(?:(?:για|αν|με|for)\s+)?\p{L}\d?\s*=\s*[-−]?[\d.,/√π]+(?=\s+\S|\s*$)/u, '').replace(/\s*(?:οκ|ok|✓|√\s*$|ισχ[ύυ]ει|σωστ[όο]|αληθ[ήη]ς|δεκτ[ήη]|που\s+ισχ[ύυ]ει)\.?\s*$/iu, '').trim();
    if (!s) continue;
    if (!/=/.test(s)) { if (/[<>≤≥≠≈]|\p{L}\s*\(/u.test(s)) return false; continue; }
    const vs = s.split('=').map(worth);
    if (vs.length < 2 || vs.some((v) => !Number.isFinite(v) || !close(v, vs[0], 1e-6))) return false;
    seen++;
  }
  return seen > 0;
}
const FAMILY = /(?<!\p{L})(?:για\s+)?([κkνnλ])\s*=\s*([-−]?\d+)\s*(?::|,|⇒|→|=>|->|\s)\s*(?:είναι\s+|έχω\s+|έχουμε\s+)?([xθt])\s*=\s*([^=,;:⇒→]+?)(?=\s*(?:$|[,;.]|⇒|→|=>|\s\p{L}{2,}))/gu;
/** «κ = 1: x = 4π/3» after «x = κπ + π/3»: true when the number put into one of the families above gives it, false when it does not, null when there is none. */
export function ofFamily(raw: string[], i: number): boolean | null {
  const found = [...raw[i - 1].matchAll(FAMILY)];
  if (!found.length) return null;
  let known = false;
  const ok = found.every((m) => {
    const forms = raw.slice(0, i).flatMap((t) => [...t.replace(/\$/g, '').matchAll(new RegExp(String.raw`(?<!\p{L})${m[3]}\s*=\s*([^=,;:<>≤≥]*(?<!\p{L})${m[1]}(?![^\P{L}π])[^=,;:<>≤≥]*?)(?=\s*(?:$|[=,;:]|\s(?:ή|η|με|όπου)\s))`, 'gu'))].map((z) => z[1]));
    const v = worth(m[4]), n = Number(m[2].replace('−', '-'));
    if (!forms.length || !Number.isFinite(v)) return false;
    known = true;
    return forms.some((f) => (/±/.test(f) ? ['+', '-'] : ['+']).some((s) => { const p = attempt(() => parse(f.replace(/±/g, s).replace(new RegExp(String.raw`(\d?)${m[1]}(?=π)`, 'gu'), (_z, d: string) => `${d ? `${d}*` : ''}${m[1]}*`))); return p ? close(at(p, { [m[1]]: n }), v, 1e-3) : false; }));
  });
  return known ? ok : null;
}
/** «Σφαίρα: …», «Στεφάνη: …»: each body has its own numbers. */
const label = (t: string) => /^\s*(?:\p{L}\)\s*)?(\p{L}{4,})\s*:/u.exec(t)?.[1].toLowerCase() ?? '';

export function calm(check: StepCheck, text: string): StepCheck {
  if (!check.lines.some((l) => l.status === 'care')) return check;
  const raw = text.trim().split('\n'), q = squeezed(raw[0]);
  const lines = check.lines.map((l): StepLine => {
    const say = l.say ?? '', t = raw[l.line - 1] ?? '', note = { line: l.line, text: l.text, status: 'note' as const };
    if (l.status !== 'care' || l.line === 1) return l;
    if (VAGUE.test(say)) {
      if (attempt(() => trueAlone(l.text))) return { ...note, status: 'ok' };
      if (/=/.test(l.text) && squeezed(l.text).length > 2 && q.includes(squeezed(l.text))) return note;
      if (attempt(() => ofFamily(raw, l.line))) return note;
      // «εφθ = 4/3 ⇒ θ ≈ 53° ≈ 0,93 rad»: one angle, twice.
      const turn = /(?:=|≈|≃)\s*(\d+(?:[.,]\d+)?)\s*°\s*(?:=|≈|≃)\s*(\d+(?:[.,]\d+)?)\s*(?:rad|ακτ)/u.exec(l.text);
      if (turn && Math.abs(Number(turn[1].replace(',', '.')) * Math.PI / 180 - Number(turn[2].replace(',', '.'))) < 0.012) return note;
    }
    if (POSITIVE.test(say) && (LENGTHS.test(raw[0]) || attempt(() => ofFamily(raw, l.line)))) return { ...note, status: 'ok' };
    // ημx = 3/5 is given: συν²x = 1 − 9/25 loses nothing.
    if (LOST.test(say) && /(?:ημ|συν|εφ|σφ|sin|cos|tan)\s*\(?\s*\p{L}\s*\)?\s*=\s*[-−]?\s*[\d√(]/u.test(raw[0].replace(/\$|\\(?=[a-z])/g, '')) && !/λυθε|λ[ύυ]σετε/iu.test(raw[0])) return note;
    // «υ' = 10» and then «υ'² = 100».
    if (CARRIED.test(say)) {
      const m = /\$([^$=]+)=\s*([-−]?\d+(?:[.,{}]+\d+)?)\$/.exec(say), v = m ? Number(m[2].replace(/[{}]/g, '').replace(',', '.')) : NaN;
      const nums = (l.text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((z) => Number(z.replace(',', '.')));
      if (m && Number.isFinite(v) && /[²³]|\^\s*\{?\d/.test(l.text) && nums.some((z) => close(z, v * v, 1e-6))) return note;
    }
    // «A_Σ' = 2A»: A is the amplitude the exercise names, and no ampere.
    if (UNIT.test(say)) { const u = /^(?:Η μονάδα|The unit) (\p{L})(?=\s)/u.exec(say)?.[1]; if (u && new RegExp(`(?<=πλ[άα]το\\p{L}*\\s+|μ[άα]ζα\\p{L}*\\s+|[όο]γκο\\p{L}*\\s+)${u === 'A' ? '[AΑ]' : u}(?!\\p{L})`, 'u').test(raw[0])) return note; }
    if (FRONT.test(say)) { const own = label(t); if (own && raw.slice(1, l.line - 1).some((z) => label(z) && label(z) !== own) && !raw.slice(1, l.line - 1).some((z) => label(z) === own) && attempt(() => chains(level(t)).length > 0)) return note; }
    return l;
  });
  return lines.some((l, i) => l !== check.lines[i]) ? { ...check, lines } : check;
}
