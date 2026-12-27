import type { Page } from './claims';
import { close, numberIn } from './lines';
import { denied } from './stated';

/** Where the exercise's own numbers fix the answer: a line that gives another value for it is wrong. */
const N = String.raw`(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)(?![\d.,]*\d|\s*[*/^√])`;
const read = (t: string, re: string): number => numberIn(new RegExp(re, 'u').exec(t)?.[1] ?? '?');
/** The last value of «name = … = value». */
export const valueOf = (t: string, name: string): number => { const m = new RegExp(String.raw`(?<![\p{L}\d]|[*/+·-]\s*)${name}\s*=\s*([^=<>≈⇔;]*(?:=[^=<>≈⇔;]*)*)`, 'u').exec(t); return m ? numberIn(m[1].split(/,\s|\s(?=\p{L}{2})/u)[0].split('=').pop()!.replace(/\s+\p{L}.*$/u, '').replace(/[.,]\s*$/, '').trim()) : NaN; };

/** |α + β| = |α| + |β|, though the angle is 120°. */
export function sums({ q, lines, put }: Page): void {
  const a = read(q, String.raw`\|\s*(?:α|a)\s*\|\s*=\s*${N}`), b = read(q, String.raw`\|\s*(?:β|b)\s*\|\s*=\s*${N}`), w = numberIn(/\((\d+)\*π\/180\)/.exec(q)?.[1] ?? '?');
  if (![a, b, w].every(Number.isFinite) || (q.match(/\*π\/180/g) ?? []).length !== 1 || !/γων[ίι]α|\(\s*α\s*,\s*β\s*\)/u.test(q) || /2\s*[αβ]|[αβ]\s*\//u.test(q.replace(/\|[^|]*\|\s*=\s*\d+/g, ''))) return;
  for (const l of lines.slice(1)) for (const s of [1, -1]) {
    const v = valueOf(l.t, String.raw`\|\s*(?:α|a)\s*${s > 0 ? '\\+' : '[-−]'}\s*(?:β|b)\s*\|`), right = Math.sqrt(a * a + b * b + 2 * s * a * b * Math.cos(w * Math.PI / 180));
    if (Number.isFinite(v) && !close(v, right, 0.01) && !denied(l.b)) put(l.i, ['Το μήκος αυτό δεν βγαίνει έτσι: $|\\vec α\\pm\\vec β|^2=|\\vec α|^2+|\\vec β|^2\\pm2\\,\\vec α\\cdot\\vec β$.', 'This length does not come out so: $|\\vec a\\pm\\vec b|^2=|\\vec a|^2+|\\vec b|^2\\pm2\\,\\vec a\\cdot\\vec b$.']);
  }
}

/** Similar triangles: Ε₁/Ε₂ = λ, where it is λ². */
export function similar({ q, b0, lines, put }: Page): void {
  if (/ομοι/.test(b0) && !/ογκ|στερε/.test(b0)) for (const l of lines.slice(1)) if (/(?<![\p{L}\d])[EΕ]_?\d'?\s*\/\s*[EΕ]_?\d'?\s*=\s*λ(?!\s*[²^\p{L}*\d_])/u.test(l.t) && !denied(l.b)) put(l.i, ['Τα εμβαδά όμοιων σχημάτων έχουν λόγο $λ^2$, όχι $λ$.', 'The areas of similar figures have ratio $λ^2$, not $λ$.']);
  const k = read(b0, String.raw`λογο\s+ομοιοτητας\s*(?:ισο\s+με\s*|=\s*|λ\s*=\s*)?${N}`);
  if (!/ομοι/.test(b0) || !(k > 0) || close(k, 1, 1e-6) || /ογκ|στερε/.test(b0) || q.split(/ομοι/i).length > 4) return;
  for (const l of lines.slice(1)) {
    const m = new RegExp(String.raw`(?<![\p{L}\d])[EΕ]_?\d?'?\s*/\s*[EΕ]_?\d?'?\s*=\s*(?:λ\s*=\s*)?${N}`, 'u').exec(l.t), v = m ? numberIn(m[1]) : NaN;
    if (Number.isFinite(v) && (close(v, k, 1e-6) || close(v, 1 / k, 1e-6)) && !denied(l.b)) put(l.i, ['Τα εμβαδά όμοιων σχημάτων έχουν λόγο $λ^2$, όχι $λ$.', 'The areas of similar figures have ratio $λ^2$, not $λ$.']);
  }
}

/** λ₁ = 2 and λ₁·λ₂ = −1, then λ₂ = 1/2. */
export function crossed({ lines, put }: Page): void {
  const said = lines.find((l) => /λ_?1\s*\*\s*λ_?2\s*=\s*-\s*1(?![\d.,]*\d)/.test(l.t));
  if (!said || denied(said.b)) return;
  const get = (t: string, n: string) => numberIn(new RegExp(String.raw`(?<![*/]\s*)(?<![\p{L}\d])λ_?${n}\s*=\s*(-?\s*\d+(?:[.,]\d+)?(?:\s*/\s*\d+)?)(?=\s*(?:$|[.,;]\s|[.;]$|\s\p{L}|⇔))`, 'u').exec(t)?.[1]?.replace(/\s/g, '') ?? '?');
  const firsts = lines.filter((l) => l.i <= said.i).map((l) => get(l.t, '1')).filter(Number.isFinite), l = lines.find((z) => z.i >= said.i && Number.isFinite(get(z.t, '2')));
  if (firsts.length === 1 && l && !close(firsts[0] * get(l.t, '2'), -1, 1e-6)) put(l.i, ['Οι κλίσεις κάθετων ευθειών έχουν γινόμενο $-1$: η δεύτερη είναι αντίστροφη **και** αντίθετη.', 'The slopes of perpendicular lines have product $-1$: the second is the reciprocal **with the opposite sign**.']);
}

/** y = 3x + 2 for every value: s is multiplied by 3, and the 2 does not count. */
export function scaled({ q, b0, lines, put }: Page): void {
  const m = /(?<!\p{L})y(?:_?i)?\s*=\s*(-?\s*\d+(?:[.,]\d+)?)\s*\*?\s*x(?:_?i)?\s*[-+]\s*\d+(?:[.,]\d+)?(?=\s|$|[.,;])/u.exec(q), s = read(q, String.raw`(?<![\p{L}\d_])s(?:_?x)?\s*=\s*${N}`), a = m ? Math.abs(numberIn(m[1].replace(/\s/g, ''))) : NaN;
  if (!Number.isFinite(a * s) || !/μεταβλητ|τιμ|δειγμα|αποκλιση/.test(b0)) return;
  for (const l of lines.slice(1)) { const v = valueOf(l.t, 's_?y'); if (Number.isFinite(v) && !close(v, a * s, 0.01) && !denied(l.b)) put(l.i, [`Όταν $y=αx+β$, η τυπική απόκλιση γίνεται $s_y=|α|\\,s_x$: ο σταθερός όρος δεν την αλλάζει.`, 'When $y=ax+b$, the standard deviation becomes $s_y=|a|\\,s_x$: the constant does not change it.']); }
}

/** A right angle at Α and its height ΑΔ: ΑΔ² = ΒΔ·ΔΓ. */
export function height({ q, b0, lines, put }: Page): void {
  const t = q.replace(/A/g, 'Α').replace(/B/g, 'Β'), x = read(t, String.raw`(?:ΒΔ|ΔΒ)\s*=\s*${N}`), y = read(t, String.raw`(?:ΔΓ|ΓΔ)\s*=\s*${N}`);
  if (!Number.isFinite(x * y) || !/ορθογωνιο/.test(b0) || !/υψος/.test(b0) || !/Α\s*=\s*\(90\*π\/180\)|\(\s*Α\s*=/u.test(t) || /παραλληλογραμμ|τραπεζ/.test(b0)) return;
  for (const l of lines.slice(1)) {
    const u = l.t.replace(/A/g, 'Α').replace(/B/g, 'Β'), v2 = valueOf(u, '(?:ΑΔ|ΔΑ)\\s*(?:²|\\^2)'), v = valueOf(u, '(?:ΑΔ|ΔΑ)');
    if ((Number.isFinite(v2) && !close(v2, x * y, 0.01) || Number.isFinite(v) && !close(v, Math.sqrt(x * y), 0.01)) && !denied(l.b)) { put(l.i, ['Το ύψος προς την υποτείνουσα δίνει $ΑΔ^2=ΒΔ\\cdotΔΓ$.', 'The height to the hypotenuse gives $ΑΔ^2=ΒΔ\\cdotΔΓ$.']); return; }
  }
}
