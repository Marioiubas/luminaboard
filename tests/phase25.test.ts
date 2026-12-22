import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { JOURNAL_MAX_AGE_MS, JOURNAL_MAX_ENTRIES, OpJournal, journalKey, type JournalStorage } from '../shared/opJournal';
import { can, canChangeRole, canRemove, normalizeOrgSettings } from '../shared/orgPermissions';
import { OrgStore } from '../server/orgs';
import { applyRetention, retentionDue } from '../server/retention';
import { buildMoodleXml, moodleMath } from '../server/lmsExport';
import { schoolForUser, setAIOrgLookup, setAIUserLookup } from '../server/aiContext';
import type { HomeworkAssignment, QuizArtifact, QuizSubmission, RoomState } from '../shared/types';

class MemoryStorage implements JournalStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  keys() {
    return [...this.map.keys()];
  }
}

const add = (id: string) => ({ type: 'board:element_add', pageId: 'p1', element: { id } });

test('offline journal keeps board edits only, and forgets them only when confirmed', () => {
  const storage = new MemoryStorage();
  const owner = journalKey('ab12cd', 'client-1');
  assert.equal(owner, 'luminaboard:op-journal:AB12CD:client-1');
  const j = new OpJournal(storage, owner);
  assert.equal(j.append(add('a'))?.seq, 1);
  assert.equal(j.append({ type: 'cursor:move' }), undefined, 'pointer traffic is not journaled');
  assert.equal(j.append({ type: 'live:command' }), undefined, 'Lumina commands must not run late');
  assert.equal(j.append(add('b'))?.seq, 2);

  const [left] = OpJournal.leftBehind(storage, owner);
  assert.equal(left.id, j.id, 'the next tab finds the journal under its own id');
  assert.deepEqual(left.toReplay().map((e) => (e.msg as ReturnType<typeof add>).element.id), ['a', 'b']);
  assert.equal(left.size, 2, 'sending alone forgets nothing');
  left.confirm(1);
  assert.deepEqual(left.toReplay().map((e) => e.seq), [2]);
  left.confirm(2);
  assert.equal(storage.map.size, 0, 'an empty journal leaves nothing in storage');
});

test('offline journal collapses page switches, drops stale entries and caps its size', () => {
  let now = 1_000_000;
  const j = new OpJournal(new MemoryStorage(), 'k', undefined, () => now);
  j.append({ type: 'board:page_switch', pageId: 'p2' } as never);
  j.append({ type: 'board:page_switch', pageId: 'p3' } as never);
  j.append(add('x'));
  assert.deepEqual(j.toReplay().map((e) => e.seq), [2, 3]);
  assert.equal(j.size, 2, 'the collapsed switch does not stay counted as waiting');

  now += JOURNAL_MAX_AGE_MS + 1;
  j.append(add('fresh'));
  assert.deepEqual(j.toReplay().map((e) => (e.msg as ReturnType<typeof add>).element.id), ['fresh'], 'week-old edits are not replayed');

  const big = new OpJournal(null, 'mem');
  for (let i = 0; i < JOURNAL_MAX_ENTRIES + 25; i++) big.append(add(`e${i}`));
  assert.equal(big.size, JOURNAL_MAX_ENTRIES);
  assert.equal(big.dropped, 25);
});

test('offline journal ignores a corrupt stored value, and gives an old journal an id', () => {
  const storage = new MemoryStorage();
  storage.setItem('k', '{not json');
  assert.equal(OpJournal.leftBehind(storage, 'k').length, 0);
  storage.setItem('k', JSON.stringify({ v: 1, seq: 2, dropped: 0, entries: [{ seq: 1, at: Date.now(), msg: add('a') }, { seq: 2, at: Date.now(), msg: add('b') }] }));
  const [old] = OpJournal.leftBehind(storage, 'k');
  assert.equal(old.size, 2);
  assert.equal(OpJournal.leftBehind(storage, 'k')[0].id, old.id, 'the id is kept, so its replay counts once');
});

test('school roles: admins run the school, only owners touch ownership', () => {
  assert.equal(can('teacher', 'view_overview'), false);
  assert.equal(can('admin', 'view_overview'), true);
  assert.equal(can('admin', 'delete_org'), false);
  assert.equal(can('owner', 'delete_org'), true);
  assert.equal(canChangeRole('admin', 'teacher', 'admin'), true);
  assert.equal(canChangeRole('admin', 'teacher', 'owner'), false);
  assert.equal(canChangeRole('admin', 'owner', 'teacher'), false);
  assert.equal(canChangeRole('owner', 'admin', 'owner'), true);
  assert.equal(canRemove('teacher', 'teacher', true), true, 'anyone may leave');
  assert.equal(canRemove('teacher', 'teacher', false), false);
  assert.equal(canRemove('admin', 'owner', false), false);
  assert.deepEqual(normalizeOrgSettings({ retentionDays: '90', sharedMemory: false }), { retentionDays: 90, sharedMemory: false });
  assert.deepEqual(normalizeOrgSettings({ retentionDays: -5 }), { retentionDays: 0, sharedMemory: true });
});

test('organizations: create, join by invite, roles, last owner protection, invite rotation', () => {
  const users: Record<string, { id: string; name: string; email: string }> = {
    u1: { id: 'u1', name: 'Μαρία', email: 'maria@school.gr' },
    u2: { id: 'u2', name: 'Νίκος', email: 'nikos@gmail.com' },
    u3: { id: 'u3', name: 'Ελένη', email: 'eleni@school.gr' },
  };
  const store = new OrgStore(new DatabaseSync(':memory:'), (id) => users[id]);
  const m = store.create('u1', '  1ο Λύκειο   Αθηνών ');
  assert.equal(m.org.name, '1ο Λύκειο Αθηνών');
  assert.equal(m.role, 'owner');
  assert.throws(() => store.create('u1', 'Another'), /already belong/);

  assert.throws(() => store.join('u2', 'WRONGCODE1'), /not valid/);
  const joined = store.join('u2', m.org.inviteCode.toLowerCase().replace(/(.{5})/, '$1-'));
  assert.equal(joined.role, 'teacher');
  store.join('u3', m.org.inviteCode);

  // A teacher sees colleagues but not their email or the invite code.
  const teacherView = store.view('u2')!;
  assert.equal(teacherView.inviteCode, undefined);
  assert.ok(teacherView.members.every((x) => x.email === ''));
  assert.ok(store.view('u1')!.inviteCode);

  assert.throws(() => store.setRole(m.org.id, 'u2', 'u3', 'admin'), /cannot/);
  store.setRole(m.org.id, 'u1', 'u2', 'admin');
  assert.throws(() => store.setRole(m.org.id, 'u2', 'u1', 'teacher'), /cannot/, 'an admin cannot demote the owner');
  assert.throws(() => store.setRole(m.org.id, 'u1', 'u1', 'teacher'), /at least one owner/);
  assert.equal(store.blocksAccountDeletion('u1'), true);

  const oldCode = m.org.inviteCode;
  const newCode = store.rotateInvite(m.org.id, 'u2');
  assert.notEqual(newCode, oldCode);
  assert.throws(() => store.join('u9', oldCode), /not valid/, 'the old invite stops working');

  assert.equal(store.updateSettings(m.org.id, 'u2', { retentionDays: 30 }).retentionDays, 30);
  assert.throws(() => store.updateSettings(m.org.id, 'u3', { retentionDays: 1 }), /Only admins/);

  store.remove(m.org.id, 'u2', 'u3');
  assert.equal(store.membershipFor('u3'), null);
  assert.throws(() => store.remove(m.org.id, 'u2', 'u1'), /cannot/);
  store.remove(m.org.id, 'u2', 'u2'); // leaves
  store.remove(m.org.id, 'u1', 'u1'); // last one out closes the school
  assert.equal(store.getOrg(m.org.id), null);
});

test('school organization comes first for shared memory and the AI allowance', () => {
  setAIUserLookup((id) => ({ id, email: `${id}@gmail.com`, emailVerified: true }));
  setAIOrgLookup((id) => (id === 'in-org' ? { id: 'org_1', name: '1ο ΓΕΛ', sharedMemory: true } : id === 'private-org' ? { id: 'org_2', name: 'X', sharedMemory: false } : null));
  assert.deepEqual(schoolForUser('in-org'), { schoolKey: 'school:org-org_1', schoolLabel: '1ο ΓΕΛ' });
  assert.equal(schoolForUser('private-org')?.schoolKey, 'user:private-org');
  assert.equal(schoolForUser('alone')?.schoolKey, 'user:alone');
  setAIOrgLookup(() => null);
});

const DAY = 86_400_000;
function room(partial: Partial<RoomState>): RoomState {
  return {
    code: 'ABC123', title: 'Οριζόντια βολή', subject: 'Φυσική', createdAt: 0, teacherConnected: false,
    pages: [{ id: 'p1', title: 'Σελίδα', elements: [{ id: 't', kind: 'text', x: 0, y: 0, text: 'Άννα: παράδειγμα', color: '#000', fontSize: 16 }] }] as never,
    currentPageId: 'p1', snapshots: [{ id: 's1', createdAt: 5 * DAY } as never], artifacts: [], activeArtifactId: null,
    screenShareActive: true, latestScreenFrame: 'data:image/png;base64,AAA', students: [
      { clientId: 'c2', name: 'Βασίλης', pulse: 'ok', online: false, joinedAt: 2, lastActiveAt: 5 * DAY } as never,
      { clientId: 'c1', name: 'Άννα', pulse: 'ok', online: false, joinedAt: 1, lastActiveAt: 5 * DAY } as never,
    ],
    activePoll: null, questions: [{ id: 'q', studentName: 'Άννα', text: 'Γιατί;' } as never], pinnedWidgets: [], confusionPins: [],
    chalkHolderClientId: null, artifactSyncMode: 'follow_teacher', artifactSyncStates: {}, listenerActive: false,
    transcript: [{ id: 'tr', text: 'καλημέρα', createdAt: 5 * DAY } as never], intelligence: {} as never, sessionMode: 'classroom',
    courseId: null, locked: false, waitingStudents: [], coDrawEnabled: false, examLockActive: false, sessionStartedAt: 0, sources: [],
    miniBoardPrompt: null, miniBoards: { c1: { strokes: [] } as never }, audioParticipants: [], language: 'el',
    ...partial,
  };
}

test('retention clears student records and replaces names consistently, keeping the teacher’s content', () => {
  const st = room({});
  assert.equal(retentionDue(st, 10 * DAY, 0), false, '0 days keeps everything');
  assert.equal(retentionDue(st, 10 * DAY, 30, 5 * DAY), false);
  assert.equal(retentionDue(st, 40 * DAY, 30, 5 * DAY), true);

  const subs = new Map<string, Map<string, QuizSubmission>>([
    ['quiz1', new Map([['c1', { clientId: 'c1', studentName: 'Άννα', answers: [1], score: 1, total: 1, submittedAt: 1 }]])],
  ]);
  const out = applyRetention(st, subs, 40 * DAY);
  assert.equal(out.state.transcript.length, 0);
  assert.equal(out.state.snapshots.length, 0);
  assert.equal(out.state.latestScreenFrame, null);
  assert.deepEqual(out.state.miniBoards, {});
  assert.deepEqual(out.state.students.map((s) => s.name), ['Μαθητής 2', 'Μαθητής 1'], 'numbered by joining order');
  assert.equal((out.state.questions[0] as unknown as { studentName: string }).studentName, 'Μαθητής 1');
  assert.equal(out.submissions.get('quiz1')!.get('c1')!.studentName, 'Μαθητής 1', 'quiz results still add up per student');
  assert.equal((out.state.pages[0].elements[0] as { text: string }).text, 'Άννα: παράδειγμα', 'board content is the teacher’s');
  assert.equal(out.state.retentionAppliedAt, 40 * DAY);
  assert.equal(retentionDue(out.state, 100 * DAY, 30, 40 * DAY), false, 'not again until someone comes back');
});

test('Moodle XML: quizzes and homework map to Moodle question types with MathJax delimiters', () => {
  assert.equal(moodleMath('Αν $v=at$ και $$x^2$$'), 'Αν \\(v=at\\) και \\[x^2\\]');
  const quiz = {
    id: 'q', kind: 'quiz', title: 'Κινηματική', questions: [
      { id: '1', prompt: 'Πόσο είναι $g$;', type: 'mcq', options: ['9,81 m/s²', '1 m/s²', '<0'], correctIndex: 0, explanation: 'Επιτάχυνση βαρύτητας' },
      { id: '2', prompt: 'Η ταχύτητα είναι διάνυσμα.', type: 'tf', options: ['Σωστό', 'Λάθος'], correctIndex: 0, explanation: '' },
    ],
  } as unknown as QuizArtifact;
  const hw = {
    id: 'h', title: 'Εργασία', questions: [
      { id: 'a', prompt: 'Βρες την ταχύτητα', topic: 't', type: 'short', sampleAnswer: '20 m/s', hint: '', answer: '20 m/s' },
      { id: 'b', prompt: 'Εξήγησε γιατί', topic: 't', type: 'short', sampleAnswer: 'Γιατί F=ma', hint: '', rubric: [{ id: 'r', describe: 'αναφέρει τον 2ο νόμο', points: 1, anyOf: [] }] },
    ],
  } as unknown as HomeworkAssignment;
  const { xml, questionCount } = buildMoodleXml({ roomTitle: 'Φυσική Β΄', quizzes: [quiz], homework: [hw] });
  assert.equal(questionCount, 4);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<quiz>/);
  assert.match(xml, /<question type="multichoice">/);
  assert.match(xml, /<question type="truefalse">[\s\S]*<answer fraction="100" format="moodle_auto_format"><text>true<\/text>/);
  assert.match(xml, /<question type="shortanswer">[\s\S]*<text>20 m\/s<\/text>/);
  assert.match(xml, /<question type="essay">[\s\S]*αναφέρει τον 2ο νόμο/);
  assert.match(xml, /\\\(g\\\)/);
  assert.match(xml, /<!\[CDATA\[<0\]\]>/, 'option text is kept exactly inside CDATA');
  assert.match(xml, /\$course\$\/Φυσική Β΄\/Κινηματική/);
  // Well-formed enough for an XML parser: every question closes.
  assert.equal((xml.match(/<question /g) || []).length, (xml.match(/<\/question>/g) || []).length);
});
