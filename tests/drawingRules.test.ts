import assert from 'node:assert/strict';
import test from 'node:test';
import { layoutDiagram } from '../shared/diagram/layout';
import { diagramParams, setDiagramParam } from '../shared/diagram/params';
import { sanitizeDiagramSpec } from '../shared/diagram/sanitize';
import type { DiagramSpec } from '../shared/diagram/types';
import type { DiagramElement, RoomState, VoiceAction } from '../shared/types';
import { instantAction } from '../server/ai/voiceCommandEngine';

const spec = (raw: object) => sanitizeDiagramSpec(raw) as DiagramSpec;
const room = (...specs: DiagramSpec[]) =>
  ({ pages: [{ id: 'p', title: 'x', elements: specs.map((s, i) => ({ id: `d${i}`, kind: 'diagram', spec: s, layout: layoutDiagram(s, { lang: 'el' }), x: 0, y: 0, w: 1, h: 1, createdAt: i }) as unknown as DiagramElement) }], currentPageId: 'p', artifacts: [], activeArtifactId: null, questions: [], students: [] }) as unknown as RoomState;

const THROWN = spec({ type: 'projectile', launch: 'angled', angle: 40, v0: 20 });
const TURNING = spec({ type: 'circular', r: 2, v: 8, m: 1 });
const LENS = spec({ type: 'lens', kind: 'converging', f: 10, p: 30 });
const LIGHT = spec({ type: 'refraction', n1: 1, n2: 1.33, angle: 45 });
const CHARGES = spec({ type: 'field', q1: 1, q2: -1 });
const MASSES = spec({ type: 'pulley', kind: 'hanging', m1: 3, m2: 5 });
const CURVE = spec({ type: 'graph', x: { min: -5, max: 5 }, curves: [{ expr: 'a*x^2+b' }], params: [{ name: 'a', value: 1, min: -5, max: 5, step: 0.1 }, { name: 'b', value: 2, min: -5, max: 5, step: 0.1 }] });

test('a number of the drawing is changed at once, without the AI', () => {
  const said: Array<[DiagramSpec, string, string, number]> = [
    [THROWN, 'διπλασίασε την ταχύτητα', 'v0', 40],
    [THROWN, 'διπλασίασε την αρχική ταχύτητα', 'v0', 40],
    [THROWN, 'αύξησε τη γωνία κατά 10 μοίρες', 'angle', 50],
    [THROWN, 'βάλε τη γωνία στο μέγιστο', 'angle', 80],
    [THROWN, 'βάλε τη γωνία στις 60 μοίρες', 'angle', 60],
    [THROWN, 'halve the speed', 'v0', 10],
    [THROWN, 'decrease the angle by 5', 'angle', 35],
    [TURNING, 'μείωσε την ακτίνα στο μισό', 'r', 1],
    [TURNING, 'δείξε τι γίνεται αν διπλασιάσουμε την ταχύτητα', 'v', 16],
    [LENS, 'τριπλασίασε την εστιακή απόσταση', 'f', 30],
    [LENS, 'μείωσε την απόσταση κατά 5 εκατοστά', 'p', 25],
    [LENS, 'reduce the focal length by half', 'f', 5],
    [LIGHT, 'αύξησε τη γωνία κατά 20', 'angle', 65],
    [CHARGES, 'double the second charge', 'q2', -2],
    [MASSES, 'αύξησε τη δεύτερη μάζα κατά 2 κιλά', 'm2', 7],
    [CURVE, 'διπλασίασε το β', 'b', 4],
    [CURVE, 'κάνε το α 3', 'a', 3],
  ];
  for (const [s, text, param, value] of said) {
    const a = instantAction(text, room(s)).action;
    assert.deepEqual([a?.kind, a?.param, a?.value, a?.elementId], ['set_parameter', param, value, 'd0'], text);
  }
});

test('«δείξε τι γίνεται όσο…» moves it from one end to the other, in the direction that was said', () => {
  const said: Array<[DiagramSpec, string, string, number, number]> = [
    [THROWN, 'δείξε τι γίνεται όσο μεγαλώνει η γωνία', 'angle', 10, 80],
    [THROWN, 'δείξε μας πώς αλλάζει η τροχιά όταν αυξάνεται η ταχύτητα από 10 σε 40', 'v0', 10, 40],
    [THROWN, 'show how the path changes as the speed increases', 'v0', 1, 60],
    [TURNING, 'δείξε τι γίνεται όσο μικραίνει η ακτίνα', 'r', 10, 0.5],
    [LENS, 'δείξε πώς αλλάζει το είδωλο όσο πλησιάζει το αντικείμενο', 'p', 60, 1],
    [LENS, 'show how the image changes as the object moves away', 'p', 1, 60],
    [CURVE, 'animate a from -2 to 2', 'a', -2, 2],
    [CURVE, 'κίνησε την παράμετρο α', 'a', -5, 5],
  ];
  for (const [s, text, param, from, to] of said) {
    const a = instantAction(text, room(s)).action;
    assert.deepEqual([a?.kind, a?.param, a?.from, a?.to], ['animate_parameter', param, from, to], text);
  }
});

test('what names no number of the drawing, or two of them, is left alone', () => {
  const none = (s: DiagramSpec, text: string) => { const a = instantAction(text, room(s)).action as VoiceAction | null; assert.ok(!a || !/_parameter$/.test(a.kind), `${text}: ${a?.kind} ${a?.param}`); };
  for (const text of ['διπλασίασε τη μάζα', 'μεγάλωσε το σχήμα', 'κάνε το μεγαλύτερο', 'γωνία 30 μοίρες', 'η ταχύτητα είναι 20', 'αύξησε τον χρόνο κατά 2 λεπτά', 'βάλε χρονόμετρο 5 λεπτά', 'διπλασίασε την ταχύτητα και γράψε τον τύπο', 'αύξησε την ταχύτητα κατά 2 κιλά', 'δείξε τι γίνεται όταν βράζει το νερό', 'show what happens when the cell divides']) none(THROWN, text);
  none(MASSES, 'διπλασίασε τη μάζα');
  none(CHARGES, 'διπλασίασε το φορτίο');
  assert.equal(instantAction('διπλασίασε την ταχύτητα', room()).action, null);
});

test('of several drawings, the last one that has such a number', () => {
  assert.equal(instantAction('διπλασίασε την ταχύτητα', room(THROWN, LENS)).action?.elementId, 'd0');
  assert.equal(instantAction('διπλασίασε την ταχύτητα', room(THROWN, TURNING)).action?.elementId, 'd1');
});

test('a number that is said may go past the end of the slider, as far as the drawing can', () => {
  const now = (s: DiagramSpec, name: string, v: number) => diagramParams(setDiagramParam(s, name, v)!).find((p) => p.name === name)!;
  assert.equal(now(TURNING, 'v', 16).value, 16);
  assert.ok(now(TURNING, 'v', 16).max >= 16, 'the slider grows with it');
  assert.equal(now(CHARGES, 'q1', 8).value, 8);
  assert.equal(now(MASSES, 'm1', 500).value, 100);
  assert.equal(now(THROWN, 'angle', 100).value, 80);
});
