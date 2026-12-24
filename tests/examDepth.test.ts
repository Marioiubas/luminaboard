/** Every examined line of these subjects has enough questions, and no statement is there twice. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverage } from '../server/exam/coverage';
import { BIOLOGY_TF } from '../server/exam/biology';
import { CHEMISTRY_TF } from '../server/exam/chemistry';
import { ECONOMICS_TF } from '../server/exam/economics';
import { GREEK_TF } from '../server/exam/greek';
import { INFORMATICS_TF } from '../server/exam/informatics';
import { MATHS_TF } from '../server/exam/maths';
import { PHYSICS_TF } from '../server/exam/physics';
import { ALGEBRA_A_TF } from '../server/exam/school/algebraA';
import { ALGEBRA_B_TF } from '../server/exam/school/algebraB';
import { ORIENTATION_B_TF } from '../server/exam/school/orientationB';
import { STATISTICS_C_TF } from '../server/exam/school/statisticsC';
import { GEOMETRY_A_TF } from '../server/exam/school/geometryA';
import { GEOMETRY_B_TF } from '../server/exam/school/geometryB';
import { PHYSICS_A_TF } from '../server/exam/school/physicsA';
import { PHYSICS_B_TF } from '../server/exam/school/physicsB';
import { CHEMISTRY_A_TF } from '../server/exam/school/chemistryA';
import { BIOLOGY_B_TF } from '../server/exam/school/biologyB';
import { HISTORY_A_TF } from '../server/exam/school/historyA';
import { HISTORY_B_TF } from '../server/exam/school/historyB';
import { HISTORY_C_TF } from '../server/exam/school/historyC';
import { GREEK_A_TF } from '../server/exam/school/greekA';
import { GREEK_B_TF } from '../server/exam/school/greekB';
import { LATIN_B_TF } from '../server/exam/school/latinB';

const DEEP: Record<string, string> = { 'C-2360': 'Χημεία', 'C-2355': 'Μαθηματικά', 'C-2064': 'Βιολογία', 'C-2086': 'Οικονομία', 'C-2062': 'Αρχαία', 'C-2358': 'Φυσική', 'C-2079': 'Πληροφορική', 'A-2027': 'Άλγεβρα Α΄', 'B-2049': 'Άλγεβρα Β΄', 'B-2052': 'Μαθηματικά Προσανατολισμού Β΄', 'C-5308': 'Μαθηματικά Ανθρωπιστικών Γ΄', 'A-2028': 'Γεωμετρία Α΄', 'B-2050': 'Γεωμετρία Β΄', 'B-5302': 'Λατινικά Β΄', 'A-2019': 'Αρχαία Α΄', 'B-2039': 'Αρχαία Προσ. Β΄', 'A-2032': 'Φυσική Α΄', 'B-2056': 'Φυσική Προσανατολισμού Β΄', 'A-2033': 'Χημεία Α΄', 'B-2040': 'Βιολογία Β΄', 'A-2024': 'Ιστορία Α΄', 'B-2044': 'Ιστορία Β΄', 'C-2068': 'Ιστορία Γενικής Γ΄' };

test('every examined line has at least five questions', () => {
  const subjects = coverage().subjects.filter((s) => s.id in DEEP);
  assert.equal(subjects.length, Object.keys(DEEP).length);
  for (const s of subjects) assert.deepEqual(s.parts.flatMap((p) => p.rows).filter((r) => r.questions < 5).map((r) => `${r.questions} ${r.line}`), [], s.name);
});

test('no statement is repeated, and each says why', () => {
  for (const [name, list] of Object.entries({ MATHS_TF, CHEMISTRY_TF, BIOLOGY_TF, ECONOMICS_TF, GREEK_TF, PHYSICS_TF, INFORMATICS_TF, ALGEBRA_A_TF, ALGEBRA_B_TF, ORIENTATION_B_TF, STATISTICS_C_TF, GEOMETRY_A_TF, GEOMETRY_B_TF, PHYSICS_A_TF, PHYSICS_B_TF, CHEMISTRY_A_TF, BIOLOGY_B_TF, HISTORY_A_TF, HISTORY_B_TF, HISTORY_C_TF, LATIN_B_TF, GREEK_A_TF, GREEK_B_TF })) {
    const texts = list.map((s) => s.text);
    assert.deepEqual(texts.filter((x, i) => texts.indexOf(x) !== i), [], name);
    for (const s of list) {
      assert.ok(s.why.trim(), `${name}: ${s.text}`);
      for (const x of [s.text, s.why]) assert.equal((x.match(/\$/g) ?? []).length % 2, 0, `${name}: open formula in ${x}`);
    }
  }
});
