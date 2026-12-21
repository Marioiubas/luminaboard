import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { QuizArtifact, RoomState, ServerWSMessage, HomeworkAssignment } from '../shared/types';
import { artifactForStudents, roomForStudents, studentSafeMessage } from '../server/studentView';
import { answerKeywords, gradeShortAnswer, normalizeForMatch } from '../shared/textGrading';
import { assertPublicUrlShape, isPrivateIp, publicOnlyLookup, safeFetchText } from '../server/safeFetch';
import { homeworkForStudent, sameSecret } from '../server/access';

// ---------- Student-safe classroom state ----------

function quiz(revealed: boolean): QuizArtifact {
  return {
    id: 'q1',
    kind: 'quiz',
    title: 'Κινηματική',
    createdAt: 1,
    providerUsed: 'test',
    liveOnStudents: true,
    sourceSummary: '',
    revealed,
    questions: [
      { id: 'a', prompt: '2+2?', type: 'mcq', options: ['3', '4'], correctIndex: 1, explanation: 'Because.' },
    ],
  };
}

function room(revealed: boolean): RoomState {
  return { code: 'R19', artifacts: [quiz(revealed)] } as unknown as RoomState;
}

const results = { artifactId: 'q1', totalResponses: 3, averageScore: 0.6, questionStats: [{ questionId: 'a', counts: [1, 2] }] };

test('students never receive the answers of a quiz that is not revealed', () => {
  const stripped = artifactForStudents(quiz(false)) as QuizArtifact;
  assert.equal(stripped.questions[0].correctIndex, -1);
  assert.equal(stripped.questions[0].explanation, '');
  assert.deepEqual(stripped.questions[0].options, ['3', '4'], 'options are still there to answer');
  const json = JSON.stringify(roomForStudents(room(false)));
  assert.ok(!json.includes('"correctIndex":1') && !json.includes('Because.'));
  // The teacher's copy is untouched.
  assert.equal(quiz(false).questions[0].correctIndex, 1);
});

test('a revealed quiz reaches students with its answers', () => {
  const art = artifactForStudents(quiz(true)) as QuizArtifact;
  assert.equal(art.questions[0].correctIndex, 1);
});

test('room:state for students: no answers, no class counts before the reveal', () => {
  const msg: ServerWSMessage = { type: 'room:state', room: room(false), quizResults: { q1: results }, myQuizSubmissions: {} };
  const out = studentSafeMessage(msg, room(false));
  assert.ok(out && out.type === 'room:state');
  if (out?.type !== 'room:state') return;
  assert.deepEqual(out.quizResults, {});
  assert.equal((out.room.artifacts[0] as QuizArtifact).questions[0].correctIndex, -1);
  const after = studentSafeMessage({ ...msg, room: room(true) }, room(true));
  assert.ok(after?.type === 'room:state' && after.quizResults.q1);
});

test('published quizzes are stripped for students', () => {
  const out = studentSafeMessage({ type: 'ai:artifact_published', artifact: quiz(false), activeArtifactId: 'q1' }, room(false));
  assert.ok(out?.type === 'ai:artifact_published');
  if (out?.type === 'ai:artifact_published') assert.equal((out.artifact as QuizArtifact).questions[0].correctIndex, -1);
});

test('quiz results: students get only their own submission before the reveal', () => {
  assert.equal(studentSafeMessage({ type: 'quiz:results', results }, room(false)), null);
  const mine = studentSafeMessage(
    { type: 'quiz:results', results, mySubmission: { clientId: 'c', studentName: 'Ν', answers: [1], score: 1, total: 1, submittedAt: 1 } },
    room(false)
  );
  assert.ok(mine?.type === 'quiz:results');
  if (mine?.type === 'quiz:results') {
    assert.equal(mine.results.totalResponses, 0);
    assert.equal(mine.mySubmission?.score, 1);
  }
  assert.deepEqual(studentSafeMessage({ type: 'quiz:results', results }, room(true)), { type: 'quiz:results', results });
});

test('revealing hands the answers to students; hiding takes them back', () => {
  const shown = studentSafeMessage({ type: 'quiz:revealed', artifactId: 'q1', revealed: true }, room(true));
  assert.ok(shown?.type === 'quiz:revealed' && shown.questions?.[0].correctIndex === 1);
  const hidden = studentSafeMessage({ type: 'quiz:revealed', artifactId: 'q1', revealed: false }, room(false));
  assert.ok(hidden?.type === 'quiz:revealed' && hidden.questions?.[0].correctIndex === -1);
});

test('other messages pass through unchanged', () => {
  const msg: ServerWSMessage = { type: 'room:error', message: 'x' } as ServerWSMessage;
  assert.equal(studentSafeMessage(msg, room(false)), msg);
});

// ---------- Shared homework ----------

test('shared homework carries no answer key and no share token', () => {
  const hw = {
    id: 'hw1',
    roomCode: 'R19',
    title: 't',
    subject: 's',
    createdAt: 1,
    focusTopics: [],
    shareToken: 'secret-token',
    questions: [
      { id: 'a', prompt: 'p', topic: 't', type: 'mcq', options: ['x', 'y'], correctIndex: 1, sampleAnswer: 'y', hint: 'h' },
      { id: 'b', prompt: 'p', topic: 't', type: 'short', sampleAnswer: 'model answer', hint: 'h' },
    ],
  } as HomeworkAssignment;
  const out = homeworkForStudent(hw);
  const json = JSON.stringify(out);
  assert.ok(!json.includes('secret-token'));
  assert.ok(!json.includes('correctIndex'));
  assert.ok(!json.includes('model answer'));
});

test('secrets compare only when equal', () => {
  assert.ok(sameSecret('abc', 'abc'));
  assert.ok(!sameSecret('abc', 'abd'));
  assert.ok(!sameSecret('abc', 'abcd'));
  assert.ok(!sameSecret('', ''));
  assert.ok(!sameSecret(undefined, 'abc'));
});

// ---------- Greek-safe grading ----------

test('normalizing keeps Greek letters and drops accents and case', () => {
  assert.equal(normalizeForMatch('Η Ταχύτητα, ΕΊΝΑΙ!'), 'η ταχυτητα ειναι');
  assert.deepEqual(answerKeywords('Η ταχύτητα είναι ο λόγος της μετατόπισης'), ['ταχυτητα', 'λογος', 'μετατοπισης']);
});

test('a correct Greek answer gets full marks', () => {
  const m = gradeShortAnswer(
    'η ταχύτητα είναι ο λόγος της μετατόπισης προς τον χρόνο',
    'Η ταχύτητα ορίζεται ως ο λόγος της μετατόπισης προς τον χρόνο',
    2
  );
  assert.equal(m.verdict, 'full');
  assert.equal(m.points, 2);
});

test('Greek word endings still match (μετατόπιση / μετατόπισης)', () => {
  const m = gradeShortAnswer('ο λόγος μετατόπιση προς χρόνο', 'λόγος της μετατόπισης προς τον χρόνο', 1);
  assert.equal(m.verdict, 'full');
});

test('an unrelated Greek answer gets nothing', () => {
  const m = gradeShortAnswer('δεν ξέρω, κάτι με αριθμούς ίσως', 'Η ταχύτητα ορίζεται ως ο λόγος της μετατόπισης προς τον χρόνο', 1);
  assert.equal(m.verdict, 'none');
  assert.equal(m.points, 0);
});

test('one key idea earns half', () => {
  const m = gradeShortAnswer('έχει να κάνει με την ταχύτητα', 'Η ταχύτητα ορίζεται ως ο λόγος της μετατόπισης προς τον χρόνο', 2);
  assert.equal(m.verdict, 'partial');
  assert.equal(m.points, 1);
});

test('no reference to check against is not free full marks', () => {
  const m = gradeShortAnswer('anything long enough to pass the old eight-character rule', '', 1);
  assert.equal(m.verdict, 'unchecked');
  assert.equal(m.points, 0);
});

test('blank answers get nothing', () => {
  assert.equal(gradeShortAnswer('  ', 'velocity displacement time', 1).verdict, 'blank');
  assert.equal(gradeShortAnswer(42, 'velocity displacement time', 1).verdict, 'blank');
});

test('English still works', () => {
  assert.equal(gradeShortAnswer('Velocity is displacement over time.', 'velocity equals displacement divided by time', 1).verdict, 'full');
});

// ---------- Safe URL fetching ----------

test('private, internal and special addresses are blocked', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '64:ff9b::7f00:1', 'garbage']) {
    assert.ok(isPrivateIp(ip), ip);
  }
  for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) assert.ok(!isPrivateIp(ip), ip);
});

test('URL shape checks', () => {
  for (const u of ['http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://intranet/', 'http://db.internal/', 'file:///etc/passwd', 'ftp://x.com', 'http://user:pw@example.com/', 'http://169.254.169.254/latest/meta-data']) {
    assert.throws(() => assertPublicUrlShape(u), undefined, u);
  }
  assert.equal(assertPublicUrlShape('https://example.com/a').hostname, 'example.com');
});

test('the connection lookup refuses names that resolve to a private address', async () => {
  const err = await new Promise<NodeJS.ErrnoException | null>((resolve) =>
    publicOnlyLookup('localhost', {}, (e) => resolve(e))
  );
  assert.equal(err?.code, 'EPRIVATEADDR');
});

async function withServer(handler: http.RequestListener, fn: (base: string) => Promise<void>): Promise<void> {
  const server = http.createServer(handler);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

// The test server lives on 127.0.0.1, so the tests allow that one address and nothing else.
const allowLoopbackOnly = (ip: string) => ip !== '127.0.0.1' && isPrivateIp(ip);

test('a redirect to a private address is refused', async () => {
  await withServer(
    (req, res) => {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
    },
    async (base) => {
      await assert.rejects(safeFetchText(`${base}/`, { isBlocked: allowLoopbackOnly }), /Private IP/);
    }
  );
});

test('a redirect to localhost by name is refused', async () => {
  await withServer(
    (req, res) => {
      res.writeHead(301, { Location: 'http://localhost:9/' });
      res.end();
    },
    async (base) => {
      await assert.rejects(safeFetchText(`${base}/`, { isBlocked: allowLoopbackOnly }), /Local or private/);
    }
  );
});

test('redirect loops stop', async () => {
  await withServer(
    (req, res) => {
      res.writeHead(302, { Location: '/again' });
      res.end();
    },
    async (base) => {
      await assert.rejects(safeFetchText(`${base}/`, { isBlocked: allowLoopbackOnly, maxRedirects: 3 }), /Too many redirects/);
    }
  );
});

test('relative redirects on the same public host are followed', async () => {
  await withServer(
    (req, res) => {
      if (req.url === '/start') {
        res.writeHead(302, { Location: '/page' });
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<title>Νόμοι του Νεύτωνα</title>');
    },
    async (base) => {
      const out = await safeFetchText(`${base}/start`, { isBlocked: allowLoopbackOnly });
      assert.equal(out.status, 200);
      assert.ok(out.url.endsWith('/page'));
      assert.ok(out.body.includes('Νεύτωνα'));
    }
  );
});

test('the body stops at the size limit while streaming', async () => {
  await withServer(
    (req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      const chunk = 'x'.repeat(64 * 1024);
      let sent = 0;
      const pump = () => {
        while (sent < 200) {
          sent += 1;
          if (!res.write(chunk)) return res.once('drain', pump);
        }
        res.end();
      };
      pump();
    },
    async (base) => {
      const out = await safeFetchText(`${base}/`, { isBlocked: allowLoopbackOnly, maxBytes: 100_000 });
      assert.equal(out.truncated, true);
      assert.equal(out.body.length, 100_000);
    }
  );
});
