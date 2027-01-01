import { foldForMatch } from '../commonFormulas';
import type { DiagramSpec } from './types';
import { compileExpression } from './expr';
import { freeLetters } from './params';

/**
 * Ready-made diagrams for common Λύκειο requests. They draw instantly without AI, and they are the
 * example chips in the Diagram window. `keys` are folded (no accents, lower case) word stems that
 * must all appear in the request.
 */
export interface DiagramPreset {
  id: string;
  name: { en: string; el: string };
  keys: string[][];
  /** Stems that mean the request is about something else (another graph, a circuit): no match. */
  exclude?: string[];
  /** Stems of other things this drawing shows: naming them asks for nothing more. */
  also?: string[];
  spec: (lang: 'el' | 'en') => DiagramSpec;
}

const W = (lang: 'el' | 'en') => (lang === 'el' ? '$\\vec{B}$' : '$\\vec{W}$');
const FR = (lang: 'el' | 'en') => (lang === 'el' ? '$\\vec{T}$' : '$\\vec{f}$');

export const DIAGRAM_PRESETS: DiagramPreset[] = [
  {
    id: 'incline',
    name: { en: 'Block on an incline', el: 'Σώμα σε κεκλιμένο επίπεδο' },
    keys: [['κεκλιμεν'], ['incline'], ['πλαγι', 'επιπεδ'], ['ramp']],
    also: ['δυναμ', 'κιβωτι', 'κουτι', 'τριβ', 'βαροσ', 'αξον', 'force', 'box', 'friction', 'weight', 'body', 'plane'],
    spec: (lang) => ({
      type: 'forces',
      title: lang === 'el' ? 'Σώμα σε κεκλιμένο επίπεδο' : 'Block on an incline',
      body: 'box',
      surface: 'incline',
      angle: 30,
      angleLabel: '$\\varphi$',
      axes: true,
      forces: [
        { label: W(lang), dir: 'down' },
        { label: '$\\vec{N}$', dir: 'normal', from: 'surface', size: 0.87 },
        { label: FR(lang), dir: 'along_up', from: 'surface', size: 0.4 },
      ],
    }),
  },
  {
    id: 'floor',
    name: { en: 'Pushed block with friction', el: 'Σώμα σε δάπεδο με τριβή' },
    keys: [['δαπεδ'], ['οριζοντι', 'επιπεδ'], ['floor'], ['τριβ', 'σωμα'], ['friction', 'block']],
    also: ['δυναμ', 'κιβωτι', 'κουτι', 'βαροσ', 'force', 'box', 'weight', 'body', 'block', 'friction'],
    spec: (lang) => ({
      type: 'forces',
      title: lang === 'el' ? 'Σώμα σε οριζόντιο δάπεδο' : 'Block on a rough floor',
      body: 'box',
      surface: 'floor',
      motion: 'right',
      forces: [
        { label: W(lang), dir: 'down' },
        { label: '$\\vec{N}$', dir: 'up' },
        { label: '$\\vec{F}$', dir: 'right', size: 1.2 },
        { label: FR(lang), dir: 'left', from: 'surface', size: 0.5 },
      ],
    }),
  },
  {
    id: 'hanging',
    name: { en: 'Body hanging from a rope', el: 'Σώμα κρεμασμένο από νήμα' },
    keys: [['κρεμ'], ['hanging'], ['hangs']],
    also: ['δυναμ', 'σχοιν', 'σκοιν', 'βαροσ', 'τασ', 'force', 'string', 'weight', 'block', 'box'],
    spec: (lang) => ({
      type: 'forces',
      title: lang === 'el' ? 'Σώμα κρεμασμένο από νήμα' : 'Body hanging from a rope',
      body: 'ball',
      surface: 'ceiling',
      hanging: true,
      forces: [
        { label: W(lang), dir: 'down' },
        { label: '$\\vec{T}$', dir: 'up' },
      ],
    }),
  },
  {
    id: 'horizontal-launch',
    name: { en: 'Horizontal launch', el: 'Οριζόντια βολή' },
    keys: [['οριζοντι', 'βολ'], ['horizontal', 'launch'], ['horizontal', 'projectile']],
    also: ['τροχι', 'motion', 'path', 'trajector'],
    spec: (lang) => ({ type: 'projectile', title: lang === 'el' ? 'Οριζόντια βολή' : 'Horizontal launch', launch: 'horizontal', showVelocity: true, showComponents: true }),
  },
  {
    id: 'oblique-launch',
    name: { en: 'Projectile at an angle', el: 'Πλάγια βολή' },
    keys: [['πλαγι', 'βολ'], ['projectile'], ['angle', 'launch']],
    also: ['τροχι', 'motion', 'path', 'trajector'],
    spec: (lang) => ({ type: 'projectile', title: lang === 'el' ? 'Πλάγια βολή' : 'Projectile at an angle', launch: 'angled', angle: 45, showVelocity: true, showComponents: true }),
  },
  {
    id: 'x-t',
    name: { en: 'Position–time graph (uniform acceleration)', el: 'Διάγραμμα x–t (ευθύγραμμη ομαλά επιταχυνόμενη)' },
    // Only for accelerated motion: in uniform motion x–t is a straight line, so that goes to the AI.
    keys: [
      ['x', 't', 'επιταχυνομεν'],
      ['θεσ', 'χρον', 'επιταχυνομεν'],
      ['μετατοπισ', 'χρον', 'επιταχυνομεν'],
      ['position', 'time', 'accelerat'],
      ['displacement', 'time', 'accelerat'],
    ],
    also: ['κινησ', 'motion'],
    exclude: ['ομαλη', 'σταθερη', 'uniform', 'constant', 'επιβραδυνομεν', 'decelerat'],
    spec: (lang) => ({
      type: 'graph',
      title: lang === 'el' ? 'Διάγραμμα x–t' : 'Position–time graph',
      x: { label: 't (s)', min: 0, max: 10 },
      y: { label: 'x (m)', min: 0, max: 160 },
      curves: [{ expr: '5*x + x^2', label: lang === 'el' ? '$x = υ_0 t + \\frac{1}{2}αt^2$' : '$x = v_0 t + \\frac{1}{2}at^2$' }],
    }),
  },
  {
    id: 'v-t',
    name: { en: 'Velocity–time graph (uniform acceleration)', el: 'Διάγραμμα υ–t (ευθύγραμμη ομαλά επιταχυνόμενη)' },
    also: ['κινησ', 'motion', 'accelerated'],
    keys: [['υ', 't'], ['v', 't'], ['ταχυτητ', 'χρον'], ['velocity', 'time'], ['επιταχυνομεν'], ['accelerated', 'motion']],
    // A request for another graph of the same motion (x–t, α–t) must not get this one.
    exclude: ['x', 's', 'α', 'θεσ', 'μετατοπισ', 'διαστημ', 'επιταχυνσ', 'position', 'displacement', 'distance', 'acceleration', 'επιβραδυνομεν', 'decelerat'],
    spec: (lang) => ({
      type: 'graph',
      title: lang === 'el' ? 'Διάγραμμα υ–t' : 'Velocity–time graph',
      x: { label: 't (s)', min: 0, max: 10 },
      y: { label: lang === 'el' ? 'υ (m/s)' : 'v (m/s)', min: 0, max: 25 },
      curves: [{ expr: '5 + 2*x', label: lang === 'el' ? '$υ = υ_0 + αt$' : '$v = v_0 + at$' }],
      shade: { curve: 0, from: 0, to: 8, label: 'Δx' },
    }),
  },
  {
    id: 'parabola',
    name: { en: 'Parabola y = x² − 4', el: 'Παραβολή y = x² − 4' },
    keys: [['παραβολ'], ['parabola'], ['τετραγωνικ']],
    also: ['συναρτησ', 'function'],
    spec: () => ({
      type: 'graph',
      title: '$y = x^2 - 4$',
      x: { label: 'x', min: -4, max: 4 },
      y: { label: 'y', min: -5, max: 8 },
      curves: [{ expr: 'x^2 - 4' }],
      points: [
        { x: -2, y: 0, label: '-2' },
        { x: 2, y: 0, label: '2' },
        { x: 0, y: -4, label: 'Κ' },
      ],
    }),
  },
  {
    id: 'sine',
    name: { en: 'Sine wave', el: 'Γραφική παράσταση ημιτόνου' },
    keys: [['ημιτον'], ['sine'], ['ημ', 'x']],
    also: ['συναρτησ', 'κυμα', 'καμπυλ', 'function', 'curve'],
    spec: (lang) => ({
      type: 'graph',
      title: lang === 'el' ? '$y = ημx$' : '$y = \\sin x$',
      x: { label: 'x', min: -0.5, max: 6.8 },
      y: { label: 'y', min: -1.5, max: 1.5 },
      curves: [{ expr: 'sin(x)' }],
      lines: [{ y: 1, dashed: true }, { y: -1, dashed: true }],
    }),
  },
  {
    id: 'series',
    name: { en: 'Series circuit', el: 'Κύκλωμα με αντιστάτες σε σειρά' },
    keys: [['σειρα', 'κυκλωμ'], ['σειρα', 'αντιστατ'], ['series', 'circuit'], ['series', 'resistor']],
    also: ['αντιστασ', 'δυο', 'μπαταρι', 'πηγη', 'συνδεδεμεν', 'two', 'battery'],
    spec: (lang) => ({
      type: 'circuit',
      title: lang === 'el' ? 'Αντιστάτες σε σειρά' : 'Resistors in series',
      source: { kind: 'battery', label: 'E' },
      parts: [{ kind: 'switch_closed' }, { kind: 'resistor', label: '$R_1$' }, { kind: 'resistor', label: '$R_2$' }, { kind: 'ammeter' }],
    }),
  },
  {
    id: 'parallel',
    name: { en: 'Parallel circuit', el: 'Κύκλωμα με αντιστάτες παράλληλα' },
    keys: [['παραλληλ', 'κυκλωμ'], ['παραλληλ', 'αντιστατ'], ['parallel', 'circuit'], ['parallel', 'resistor']],
    also: ['αντιστασ', 'δυο', 'μπαταρι', 'πηγη', 'συνδεδεμεν', 'two', 'battery'],
    spec: (lang) => ({
      type: 'circuit',
      title: lang === 'el' ? 'Αντιστάτες παράλληλα' : 'Resistors in parallel',
      source: { kind: 'battery', label: 'E' },
      parts: [{ kind: 'ammeter' }],
      branches: [[{ kind: 'resistor', label: '$R_1$' }], [{ kind: 'resistor', label: '$R_2$' }], [{ kind: 'voltmeter' }]],
    }),
  },
  {
    id: 'right-triangle',
    name: { en: 'Right triangle', el: 'Ορθογώνιο τρίγωνο' },
    keys: [['ορθογωνι', 'τριγων'], ['right', 'triangle'], ['πυθαγορ'], ['pythagor']],
    also: ['θεωρημ', 'πλευρ', 'υποτεινουσ', 'καθετ', 'theorem', 'side', 'hypotenuse', 'angled'],
    spec: (lang) => ({
      type: 'geometry',
      title: lang === 'el' ? 'Ορθογώνιο τρίγωνο' : 'Right triangle',
      points: [
        { name: 'A', x: 0, y: 0 },
        { name: 'B', x: 4, y: 0 },
        { name: 'Γ', x: 0, y: 3 },
      ],
      polygons: [{ points: ['A', 'B', 'Γ'] }],
      segments: [
        { from: 'A', to: 'B', label: 'γ' },
        { from: 'A', to: 'Γ', label: 'β' },
        { from: 'B', to: 'Γ', label: 'α' },
      ],
      angles: [
        { at: 'A', from: 'B', to: 'Γ', right: true },
        { at: 'B', from: 'Γ', to: 'A', label: '$\\hat{B}$' },
      ],
    }),
  },
  {
    id: 'tangent',
    name: { en: 'Circle with a tangent', el: 'Κύκλος με εφαπτομένη' },
    keys: [['κυκλ', 'εφαπτομεν'], ['circle', 'tangent']],
    also: ['κεντρ', 'σημει', 'ακτιν', 'centre', 'center', 'point', 'radius'],
    spec: (lang) => ({
      type: 'geometry',
      title: lang === 'el' ? 'Εφαπτομένη κύκλου' : 'Tangent to a circle',
      points: [
        { name: 'O', x: 0, y: 0 },
        { name: 'A', x: 3, y: 0 },
        { name: 'P', x: 3, y: 3.6, hidden: true },
        { name: 'Q', x: 3, y: -3.6, hidden: true },
      ],
      circles: [{ center: 'O', through: 'A' }],
      segments: [{ from: 'O', to: 'A', label: 'ρ' }, { from: 'P', to: 'Q' }],
      angles: [{ at: 'A', from: 'O', to: 'P', right: true }],
    }),
  },
  {
    id: 'central-angle',
    name: { en: 'Circle with a central angle', el: 'Κύκλος με επίκεντρη γωνία' },
    keys: [['επικεντρ'], ['central', 'angle']],
    also: ['κεντρ', 'ακτιν', 'τοξ', 'centre', 'center', 'radius', 'arc'],
    spec: (lang) => ({
      type: 'geometry',
      title: lang === 'el' ? 'Επίκεντρη γωνία' : 'Central angle',
      points: [
        { name: 'O', x: 0, y: 0 },
        { name: 'A', x: 3, y: 0 },
        { name: 'B', x: -1.8, y: 2.4 },
      ],
      circles: [{ center: 'O', through: 'A' }],
      segments: [{ from: 'O', to: 'A', label: 'ρ' }, { from: 'O', to: 'B' }],
      angles: [{ at: 'O', from: 'A', to: 'B', label: '$\\omega$' }],
    }),
  },
  {
    id: 'circle',
    name: { en: 'Circle with its radius', el: 'Κύκλος με την ακτίνα του' },
    keys: [['κυκλ'], ['circle']],
    also: ['κεντρ', 'centre', 'center'],
    exclude: ['κυκλωμ', 'κυκλοφορ', 'κυκλικ', 'circuit'],
    spec: (lang) => ({
      type: 'geometry',
      title: lang === 'el' ? 'Κύκλος' : 'Circle',
      points: [
        { name: 'O', x: 0, y: 0 },
        { name: 'A', x: 3, y: 0 },
      ],
      circles: [{ center: 'O', through: 'A' }],
      segments: [{ from: 'O', to: 'A', label: 'ρ' }],
    }),
  },
  // Drawn exactly from their name or numbers (exact.ts); these are the examples of the Diagram window, so they need no key words.
  { id: 'atom', name: { en: 'Sodium atom', el: 'Άτομο νατρίου' }, keys: [], spec: () => ({ type: 'atom', atoms: [{ z: 11 }] }) },
  { id: 'ions', name: { en: 'Sodium and chloride ions', el: 'Ιόντα νατρίου και χλωρίου' }, keys: [], spec: () => ({ type: 'atom', atoms: [{ z: 11, charge: 1 }, { z: 17, charge: -1 }] }) },
  { id: 'water', name: { en: 'Water molecule', el: 'Μόριο νερού' }, keys: [], spec: () => ({ type: 'molecule', small: 'H2O' }) },
  { id: 'propanol', name: { en: '2-Propanol', el: '2-Προπανόλη' }, keys: [], spec: () => ({ type: 'molecule', chain: { n: 3, bonds: [1, 1], groups: [{ at: 2, group: 'OH' }] } }) },
  { id: 'resultant', name: { en: 'Resultant of two forces', el: 'Συνισταμένη δύο δυνάμεων' }, keys: [], spec: () => ({ type: 'vectors', mode: 'sum', of: 'force', a: 3, b: 4, angle: 60 }) },
  { id: 'components', name: { en: 'Components of a force', el: 'Συνιστώσες δύναμης' }, keys: [], spec: () => ({ type: 'vectors', mode: 'parts', of: 'force', a: 10, b: 0, angle: 30 }) },
  { id: 'unit-circle', name: { en: 'Unit circle', el: 'Τριγωνομετρικός κύκλος' }, keys: [], spec: () => ({ type: 'unitcircle', angle: 60 }) },
  { id: 'conic-circle', name: { en: 'Circle with its equation', el: 'Κύκλος και η εξίσωσή του' }, keys: [], spec: () => ({ type: 'conic', kind: 'circle', a: 3, b: 0, x: 1, y: 2 }) },
  { id: 'ellipse', name: { en: 'Ellipse', el: 'Έλλειψη' }, keys: [], spec: () => ({ type: 'conic', kind: 'ellipse', a: 5, b: 3, x: 0, y: 0 }) },
  { id: 'parabola-focus', name: { en: 'Parabola with its focus', el: 'Παραβολή με την εστία της' }, keys: [], spec: () => ({ type: 'conic', kind: 'parabola', a: 2, b: 0, x: 0, y: 0 }) },
  { id: 'hyperbola', name: { en: 'Hyperbola', el: 'Υπερβολή' }, keys: [], spec: () => ({ type: 'conic', kind: 'hyperbola', a: 3, b: 4, x: 0, y: 0 }) },
  { id: 'lens', name: { en: 'Converging lens', el: 'Συγκλίνων φακός' }, keys: [], spec: () => ({ type: 'lens', kind: 'converging', f: 10, p: 15 }) },
  { id: 'coin-tree', name: { en: 'Tree: two coin tosses', el: 'Δέντρο: δύο ρίψεις νομίσματος' }, keys: [], spec: () => ({ type: 'tree', of: 'coin', things: [{ name: 'heads', n: 1 }, { name: 'tails', n: 1 }], draws: 2, back: true }) },
  { id: 'ball-tree', name: { en: 'Tree: two balls from a box', el: 'Δέντρο: δύο μπάλες από κουτί' }, keys: [], spec: () => ({ type: 'tree', of: 'balls', things: [{ name: 'red', n: 3 }, { name: 'blue', n: 2 }], draws: 2 }) },
  { id: 'incircle', name: { en: 'Triangle: inscribed circle', el: 'Τρίγωνο: εγγεγραμμένος κύκλος' }, keys: [], spec: () => ({ type: 'triangle', a: 14, b: 15, c: 13, show: ['incircle'] }) },
  { id: 'circumcircle', name: { en: 'Triangle: circumscribed circle', el: 'Τρίγωνο: περιγεγραμμένος κύκλος' }, keys: [], spec: () => ({ type: 'triangle', a: 14, b: 15, c: 13, show: ['circumcircle'] }) },
  { id: 'medians', name: { en: 'Triangle: medians', el: 'Τρίγωνο: διάμεσοι' }, keys: [], spec: () => ({ type: 'triangle', a: 14, b: 15, c: 13, show: ['medians'] }) },
  { id: 'altitudes', name: { en: 'Triangle: altitudes', el: 'Τρίγωνο: ύψη' }, keys: [], spec: () => ({ type: 'triangle', a: 14, b: 15, c: 13, show: ['altitudes'] }) },
  { id: 'plane-mirror', name: { en: 'Plane mirror', el: 'Επίπεδο κάτοπτρο' }, keys: [], spec: () => ({ type: 'mirror', kind: 'plane', f: 10, p: 20 }) },
  { id: 'concave-mirror', name: { en: 'Concave mirror', el: 'Κοίλο κάτοπτρο' }, keys: [], spec: () => ({ type: 'mirror', kind: 'concave', f: 10, p: 30 }) },
  { id: 'circular', name: { en: 'Circular motion: velocity and acceleration', el: 'Κυκλική κίνηση: ταχύτητα και επιτάχυνση' }, keys: [], spec: () => ({ type: 'circular', r: 2, v: 4 }) },
  { id: 'pulley', name: { en: 'Two bodies on a pulley', el: 'Δύο σώματα σε τροχαλία' }, keys: [], spec: () => ({ type: 'pulley', kind: 'hanging', m1: 3, m2: 2 }) },
  { id: 'refraction', name: { en: 'Refraction: from air to water', el: 'Διάθλαση: από τον αέρα στο νερό' }, keys: [], spec: () => ({ type: 'refraction', n1: 1, n2: 1.33, angle: 45 }) },
  { id: 'field-lines', name: { en: 'Field lines of two opposite charges', el: 'Δυναμικές γραμμές δύο ετερώνυμων φορτίων' }, keys: [], spec: () => ({ type: 'field', q1: 1, q2: -1 }) },
  { id: 'cylinder', name: { en: 'Cylinder with its measures', el: 'Κύλινδρος με τα μέτρα του' }, keys: [], spec: () => ({ type: 'figure', kind: 'cylinder', a: 3, b: 5 }) },
  { id: 'pyramid', name: { en: 'Square pyramid', el: 'Τετραγωνική πυραμίδα' }, keys: [], spec: () => ({ type: 'figure', kind: 'pyramid', a: 6, b: 4 }) },
  { id: 'hexagon', name: { en: 'Regular hexagon in a circle', el: 'Κανονικό εξάγωνο σε κύκλο' }, keys: [], spec: () => ({ type: 'figure', kind: 'polygon', n: 6, a: 4 }) },
  { id: 'two-circles', name: { en: 'Two circles that cross', el: 'Δύο κύκλοι που τέμνονται' }, keys: [], spec: () => ({ type: 'figure', kind: 'circles', a: 4, b: 3, c: 5 }) },
  { id: 'inscribed-angle', name: { en: 'Inscribed and central angle', el: 'Εγγεγραμμένη και επίκεντρη γωνία' }, keys: [], spec: () => ({ type: 'figure', kind: 'inscribed', angle: 40 }) },
  { id: 'parallel-lines', name: { en: 'Parallel lines and a transversal', el: 'Παράλληλες ευθείες και τέμνουσα' }, keys: [], spec: () => ({ type: 'figure', kind: 'parallels', angle: 60 }) },
  { id: 'tangents', name: { en: 'Tangents from a point to a circle', el: 'Εφαπτόμενα τμήματα από σημείο σε κύκλο' }, keys: [], spec: () => ({ type: 'figure', kind: 'tangents', a: 3, b: 5 }) },
  { id: 'thales', name: { en: 'Theorem of Thales', el: 'Θεώρημα του Θαλή' }, keys: [], spec: () => ({ type: 'figure', kind: 'thales', a: 4, b: 6, c: 5 }) },
  { id: 'similar-triangles', name: { en: 'Similar triangles', el: 'Όμοια τρίγωνα' }, keys: [], spec: () => ({ type: 'figure', kind: 'similar', a: 5, b: 4, c: 3, k: 1.5 }) },
  { id: 'two-sets', name: { en: 'Two events: the addition law', el: 'Δύο ενδεχόμενα: ο προσθετικός νόμος' }, keys: [], spec: () => ({ type: 'figure', kind: 'sets', part: 'union', a: 0.5, b: 0.4, c: 0.2 }) },
  { id: 'eye', name: { en: 'The human eye', el: 'Το ανθρώπινο μάτι' }, keys: [], spec: () => ({ type: 'model', kind: 'eye' }) },
  { id: 'prism', name: { en: 'White light through a prism', el: 'Πρίσμα και λευκό φως' }, keys: [], spec: () => ({ type: 'model', kind: 'prism' }) },
  { id: 'standing-wave', name: { en: 'Standing wave on a string', el: 'Στάσιμο κύμα σε χορδή' }, keys: [], spec: () => ({ type: 'model', kind: 'standing' }) },
  { id: 'supply-demand', name: { en: 'Supply and demand', el: 'Ζήτηση και προσφορά' }, keys: [], spec: () => ({ type: 'model', kind: 'market' }) },
  { id: 'capacitor', name: { en: 'Parallel-plate capacitor', el: 'Επίπεδος πυκνωτής' }, keys: [], spec: () => ({ type: 'model', kind: 'capacitor' }) },
  { id: 'dna', name: { en: 'The DNA double helix', el: 'Η διπλή έλικα του DNA' }, keys: [], spec: () => ({ type: 'model', kind: 'dna' }) },
  { id: 'slope', name: { en: 'Inclined plane with sliders', el: 'Κεκλιμένο επίπεδο με ρυθμιστές' }, keys: [], spec: () => ({ type: 'model', kind: 'slope', c: 0.2 }) },
  { id: 'food-chain', name: { en: 'Food chain', el: 'Τροφική αλυσίδα' }, keys: [], spec: () => ({ type: 'model', kind: 'foodchain' }) },
  { id: 'energy-pyramid', name: { en: 'Pyramid of energy', el: 'Πυραμίδα ενέργειας' }, keys: [], spec: () => ({ type: 'model', kind: 'energypyramid' }) },
  { id: 'water-cycle', name: { en: 'The water cycle', el: 'Ο κύκλος του νερού' }, keys: [], spec: () => ({ type: 'model', kind: 'water' }) },
  { id: 'carbon-cycle', name: { en: 'The carbon cycle', el: 'Ο κύκλος του άνθρακα' }, keys: [], spec: () => ({ type: 'model', kind: 'carbon' }) },
  { id: 'nitrogen-cycle', name: { en: 'The nitrogen cycle', el: 'Ο κύκλος του αζώτου' }, keys: [], spec: () => ({ type: 'model', kind: 'nitrogen' }) },
  { id: 'digestive-system', name: { en: 'The digestive system', el: 'Το πεπτικό σύστημα' }, keys: [], spec: () => ({ type: 'model', kind: 'digestive' }) },
  { id: 'heart-circulation', name: { en: 'The heart and circulation', el: 'Καρδιά και κυκλοφορία του αίματος' }, keys: [], spec: () => ({ type: 'model', kind: 'circulation' }) },
  { id: 'respiratory-system', name: { en: 'The respiratory system', el: 'Το αναπνευστικό σύστημα' }, keys: [], spec: () => ({ type: 'model', kind: 'respiratory' }) },
  { id: 'nerve-cell', name: { en: 'The nerve cell', el: 'Ο νευρώνας' }, keys: [], spec: () => ({ type: 'model', kind: 'neuron' }) },
  { id: 'animal-cell', name: { en: 'The animal cell', el: 'Το ζωικό κύτταρο' }, keys: [], spec: () => ({ type: 'model', kind: 'animalcell' }) },
  { id: 'plant-cell', name: { en: 'The plant cell', el: 'Το φυτικό κύτταρο' }, keys: [], spec: () => ({ type: 'model', kind: 'plantcell' }) },
  { id: 'volcano', name: { en: 'How a volcano works', el: 'Πώς λειτουργεί ένα ηφαίστειο' }, keys: [], spec: () => ({ type: 'model', kind: 'volcano' }) },
  { id: 'solar-system', name: { en: 'The solar system', el: 'Το ηλιακό σύστημα' }, keys: [], spec: () => ({ type: 'model', kind: 'solar' }) },
  { id: 'seasons', name: { en: 'The seasons of the year', el: 'Οι εποχές του χρόνου' }, keys: [], spec: () => ({ type: 'model', kind: 'seasons' }) },
  { id: 'moon-phases', name: { en: 'The phases of the Moon', el: 'Οι φάσεις της Σελήνης' }, keys: [], spec: () => ({ type: 'model', kind: 'moonphases' }) },
  { id: 'sun-eclipse', name: { en: 'Eclipse of the Sun', el: 'Έκλειψη Ηλίου' }, keys: [], spec: () => ({ type: 'model', kind: 'suneclipse' }) },
  { id: 'moon-eclipse', name: { en: 'Eclipse of the Moon', el: 'Έκλειψη Σελήνης' }, keys: [], spec: () => ({ type: 'model', kind: 'mooneclipse' }) },
  { id: 'earth-layers', name: { en: 'Inside the Earth', el: 'Το εσωτερικό της Γης' }, keys: [], spec: () => ({ type: 'model', kind: 'earthlayers' }) },
  { id: 'disc', name: { en: 'Circle with its area', el: 'Κύκλος με το εμβαδόν του' }, keys: [], spec: () => ({ type: 'figure', kind: 'disc', a: 4 }) },
  { id: 'box-plot', name: { en: 'Box plot', el: 'Θηκόγραμμα' }, keys: [], spec: () => ({ type: 'stats', kind: 'box', data: [8, 10, 11, 12, 14, 15, 15, 17, 19] }) },
  { id: 'linked-list', name: { en: 'Linked list', el: 'Συνδεδεμένη λίστα' }, keys: [], spec: () => ({ type: 'nodes', kind: 'list', data: ['5', '8', '12', '20'] }) },
  { id: 'search-tree', name: { en: 'Binary search tree', el: 'Δυαδικό δένδρο αναζήτησης' }, keys: [], spec: () => ({ type: 'nodes', kind: 'searchtree', data: ['50', '30', '70', '20', '40', '60', '80'] }) },
  { id: 'histogram', name: { en: 'Histogram', el: 'Ιστόγραμμα' }, keys: [], spec: () => ({ type: 'stats', kind: 'histogram', data: [8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19] }) },
  {
    id: 'flow-sign',
    name: { en: 'Flowchart: is a number positive?', el: 'Διάγραμμα ροής: θετικός αριθμός;' },
    keys: [['διαγραμμα', 'ροησ'], ['flowchart'], ['αλγοριθμ'], ['algorithm']],
    also: ['flow'],
    spec: (lang) => {
      const el = lang === 'el';
      return {
        type: 'flowchart',
        title: el ? 'Θετικός αριθμός;' : 'Is the number positive?',
        nodes: [
          { id: 's', text: el ? 'Αρχή' : 'Start', shape: 'start' },
          { id: 'r', text: el ? 'Διάβασε α' : 'Read a', shape: 'io' },
          { id: 'd', text: el ? 'α > 0 ;' : 'a > 0 ?', shape: 'decision' },
          { id: 'y', text: el ? 'Τύπωσε «θετικός»' : 'Print "positive"', shape: 'io' },
          { id: 'n', text: el ? 'Τύπωσε «μη θετικός»' : 'Print "not positive"', shape: 'io' },
          { id: 'e', text: el ? 'Τέλος' : 'End', shape: 'end' },
        ],
        edges: [
          { from: 's', to: 'r' },
          { from: 'r', to: 'd' },
          { from: 'd', to: 'y', label: el ? 'ναι' : 'yes' },
          { from: 'd', to: 'n', label: el ? 'όχι' : 'no' },
          { from: 'y', to: 'e' },
          { from: 'n', to: 'e' },
        ],
      };
    },
  },
];

/**
 * The preset a short request names, if any. Only short requests match, so "a block on an incline
 * with two ropes and a pulley" still goes to the AI.
 */
export function findDiagramPreset(request: string): DiagramPreset | null {
  const folded = foldForMatch(request);
  const words = folded.split(' ').filter(Boolean);
  if (!words.length || words.length > 12) return null;
  const has = (stem: string) => words.some((w) => w === stem || (stem.length > 2 && w.startsWith(stem)));
  for (const preset of DIAGRAM_PRESETS) {
    if (preset.exclude?.some(has)) continue;
    if (preset.keys.some((group) => group.every(has))) return preset;
  }
  return null;
}

/** Words that ask for a drawing without saying what is in it. */
const ASKING =
  /^(?:\p{L}{1,2}|και|εν(?:α|αν|ασ|οσ)|μι(?:α|αν|ασ)|τ(?:ησ|ην|ου|ον|ων|ουσ|ισ)|στ(?:ο|η|α)ν?|για|απο|ωσ|πωσ|μου|μασ|λουμινα|παρακαλω|σχεδια\S*|σχημα\S*|σχεδιο|φτιαξ\S*|καν(?:ε|ετε)|δειξ\S*|βαλ(?:ε|τε)|ζωγραφισ\S*|γραφικ\S*|παραστασ\S*|γραφημα\S*|διαγραμμα\S*|εικονα\S*|απλ(?:ο|η|οσ|ησ|ου)|πινακα|the|an?|and|for|with|its|from|of|on|in|me|us|lumina|please|draw\S*|show|make|sketch|plot|simple|basic|diagram|graph|figure|picture|drawing|board)$/u;

/** Whether the ready-made drawing shows everything the request names. «Κύκλος με χορδή» asks for more than a circle. */
export function presetCovers(preset: DiagramPreset, request: string): boolean {
  const known = [...preset.keys.flat(), ...(preset.also ?? []), ...foldForMatch(`${preset.name.el} ${preset.name.en}`).split(' ')].filter((k) => k.length > 2);
  const stem = (k: string) => (k.length > 5 ? k.slice(0, -2) : k);
  return foldForMatch(request).split(' ').filter(Boolean).every((w) => ASKING.test(w) || known.some((k) => w.startsWith(stem(k))));
}

/**
 * "y = x² − 4", "τη γραφική παράσταση της f(x) = 2x + 1": a graph of the function, with axes
 * ranged to fit, drawn without AI. Null when the request holds no formula we can evaluate.
 */
export function graphFromFormula(request: string): DiagramSpec | null {
  const m = request.match(/(?:\b[yf]\s*(?:\(\s*x\s*\))?|\bf\s*\(\s*x\s*\))\s*=\s*([^,;]+?)\s*\.?$/i);
  if (!m) return null;
  const expr = m[1].trim();
  // Letters besides x become sliders, starting at 1 ("y = a x^2 + b").
  const letters = freeLetters(expr);
  const values = Object.fromEntries(letters.map((l) => [l, 1]));
  let fn: (x: number) => number;
  try {
    fn = compileExpression(expr, values);
  } catch {
    return null;
  }
  const xmin = -5;
  const xmax = 5;
  const ys: number[] = [];
  for (let i = 0; i <= 100; i++) {
    const y = fn(xmin + ((xmax - xmin) * i) / 100);
    if (Number.isFinite(y)) ys.push(y);
  }
  if (ys.length < 20) return null;
  ys.sort((a, b) => a - b);
  // Ignore the steepest 5% at each end so 1/x or e^x keep a readable range.
  let lo = ys[Math.floor(ys.length * 0.05)];
  let hi = ys[Math.ceil(ys.length * 0.95) - 1];
  lo = Math.min(lo, 0);
  hi = Math.max(hi, 0);
  if (hi - lo < 1) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.12;
  const pretty = expr.replace(/\*\*/g, '^').replace(/\*/g, '·');
  return {
    type: 'graph',
    title: `$y = ${pretty.replace(/·/g, '\\cdot ')}$`,
    x: { label: 'x', min: xmin, max: xmax },
    y: { label: 'y', min: Math.floor(lo - pad), max: Math.ceil(hi + pad) },
    curves: [{ expr }],
    ticks: true,
    ...(letters.length ? { params: letters.slice(0, 4).map((name) => ({ name, value: 1, min: -5, max: 5, step: 0.1 })) } : {}),
  };
}

/**
 * A formula as written on the board (LaTeX) in the plain form graphs use:
 * «y = \frac{1}{2} a x^{2} + \sqrt{x}» → «y = ((1)/(2)) a x^(2) + sqrt(x)».
 */
export function latexToPlain(latex: string): string {
  const greekLetters: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', omega: 'ω', lambda: 'λ', kappa: 'κ', mu: 'μ', theta: 'θ', varphi: 'φ', phi: 'φ' };
  let s = latex.replace(/\\left|\\right/g, '');
  for (let i = 0; i < 4; i++) s = s.replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, '(($1)/($2))');
  s = s
    .replace(/\\sqrt\{([^{}]*)\}/g, 'sqrt($1)')
    .replace(/\\(cdot|times)/g, '*')
    .replace(/\\(sin|cos|tan|ln|log|exp|pi)(?![a-z])/g, '$1')
    .replace(/\\(ημ|συν|εφ)/g, '$1')
    .replace(/\\(alpha|beta|gamma|omega|lambda|kappa|mu|theta|varphi|phi)(?![a-z])/g, (_, g: string) => greekLetters[g] || g)
    .replace(/\\text\{[^{}]*\}/g, '')
    .replace(/\\[,;:! ]/g, ' ')
    .replace(/\{/g, '(')
    .replace(/\}/g, ')')
    .replace(/\\/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s;
}

/** The graph of a formula written on the board, or null when it is not «y = …» / «f(x) = …» in x. */
export function graphFromLatex(latex: string): DiagramSpec | null {
  return graphFromFormula(latexToPlain(latex));
}
