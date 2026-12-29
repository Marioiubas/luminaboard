import { foldForMatch } from '../commonFormulas';
import { leverScene } from './lever';
import type { ScenePanel, SceneSpec } from './scene';

/** Ready-made pictures for ideas teachers ask for most. They draw at once, and without AI. */

type Say = (el: string, en: string) => string;

const thermo = (s: Say): ScenePanel[] => [
  {
    title: s('Μηδενικός νόμος', 'Zeroth law'),
    caption: s('Αν το Α και το Β είναι σε θερμική ισορροπία με το Γ, είναι και μεταξύ τους: ίδια θερμοκρασία.', 'If A and B are each in thermal equilibrium with C, they are in equilibrium with each other: same temperature.'),
    parts: [
      { kind: 'box', x: 20, y: 22, w: 24, h: 18, text: 'A', color: 'orange' },
      { kind: 'box', x: 80, y: 22, w: 24, h: 18, text: s('Β', 'B'), color: 'orange' },
      { kind: 'box', x: 50, y: 56, w: 24, h: 18, text: s('Γ', 'C'), color: 'orange' },
      { kind: 'line', x: 28, y: 32, x2: 40, y2: 46, text: '$T_A = T_Γ$'.replace('Γ', s('Γ', 'C')), color: 'grey' },
      { kind: 'line', x: 72, y: 32, x2: 60, y2: 46, text: `$T_${s('Β', 'B')} = T_${s('Γ', 'C')}$`, color: 'grey' },
      { kind: 'line', x: 33, y: 22, x2: 67, y2: 22, dashed: true, text: `$T_A = T_${s('Β', 'B')}$`, color: 'red' },
    ],
  },
  {
    title: s('1ος νόμος: η ενέργεια διατηρείται', '1st law: energy is conserved'),
    caption: s('Η θερμότητα που παίρνει το αέριο αυξάνει την εσωτερική του ενέργεια και παράγει έργο: $Q = ΔU + W$', 'The heat a gas takes in raises its internal energy and does work: $Q = ΔU + W$'),
    parts: [
      { kind: 'piston', x: 50, y: 32, w: 30, h: 42, level: 0.5 },
      { kind: 'flame', x: 50, y: 62, w: 9, h: 13 },
      { kind: 'arrow', x: 24, y: 58, x2: 34, y2: 46, text: '$Q$', color: 'orange' },
      { kind: 'arrow', x: 74, y: 28, x2: 74, y2: 8, text: '$W$', color: 'green' },
      { kind: 'text', x: 84, y: 44, text: '$ΔU$', color: 'blue' },
    ],
  },
  {
    title: s('2ος νόμος: η φυσική κατεύθυνση', '2nd law: the natural direction'),
    caption: s('Η θερμότητα πηγαίνει μόνη της από το θερμό στο ψυχρό σώμα, ποτέ αντίστροφα. Η εντροπία απομονωμένου συστήματος δεν μειώνεται.', 'Heat flows by itself from hot to cold, never back. The entropy of an isolated system never decreases.'),
    parts: [
      { kind: 'box', x: 20, y: 28, w: 28, h: 26, text: s('Θερμό', 'Hot'), color: 'red' },
      { kind: 'box', x: 80, y: 28, w: 28, h: 26, text: s('Ψυχρό', 'Cold'), color: 'blue' },
      { kind: 'arrow', x: 36, y: 24, x2: 64, y2: 24, text: '$Q$', color: 'orange' },
      { kind: 'arrow', x: 62, y: 54, x2: 38, y2: 54, dashed: true, color: 'grey' },
      { kind: 'cross', x: 50, y: 54, w: 8, h: 8 },
    ],
  },
  {
    title: s('3ος νόμος: το απόλυτο μηδέν', '3rd law: absolute zero'),
    caption: s('Όσο $T \\to 0\\ K$, η εντροπία τέλειου κρυστάλλου τείνει στο μηδέν. Το απόλυτο μηδέν δεν επιτυγχάνεται.', 'As $T \\to 0\\ K$ the entropy of a perfect crystal goes to zero. Absolute zero is never reached.'),
    parts: [
      { kind: 'thermometer', x: 16, y: 32, h: 44, w: 9, level: 0.06, text: '$0\\ K$' },
      { kind: 'solid', x: 58, y: 28, w: 38, h: 38, color: 'cyan', text: s('τέλεια τάξη', 'perfect order') },
      { kind: 'text', x: 58, y: 65, text: '$S \\to 0$', color: 'cyan' },
    ],
  },
];

const newton = (s: Say): ScenePanel[] => [
  {
    title: s('1ος νόμος: αδράνεια', '1st law: inertia'),
    caption: s('Αν $ΣF = 0$, το σώμα μένει ακίνητο ή κινείται με σταθερή ταχύτητα.', 'If $ΣF = 0$ the body stays at rest or keeps a constant velocity.'),
    parts: [
      { kind: 'line', x: 4, y: 56, x2: 96, y2: 56, color: 'grey' },
      { kind: 'cart', x: 34, y: 49, w: 24, h: 13, color: 'blue' },
      { kind: 'arrow', x: 48, y: 46, x2: 74, y2: 46, text: s('$υ$ σταθερή', 'constant $v$'), color: 'green' },
      { kind: 'text', x: 50, y: 16, text: '$ΣF = 0$', color: 'red' },
    ],
  },
  {
    title: s('2ος νόμος: επιτάχυνση', '2nd law: acceleration'),
    caption: s('Η επιτάχυνση είναι ανάλογη της συνολικής δύναμης: $ΣF = m\\,α$', 'The acceleration is proportional to the net force: $ΣF = m\\,a$'),
    parts: [
      { kind: 'line', x: 4, y: 56, x2: 96, y2: 56, color: 'grey' },
      { kind: 'cart', x: 34, y: 49, w: 24, h: 13, text: '$m$', color: 'blue' },
      { kind: 'arrow', x: 47, y: 46, x2: 82, y2: 46, text: '$F$', color: 'red' },
      { kind: 'arrow', x: 24, y: 24, x2: 48, y2: 24, text: s('$α$', '$a$'), color: 'purple' },
    ],
  },
  {
    title: s('3ος νόμος: δράση – αντίδραση', '3rd law: action – reaction'),
    caption: s('Όταν το Α ασκεί δύναμη στο Β, το Β ασκεί στο Α ίση και αντίθετη δύναμη.', 'When A pushes B, B pushes A with an equal and opposite force.'),
    parts: [
      { kind: 'circle', x: 38, y: 40, w: 24, h: 24, text: s('Α', 'A'), color: 'blue' },
      { kind: 'circle', x: 62, y: 40, w: 24, h: 24, text: s('Β', 'B'), color: 'orange' },
      { kind: 'arrow', x: 26, y: 40, x2: 6, y2: 40, text: s('$F_{ΒΑ}$', '$F_{BA}$'), color: 'orange' },
      { kind: 'arrow', x: 74, y: 40, x2: 94, y2: 40, text: s('$F_{ΑΒ}$', '$F_{AB}$'), color: 'blue' },
    ],
  },
];

const states = (s: Say): ScenePanel[] => [
  { title: s('Στερεό', 'Solid'), caption: s('Τα σωματίδια πάλλονται γύρω από σταθερές θέσεις.', 'The particles vibrate about fixed places.'), parts: [{ kind: 'solid', x: 50, y: 35, w: 52, h: 52 }] },
  { title: s('Υγρό', 'Liquid'), caption: s('Κοντά το ένα στο άλλο, αλλά γλιστρούν: έχει όγκο, όχι σχήμα.', 'Close together but sliding past each other: fixed volume, no fixed shape.'), parts: [{ kind: 'liquid', x: 50, y: 35, w: 52, h: 52 }] },
  { title: s('Αέριο', 'Gas'), caption: s('Μακριά και γρήγορα προς κάθε κατεύθυνση: γεμίζει το δοχείο.', 'Far apart and fast in every direction: it fills the container.'), parts: [{ kind: 'gas', x: 50, y: 35, w: 52, h: 52, level: 0.9 }] },
];

const ORDINALS: Array<[RegExp, number]> = [
  [/(?<![\p{L}\d])(?:μηδενικ\p{L}*|zeroth)/u, 0],
  [/(?<![\p{L}\d])(?:πρωτο(?:σ|υ|ν)?|1οσ?|1ου|first|1st)(?![\p{L}\d])/u, 1],
  [/(?<![\p{L}\d])(?:δευτερο(?:σ|υ|ν)?|2οσ?|2ου|second|2nd)(?![\p{L}\d])/u, 2],
  [/(?<![\p{L}\d])(?:τριτο(?:σ|υ|ν)?|3οσ?|3ου|third|3rd)(?![\p{L}\d])/u, 3],
];

/** The ready-made picture a short request names, with only the laws it asks for (`slide`: what is written on the slide). */
export function findScene(request: string, lang: 'el' | 'en', slide = ''): SceneSpec | null {
  const t = foldForMatch(request).replace(/ς/g, 'σ');
  const words = t.split(' ').length;
  if (words > 40) return null;
  const s: Say = (el, en) => (lang === 'el' ? el : en);
  const lever = words <= 24 ? leverScene(t, lang) : null;
  if (lever) return lever;
  const laws = /νομ(?:ο|ουσ|οι|ων|οσ|ου)(?!\p{L})|(?<![a-z])laws?(?![a-z])/u.test(t);
  const all = /(?:πρωτ(?:οι|ουσ) τρ|(?<!\p{L})τρεισ|(?<!\p{L})τριων|(?<![\d.])3(?!\p{L}|\d)|(?:first )?three)/u.test(t);
  const several = /νομ(?:ουσ|οι|ων)(?!\p{L})|(?<![a-z])laws(?![a-z])/u.test(t);
  const named = ORDINALS.filter(([re]) => re.test(t)).map(([, n]) => n);
  // A long request for one law wants something of its own; a long one for the laws only spells them out.
  if (words > 14 && !(laws && several)) return null;
  if (laws && /θερμοδυναμικ|thermodynamic/.test(t)) {
    const panels = thermo(s);
    const wanted = named.length > 1 ? named : all ? [1, 2, 3] : named.length && !several ? named : several ? [0, 1, 2, 3] : [];
    // «Show them» about notes with all four laws: a picture that stops at the second leaves one out.
    const last = wanted.join() === '0,1,2' && /θερμοδυναμικ|thermodynamic/.test(foldForMatch(slide)) && ORDINALS[3][0].test(foldForMatch(slide).replace(/ς/g, 'σ'));
    if (last) wanted.push(3);
    if (!wanted.length) return null;
    return { type: 'scene', title: wanted.length > 1 ? s('Οι νόμοι της θερμοδυναμικής', 'The laws of thermodynamics') : undefined, panels: wanted.map((n) => panels[n]) };
  }
  if (laws && /(?:νευτων|νιουτον|newton)/.test(t) && !/βαρυτητ|παγκοσμι|ελξ|gravit|cooling|ψυξ/.test(t)) {
    const panels = newton(s);
    const wanted = named.length > 1 ? named.filter(Boolean) : all ? [1, 2, 3] : named.length && !several ? named.filter(Boolean) : several ? [1, 2, 3] : [];
    if (!wanted.length) return null;
    return { type: 'scene', title: wanted.length > 1 ? s('Οι νόμοι του Νεύτωνα', 'Newton’s laws of motion') : undefined, panels: wanted.map((n) => panels[n - 1]) };
  }
  if (/(?:φασεισ|καταστασεισ) τησ υλησ|states of matter|(?:στερεο|solid)\p{L}*.*(?:υγρο|liquid).*(?:αερι|gas)/u.test(t)) {
    return { type: 'scene', title: s('Οι καταστάσεις της ύλης', 'States of matter'), panels: states(s) };
  }
  return null;
}
