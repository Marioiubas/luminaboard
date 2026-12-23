/** Ancient Greek: forms by rule with their accents, half marks for accents, and Θέμα Γ on an unseen text. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SYLLABUS } from '../shared/curriculum/index';
import { GREEK_ORDER, examPlace, placeName } from '../shared/exam/places';
import type { ExamAnswers } from '../shared/exam/types';
import { conjugate, declineAdjective, declineNoun, declineParticiple, degree, infinitive, participles, type Gender, type Mood, type Tense, type Voice } from '../shared/lang/greek';
import { GREEK_MARKS, augment, plainGreek, putMark, recede, sameGreek, shown } from '../shared/lang/greekAccent';
import { readGreek } from '../shared/lang/greekIndex';
import { ADJECTIVES, NOUNS, PRONOUNS, VERBS } from '../shared/lang/greekWords';
import { GREEK_FORMS, GREEK_SINGLES, GREEK_TF, askForm, sentenceOf } from '../server/exam/greek';
import { PASSAGES } from '../server/exam/greekTexts';
import { Rand } from '../server/exam/kit';
import { PARALLELS, TAUGHT } from '../server/exam/greekTaught';
import { TAUGHT_TEXTS } from '../server/exam/greekTaughtTexts';
import { examParts, examSections, isScope, makePaper, markPaper, type ExamPaperMade } from '../server/exam/paper';

const GREEK = 'C-2062';
const noun = (n: string) => declineNoun(NOUNS.find((x) => shown(x.nom) === n)!);
const adj = (n: string, g: Gender) => declineAdjective(ADJECTIVES.find((x) => shown(x.nom[0]) === n)!, g);
const verb = (n: string) => VERBS.find((x) => x.v === n)!;
const row = (xs: string[][]) => xs.map((x) => x[0] ?? '-').join(' ');
const con = (v: string, m: Mood, t: Tense, x: Voice) => row(conjugate(verb(v), m, t, x));

test('nouns of the three declensions, with their accents', () => {
  assert.equal(row(noun('χώρα').flat()), 'χώρα χώρας χώρᾳ χώραν χώρα χῶραι χωρῶν χώραις χώρας χῶραι');
  assert.equal(row(noun('θάλαττα')[0]), 'θάλαττα θαλάττης θαλάττῃ θάλατταν θάλαττα');
  assert.equal(row(noun('πολίτης').flat()), 'πολίτης πολίτου πολίτῃ πολίτην πολῖτα πολῖται πολιτῶν πολίταις πολίτας πολῖται');
  assert.equal(row(noun('ἄνθρωπος').flat()), 'ἄνθρωπος ἀνθρώπου ἀνθρώπῳ ἄνθρωπον ἄνθρωπε ἄνθρωποι ἀνθρώπων ἀνθρώποις ἀνθρώπους ἄνθρωποι');
  assert.equal(noun('ἀδελφός')[0][4][0], 'ἄδελφε');
  assert.equal(row(noun('παῖς').flat()), 'παῖς παιδός παιδί παῖδα παῖ παῖδες παίδων παισί(ν) παῖδας παῖδες');
  assert.equal(row(noun('βασιλεύς')[0]), 'βασιλεύς βασιλέως βασιλεῖ βασιλέα βασιλεῦ');
  assert.equal(row(noun('πόλις').flat()), 'πόλις πόλεως πόλει πόλιν πόλι πόλεις πόλεων πόλεσι(ν) πόλεις πόλεις');
  assert.equal(row(noun('ἀνήρ').flat()), 'ἀνήρ ἀνδρός ἀνδρί ἄνδρα ἄνερ ἄνδρες ἀνδρῶν ἀνδράσι(ν) ἄνδρας ἄνδρες');
  assert.deepEqual([noun('ὄρος')[1][1], noun('γένος')[1][1]], [['ὀρῶν', 'ὀρέων'], ['γενῶν']]);
  assert.equal(row(noun('τεῖχος').flat()), 'τεῖχος τείχους τείχει τεῖχος τεῖχος τείχη τειχῶν τείχεσι(ν) τείχη τείχη');
});

test('adjectives, degrees and participles', () => {
  assert.equal(row(adj('ἄξιος', 'f')[1]), 'ἄξιαι ἀξίων ἀξίαις ἀξίας ἄξιαι');
  assert.equal(row(adj('πᾶς', 'm').flat()), 'πᾶς παντός παντί πάντα πᾶς πάντες πάντων πᾶσι(ν) πάντας πάντες');
  assert.equal(row(adj('πᾶς', 'f')[1]), 'πᾶσαι πασῶν πάσαις πάσας πᾶσαι');
  assert.equal(row(adj('βαθύς', 'm')[1]), 'βαθεῖς βαθέων βαθέσι(ν) βαθεῖς βαθεῖς');
  assert.deepEqual(declineAdjective(degree('πλείων'), 'm')[1][3], ['πλείονας', 'πλείους']);
  assert.deepEqual(declineAdjective(degree('πλείων'), 'n')[0][3], ['πλεῖον', 'πλέον']);
  const ptc = (v: string, t: Tense, x: Voice, g: Gender) => row(declineParticiple(participles(verb(v), t, x)[0], g).flat());
  assert.equal(ptc('εἰμί', 'pres', 'act', 'm'), 'ὤν ὄντος ὄντι ὄντα ὤν ὄντες ὄντων οὖσι(ν) ὄντας ὄντες');
  assert.equal(ptc('λύω', 'aor', 'pass', 'f'), 'λυθεῖσα λυθείσης λυθείσῃ λυθεῖσαν λυθεῖσα λυθεῖσαι λυθεισῶν λυθείσαις λυθείσας λυθεῖσαι');
  assert.equal(ptc('παιδεύω', 'pres', 'act', 'n').split(' ')[0], 'παιδεῦον');
});

test('verbs: barytone, contracted, liquid, aorist β΄, -μι', () => {
  assert.equal(con('λύω', 'ind', 'pres', 'act'), 'λύω λύεις λύει λύομεν λύετε λύουσι(ν)');
  assert.equal(con('παιδεύω', 'opt', 'aor', 'act'), 'παιδεύσαιμι παιδεύσειας παιδεύσειε(ν) παιδεύσαιμεν παιδεύσαιτε παιδεύσειαν');
  assert.equal(con('τιμάω -ῶ', 'ind', 'impf', 'act'), 'ἐτίμων ἐτίμας ἐτίμα ἐτιμῶμεν ἐτιμᾶτε ἐτίμων');
  assert.equal(con('ποιέω -ῶ', 'opt', 'pres', 'act'), 'ποιοίην ποιοίης ποιοίη ποιοῖμεν ποιοῖτε ποιοῖεν');
  assert.equal(con('δηλόω -ῶ', 'ind', 'pres', 'pass'), 'δηλοῦμαι δηλοῖ δηλοῦται δηλούμεθα δηλοῦσθε δηλοῦνται');
  assert.equal(con('ἀγγέλλω', 'ind', 'fut', 'act'), 'ἀγγελῶ ἀγγελεῖς ἀγγελεῖ ἀγγελοῦμεν ἀγγελεῖτε ἀγγελοῦσι(ν)');
  assert.equal(con('πράττω', 'ind', 'perf', 'mid'), 'πέπραγμαι πέπραξαι πέπρακται πεπράγμεθα πέπραχθε πεπραγμένοι εἰσί(ν)');
  assert.equal(con('λαμβάνω', 'imp', 'aor', 'act').split(' ')[1], 'λαβέ');
  assert.equal(con('γιγνώσκω', 'ind', 'aor', 'act'), 'ἔγνων ἔγνως ἔγνω ἔγνωμεν ἔγνωτε ἔγνωσαν');
  assert.equal(con('δίδωμι', 'ind', 'pres', 'act'), 'δίδωμι δίδως δίδωσι(ν) δίδομεν δίδοτε διδόασι(ν)');
  assert.equal(con('οἶδα', 'ind', 'pres', 'act'), 'οἶδα οἶσθα οἶδε(ν) ἴσμεν ἴστε ἴσασι(ν)');
  assert.deepEqual(conjugate(verb('λέγω'), 'ind', 'aor', 'pass')[2], ['ἐρρήθη', 'ἐλέχθη']);
  assert.deepEqual(conjugate(verb('εὑρίσκω'), 'ind', 'aor', 'act')[0], ['εὗρον', 'ηὗρον']);
  assert.deepEqual(conjugate(verb('βούλομαι'), 'ind', 'impf', 'mid')[0], ['ἐβουλόμην', 'ἠβουλόμην']);
  assert.deepEqual(conjugate(verb('πείθω'), 'ind', 'fut', 'mid')[1], ['πείσῃ', 'πείσει']);
  assert.deepEqual([infinitive(verb('παιδεύω'), 'aor', 'act'), infinitive(verb('λείπω'), 'aor', 'act'), infinitive(verb('τιμάω -ῶ'), 'pres', 'act')].flat(), ['παιδεῦσαι', 'λιπεῖν', 'τιμᾶν']);
  assert.deepEqual([augment('ἀγγελλ'), augment('ῥιπτ'), recede('παιδευε')].map(shown), ['ἠγγελλ', 'ἐρριπτ', 'παίδευε']);
});

test('every form has one accent on a letter that can carry it, and one breathing at most', () => {
  const bad: string[] = [];
  const look = (f: string, where: string) => {
    for (const w of f.replace('(ν)', '').split(' ')) {
      const d = w.normalize('NFD'), n = (re: RegExp) => (d.match(re) ?? []).length;
      const proclitic = /^(?:ὁ|ἡ|οἱ|αἱ|του|τῳ|τις|τι|τινος|μου|μοι|με|σου|σοι|σε|οὑ)$/.test(w);
      if (!proclitic && n(/[\u0301\u0342]/g) !== 1) bad.push(`${where}: ${f} accents`);
      if (n(/[\u0313\u0314]/g) !== (/^[αεηιουω]/i.test(d) || /^ρ/i.test(d) ? 1 : 0)) bad.push(`${where}: ${f} breathing`);
      if (/[εο]\u0342/.test(d) || /[\u0304\u0306_]/.test(d)) bad.push(`${where}: ${f} mark`);
    }
  };
  for (const n of NOUNS) declineNoun(n).flat(2).forEach((f) => look(f, n.nom));
  for (const a of ADJECTIVES) for (const g of ['m', 'f', 'n'] as const) declineAdjective(a, g).flat(2).forEach((f) => look(f, a.nom[0]));
  for (const v of VERBS) for (const x of ['act', 'mid', 'pass'] as const) for (const t of ['pres', 'impf', 'fut', 'aor', 'perf', 'plup'] as const) {
    for (const m of ['ind', 'subj', 'opt', 'imp'] as const) conjugate(v, m, t, x).flat().forEach((f) => look(f, v.v));
    infinitive(v, t, x).forEach((f) => look(f, v.v));
    for (const p of participles(v, t, x)) for (const g of ['m', 'f', 'n'] as const) declineParticiple(p, g).flat(2).forEach((f) => look(f, v.v));
  }
  assert.deepEqual([...new Set(bad)].slice(0, 20), []);
});

test('an answer is right, right but for its marks, or wrong', () => {
  assert.equal(sameGreek('παισίν', ['παισί(ν)']), 'right');
  assert.equal(sameGreek('παισι', ['παισί(ν)']), 'letters');
  assert.equal(sameGreek('Παῖδας', ['παῖδας']), 'right');
  assert.equal(sameGreek('παιδές', ['παῖδες']), 'letters');
  assert.equal(sameGreek('παιδων', ['παῖδες']), 'wrong');
  assert.equal(sameGreek(' ', ['παῖδες']), 'wrong');
  // The acute of a Greek keyboard and the one of the polytonic range are one sign.
  assert.equal(sameGreek('λ\u1f7bω', ['λύω']), 'right');
});

test('the mark buttons: on the letter before the cursor, off again, never two that exclude each other', () => {
  const m = (id: string) => GREEK_MARKS.find((x) => x.id === id)!.mark;
  let s = { text: 'ωδη', at: 1 };
  for (const [id, want] of [['smooth', 'ὠδη'], ['rough', 'ὡδη'], ['iota', 'ᾡδη'], ['acute', 'ᾥδη'], ['circ', 'ᾧδη'], ['circ', 'ᾡδη']] as const) { s = putMark(s.text, s.at, m(id)); assert.equal(s.text, want); }
  assert.deepEqual(putMark('λογος', 1, m('acute')), { text: 'λογος', at: 1 });
  assert.deepEqual(putMark('', 0, m('acute')), { text: '', at: 0 });
  assert.equal(putMark('ε', 1, m('circ')).text, 'ε');
});

test('a form is recognised by its marks, or by its letters when they are missing', () => {
  assert.deepEqual(readGreek('ἴσθι').all.map((r) => r.word).sort(), ['εἰμί', 'οἶδα']);
  const all = readGreek('βουλευσαι');
  assert.equal(all.exact, false);
  assert.deepEqual([...new Set(all.all.map((r) => r.form))].sort(), ['βουλεύσαι', 'βουλεῦσαι', 'βούλευσαι']);
  assert.deepEqual(readGreek('xyz').all, []);
});

test('every section is in the decision and has something to practise', () => {
  const lines = SYLLABUS.entries.filter((e) => e.subjects.includes(GREEK)).flatMap((e) => e.books.flatMap((b) => [b.id, ...b.parts.flatMap((p) => p.lines)])).join('\n');
  assert.ok(/Γυμνασίου/.test(lines) && /ΑΔΙΔΑΚΤΟ/.test(lines));
  for (const ref of GREEK_ORDER) assert.ok(placeName(examPlace(GREEK, ref)!).length > 5, ref);
  assert.deepEqual(examSections(GREEK).map((s) => s.ref), GREEK_ORDER);
  for (const wrong of ['greek/toString', 'greek/', '5486/22', '5486/0']) assert.equal(examPlace(GREEK, wrong), null, wrong);
  assert.equal(examPlace('C-2355', 'greek/text'), null);
  for (const s of examSections(GREEK)) assert.ok(isScope(GREEK, s.ref) && makePaper(GREEK, 3, s.ref)!.view.questions.length >= 1, s.ref);
});

test('the texts: marks add up, each asked word is in its text, each form exists', () => {
  for (const p of PASSAGES) {
    assert.equal(p.translation.reduce((s, t) => s + t[2], 0), 20, p.id);
    assert.equal(p.meaning.flatMap((m) => m.points).reduce((s, t) => s + t[1], 0), 10, p.id);
    const words = plainGreek(p.text).split(/[^\p{L}]+/u);
    for (const f of p.forms) {
      const w = plainGreek(f.w), { at, want, ask } = askForm(f);
      // «ἐκτήσατ’ ἄν»: the last vowel may have been dropped.
      assert.ok(words.includes(w) || words.includes(w.slice(0, -1)), `${p.id} ${f.w}`);
      assert.ok(want.length && want.every((x) => x), `${p.id} ${ask}`);
      assert.ok(examPlace(GREEK, at), at);
    }
    for (const r of p.roles) { assert.ok(sentenceOf(p, r.w), `${p.id} ${r.w}`); assert.equal(new Set([r.role, ...r.not]).size, 4); }
    assert.ok(new Set(p.roles.map((r) => r.role)).size >= 6 && p.claims.length >= 4, p.id);
  }
});

const rightAnswers = (p: ExamPaperMade): ExamAnswers =>
  Object.fromEntries(Object.entries(p.keys).map(([id, { key }]) => [id, key.k === 'choice' ? key.right : key.k === 'truth' ? key.right.map(Number) : key.k === 'match' ? key.right : key.k === 'words' ? key.want.map((w) => w[0]).join('\n') : '']));

test('the whole paper: Α 10, Β 40, Γ 50, and no Δ; one taught text for Α and Β', () => {
  assert.deepEqual(examParts(GREEK), ['Α', 'Β', 'Γ']);
  assert.ok(isScope(GREEK, 'full') && isScope(GREEK, 'greek/t14') && !isScope(GREEK, 'Δ') && !isScope(GREEK, 'greek/t19'));
  assert.equal(makePaper(GREEK, 1, 'Δ'), null);
  const texts = new Set<string>();
  for (let seed = 1; seed <= 120; seed++) {
    const p = makePaper(GREEK, seed)!, [a, b, c] = p.view.questions;
    assert.deepEqual([p.view.marks, p.view.minutes, p.view.questions.map((q) => q.marks)], [100, 180, [10, 40, 50]]);
    assert.deepEqual([...a.items, ...b.items].map((i) => [i.id, i.marks]), [['Α1α', 6], ['Α1β', 4], ['Β1', 10], ['Β2', 10], ['Β3', 10], ['Β4α', 5], ['Β4β', 5]]);
    assert.ok(a.reading && b.reading!.text === a.reading.text && c.reading!.text !== a.reading.text);
    assert.deepEqual(makePaper(GREEK, seed, 'Β')!.view.questions[0], b);
    texts.add(a.reading.text);
    for (const i of [...a.items, ...b.items]) if (i.kind === 'match') assert.equal(new Set(i.right).size, i.right!.length, i.id);
    const res = markPaper(p, rightAnswers(p));
    assert.equal(res.got + res.hand, 100);
  }
  assert.equal(texts.size, TAUGHT.length);
});

test('the taught texts: every word, phrase and quotation is in the text it is about', () => {
  const low = (s: string) => s.normalize('NFC').toLocaleLowerCase('el');
  const quoted = (s: string) => [...s.matchAll(/«([^»]+)»/g)].flatMap((m) => m[1].split('…')).map((x) => low(x.trim())).filter((x) => /[\u1f00-\u1fff]/.test(x));
  for (const u of TAUGHT) {
    const text = low(TAUGHT_TEXTS[u.n]), words = text.split(/[^\p{L}\p{M}’]+/u);
    for (const [w] of [...u.kin, ...u.sense]) assert.ok(words.includes(low(w)), `${u.n} ${w}`);
    for (const [w, phrase] of u.refs) assert.ok(text.includes(low(phrase)) && low(phrase).includes(low(w)), `${u.n} ${phrase}`);
    for (const q of [...u.claims.flatMap((c) => quoted(c[2])), ...u.open.flatMap((o) => [o.ask, ...o.points.map((x) => x[0])].flatMap(quoted))]) assert.ok(text.includes(q), `${u.n} ${q}`);
    for (const o of u.open) assert.equal(o.points.reduce((s, x) => s + x[1], 0), 10, o.ask);
    for (const list of [u.kin, u.sense]) assert.ok(list.length >= 5 && new Set(list.map((x) => x[1])).size === list.length, `${u.n}`);
    assert.ok(u.claims.filter((c) => c[0]).length >= 3 && u.claims.filter((c) => !c[0]).length >= 2, `${u.n}`);
  }
  for (const p of PARALLELS) {
    assert.ok(low(TAUGHT_TEXTS[p.with]).includes(low(p.words)) && p.of !== p.with, `${p.of} ${p.with}`);
    assert.equal(p.points.reduce((s, x) => s + x[1], 0), 10, p.ask);
  }
});

test('Θέμα Γ: fifty marks, the text on the paper, the answers not', () => {
  const texts = new Set<string>();
  for (let seed = 1; seed <= 120; seed++) {
    const p = makePaper(GREEK, seed, 'Γ')!, [q] = p.view.questions;
    texts.add(q.reading!.source);
    assert.equal(p.view.marks, 50);
    assert.deepEqual(q.items.map((i) => i.marks), [20, 10, 10, 6, 4]);
    assert.ok(!JSON.stringify(p.view).includes('"want"'));
    const res = markPaper(p, rightAnswers(p));
    // Translation and comprehension wait for a person.
    assert.equal(res.got, 20, String(seed));
    assert.deepEqual(res.marks.filter((m) => m.state === 'hand').map((m) => m.max), [20, 10]);
    const m = q.items.find((i) => i.kind === 'match')!;
    assert.equal(new Set(m.right).size, m.right!.length);
  }
  assert.equal(texts.size, PASSAGES.length);
});

test('right letters without accents: half the marks, and the paper says why', () => {
  const p = makePaper(GREEK, 4, 'Γ')!, said = rightAnswers(p), id = p.view.questions[0].items.find((i) => i.kind === 'words')!.id;
  const lines = (said[id] as string).split('\n');
  said[id] = lines.map((x, i) => (i < 2 ? plainGreek(x) : i === 2 ? 'λάθος' : x)).join('\n');
  const m = markPaper(p, said).marks.find((x) => x.id === id)!;
  assert.deepEqual([m.state, m.got], ['part', 8]);
  assert.deepEqual(m.accents!.slice(0, 4), [true, true, false, false]);
  assert.deepEqual(m.lines!.slice(0, 4), [false, false, false, true]);
});

test('form drills give answers, statements have two sides, choices have four different names', () => {
  for (const [at, make] of Object.entries(GREEK_FORMS)) {
    let full = 0;
    for (let seed = 1; seed <= 200; seed++) { const f = make(new Rand(seed)); if (f.want.length) { full++; assert.equal(f.at, at, f.ask); assert.ok(f.want.every((w) => !/_|undefined/.test(w)), f.ask); } }
    assert.ok(full >= 20, `${at} ${full}`);
  }
  assert.equal(new Set(GREEK_TF.map((s) => s.text)).size, GREEK_TF.length);
  for (const at of new Set(GREEK_TF.map((s) => s.at))) assert.ok([true, false].every((x) => GREEK_TF.some((s) => s.at === at && s.right === x)), at);
  for (const [i, s] of GREEK_SINGLES.entries()) { const [m] = s.make(new Rand(i + 1)).items; if (m.item.kind === 'choice') assert.equal(new Set(m.item.options).size, 4, m.item.ask); }
  assert.ok(PRONOUNS.length > 10);
});
