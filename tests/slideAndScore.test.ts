import assert from 'node:assert/strict';
import test from 'node:test';
import { besideDrawing, finishVoiceSteps, instantAction, tidySteps } from '../server/ai/voiceCommandEngine';
import { buildVoiceContext } from '../server/ai/voiceContext';
import { separateFormulas, toEnglishNotation, toGreekNotation, typedPowers } from '../shared/mathText';
import { LABS } from '../shared/lab/catalog';
import { formulasOf, LAB_FORMULAS, STUDIO_FORMULAS } from '../shared/lab/formulas';
import { SIM_EXAMPLES } from '../shared/sim/examples';
import { say } from '../shared/sim/spec';
import { latexError } from '../client/src/utils/latex';
import { justBeside, textWithWord, withoutBeside, wordPlaces } from '../shared/boardWords';
import { richTextToUnicode } from '../shared/latexUnicode';
import { cleanTeams, leaders, newTeams, oneMoreTeam, teamSaid } from '../shared/scoreboard';
import { marksThatFollow } from '../client/src/utils/boardTools';
import { stepWithoutPlace } from '../server/ai/besideCard';
import { interpretVoiceCommand } from '../server/ai/voiceCommandEngine';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { experimentShown, namedTopic, notesHere } from '../server/ai/notesHere';
import { roomManager } from '../server/roomManager';
import { stressRoom } from './benchmarks/stressIntents';

const text = (id: string, words: string, y = 0) => ({ id, kind: 'text', x: 0, y, text: words, fontSize: 28, color: '#000', createdAt: 0 });
const room = (language: 'el' | 'en', more: object = {}) => ({
  pages: [{ id: 'p1', title: 'Αρχή', elements: [text('t1', 'Τα όρια μιας συνάρτησης\nΤο όριο υπάρχει'), text('t2', 'The limit of a function: $limit$', 90)] }, { id: 'p2', title: 'Δεύτερη', elements: [] }, { id: 'p3', title: 'Τρίτη', elements: [] }],
  currentPageId: 'p1', artifacts: [], questions: [], pinnedWidgets: [], students: [], language, ...more,
}) as never;
const lang = (s: string) => (/[α-ωά-ώ]/i.test(s) ? 'el' : 'en') as 'el' | 'en';
const said = (s: string, more?: object) => instantAction(s, room(lang(s), more), {} as never).action as unknown as Record<string, unknown> | null;

test('a slide is moved at once, and opening one stays opening', () => {
  const cases: Array<[string, object]> = [
    ['πήγαινε τη διαφάνεια 2 μετά την 4', { slideNumber: 2, place: 'after', toSlide: 4 }], ['move slide 2 after slide 4', { slideNumber: 2, place: 'after', toSlide: 4 }],
    ['μετακίνησε τη δεύτερη διαφάνεια πριν από την πρώτη', { slideNumber: 2, place: 'before', toSlide: 1 }], ['put slide 3 before slide 1', { slideNumber: 3, place: 'before', toSlide: 1 }],
    ['βάλε αυτή τη διαφάνεια πρώτη', { place: 'first' }], ['make this the first slide', { place: 'first' }], ['βάλε αυτή τη διαφάνεια στο τέλος', { place: 'last' }], ['move this slide to the end', { place: 'last' }],
    ['βάλε τη διαφάνεια 3 στη θέση 1', { slideNumber: 3, place: 'at', toSlide: 1 }], ['μετακίνησε τη διαφάνεια μία θέση πιο μπροστά', { place: 'earlier' }], ['move the slide down', { place: 'later' }],
  ];
  for (const [s, want] of cases) assert.deepEqual(said(s), { kind: 'move_slide', ...want }, s);
  for (const [s, n] of [['πήγαινε στη διαφάνεια 2', 2], ['go to slide 3', 3], ['πήγαινε στην πρώτη διαφάνεια', 1]] as const) assert.deepEqual([said(s)?.kind, said(s)?.slideNumber], ['go_to_slide', n], s);
  for (const s of ['πήγαινε πίσω', 'επόμενη διαφάνεια', 'βάλε τον τύπο στην αρχή', 'πήγαινε τη διαφάνεια πίσω']) assert.notEqual(said(s)?.kind, 'move_slide', s);
});

test('how many slides, which one, and a new name for it', () => {
  assert.match(String(said('πόσες διαφάνειες έχουμε;')?.reply), /3 διαφάνειες.*1η/); assert.match(String(said('which slide are we on?')?.reply), /slide 1 of 3/);
  assert.deepEqual(said('μετονόμασε τη διαφάνεια σε Θεωρία'), { kind: 'rename_slide', title: 'Θεωρία' }); assert.deepEqual(said('rename slide 2 to Forces and motion'), { kind: 'rename_slide', title: 'Forces and motion', slideNumber: 2 });
});

test('a slide is opened by its name, when one slide only has it', () => {
  const pages = [{ id: 'p1', title: 'Όρια', elements: [] }, { id: 'p2', title: 'Κλάσματα', elements: [] }, { id: 'p3', title: 'Όρια στο άπειρο', elements: [] }, { id: 'p4', title: 'Newton’s laws', elements: [] }];
  for (const [s, n] of [['πήγαινε στη διαφάνεια με τα κλάσματα', 2], ['άνοιξε τη διαφάνεια Όρια', 1], ['go to the slide about laws', 4]] as const) assert.deepEqual([said(s, { pages })?.kind, said(s, { pages })?.slideNumber], ['go_to_slide', n], s);
  for (const s of ['πήγαινε στη διαφάνεια με τα ολοκληρώματα', 'πήγαινε στη διαφάνεια με τα όρια στο']) assert.notEqual(said(s, { pages: pages.map((p) => ({ ...p, title: p.title === 'Όρια' ? 'Όρια στο μηδέν' : p.title })) })?.kind, 'go_to_slide', s);
});

test('one word is found as it is written, else with another ending, never inside a formula', () => {
  assert.deepEqual(wordPlaces('Τα όρια μιας συνάρτησης\nΤο όριο υπάρχει', 'όριο'), [{ line: 1, start: 3, end: 7 }]);
  assert.deepEqual(wordPlaces('Τα όρια μιας συνάρτησης', 'συνάρτηση'), [{ line: 0, start: 13, end: 23 }]);
  assert.deepEqual(wordPlaces('ΟΡΙΟ', 'όριο'), [{ line: 0, start: 0, end: 4 }]); assert.deepEqual(wordPlaces('the $limit$', 'limit'), []); assert.deepEqual(wordPlaces('unlimited', 'limit'), []);
  assert.equal(textWithWord([text('b', 'όριο', 90), text('a', 'όριο', 10)] as never, 'όριο')?.id, 'a'); assert.equal(textWithWord([text('b', 'όριο', 90), text('a', 'όριο', 10)] as never, 'όριο', ['b'])?.id, 'b');
});

test('a word is marked at once when it is on the slide', () => {
  const cases: Array<[string, object]> = [
    ['υπογράμμισε τη λέξη όριο', { elementId: 't1', text: 'όριο', style: 'underline' }], ['υπογράμμισε τη λέξη όριο με κόκκινο', { elementId: 't1', text: 'όριο', style: 'underline', color: 'red' }],
    ['κύκλωσε τη λέξη συνάρτηση', { elementId: 't1', text: 'συνάρτηση', style: 'circle' }], ['βάλε σε πλαίσιο τη λέξη «όριο»', { elementId: 't1', text: 'όριο', style: 'box' }],
    ['underline the word limit in red', { elementId: 't2', text: 'limit', style: 'underline', color: 'red' }], ['highlight the word function', { elementId: 't2', text: 'function', style: 'marker' }], ['circle “function” in blue', { elementId: 't2', text: 'function', style: 'circle', color: 'blue' }], ['cross out the word limit', { elementId: 't2', text: 'limit', style: 'strike' }],
  ];
  for (const [s, want] of cases) assert.deepEqual(said(s), { kind: 'highlight_element', ...want }, s);
  for (const s of ['υπογράμμισε τη λέξη ολοκλήρωμα', 'διάγραψε τη λέξη όριο', 'γράψε τη λέξη όριο', 'underline the word limit in two places']) assert.notEqual(said(s)?.kind, 'highlight_element', s);
});

test('the scoreboard: started, points given and taken, who is ahead', () => {
  const start: Array<[string, object]> = [['βάλε βαθμολογία δύο ομάδων', { count: 2 }], ['start a scoreboard for three teams', { count: 3 }], ['βάλε βαθμολογία', {}], ['start a scoreboard', {}], ['φτιάξε πίνακα βαθμολογίας για τους Αετούς και τους Λέοντες', { teams: ['Αετοί', 'Λέοντες'] }], ['start a scoreboard for the Eagles and the Lions', { teams: ['Eagles', 'Lions'] }]];
  for (const [s, want] of start) assert.deepEqual(said(s), { kind: 'scoreboard', scoreAct: 'start', ...want }, s);
  const board = { scoreboard: { teams: [{ name: 'Αετοί', points: 3 }, { name: 'Λέοντες', points: 1 }] } };
  for (const [s, score] of [['δώσε 2 πόντους στους Αετούς', 2], ['δώσε έναν πόντο στην ομάδα Α', 1], ['αφαίρεσε έναν πόντο από τους Λέοντες', -1], ['give team A a point', 1], ['take 2 points from team B', -2], ['give 3 points to team B', 3]] as const) assert.deepEqual([said(s, board)?.kind, said(s, board)?.scoreAct, said(s, board)?.score], ['scoreboard', 'add', score], s);
  for (const [s, score] of [['πόντος στους Λέοντες', 1], ['οι Αετοί παίρνουν δύο πόντους', 2], ['η ομάδα Β χάνει έναν πόντο', -1], ['point for team A', 1], ['team B gets 2 points', 2]] as const) assert.deepEqual([said(s, board)?.scoreAct, said(s, board)?.score], ['add', score], s);
  assert.equal(said('πόσους πόντους έχουν οι Αετοί;', board)?.reply, 'Αετοί: 3'); assert.equal(said('ο Νίκος παίρνει δύο βαθμούς', board), null); assert.equal(said('team B gets 2 points'), null);
  assert.match(String(said('ποιος κερδίζει;', board)?.reply), /Προηγείται: Αετοί.*Αετοί 3, Λέοντες 1/); assert.match(String(said("what's the score?", { scoreboard: { teams: [{ name: 'A', points: 2 }, { name: 'B', points: 2 }] } })?.reply), /tie/);
  assert.equal(said('μηδένισε τη βαθμολογία', board)?.scoreAct, 'reset'); assert.equal(said('close the scoreboard', board)?.scoreAct, 'stop');
  for (const s of ['δώσε έναν βαθμό στον Νίκο', 'κλείσε τη βαθμολογία', 'ποιος κερδίζει;', 'βάλε βαθμολογία 9 ομάδων']) assert.notEqual(said(s)?.kind, 'scoreboard', s);
  assert.notEqual(said('δώσε έναν βαθμό στον Νίκο', board)?.kind, 'scoreboard');
});

test('a team is known by name, letter or number; two alike are nobody', () => {
  const two = newTeams(3, undefined, 'el');
  assert.deepEqual(two.map((x) => x.name), ['Ομάδα Α', 'Ομάδα Β', 'Ομάδα Γ']);
  for (const [s, i] of [['ομάδα Α', 0], ['την ομάδα β', 1], ['team c', 2], ['ομάδα 2', 1], ['δεύτερη ομάδα', 1], ['ομάδα ζ', -1], ['', -1]] as const) assert.equal(teamSaid(two, s), i, s);
  const birds = [{ name: 'Αετοί', points: 0 }, { name: 'Λέοντες', points: 0 }];
  assert.equal(teamSaid(birds, 'στους Αετούς'), 0); assert.equal(teamSaid(birds, 'τους λέοντες'), 1); assert.equal(teamSaid(birds, 'Νίκο'), -1);
  assert.deepEqual(leaders(birds), []); assert.equal(cleanTeams([{ name: 'x' }]), null); assert.equal(cleanTeams('x'), null);
  assert.deepEqual(cleanTeams([{ name: ' ', points: NaN }, { name: 'β'.repeat(60), points: 1e9 }]), [{ name: '1', points: 0 }, { name: 'β'.repeat(24), points: 9999 }]);
});

test('the server moves slides and counts points', () => {
  const made = roomManager.createRoom({ title: 'Δοκιμή' }).room, code = made.code, r = roomManager.getRoom(code)!;
  while (r.pages.length < 4) roomManager.addPage(code, `Σ${r.pages.length}`);
  const ids = r.pages.map((p) => p.id), open = r.currentPageId;
  roomManager.movePage(code, ids[0], 2); assert.deepEqual(r.pages.map((p) => p.id), [ids[1], ids[2], ids[0], ...ids.slice(3)]); assert.equal(r.currentPageId, open);
  roomManager.movePage(code, ids[0], 99); assert.equal(r.pages[r.pages.length - 1].id, ids[0]); roomManager.movePage(code, ids[0], -5); assert.equal(r.pages[0].id, ids[0]); assert.equal(roomManager.movePage(code, 'none', 0), undefined);
  assert.equal(roomManager.addPoints(code, 0, 1), undefined); assert.equal(roomManager.setScoreboard(code, []), undefined);
  roomManager.setScoreboard(code, newTeams(2, undefined, 'el')); roomManager.addPoints(code, 1, 2); roomManager.addPoints(code, 1, 1); assert.equal(r.scoreboard!.teams[1].points, 3); assert.equal(roomManager.addPoints(code, 7, 1), undefined);
  assert.equal(roomManager.setScoreboard(code, null), null); assert.equal(r.scoreboard, null);
});

test('two requests in one breath are both left to the planner; one long request stays instant', () => {
  const board = { scoreboard: { teams: [{ name: 'Αετοί', points: 0 }, { name: 'Λέοντες', points: 0 }] } };
  for (const s of ['γράψε Διατήρηση της ορμής και ξεκίνα χρονόμετρο 5 λεπτά', 'βάλε μια νέα διαφάνεια με τίτλο Κρούσεις και εξήγησέ το', 'γράψε Ορμή, υπογράμμισε τον τίτλο', 'add a new slide about momentum and give team A a point',
    'σχεδίασε ένα τρίγωνο με πλευρές 3, 4, 5 και ένα κουίζ', 'βρες τον αριθμό οξείδωσης του S στο H2SO4 και κρύψε το', 'write Momentum and hide it', 'γράψε το τρίτο αξίωμα και μηδένισε τη βαθμολογία', 'δώσε 2 πόντους στους Αετούς και έναν στον Νίκο']) assert.equal(said(s, board), null, s);
  for (const s of ['γράψε διαβάστε και λύστε τις ασκήσεις', 'draw a lever in balance, load 4 N, effort 8 N', 'γράψε Έργο και ενέργεια', 'write Work and energy', 'σχεδίασε ένα κύκλωμα με μπαταρία και διακόπτη', 'write Supply and demand']) assert.ok(said(s), s);
});

test('several teams at once, and the teams themselves', () => {
  const el = { scoreboard: { teams: [{ name: 'Αετοί', points: 0 }, { name: 'Λέοντες', points: 0 }] } }, en = { scoreboard: { teams: [{ name: 'Team A', points: 0 }, { name: 'Team B', points: 0 }] } };
  const both = (s: string, scores: number[]) => assert.deepEqual(said(s, lang(s) === 'el' ? el : en), { kind: 'scoreboard', scoreAct: 'add', teams: lang(s) === 'el' ? ['Αετοί', 'Λέοντες'] : ['Team A', 'Team B'], scores }, s);
  both('δώσε 2 πόντους στους Αετούς και έναν στους Λέοντες', [2, 1]); both('δώσε στους Αετούς 2 πόντους και στους Λέοντες 3', [2, 3]); both('δώσε έναν πόντο στους Αετούς και στους Λέοντες', [1, 1]);
  both('πάρε έναν πόντο από τους Αετούς και δύο από τους Λέοντες', [-1, -2]); both('δώσε έναν πόντο σε όλες τις ομάδες', [1, 1]); both('give team A two points and team B one', [2, 1]);
  both('give 2 points to team A and 1 point to team B', [2, 1]); both('take a point from everyone', [-1, -1]); both('give both teams a point', [1, 1]);
  assert.deepEqual(said('πρόσθεσε ομάδα Δελφίνια', el), { kind: 'scoreboard', scoreAct: 'join', teams: ['Δελφίνια'] }); assert.deepEqual(said('add another team', en), { kind: 'scoreboard', scoreAct: 'join' });
  assert.deepEqual(said('βγάλε τους Λέοντες από τη βαθμολογία', el), { kind: 'scoreboard', scoreAct: 'leave', team: 'Λέοντες' }); assert.deepEqual(said('rename team B to Sharks', en), { kind: 'scoreboard', scoreAct: 'rename', team: 'Team B', teams: ['Sharks'] });
  assert.notEqual(said('σβήσε το 2', el)?.kind, 'scoreboard');
  assert.equal(oneMoreTeam(newTeams(2, undefined, 'el'), undefined, 'el')![2].name, 'Ομάδα Γ'); assert.equal(oneMoreTeam(newTeams(6, undefined, 'en'), 'X', 'en'), null);
});

test('two slides change places', () => {
  for (const s of ['αντάλλαξε τις διαφάνειες 1 και 3', 'άλλαξε θέση στις διαφάνειες 1 και 3', 'swap slides 1 and 3', 'swap slide 1 with slide 3', 'swap the first and third slides']) assert.deepEqual(said(s), { kind: 'move_slide', slideNumber: 1, place: 'swap', toSlide: 3 }, s);
});

test('one word is changed or taken out, and marks come off', () => {
  assert.deepEqual(said('άλλαξε τη λέξη συνάρτησης σε ακολουθίας'), { kind: 'edit_element', elementId: 't1', text: 'Τα όρια μιας ακολουθίας\nΤο όριο υπάρχει' });
  assert.deepEqual(said('σβήσε τη λέξη μιας'), { kind: 'edit_element', elementId: 't1', text: 'Τα όρια συνάρτησης\nΤο όριο υπάρχει' });
  assert.equal(said('change the word limit to red'), null);
  assert.equal(said('σβήσε την υπογράμμιση'), null);
});

test('a mark follows its item, and only when that item changed', () => {
  const box = (e: { x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }) => (e.x1 === undefined ? { x: e.x!, y: e.y!, w: 100, h: 30 } : { x: e.x1, y: e.y1!, w: e.x2! - e.x1, h: e.y2! - e.y1! });
  const words = (e: { x: number; y: number; text: string }, w: string) => [...e.text.matchAll(new RegExp(w, 'g'))].map((m) => ({ x: e.x + m.index * 10, y: e.y, w: w.length * 10, h: 30 }));
  const line = { id: 'm', kind: 'shape', shapeType: 'line', x1: 80, y1: 34, x2: 110, y2: 34, color: '#123456', width: 4, createdAt: 0, markOf: { id: 't', style: 'underline', word: 'abc' } };
  const t = text('t', 'abc abc abc'), run = (a: object[], b: object[]) => marksThatFollow(a as never, b as never, box as never, words as never) as unknown as { put: Array<typeof line>; remove: string[] };
  assert.deepEqual(run([t, line], [{ ...t, x: 5, y: 100 }, line]).put, [{ ...line, x1: 85, x2: 115, y1: 134, y2: 134 }]);
  assert.deepEqual(run([t, line], [{ ...t, text: 'xyz' }, line]), { put: [], remove: ['m'] }); assert.deepEqual(run([t, line], [line]).remove, ['m']);
  // Moved by hand, or on a slide where the item never was: left alone.
  assert.deepEqual(run([t, line], [t, { ...line, x1: 0 }]), { put: [], remove: [] }); assert.deepEqual(run([line], [line]), { put: [], remove: [] });
});

test('notes that share the slide with a drawing are short, unless a full page was asked for', () => {
  const notes = { kind: 'write_notes', text: 'x' } as never, draw = { kind: 'draw_diagram', text: 'y' } as never;
  const len = (steps: never[], said: string) => besideDrawing(notes, steps, said).length;
  assert.equal(len([draw, notes], 'draw an inclined plane and explain the forces'), 'short');
  assert.equal(len([draw, notes], 'σχεδίασε έναν φακό και γράψε αναλυτικές σημειώσεις'), undefined);
  assert.equal(len([draw, notes], 'draw a lens and write detailed notes'), undefined);
  assert.equal(len([notes], 'write notes on lenses'), undefined);
});

test('notes next to an open experiment are short, and about their topic alone', () => {
  const room = { currentPageId: 'p', pinnedWidgets: [{ id: 'w', pageId: 'p', widgetKind: 'lab:pendulum' }] } as never, none = { currentPageId: 'q', pinnedWidgets: [] } as never;
  const made = (said: string, text: string, where = room) => besideDrawing({ kind: 'write_notes', text } as never, [], said, where);
  assert.deepEqual(made('γράψε σημειώσεις για το απλό εκκρεμές δίπλα στο πείραμα', 'το απλό εκκρεμές δίπλα στο πείραμα'), { kind: 'write_notes', text: 'το απλό εκκρεμές', length: 'short' });
  assert.deepEqual(made('write notes on projectile motion next to the experiment', 'projectile motion next to the experiment'), { kind: 'write_notes', text: 'projectile motion', length: 'short' });
  assert.equal(made('write notes on projectile motion next to the experiment', 'projectile motion', none).length, undefined);
  assert.equal(made('γράψε αναλυτικές σημειώσεις δίπλα στο πείραμα', 'ορμή').length, undefined);
  assert.equal(made('write notes on projectile motion', 'projectile motion').length, undefined);
  for (const [text, want] of [['η ορμή δίπλα', 'η ορμή'], ['momentum beside it', 'momentum'], ['η ορμή, δίπλα στη σελίδα του βιβλίου', 'η ορμή'], ['δίπλα στο πείραμα', 'δίπλα στο πείραμα'], ['οι διπλανές γωνίες', 'οι διπλανές γωνίες']] as const) assert.equal(withoutBeside(text), want);
});

test('notes with no topic said are about the experiment, the drawing or the lesson; the words are never copied', () => {
  const at = (language: string, more: object) => ({ ...stressRoom(), language, lesson: undefined, pages: [{ id: 'p', title: '', background: 'white', elements: [] }], currentPageId: 'p', pinnedWidgets: [], ...more }) as never;
  const labs = { pinnedWidgets: ['pendulum', 'projectile'].map((l) => ({ id: l, pageId: 'p', artifactId: `lab:${l}`, widgetKind: `lab:${l}` })) };
  for (const t of ['γράψε σημειώσεις', 'γράψε αναλυτικές σημειώσεις δίπλα στο πείραμα', 'γράψε σημειώσεις για αυτό το πείραμα', 'κάνε μας σημειώσεις για αυτό', 'γράψε τη θεωρία του πειράματος']) {
    assert.deepEqual(notesHere(t, at('el', labs)), { kind: 'write_notes', text: 'Βολές' }, t);
    assert.deepEqual(notesHere(t, at('el', labs), 'Απλό εκκρεμές')?.text, 'Απλό εκκρεμές', t);
  }
  for (const t of ['write notes', 'write detailed notes next to the experiment', 'write notes about it', 'write the theory behind the experiment']) assert.equal(notesHere(t, at('en', labs))?.text, 'Projectiles', t);
  assert.equal(notesHere('write short notes beside it', at('en', labs))?.length, 'short');
  // A topic, or a text given: other rules.
  for (const t of ['γράψε σημειώσεις για την ορμή', 'write notes on momentum', 'γράψε σημειώσεις: η ορμή', 'write notes on the experiment of Millikan', 'γράψε σημειώσεις για το πείραμα του Μίλικαν', 'σβήσε τις σημειώσεις']) assert.equal(notesHere(t, at('el', labs)), null, t);
  // Nothing to write about: asked, not guessed.
  assert.equal(notesHere('γράψε σημειώσεις', at('el', {}))?.reply, 'Notes about what?');
  assert.match(notesHere('γράψε σημειώσεις για το πείραμα', at('el', {}))?.reply ?? '', /Δεν υπάρχει πείραμα/);
  assert.equal(notesHere('γράψε σημειώσεις', at('el', { lesson: { grade: 'B' } }))?.kind, 'open_book');
  assert.equal(namedTopic({ kind: 'write_notes', text: 'the experiment' }, at('en', labs)).text, 'Projectiles');
  assert.equal(namedTopic({ kind: 'write_notes', text: 'momentum' }, at('en', labs)).text, 'momentum');
  const lab = { title: 'Βολές', settings: [{ name: 'Γωνία', kind: 'number', value: 45, unit: '°' }] } as never;
  assert.match(experimentShown(lab, at('el', labs), 'γράψε σημειώσεις για τη βολή δίπλα στο πείραμα') ?? '', /Βολές.*Γωνία = 45 °/);
  assert.equal(experimentShown(lab, at('el', labs), 'γράψε σημειώσεις για την ορμή'), undefined);
});

test('the formulas of the open experiment come from our list, one or all; every one of them can be drawn', () => {
  const at = (language: string, cards = ['lab:pendulum']) => ({ ...stressRoom(), language, scoreboard: undefined, pages: [{ id: 'p', title: '', background: 'white', elements: [] }], currentPageId: 'p', pinnedWidgets: cards.map((k) => ({ id: k, pageId: 'p', artifactId: k, widgetKind: k })) }) as never;
  const T = 'T = 2\\pi \\sqrt{\\frac{L}{g}}', plain = (s?: string) => s?.replace(/\s+/g, ' ').trim();
  for (const t of ['γράψε τον τύπο του πειράματος', 'γράψε τον τύπο', 'γράψε τον τύπο δίπλα στο πείραμα', 'δείξε τον βασικό τύπο του πειράματος']) {
    const a = instantAction(t, at('el'), {}).action;
    assert.deepEqual([a?.kind, plain(a?.latex), a?.label], ['write_formula', T, 'Απλό εκκρεμές'], t);
  }
  for (const t of ['write the formulas of the experiment', 'write down all the equations behind this experiment', 'write the formulas next to the experiment', 'show me the formulas']) {
    const a = instantAction(t, at('en'), {}).action;
    assert.equal(a?.kind, 'write_formula', t);
    assert.match(a?.latex ?? '', /^\\begin\{aligned\} T &= .*\\\\ f &= .*v_\{\\text\{max\}\}/, t);
  }
  // Nothing of ours to write: the AI; no experiment, or another formula: as before.
  assert.deepEqual(instantAction('γράψε τους τύπους του πειράματος', at('el', ['lab:osmosis']), {}), { action: null });
  assert.equal(instantAction('γράψε τον τύπο της ορμής', at('el'), {}).action?.text, 'τύπο της ορμής');
  assert.notEqual(instantAction('γράψε τον τύπο', at('el', []), {}).action?.kind, 'write_formula');
  for (const id of Object.keys(LAB_FORMULAS)) for (const el of [true, false]) for (const all of [true, false]) {
    assert.ok(LABS.some((l) => l.id === id), id);
    const latex = formulasOf(id, el, all)!, shown = el ? toGreekNotation(latex) : toEnglishNotation(latex);
    assert.equal(latexError(shown), null, `${id} ${shown}`);
    if (!el) assert.doesNotMatch(shown, /[\u0370-\u03ff]/, id);
  }
  assert.equal(formulasOf('constructor', true, true), null);
  // The studio: those of the simulation that runs in it.
  for (const [key, spec] of Object.entries(SIM_EXAMPLES)) {
    const room = { ...at('el', ['lab:studio']), artifactSyncStates: { 'lab:studio': { spec: JSON.stringify(spec) } } } as never;
    const a = instantAction('γράψε τους τύπους του πειράματος', room, { lab: { title: 'Στούντιο προσομοιώσεων', settings: [], buttons: [], setups: [], results: [] } } as never).action;
    if (!STUDIO_FORMULAS[key]) assert.equal(a, null, key);
    else assert.deepEqual([a?.kind, a?.label], ['write_formula', say(spec.title, 'el')], key);
    for (const el of [true, false]) { const latex = formulasOf(`studio:${key}`, el, true); if (latex) assert.equal(latexError(el ? toGreekNotation(latex) : toEnglishNotation(latex)), null, key); }
    assert.equal(notesHere('γράψε σημειώσεις για το πείραμα', room)?.text, say(spec.title, 'el'));
  }
});

test('«δίπλα» without saying beside what is a place, not a word of the text', () => {
  const at = (language: string) => ({ ...stressRoom(), language, scoreboard: undefined, pages: [{ id: 'p', title: '', background: 'white', elements: [] }], currentPageId: 'p', pinnedWidgets: [{ id: 'w', pageId: 'p', artifactId: 'lab:pendulum', widgetKind: 'lab:pendulum' }] }) as never;
  for (const [t, l, text] of [['γράψε δίπλα Προσοχή', 'el', 'Προσοχή'], ['γράψε Προσοχή δίπλα', 'el', 'Προσοχή'], ['write Newton next to it', 'en', 'Newton'], ['γράψε το βιβλίο είναι δίπλα', 'el', 'Το βιβλίο είναι δίπλα'], ['γράψε: δίπλα στο ποτάμι', 'el', 'Δίπλα στο ποτάμι'], ['γράψε δίπλα τον τύπο της ορμής', 'el', 'τύπο της ορμής']] as const) assert.equal(instantAction(t, at(l), {}).action?.text, text, t);
  // A question is answered, by the AI.
  for (const [t, l] of [['γράψε δίπλα γιατί σταθεροποιείται η ταχύτητα', 'el'], ['write next to it why the speed becomes constant', 'en'], ['γράψε δίπλα τι παρατηρούμε', 'el'], ['γράψε δίπλα στον κύκλο ακτίνα', 'el']] as const) assert.equal(instantAction(t, at(l), {}).action, null, t);
  assert.match(instantAction('γράψε δίπλα τους τύπους', at('el'), {}).action?.latex ?? '', /T &= /);
  for (const t of ['Λούμινα, γράψε δίπλα γιατί πέφτει', 'γράψε κάτι δίπλα.', 'write a note next to it']) assert.ok(justBeside(t), t);
  for (const t of ['γράψε κάτι δίπλα στον κύκλο', 'write next to the circle', 'γράψε κάτι']) assert.ok(!justBeside(t), t);
});

test('the conclusion of the open experiment is a few sentences in one text, not notes', async () => {
  const at = (language: string, cards = ['lab:pendulum']) => ({ ...stressRoom(), language, scoreboard: undefined, pages: [{ id: 'p', title: '', background: 'white', elements: [] }], currentPageId: 'p', pinnedWidgets: cards.map((k) => ({ id: k, pageId: 'p', artifactId: k, widgetKind: k })) }) as never;
  for (const [t, l] of [['γράψε το συμπέρασμα του πειράματος', 'el'], ['γράψε ένα συμπέρασμα για το πείραμα', 'el'], ['γράψε το συμπέρασμα', 'el'], ['write the conclusion of the experiment next to it', 'en'], ['write a short conclusion', 'en']]) assert.equal(instantAction(t, at(l), {}).action?.length, 'conclusion', t);
  for (const [t, l] of [['γράψε το συμπέρασμα της ιστορίας', 'el'], ['write the conclusion of the war', 'en']]) assert.notEqual(instantAction(t, at(l), {}).action?.length, 'conclusion', t);
  assert.notEqual(instantAction('γράψε το συμπέρασμα', at('el', []), {}).action?.length, 'conclusion');
  let asked = '';
  const say = (blocks: unknown) => setJsonAIForTests(async (p) => { asked = p.userPrompt as string; return { raw: { title: 'x', blocks, reply: '' }, providerUsed: 'test' }; });
  try {
    say([{ type: 'heading', content: 'Συμπέρασμα' }, { type: 'text', content: 'Συμπέρασμα: Η περίοδος εξαρτάται από το μήκος. Για L = 1,5 m είναι 2,4 s.' }, { type: 'text', content: 'Η μάζα δεν την αλλάζει. Αυτό δεν χωράει.' }]);
    const { steps } = await interpretVoiceCommand({ text: 'γράψε το συμπέρασμα του πειράματος', room: at('el') });
    assert.deepEqual(steps.map((s) => [s.kind, s.text]), [['write_on_board', 'Συμπέρασμα: Η περίοδος εξαρτάται από το μήκος. Για L = 1,5 m είναι 2,4 s. Η μάζα δεν την αλλάζει.']]);
    assert.match(asked, /at most 35 words/);
    const long = 'Το βεληνεκές εξαρτάται από τη γωνία και από την αρχική ταχύτητα με την οποία φεύγει το σώμα από το έδαφος κάθε φορά. ';
    say([{ type: 'text', content: long + long + long }]);
    assert.equal((await interpretVoiceCommand({ text: 'γράψε το συμπέρασμα του πειράματος', room: at('el') })).steps[0].text, `Συμπέρασμα: ${long}${long}`.trim());
    say([{ type: 'text', content: 'The period depends on L^2 only, 2.4 s here.' }]);
    assert.equal((await interpretVoiceCommand({ text: 'write the conclusion of the experiment', room: at('en') })).steps[0].text, 'Conclusion: The period depends on L² only, 2.4 s here.');
  } finally { setJsonAIForTests(null); }
});

test('dots are no formula, and a power typed in a sentence is raised', () => {
  const two = [{ kind: 'write_formula' as const, latex: 'v = s/t' }, { kind: 'write_formula' as const, latex: '\\dots' }, { kind: 'write_on_board' as const, text: '…' }];
  assert.deepEqual(tidySteps(two, 'γράψε τους τύπους'), [two[0]]);
  assert.deepEqual(tidySteps([two[1]], 'γράψε τρεις τελείες'), [two[1]]);
  assert.deepEqual(tidySteps([two[0], { kind: 'write_formula', latex: '1 + 2 + \\dots' }], 'γράψε').length, 2);
  assert.equal(typedPowers('The term m v^2/L grows; 10^-3 m, x^{12}.'), 'The term m v²/L grows; 10⁻³ m, x¹².');
  for (const s of ['$v^2$ is left', 'Χ <- Χ^2', '2^n cells', 'ΓΡΑΨΕ Α^2']) assert.equal(typedPowers(s), s);
});

test('"next to the experiment" says where, never what; "of the experiment" is never copied', () => {
  const at = (language: string, cards = ['lab:pendulum']) => ({ ...stressRoom(), language, scoreboard: undefined, pages: [{ id: 'p', title: '', background: 'white', elements: [] }], currentPageId: 'p', pinnedWidgets: cards.map((k) => ({ id: k, pageId: 'p', artifactId: k, widgetKind: k })) }) as never;
  const done = (t: string, language = 'el', cards?: string[]) => instantAction(t, at(language, cards), {}).action;
  for (const [t, text] of [['γράψε Άσκηση 1 δίπλα στο πείραμα', 'Άσκηση 1'], ['γράψε v = s/t δίπλα στο πείραμα', 'v = s/t'], ['γράψε κάτω από το πείραμα προσοχή στις μονάδες', 'Προσοχή στις μονάδες'], ['write exercise 1 next to the experiment', 'Exercise 1'], ['write v = s/t next to the experiment', 'v = s/t']]) assert.deepEqual(done(t), { kind: 'write_on_board', text }, t);
  assert.equal(done('γράψε τον τύπο της ορμής δίπλα στο πείραμα')?.text, 'τύπο της ορμής');
  assert.deepEqual(done('plot sin x beside the experiment', 'en')?.functions, ['y = sin(x)']);
  assert.equal(done('σχεδίασε τις δυνάμεις δίπλα στο πείραμα')?.text, 'τις δυνάμεις');
  // Its name is written; what is said about it is for the AI, which sees the experiment.
  assert.equal(done('γράψε τον τίτλο του πειράματος')?.text, 'Απλό εκκρεμές');
  assert.equal(done('write the title of the experiment', 'en')?.text, 'Simple pendulum');
  for (const t of ['γράψε το συμπέρασμα του πειράματος στα αγγλικά', 'γράψε μια δύσκολη άσκηση']) assert.deepEqual(instantAction(t, at('el'), {}), { action: null }, t);
  // A step the AI made keeps no place either.
  assert.equal(stepWithoutPlace({ kind: 'draw_diagram', text: 'a circle next to the experiment' }, at('en')).text, 'a circle');
  assert.equal(stepWithoutPlace({ kind: 'write_on_board', text: 'Η γωνία μένει ίδια' }, at('el')).text, 'Η γωνία μένει ίδια');
  assert.equal(stepWithoutPlace({ kind: 'draw_diagram', text: 'a circle next to the experiment' }, at('en', [])).text, 'a circle next to the experiment');
  // Dictated words stay as they are.
  assert.match(done('γράψε το θερμόμετρο είναι δίπλα στο πείραμα')?.text ?? '', /δίπλα στο πείραμα/);
  assert.match(done('γράψε: το βιβλίο είναι δίπλα στο πείραμα')?.text ?? '', /δίπλα στο πείραμα/);
});

test('signs for "about at most" and the like are written as signs, never as their letters', () => {
  assert.equal(richTextToUnicode('($\\theta \\lesssim 10°$)'), '(θ ≤ 10°)');
  for (const name of ['gtrsim', 'approxeq', 'nleq', 'longmapsto', 'triangleq', 'varpi']) assert.doesNotMatch(richTextToUnicode(`$a \\${name} b$`), new RegExp(name));
});

test('lists are written out, not named; several steps are taken back at once', () => {
  const room = { ...stressRoom(), scoreboard: undefined };
  const said = (t: string) => instantAction(t, room, {}).action as { kind?: string; text?: string; count?: number } | null;
  const english = (t: string) => instantAction(t, { ...room, language: 'en' }, {}).action as { text?: string } | null;
  assert.match(said('γράψε το αλφάβητο')?.text ?? '', /^Α α · Β β[^]*Σ σ\/ς[^]*Ω ω$/);
  assert.match(said('write the english alphabet')?.text ?? '', /^A a · B b[^]*Z z$/);
  assert.equal(said('γράψε τους αριθμούς από το 1 μέχρι το 10')?.text, '1, 2, 3, 4, 5, 6, 7, 8, 9, 10');
  assert.equal(said('write the even numbers from 1 to 10')?.text, '2, 4, 6, 8, 10');
  assert.match(said('γράψε τις μέρες της εβδομάδας')?.text ?? '', /Κυριακή/);
  assert.deepEqual([said('undo twice'), said('αναίρεσε τα δύο τελευταία'), said('αναίρεσε τις τελευταίες 3 αλλαγές')].map((a) => [a?.kind, a?.count]), [['undo', 2], ['undo', 2], ['undo', 3]]);
  assert.equal(said('αναίρεσε το')?.count, undefined);
  // What names a thing to be written goes to the AI; words to be copied are copied.
  for (const t of ['write the answer', 'γράψε για τους πλανήτες', 'write about the planets', 'γράψε τα σύμφωνα']) assert.ok(!said(t)?.kind, t);
  assert.equal(said('γράψε τους πλανήτες')?.text, 'Ερμής, Αφροδίτη, Γη, Άρης, Δίας, Κρόνος, Ουρανός, Ποσειδώνας'); assert.match(english('write the planets in order from the sun')?.text ?? '', /^Mercury.*Neptune$/);
  assert.match(said('γράψε τα φωνήεντα')?.text ?? '', /^Α α · Ε ε[^]*Ω ω$/); assert.match(said('γράψε τα ευγενή αέρια')?.text ?? '', /\(He\).*\(Rn\)$/); assert.equal(english('write the four seasons')?.text, 'Spring, Summer, Autumn, Winter');
  assert.equal(said('γράψε για αύριο ασκήσεις 1 έως 3')?.text, 'Για αύριο ασκήσεις 1 έως 3');
  assert.equal(said('write Break time')?.text, 'Break time');
});

test('points of several teams in a sentence of its own; one word in a colour; names hidden only when asked', async () => {
  const board = { scoreboard: { teams: [{ name: 'Αετοί', points: 0 }, { name: 'Λέοντες', points: 0 }] } };
  assert.deepEqual(said('οι Αετοί παίρνουν 2 πόντους και οι Λέοντες 1', board), { kind: 'scoreboard', scoreAct: 'add', teams: ['Αετοί', 'Λέοντες'], scores: [2, 1] });
  assert.deepEqual(said('οι Αετοί κέρδισαν 3 πόντους και οι Λέοντες έχασαν έναν', board), { kind: 'scoreboard', scoreAct: 'add', teams: ['Αετοί', 'Λέοντες'], scores: [3, -1] });
  for (const s of ['ο Νίκος παίρνει 2 πόντους και η Μαρία 1', 'οι Αετοί παίρνουν 2 πόντους και γράψε μπράβο']) assert.notEqual(said(s, board)?.kind, 'scoreboard', s);
  const page = { pages: [{ id: 'p', title: 't', background: 'plain', createdAt: 1, elements: [{ id: 'x1', kind: 'text', x: 0, y: 0, text: 'Το όριο μιας συνάρτησης', color: '#000', fontSize: 30, createdAt: 1 }] }], currentPageId: 'p' } as object;
  assert.deepEqual(said('κάνε τη λέξη όριο κόκκινη', page), { kind: 'highlight_element', elementId: 'x1', text: 'όριο', style: 'marker', color: 'red' });
  assert.notEqual(said('κάνε τη λέξη όριο μεγάλη', page)?.kind, 'highlight_element');
  // The AI wrote «χωρίς ονόματα» on its own: the teacher never said it.
  const room = stressRoom(), run = (text: string, drawing: string, words = 'Το βάρος αναλύεται σε δύο συνιστώσες.') => finishVoiceSteps([{ kind: 'draw_diagram', text: drawing }, { kind: 'write_on_board', text: words }], { room, text } as never, buildVoiceContext(room, {}));
  assert.equal((await run('σχεδίασε κεκλιμένο επίπεδο και εξήγησε τις δυνάμεις', 'σώμα σε κεκλιμένο επίπεδο χωρίς ονόματα'))[0].naming, undefined);
  assert.equal((await run('σχεδίασε κεκλιμένο επίπεδο χωρίς ονόματα και εξήγησέ το', 'σώμα σε κεκλιμένο επίπεδο χωρίς ονόματα'))[0].naming, 'hide');
  // Words that speak of friction go with a drawing that has it, unless a smooth plane was asked for.
  assert.match((await run('σχεδίασε κεκλιμένο επίπεδο και εξήγησε τις δυνάμεις', 'σώμα σε κεκλιμένο επίπεδο', 'Η τριβή αντιστέκεται στην κίνηση.'))[0].text!, /με τριβή$/);
  assert.doesNotMatch((await run('σχεδίασε λείο κεκλιμένο επίπεδο και εξήγησε τις δυνάμεις', 'σώμα σε κεκλιμένο επίπεδο', 'Δεν υπάρχει τριβή.'))[0].text!, /με τριβή$/);
});

test('two formulas set as one get a line each', () => {
  assert.equal(separateFormulas('Είναι $a = 1,\\quad b = 2$.'), 'Είναι $a = 1,$ $b = 2$.');
  for (const s of ['$\\frac{a\\quad b}{c}$', '$x = 1$', '$\\begin{cases} a & \\quad b \\end{cases}$']) assert.equal(separateFormulas(s), s);
});
