import type { SceneSpec } from './scene';

const NAMES_IT = /(?<!\p{L})(?:μοχλ(?:οσ|ο|ου|οι|ουσ)|levers?)(?!\p{L})/u;
const SOMETHING_ELSE = /πειραμα|ειδη|ειδουσ|ταξη|class|types?|kinds?|human|σωμα/;
const FORCE = /(\d+(?:[.,]\d+)?) ?(?:newtons?|n|νιουτον|νευτων)(?!\p{L})/gu;

/**
 * A lever in balance, drawn without the AI: the arms are as long as the two forces need, so the
 * picture is true to scale. Null when the words ask for something else. `t` is the folded request.
 */
export function leverScene(t: string, lang: 'el' | 'en'): SceneSpec | null {
  if (!NAMES_IT.test(t) || SOMETHING_ELSE.test(t)) return null;
  const s = (el: string, en: string) => (lang === 'el' ? el : en);
  const forces = [...t.matchAll(FORCE)].map((m) => ({ n: Number(m[1].replace(',', '.')), at: m.index ?? 0 }));
  const numbers = (t.match(/\d+(?:[.,]\d+)?/g) ?? []).length;
  // Lengths, masses or one force only: more than this picture knows.
  if (numbers !== forces.length || (forces.length !== 0 && forces.length !== 2)) return null;
  if (forces.length && !/ισορροπ|balanc|equilibr/.test(t)) return null;

  let [load, effort] = forces.length ? [forces[0].n, forces[1].n] : [3, 1];
  // Which of the two is the effort: the one whose number is nearer to that word.
  const effortAt = /effort|προσπαθει|δυναμη/.exec(t)?.index;
  const loadAt = /load|φορτιο|αντισταση|βαροσ/.exec(t)?.index;
  if (forces.length && effortAt !== undefined && loadAt !== undefined) {
    const [a, b] = forces.map((f) => f.at);
    if (Math.abs(loadAt - b) + Math.abs(effortAt - a) < Math.abs(loadAt - a) + Math.abs(effortAt - b)) [load, effort] = [effort, load];
  }
  const ratio = load / effort;
  if (!(ratio >= 1 / 6 && ratio <= 6)) return null;

  const show = (n: number) => String(Math.round(n * 100) / 100).replace('.', s('{,}', '.'));
  const times = (n: number) => (Math.abs(n - 1) < 1e-9 ? 'd' : `${show(n)}\\,d`);
  const near = forces.length ? times(Math.max(1, 1 / ratio)) : 'd_1';
  const far = forces.length ? times(Math.max(1, ratio)) : 'd_2';
  const pivot = 8 + 84 / (1 + ratio);
  const length = (n: number) => Math.max(9, (22 * n) / Math.max(load, effort));
  const name = (n: number, i: number) => (forces.length ? `$${show(n)}\\,N$` : `$F_${i}$`);
  const equal = forces.length ? `$${show(load)} \\cdot ${near} = ${show(effort)} \\cdot ${far}$` : '$F_1 \\cdot d_1 = F_2 \\cdot d_2$';
  return {
    type: 'scene',
    title: s('Μοχλός σε ισορροπία', 'A lever in balance'),
    panels: [
      {
        caption: s(`Οι ροπές είναι ίσες: ${equal}. Μεγαλύτερος βραχίονας, μικρότερη δύναμη.`, `The moments are equal: ${equal}. A longer arm needs a smaller force.`),
        parts: [
          { kind: 'line', x: 5, y: 28, x2: 95, y2: 28, color: 'black' },
          { kind: 'pivot', x: pivot, y: 34.5, w: 13, h: 12, color: 'grey' },
          { kind: 'arrow', x: 8, y: 29, x2: 8, y2: 29 + length(load), text: name(load, 1), color: 'red' },
          { kind: 'arrow', x: 92, y: 29, x2: 92, y2: 29 + length(effort), text: name(effort, 2), color: 'blue' },
          { kind: 'line', x: 8, y: 18, x2: pivot, y2: 18, dashed: true, text: `$${near}$`, color: 'grey' },
          { kind: 'line', x: pivot, y: 18, x2: 92, y2: 18, dashed: true, text: `$${far}$`, color: 'grey' },
        ],
      },
    ],
  };
}
