import type { TableSpec, Tint } from '../../shared/diagram/organise';
import type { DiagramElement, RoomState, VoiceAction } from '../../shared/types';
import { layoutSpec } from './diagramEngine';
import { organiseStep } from './organiseStep';
import { foldGreek } from './voiceRulesEl';

/**
 * «Ταξινόμησε τον πίνακα 5 3 8 1 με φυσαλίδα», «δείξε τα βήματα της δυαδικής αναζήτησης για το 7»: worked out here, pass
 * by pass, as the class does it by hand. With an array on the slide and no numbers said, it is about that one.
 */
const elementsHere = (room: RoomState) => room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
const lastArray = (room: RoomState) => elementsHere(room).filter((e): e is DiagramElement => e.kind === 'diagram' && e.spec.type === 'table' && /^Πίνακας \p{L}\[\d+\]$/u.test(e.spec.title ?? '')).pop();
const numbersIn = (s: string) => (s.match(/(?<![\p{L}\d.])-?\d+(?:\.\d+)?(?![\p{L}\d])/gu) ?? []).map(Number);
const shown = (n: number) => String(n).replace('.', ',');

/** φυσαλίδα as the book has it: after the pass i the first i − 1 places are final. */
export function bubblePasses(list: number[], down = false): Array<{ i: number; list: number[]; swaps: number }> {
  const a = [...list], out: Array<{ i: number; list: number[]; swaps: number }> = [];
  for (let i = 2; i <= a.length; i++) {
    let swaps = 0;
    for (let j = a.length; j >= i; j--) if (down ? a[j - 2] < a[j - 1] : a[j - 2] > a[j - 1]) { [a[j - 2], a[j - 1]] = [a[j - 1], a[j - 2]]; swaps++; }
    out.push({ i, list: [...a], swaps });
  }
  return out;
}
export function binarySteps(list: number[], key: number): { rows: Array<[number, number, number, number, string]>; at: number } {
  let [first, last, at] = [1, list.length, 0];
  const rows: Array<[number, number, number, number, string]> = [];
  while (first <= last && !at) {
    const mid = Math.floor((first + last) / 2), v = list[mid - 1];
    rows.push([first, last, mid, v, v === key ? `${shown(v)} = ${shown(key)}: βρέθηκε` : v < key ? `${shown(v)} < ${shown(key)}: δεξιά` : `${shown(v)} > ${shown(key)}: αριστερά`]);
    if (v === key) at = mid; else if (v < key) first = mid + 1; else last = mid - 1;
  }
  return { rows, at };
}

const SORTS = /(?:ταξινομησ(?:ε|εισ|ουμε)|βαλε (?:σε σειρα|στη σειρα)|ταξινομηση)/, STEPS = /(?:βημα(?:τα)?(?: |$)|βημα βημα|περασματα|πωσ (?:δουλευει|λειτουργει|ταξινομειται|γινεται|παει)|εκτελεση|παραδειγμα|με το χερι|σαρωσεισ)/;
const SEEK = /(?:δυαδικ\S* αναζητησ\S*|σειριακ\S* αναζητησ\S*|γραμμικ\S* αναζητησ\S*)/;

export function arraySteps(t: string, room: RoomState): VoiceAction | null {
  if (/(?:αλγοριθμ|προγραμμα|κωδικα|διαγραμμα ροησ|πινακα τιμων|ασκησ|λεξεισ|ονοματα|γραμμεσ|λιστα|σημειωσεισ|ορισμο)/.test(t)) return null;
  const bubble = /φυσαλιδ|ευθειασ ανταλλαγησ/.test(t), seek = SEEK.test(t), sorts = SORTS.test(t) && !/^ταξινομηση$/.test(t);
  if (!(seek && (STEPS.test(t) || /^(?:ψαξε|βρεσ|αναζητησε|κανε|δειξε)/.test(t))) && !(bubble && (STEPS.test(t) || (sorts && (/^(?:ταξινομησ|βαλε)/.test(t) || numbersIn(t).length > 1)))) && !(sorts && /^(?:ταξινομησε|βαλε|δειξε)/.test(t) && /πινακα|^ταξινομησε τον?(?: |$)/.test(t))) return null;
  const drawn = lastArray(room), here = drawn && (drawn.spec as TableSpec).rows[0].map((v) => Number(v.trim().replace(',', '.') || NaN));
  let said = numbersIn(t.replace(/(?<=\d)[,;](?=\s*-?\d)/g, ' ').replace(/(?:με|σε) \d+ (?:θεσεισ|στοιχεια)/, '')), key: number | null = null;
  if (seek) {
    const m = /(?:για το|για τον|ψαξε το|ψαξε τον|ψαξε για το|βρεσ το|βρεσ τον|αναζητησε το|αναζητησε τον|αναζητηση του|αναζητησησ του|του|το)(?: αριθμο| στοιχειο| αριθμου)? (-?\d+(?:\.\d+)?)(?= |$)/.exec(t);
    if (!m) return null;
    key = Number(m[1]);
    said = numbersIn(t.replace(m[0], ' ').replace(/(?<=\d)[,;](?=\s*-?\d)/g, ' '));
  }
  const list = said.length ? said : here ?? [];
  if (!list.length && !bubble) return null;
  // «Δείξε τα βήματα της φυσαλίδας» with no numbers anywhere: the usual example.
  const a = list.length ? list : [5, 3, 8, 1];
  if (a.length < 2 || a.length > 8 || a.some((n) => !Number.isFinite(n))) return null;
  // The array's own letter: Β[1], Β[2] for «Πίνακας Β».
  const A = (drawn && !said.length && /^Πίνακας (\p{L})/u.exec((drawn.spec as TableSpec).title ?? '')?.[1]) || 'Α';
  const at = drawn && !said.length ? { near: drawn.id, side: 'beside' as const } : {}, all = a.map(shown).join(', ');
  const table = (title: string, columns: string[], rows: Array<Array<string | number>>, tint?: Tint[]): VoiceAction | null => {
    const step = organiseStep({ kind: 'organise', layout: 'table', title, columns, rows: rows.map((r) => r.join(' | ')) }, room);
    return step.kind === 'organise' && step.diagram ? { ...step, ...at, ...(tint ? { diagram: withTint(step.diagram, tint, room) } : {}) } : null;
  };
  if (seek) {
    if (/δυαδικ/.test(t)) {
      if (a.some((v, i) => i > 0 && v < a[i - 1])) return { kind: 'answer', reply: 'Η δυαδική αναζήτηση χρειάζεται ταξινομημένο πίνακα: ταξινομήστε τον πρώτα.' };
      const { rows, at: found } = binarySteps(a, key!);
      return table(`Δυαδική αναζήτηση του ${shown(key!)} (${all})`, ['πρώτο', 'τελευταίο', 'μέσο', `${A}[μέσο]`, 'Σύγκριση'], [...rows, ...(found ? [] : [['', '', '', '', 'πρώτο > τελευταίο: δεν υπάρχει']])]);
    }
    const i = a.indexOf(key!), seen = i < 0 ? a : a.slice(0, i + 1);
    return table(`Σειριακή αναζήτηση του ${shown(key!)} (${all})`, ['i', `${A}[i]`, `${A}[i] = ${shown(key!)};`], seen.map((v, k) => [k + 1, shown(v), v === key ? 'ναι: βρέθηκε' : k === a.length - 1 ? 'όχι: δεν υπάρχει' : 'όχι']));
  }
  const down = /φθινουσα|μεγαλυτερο (?:στο|προσ το) μικροτερο/.test(t), passes = bubblePasses(a, down);
  // What is already in its place, pass by pass.
  const done: Tint[] = passes.flatMap((p, r) => p.list.flatMap((_, k) => (k < p.i - 1 || p.i === a.length ? [{ row: r + 2, col: k + 1, color: 'green' }] : [])));
  return table(`Φυσαλίδα, ${down ? 'φθίνουσα' : 'αύξουσα'} σειρά`, ['i', ...a.map((_, k) => `${A}[${k + 1}]`)], [['αρχή', ...a.map(shown)], ...passes.map((p) => [p.i, ...p.list.map(shown)])], done);
}

const withTint = (d: NonNullable<VoiceAction['diagram']>, tint: Tint[], room: RoomState): NonNullable<VoiceAction['diagram']> => {
  const made = layoutSpec({ ...(d.spec as TableSpec), tint }, room.language === 'en' ? 'en' : 'el');
  return made ? { ...d, ...made } : d;
};

/** «Τι έμεινε στη στοίβα;»: read from the one that is drawn. */
export function pileHolds(t: string, room: RoomState): VoiceAction | null {
  const m = /^(?:τι (?:εμεινε|μενει|εχει(?: μεινει)?|υπαρχει|περιεχει)|ποια στοιχεια (?:εμειναν|μενουν|εχει|υπαρχουν|περιεχει)|ποιο στοιχειο ειναι (?:στην κορυφη|μπροστα)|ποσα στοιχεια εχει)(?: (?:τωρα|μεσα))?(?: (?:στη|στην|η|μεσα στη|μεσα στην))? ?(στοιβα|ουρα)?(?: τωρα)?$/.exec(t);
  const el = m && elementsHere(room).filter((e): e is DiagramElement => e.kind === 'diagram' && e.spec.type === 'table' && new RegExp(m[1] ? (m[1] === 'ουρα' ? '^Ουρά' : '^Στοίβα') : '^(?:Στοίβα|Ουρά)').test(e.spec.title ?? '')).pop();
  if (!el) return null;
  const spec = el.spec as TableSpec, queue = foldGreek(spec.title ?? '').startsWith('ουρα'), values = (queue ? spec.rows[0] : spec.rows.map((r) => r[r.length - 1])).filter((v) => v.trim() && v !== '(άδεια)');
  if (!values.length) return { kind: 'answer', reply: queue ? 'Η ουρά είναι άδεια.' : 'Η στοίβα είναι άδεια.' };
  return { kind: 'answer', reply: queue ? `Η ουρά έχει ${values.length === 1 ? 'ένα στοιχείο' : `${values.length} στοιχεία`}: ${values.join(', ')}. Επόμενο βγαίνει το ${values[0]}.` : `Η στοίβα έχει ${values.length === 1 ? 'ένα στοιχείο' : `${values.length} στοιχεία`}, από την κορυφή: ${values.join(', ')}. Επόμενο βγαίνει το ${values[0]}.` };
}
