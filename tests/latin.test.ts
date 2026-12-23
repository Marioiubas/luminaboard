/** Latin: forms by rule, sentences turned round, and the two parts of the paper the app can make. */
import assert from 'node:assert/strict';
import { readForm } from '../shared/lang/latinIndex';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { LATIN_ORDER, LATIN_POINTS, examPlace, placeName } from '../shared/exam/places';
import { sectionScores } from '../shared/exam/scores';
import type { ExamAnswers } from '../shared/exam/types';
import { PRONOUNS, activeInfinitive, adverbsOf, comparativeAdjective, conjugate, declineAdjective, declineNoun, declineParticiple, degreesOf, gerund, infinitives, perfectParticiple, plainLatin, presentParticipleOf, supine } from '../shared/lang/latin';
import { TURNS, makeTurn, sameSentence, turnShare } from '../shared/lang/latinTurns';
import { ADJECTIVES, NOUNS, VERBS } from '../shared/lang/latinWords';
import { Rand } from '../server/exam/kit';
import { CADO_FAMILY, CLAUSES, DO_FAMILY, LATIN_STATEMENTS, MORE, ROLES } from '../server/exam/latin';
import { LATIN_MORE } from '../server/exam/latinMore';
import { KIN, LATIN_INTRO_OPEN, LATIN_LESSON_OPEN, LATIN_LESSON_TF, LESSON_NUMBERS, roman } from '../server/exam/latinTexts';
import { coverage } from '../server/exam/coverage';
import { EXAM_BANKS, examParts, examSections, isScope, makePaper, makeWork, markPaper, type ExamPaperMade } from '../server/exam/paper';

const LATIN = 'C-2073';
const noun = (n: string) => NOUNS.find((x) => x.nom === n)!;
const adj = (n: string) => ADJECTIVES.find((x) => x.nom[0] === n)!;
const verb = (n: string) => VERBS.find((x) => x.pp[0] === n)!;
const row = (xs: string[][]) => xs.map((x) => x[0] ?? '-').join(' ');

test('declensions', () => {
  // Nominative, genitive, dative, accusative, vocative, ablative.
  assert.equal(row(declineNoun(noun('puella'))[0]), 'puella puellae puellae puellam puella puella');
  assert.equal(row(declineNoun(noun('servus'))[0]), 'servus servi servo servum serve servo');
  assert.equal(row(declineNoun(noun('urbs'))[1]), 'urbes urbium urbibus urbes urbes urbibus');
  assert.equal(row(declineNoun(noun('mare'))[1]), 'maria marium maribus maria maria maribus');
  assert.equal(declineNoun(noun('mare'))[0][5][0], 'mari');
  assert.equal(row(declineNoun(noun('exercitus'))[1]), 'exercitus exercituum exercitibus exercitus exercitus exercitibus');
  assert.equal(row(declineNoun(noun('res'))[0]), 'res rei rei rem res re');
  assert.deepEqual(declineNoun(noun('bos'))[1].slice(1, 3), [['boum'], ['bobus', 'bubus']]);
  assert.equal(row(declineAdjective(adj('acer'), 'f')[0]), 'acris acris acri acrem acris acri');
  assert.equal(row(declineAdjective(adj('totus'), 'n')[0]), 'totum totius toti totum - toto');
  assert.equal(row(declineParticiple(presentParticipleOf(verb('amo'))!, 'n')[0]), 'amans amantis amanti amans amans amante');
  const quidam = PRONOUNS.find((p) => p.name === 'quidam')!;
  assert.equal(quidam.forms.m![0][3][0], 'quendam');
  assert.equal(quidam.forms.f![1][1][0], 'quarundam');
});

test('degrees', () => {
  const both = (n: string) => { const d = degreesOf(adj(n)); return `${d.comparative} ${d.superlative}`; };
  assert.equal(both('fortis'), 'fortior fortissimus');
  assert.equal(both('pulcher'), 'pulchrior pulcherrimus');
  assert.equal(both('facilis'), 'facilior facillimus');
  assert.equal(both('nobilis'), 'nobilior nobilissimus');
  assert.equal(both('malus'), 'peior pessimus');
  assert.equal(row(declineAdjective(comparativeAdjective('melior'), 'n')[1]), 'meliora meliorum melioribus meliora meliora melioribus');
  assert.deepEqual(Object.values(adverbsOf(adj('brevis'))), ['breviter', 'brevius', 'brevissime']);
  assert.deepEqual(Object.values(adverbsOf(adj('bonus'))), ['bene', 'melius', 'optime']);
});

test('conjugations', () => {
  assert.equal(row(conjugate(verb('capio'), 'ind', 'pres', 'act')), 'capio capis capit capimus capitis capiunt');
  assert.equal(row(conjugate(verb('duco'), 'ind', 'fut', 'pass')), 'ducar duceris ducetur ducemur ducemini ducentur');
  assert.equal(row(conjugate(verb('moneo'), 'subj', 'impf', 'pass')), 'monerer monereris moneretur moneremur moneremini monerentur');
  assert.equal(row(conjugate(verb('audio'), 'subj', 'pres', 'act')), 'audiam audias audiat audiamus audiatis audiant');
  assert.equal(row(conjugate(verb('sum'), 'subj', 'pres', 'act')), 'sim sis sit simus sitis sint');
  assert.equal(row(conjugate(verb('eo'), 'ind', 'pres', 'act')), 'eo is it imus itis eunt');
  assert.equal(row(conjugate(verb('fero'), 'ind', 'pres', 'pass')), 'feror ferris fertur ferimur ferimini feruntur');
  assert.equal(row(conjugate(verb('volo'), 'ind', 'pres', 'act')), 'volo vis vult volumus vultis volunt');
  assert.equal(conjugate(verb('mitto'), 'subj', 'plup', 'pass', 'f')[5][0], 'missae essent');
  assert.deepEqual([conjugate(verb('dico'), 'imp', 'pres', 'act')[1][0], conjugate(verb('sequor'), 'imp', 'pres', 'pass')[4][0]], ['dic', 'sequimini']);
  assert.equal(activeInfinitive(verb('sequor')) === 'sequi' || infinitives(verb('sequor'))['pres.pass'] === 'sequi', true);
  assert.deepEqual(gerund(verb('capio')), ['capiendi', 'capiendo', 'capiendum', 'capiendo']);
  assert.deepEqual(supine(verb('peto')), ['petitum', 'petitu']);
  // A verb without an object has no participle of its own in the passive.
  assert.equal(perfectParticiple(verb('venio')), null);
  assert.equal(perfectParticiple(verb('facio')), 'factus');
});

test('answers are read whatever the letters are', () => {
  assert.equal(plainLatin(' Jūlia  VĒNIT. '), plainLatin('iulia uenit'));
});

test('a turned sentence: any order, no leftovers, part of the marks', () => {
  for (const { id } of TURNS) for (let seed = 1; seed <= 80; seed++) {
    const t = makeTurn(new Rand(seed), id), want = t.want[0];
    assert.ok(!/undefined|null|\s{2}/.test([t.from, ...t.want, ...t.steps].join('|')), `${id} ${seed} ${t.from} ${want}`);
    assert.ok(sameSentence(want, t.want));
    assert.ok(!sameSentence(t.from, t.want), `${id}: the sentence as it was is no answer`);
    assert.equal(turnShare(t.from.replace(/^Cum /, ''), want, t.from), 0, `${id} ${t.from}`);
    // Without its last changed word it is not whole.
    assert.ok(turnShare(want, want, t.from) < 1);
  }
  const want = ['Urbs ab hostibus deletur.'];
  assert.ok(sameSentence('ab hostibus urbs deletur', want));
  assert.ok(!sameSentence('hostibus ab urbs deletur', want));
  assert.ok(sameSentence('Servi pecuniam invenere', ['Servi pecuniam invenerunt.']));
  assert.ok(sameSentence('castra ab duce moventur', ['Castra a duce moventur.']));
  assert.ok(!sameSentence('urbs a hostibus deletur', want));
  const half = turnShare('Urbs ab hostibus delet', want[0], 'Hostes urbem delent.');
  assert.ok(half > 0 && half < 1);
});

function rightAnswers(p: ExamPaperMade): ExamAnswers {
  return Object.fromEntries(Object.entries(p.keys).map(([id, { key }]) => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : '']));
}

test('every point of grammar is a line of the decision', () => {
  const lines = SYLLABUS.entries.filter((e) => e.subjects.includes(LATIN)).flatMap((e) => e.books.flatMap((b) => b.parts.flatMap((p) => p.lines)));
  for (const [slug, line] of Object.entries(LATIN_POINTS)) {
    assert.ok(lines.includes(line), line);
    assert.ok(placeName(examPlace(LATIN, `latin/${slug}`)!).length > 3);
  }
  assert.equal(examPlace(LATIN, 'latin/toString'), null);
  assert.equal(examPlace('C-2355', 'latin/bos'), null);
  // Each has something to practise.
  assert.deepEqual(examSections(LATIN).map((s) => s.ref), LATIN_ORDER);
});

test('the whole paper: Α and Β of 20 marks, Γ and Δ of 30', () => {
  assert.deepEqual(examParts(LATIN), ['Α', 'Β', 'Γ', 'Δ']);
  assert.ok(isScope(LATIN, 'full') && isScope(LATIN, 'Β') && isScope(LATIN, 'latin/bos') && isScope(LATIN, 'latin/intro-early') && !isScope(LATIN, 'latin/lessons-1-15'));
  const whole = makePaper(LATIN, 1)!;
  assert.deepEqual([whole.view.marks, whole.view.minutes, whole.view.questions.map((q) => q.marks)], [100, 180, [20, 20, 30, 30]]);
  for (const part of ['Γ', 'Δ'] as const) for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(LATIN, seed, part)!;
    assert.equal(p.view.marks, 30);
    assert.equal(p.view.minutes, 54);
    const [q] = p.view.questions, first = q.items.filter((i) => /1/.test(i.id)), second = q.items.filter((i) => /2/.test(i.id));
    for (const half of [first, second]) assert.equal(half.reduce((s, i) => s + i.marks, 0), 15, `${part} ${seed}`);
    for (const i of q.items) {
      const { key } = p.keys[i.id];
      if (key.k === 'words') {
        assert.equal(key.want.length, i.fields!.length);
        assert.ok(key.want.every((w) => w.length && w.every((x) => /^[A-Za-z ,.!?]+$/.test(x))), `${part} ${seed} ${i.id} ${JSON.stringify(key.want)}`);
        assert.equal(new Set(i.fields).size, i.fields!.length);
      }
      if (key.k === 'match') assert.equal(new Set(i.right).size, i.right!.length);
    }
    assert.ok(!JSON.stringify(p.view).includes('"want"'));
    const res = markPaper(p, rightAnswers(p));
    assert.equal(res.got, 30, `${part} ${seed}`);
    assert.equal(markPaper(p, {}).got, 0);
  }
});

test('part Α asks for a lesson the student has the book for, and never shows its text', () => {
  const asked = new Set<string>();
  for (let seed = 1; seed <= 200; seed++) {
    const [q] = makePaper(LATIN, seed, 'Α')!.view.questions;
    assert.equal(q.items.length, 1);
    assert.ok(q.items[0].marks === 20 && q.stem && !q.reading, 'no text of the school book');
    asked.add(/Μαθήματος ([IVXL]+)/.exec(q.items[0].ask)![1]);
  }
  assert.ok(asked.size > 30, `${asked.size} of the lessons`);
  assert.deepEqual([16, 19, 24, 40, 49, 50].map(roman), ['XVI', 'XIX', 'XXIV', 'XL', 'XLIX', 'L']);
  assert.deepEqual(LESSON_NUMBERS, Array.from({ length: 35 }, (_, i) => i + 16));
});

test('part Β: the introduction and where words come from', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const p = makePaper(LATIN, seed, 'Β')!, [q] = p.view.questions;
    assert.deepEqual(q.items.map((i) => [i.id, i.marks]), [['Β1', 10], ['Β2', 10]]);
    const kin = q.items[1];
    assert.equal(new Set(kin.right).size, 6);
    const hand = p.keys.Β1.key.k === 'written' ? 10 : 0, res = markPaper(p, rightAnswers(p));
    assert.deepEqual([res.got, res.hand], [20 - hand, hand]);
  }
  // No Greek word may answer for two Latin ones.
  assert.equal(new Set(KIN.map((k) => k.greek)).size, KIN.length);
  assert.equal(new Set(KIN.map((k) => k.w)).size, KIN.length);
  assert.ok(KIN.every((k) => LESSON_NUMBERS.includes(k.lesson)));
});

test('every lesson has a right and a wrong statement; the marks of open questions add up', () => {
  for (const n of LESSON_NUMBERS) assert.deepEqual(LATIN_LESSON_TF.filter((s) => s.text.startsWith(`Μάθημα ${roman(n)}:`)).map((s) => s.right), [true, false], roman(n));
  for (const x of LATIN_INTRO_OPEN) assert.equal(x.criteria.reduce((a, c) => a + c[1], 0), 10, x.ask);
  for (const x of LATIN_LESSON_OPEN) assert.equal(x.criteria.reduce((a, c) => a + c[1], 0), 8, x.ask);
});

test('principal parts written by hand agree with the engine', () => {
  for (const [name, perfect, sup, inf] of [...DO_FAMILY, ...CADO_FAMILY]) {
    const v = VERBS.find((x) => x.pp[0] === name && x.pp[2] === sup);
    if (v) assert.deepEqual([v.pp[1], v.pp[3]], [perfect, inf], name);
  }
  assert.equal(row(conjugate(verb('laudo'), 'imp', 'fut', 'act')), '- laudato laudato - laudatote laudanto');
  assert.equal(infinitives(verb('mitto'))['pres.pass'], 'mitti');
});

test('one wrong form costs its own share, and shows where', () => {
  const p = makePaper(LATIN, 5, 'Γ')!, said = rightAnswers(p), first = p.view.questions[0].items[0];
  const forms = (said[first.id] as string).split('\n');
  // The first field empty: the others must not move up.
  said[first.id] = ['', ...forms.slice(1)].join('\n');
  const m = markPaper(p, said).marks[0];
  assert.deepEqual([m.state, m.got, m.lines], ['part', 5.6, [false, true, true, true, true]]);
  assert.equal(m.why!.length, 5);
  const scores = sectionScores(p.view.questions, markPaper(p, said).marks);
  assert.equal(scores[0].at, (first.at as string[])[0]);
});

test('names of the syntax: one right, three that do not fit', () => {
  for (const x of [...ROLES, ...CLAUSES, ...MORE]) {
    assert.ok(x.s.includes(x.w), x.s);
    assert.equal(new Set([x.role, ...x.not]).size, 4, x.s);
    assert.ok(examPlace(LATIN, `latin/${x.at}`));
  }
  for (const s of LATIN_STATEMENTS) assert.ok(s.why && examPlace(LATIN, s.at), s.text);
});

test('work for a group on a point of grammar', () => {
  for (const level of ['base', 'middle', 'hard'] as const) for (const ref of ['latin/bos', 'latin/ablative-absolute', 'latin/cause']) {
    const w = makeWork(LATIN, 3, ref, level)!;
    assert.ok(w.view.marks >= 8, `${ref} ${level}`);
    assert.equal(markPaper(w, rightAnswers(w)).got, w.view.marks);
  }
  assert.ok(EXAM_BANKS[LATIN]);
});

test('a written form is recognised in every way it can be read', () => {
  const what = (f: string) => readForm(f).map((r) => `${r.word.split(',')[0]}: ${r.what}`);
  assert.deepEqual(what('PUELLAE'), ['puella: γενική ενικού', 'puella: δοτική ενικού', 'puella: ονομαστική πληθυντικού', 'puella: κλητική πληθυντικού']);
  assert.equal(what('laudare').length, 3);
  assert.ok(what('sequere').includes('sequor: β΄ ενικό, προστακτική ενεστώτα'));
  assert.ok(what('capta esset').some((w) => /υπερσυντελίκου παθητικής/.test(w)));
  assert.ok(what('capiendi').includes('capio: γερούνδιο, γενική'));
  assert.ok(what('melius').some((w) => /επίρρημα, συγκριτικός/.test(w)));
  for (const none of ['', 'xyz', 'constructor', 'puella puella']) assert.deepEqual(readForm(none), []);
});

test('every examined line has five questions, and nothing is asked twice', () => {
  const rows = coverage().subjects.find((s) => s.id === LATIN && s.exam === 'national')!.parts.flatMap((p) => p.rows);
  assert.deepEqual(rows.filter((r) => r.questions < 5).map((r) => r.line), []);
  const roles = [...ROLES, ...CLAUSES, ...MORE].map((x) => `${x.at} ${x.s} ${x.w}`);
  assert.deepEqual(roles.filter((x, i) => roles.indexOf(x) !== i), []);
  const texts = LATIN_STATEMENTS.map((s) => s.text);
  assert.deepEqual(texts.filter((x, i) => texts.indexOf(x) !== i), []);
});

test('the sentences of the later questions: every form exists, and is the one its answer names', () => {
  // Checked by hand: words with one form, and four that are not in the tables.
  const fixed = new Set('ne ad ab an non quid ut cum dum si ita tamen propter priusquam quoniam sicut velut etiamsi licet utrum num quominus nihil accedit impedit nesciebam anno'.split(' '));
  for (const x of LATIN_MORE) for (const w of x.s.toLowerCase().match(/[a-z]+/g)!) assert.ok(fixed.has(w) || readForm(w).length, `${w} in ${x.s}`);
  const named = [[/υποτακτική (ενεστώτα|παρατατικού|παρακειμένου|υπερσυντελίκου)/, 'υποτακτική'], [/προστακτική (ενεστώτα|μέλλοντα)/, 'προστακτική'], [/^(γενική|αφαιρετική|δοτική) /, '']] as const;
  let seen = 0;
  for (const x of LATIN_MORE.filter((y) => !y.w.includes(' ') && !fixed.has(y.w.toLowerCase()))) for (const [re, mood] of named) {
    const m = re.exec(x.role); if (!m) continue;
    seen++;
    assert.ok(readForm(x.w).some((r) => r.what.includes(m[1]) && r.what.includes(mood)), `${x.w}: ${x.role}; ${readForm(x.w).map((r) => r.what).join(', ')}`);
  }
  assert.equal(seen, 12);
});
