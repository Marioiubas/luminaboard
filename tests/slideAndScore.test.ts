import assert from 'node:assert/strict';
import test from 'node:test';
import { instantAction } from '../server/ai/voiceCommandEngine';
import { textWithWord, wordPlaces } from '../shared/boardWords';
import { cleanTeams, leaders, newTeams, teamSaid } from '../shared/scoreboard';
import { roomManager } from '../server/roomManager';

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
