import { parseUnit } from '../quantities';
import { givens, level, numeral } from './formula';
import type { Sheet } from './common';
import type { Say } from './lines';

/**
 * Units that went wrong on the way into the formula: 100 cm² written as 1 m², 5 μC as 5·10⁻³ C, minutes or km/h put
 * in beside seconds and metres, turns per minute taken as hertz.
 */
const near = (a: number, b: number, e = 0.02) => Math.abs(a - b) <= e * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const PREFIX: Say = ['Λάθος **μετατροπή μονάδων**: m = 10⁻³, μ = 10⁻⁶, n = 10⁻⁹, p = 10⁻¹², και 1 cm² = 10⁻⁴ m², 1 cm³ = 10⁻⁶ m³, 1 L = 10⁻³ m³.', 'The **units** were converted wrongly: m = 10⁻³, μ = 10⁻⁶, n = 10⁻⁹, p = 10⁻¹², and 1 cm² = 10⁻⁴ m², 1 cm³ = 10⁻⁶ m³, 1 L = 10⁻³ m³.'];
const kind = (u: string) => { const d = parseUnit(u.replace(/\s/g, '').replace(/(?<=[a-zA-Z])(?=-?\d)/g, '^').replace(/\^\^/g, '^'), true); return d ? JSON.stringify(d.dim) : null; };

export function converted({ raw, q, lines, put }: Sheet): void {
  const all = givens(raw), text = level(raw);
  // Minutes in words too, which are not read as a unit.
  const min = [...text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*(?:min|λεπτ[άαόο]|λεπτών|λεπτων)(?![\p{L}\d])/gu)].map((m) => Number(m[1])), kmh = [...text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*km\/h/g)].map((m) => Number(m[1]));
  const watts = [...text.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*W(?![\p{L}\/])/gu)].map((m) => Number(m[1]));
  const others = (v: number, unit: RegExp) => [...text.matchAll(/(?<![\d.\p{L}^])(\d+(?:\.\d+)?)\s*([\p{L}/°²³^\d]*)/gu)].some((m) => near(Number(m[1]), v, 1e-6) && !unit.test(m[2]));
  const turns = /(\d+(?:\.\d+)?)\s*(?:στροφες|περιστροφες)\s*(?:ανα|το|στο|\/|σε\s+(?:1|ενα))\s*(?:λεπτο|min)|(\d+(?:\.\d+)?)\s*rpm/u.exec(q);
  for (const l of lines) {
    for (const c of l.cs) {
      const at = c.sides.map((s) => numeral(s)), last = at[at.length - 1], end = c.sides[c.sides.length - 1];
      // «100 cm² = 1 m²»: both are written numbers with units of one kind.
      for (let k = 1; k < at.length; k++) {
        const [a, b] = [at[k - 1], at[k]], clean = (s: string) => /^\s*[-+]?\d+(?:\.\d+)?(?:\*10\^\(?-?\d+\)?)?\s*\p{L}[^*]*$/u.test(s.replace(/\s*\*\s*/g, '*'));
        if (!a || !b || !a.unit || !b.unit || a.unit === b.unit || c.rels[k - 1] !== '=' || !clean(c.sides[k]) || /°|K|Å|^M$|u$/.test(a.unit + b.unit) || near(a.si, b.si, 0.06) || !a.si || !b.si) continue;
        if (kind(a.unit) && kind(a.unit) === kind(b.unit)) put(l.i, PREFIX);
      }
      if (!last) continue;
      // 6,6·10⁻³⁴/(1,8·10⁻²⁴) = 3,67·10⁻⁸: the digits are right and the power of ten is not.
      for (let k = 1; k < at.length; k++) { const [a, b] = [at[k - 1], at[k]]; if (a && b && a.raw && b.raw && !a.unit && b.raw === b.si && c.rels[k - 1] === '=' && /10\^/.test(c.sides[k - 1]) && /10\^/.test(c.sides[k])) { const p = Math.log10(Math.abs(b.raw / a.raw)), n = Math.round(p); if (n && Math.abs(p - n) < 0.01 && !/\/\s*[\d.]+\s*\*\s*10/.test(c.sides[k - 1])) put(l.i, ['Λάθος **δύναμη του 10**: στη διαίρεση οι εκθέτες αφαιρούνται, στον πολλαπλασιασμό προστίθενται.', 'Wrong **power of ten**: exponents are subtracted in a division and added in a product.']); } }
      // Each product: what is in it.
      for (const s of c.sides.slice(1)) {
        if (!/[*/]/.test(s) || /min|h(?!\p{L})|km|λεπτ/u.test(s) || /60|3\.6|3600|1000|10\^/.test(s)) continue;
        const nums = [...s.matchAll(/(?<![\d.\p{L}^(])(\d+(?:\.\d+)?)(?![\d.])/gu)].map((m) => Number(m[1]));
        const inSI = /(?<![\p{L}\d/])(?:J|C|m|m\/s|N|V|Wb)\s*[.,;]?\s*$/u.test(end);
        if (min.length === 1 && nums.some((n) => near(n, min[0], 1e-6)) && !others(min[0], /^(?:min|λεπτ)/) && /(?<![\p{L}\d/])(?:J|C|m)\s*[.,;]?\s*$/u.test(end) && min[0] !== 1) put(l.i, ['Ο χρόνος μπαίνει σε **δευτερόλεπτα**: 1 min = 60 s.', 'The time goes in **seconds**: 1 min = 60 s.']);
        if (/(?<!\p{L})kWh\s*[.,;]?\s*$/u.test(end) && min.length === 1 && nums.some((n) => near(n, min[0], 1e-6)) && !others(min[0], /^(?:min|λεπτ)/)) put(l.i, ['Για kWh ο χρόνος μπαίνει σε **ώρες**: 60 min = 1 h.', 'For kWh the time goes in **hours**: 60 min = 1 h.']);
        if (watts.length && /(?<!\p{L})kWh\s*[.,;]?\s*$/u.test(end) && nums.some((n) => watts.includes(n)) && !/kW\s*\*|\^/.test(s)) put(l.i, ['Για kWh η ισχύς μπαίνει σε **kW**: 1000 W = 1 kW.', 'For kWh the power goes in **kW**: 1000 W = 1 kW.']);
        if (kmh.some((v) => nums.some((n) => near(n, v, 1e-6)) && !others(v, /^km/)) && inSI && !/km/.test(l.t)) put(l.i, ['Η ταχύτητα μπαίνει σε **m/s**: διαιρέστε τα km/h με το 3,6.', 'The speed goes in **m/s**: divide the km/h by 3.6.']);
      }
      // f = 120 Hz for 120 turns a minute.
      if (turns && /^(?:f|v|ν)$/.test(c.name.trim()) && !/60|min|rpm/.test(l.t) && near(last.raw, Number(turns[1] ?? turns[2]), 1e-6) && /Hz|s\^?-1|\/s/.test(last.unit)) put(l.i, ['Οι στροφές **ανά λεπτό** διαιρούνται με το 60 για να γίνουν Hz (στροφές ανά δευτερόλεπτο).', 'Turns **per minute** are divided by 60 to give Hz (turns per second).']);
      // 5 μC = 5·10⁻³ C: the number of the exercise with another power of ten.
      const m = /^\s*(-?\d+(?:\.\d+)?)\*10\^\(?(-?\d+)\)?\s*([\p{L}/^\d²³]*)\s*$/u.exec(end.replace(/\s*\*\s*/g, '*'));
      if (m && c.sides.length === 2) {
        const v = Number(m[1]), full = v * 10 ** Number(m[2]), g = all.filter((z) => near(Math.abs(z.raw), Math.abs(v), 1e-6) && /^(?:(?:[mμnpk])(?:C|A|F|T|H|V)|[cmknμ]m)$/.test(z.unit));
        if (g.length === 1 && (g[0].name ? g[0].name === c.name.trim() : /C$/.test(g[0].unit) ? /^[qQ]$/.test(c.name.trim()) : /m$/.test(g[0].unit) && /^(?:r|R|d|l|L|x)$/.test(c.name.trim()) && !others(Math.abs(v), new RegExp(`^${g[0].unit}`))) && last.unit && last.unit === g[0].unit.slice(1) && !near(Math.abs(g[0].si), Math.abs(full))) put(l.i, PREFIX);
      }
    }
    // The charge of the electron.
    if (/ev/.test(q)) for (const m of l.s.matchAll(/1\.6(?:0\d*)?\*10\^\(?(-1\d)\)?(?!\d)/g)) if (m[1] !== '-19' && /ev/i.test(l.t)) put(l.i, ['1 eV = 1,6·10⁻¹⁹ J.', '1 eV = 1.6·10⁻¹⁹ J.']);
  }
}
