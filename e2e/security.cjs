// Phase 19 probe: who can read recaps, homework, submissions and exports; what students receive over the socket.
const WebSocket = require('ws');
const API = process.env.E2E_URL;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

async function call(method, path, { body, token, headers } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'x-teacher-token': token } : {}),
      ...(headers || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, text };
}

function joinAs(code, role, extra = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const msgs = [];
    const t = setTimeout(() => reject(new Error('join timeout')), 6000);
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role, clientId: `${role}-${Math.random().toString(36).slice(2)}`, name: role, ...extra }))
    );
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      msgs.push(m);
      if (m.type === 'room:state') { clearTimeout(t); resolve({ ws, msgs, state: m }); }
    });
    ws.on('error', reject);
  });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (msgs, pred, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const m = msgs.find(pred);
    if (m) return m;
    await wait(50);
  }
  return null;
};

(async () => {
  const created = await call('POST', '/api/rooms', { body: { title: 'Φυσική Β΄', subject: 'Physics', demo: true, language: 'el' } });
  check('room created', created.status === 201, String(created.status));
  const code = created.data.room.code;
  const token = created.data.teacherToken;
  const other = await call('POST', '/api/rooms', { body: { title: 'Other', subject: 'Math', demo: true } });
  const otherToken = other.data.teacherToken;

  // ---------- Quiz answers over the socket ----------
  const teacher = await joinAs(code, 'teacher', { teacherToken: token });
  const student = await joinAs(code, 'student');
  const quiz = {
    id: 'quiz-p19', kind: 'quiz', title: 'Τεστ', createdAt: Date.now(), providerUsed: 'test', liveOnStudents: true,
    sourceSummary: '', revealed: false,
    questions: [{ id: 'q1', prompt: '2+2;', type: 'mcq', options: ['3', '4', '5'], correctIndex: 1, explanation: 'Γιατί 2+2=4.' }],
  };
  teacher.ws.send(JSON.stringify({ type: 'ai:publish_artifact', artifact: quiz }));
  const pubS = await waitFor(student.msgs, (m) => m.type === 'ai:artifact_published');
  const pubT = await waitFor(teacher.msgs, (m) => m.type === 'ai:artifact_published');
  check('student gets the quiz without the answer', pubS && pubS.artifact.questions[0].correctIndex === -1 && pubS.artifact.questions[0].explanation === '', JSON.stringify(pubS?.artifact?.questions?.[0]));
  check('teacher gets the quiz with the answer', pubT && pubT.artifact.questions[0].correctIndex === 1);

  const late = await joinAs(code, 'student');
  const lateQuiz = late.state.room.artifacts.find((a) => a.id === 'quiz-p19');
  check('a student joining later gets no answer either', lateQuiz && lateQuiz.questions[0].correctIndex === -1 && !JSON.stringify(late.state).includes('Γιατί 2+2=4'));

  student.ws.send(JSON.stringify({ type: 'quiz:submit', artifactId: 'quiz-p19', answers: [1] }));
  const mine = await waitFor(student.msgs, (m) => m.type === 'quiz:results' && m.mySubmission);
  check('the student gets their own score', mine && mine.mySubmission.score === 1);
  check("…but not the class's answer counts", mine && mine.results.totalResponses === 0);
  await wait(300);
  check('other students get no counts before the reveal', !late.msgs.some((m) => m.type === 'quiz:results'));
  check('the teacher sees the counts', Boolean(await waitFor(teacher.msgs, (m) => m.type === 'quiz:results' && m.results.totalResponses === 1)));

  teacher.ws.send(JSON.stringify({ type: 'quiz:reveal', artifactId: 'quiz-p19', revealed: true }));
  const rev = await waitFor(late.msgs, (m) => m.type === 'quiz:revealed' && m.revealed);
  check('the reveal hands students the answers', rev && rev.questions && rev.questions[0].correctIndex === 1);
  check('…and the class counts', Boolean(await waitFor(late.msgs, (m) => m.type === 'quiz:results' && m.results.totalResponses === 1)));
  const lateTeacherMsg = teacher.msgs.find((m) => m.type === 'quiz:revealed');
  check('the teacher reveal message is unchanged', lateTeacherMsg && lateTeacherMsg.questions === undefined);

  // A student pretending to be a teacher without the token.
  const fake = await joinAs(code, 'student');
  fake.ws.send(JSON.stringify({ type: 'quiz:reveal', artifactId: 'quiz-p19', revealed: false }));
  await wait(300);
  check('a student cannot hide/reveal answers', !late.msgs.some((m) => m.type === 'quiz:revealed' && m.revealed === false));

  // ---------- Recaps ----------
  const noAuthRecap = await call('POST', `/api/rooms/${code}/recap`, { body: {} });
  check('making a recap without the teacher token is refused', noAuthRecap.status === 403, String(noAuthRecap.status));
  const wrongToken = await call('POST', `/api/rooms/${code}/recap`, { body: {}, token: otherToken });
  check("another room's teacher token is refused", wrongToken.status === 403, String(wrongToken.status));
  const made = await call('POST', `/api/rooms/${code}/recap`, { body: {}, token });
  check('the teacher makes a recap', made.status === 200 && made.data.recap && made.data.homework, `${made.status} ${String(made.text).slice(0, 160)}`);
  if (made.status !== 200) return finish();
  const recapId = made.data.recap.id;
  const hwId = made.data.homework.id;
  check('a new recap is private (no share token)', !made.data.recap.shareToken && !made.data.homework.shareToken);

  const listAll = await call('GET', '/api/recaps');
  check('listing all recaps anonymously shows none', listAll.status === 200 && Array.isArray(listAll.data.recaps ?? listAll.data) && (listAll.data.recaps ?? listAll.data).length === 0, JSON.stringify(listAll.data).slice(0, 120));
  check('listing a room without its token is refused', (await call('GET', `/api/recaps?roomCode=${code}`)).status === 403);
  const listMine = await call('GET', `/api/recaps?roomCode=${code}`, { token });
  check('the teacher lists the room recaps', listMine.status === 200 && JSON.stringify(listMine.data).includes(recapId));

  check('a recap cannot be read without a link', (await call('GET', `/api/recaps/${recapId}`)).status === 404);
  check('a made-up share token does not work', (await call('GET', `/api/recaps/${recapId}?s=guess`)).status === 404);
  check('the teacher reads the recap', (await call('GET', `/api/recaps/${recapId}`, { token })).status === 200);

  check('homework cannot be read without a link', (await call('GET', `/api/homework/${hwId}`)).status === 404);
  check('homework cannot be submitted without a link', [403, 404].includes((await call('POST', `/api/homework/${hwId}/submit`, { body: { studentName: 'x', answers: {} } })).status));
  check('submissions are teacher-only', (await call('GET', `/api/homework/${hwId}/submissions`)).status === 403);
  check('Anki export is teacher-only', (await call('GET', `/api/rooms/${code}/export-anki`)).status === 403);
  check('CSV export is teacher-only', (await call('GET', `/api/rooms/${code}/export-csv`)).status === 403);
  const anki = await call('GET', `/api/rooms/${code}/export-anki`, { token });
  check('the teacher downloads the Anki export', anki.status === 200, String(anki.status));
  check('the digest is teacher-only', (await call('GET', `/api/rooms/${code}/digest`)).status === 403);

  // ---------- Sharing ----------
  check('a stranger cannot turn sharing on', (await call('POST', `/api/recaps/${recapId}/share`, { body: { enabled: true } })).status === 404);
  const shared = await call('POST', `/api/recaps/${recapId}/share`, { body: { enabled: true }, token });
  const s = shared.data.shareToken;
  check('the teacher makes a share link', shared.status === 200 && typeof s === 'string' && s.length >= 20);

  const pubRecap = await call('GET', `/api/recaps/${recapId}?s=${encodeURIComponent(s)}`);
  check('the link opens the recap', pubRecap.status === 200);
  check('…without echoing the share token', !pubRecap.text.includes(s));
  const pubHw = await call('GET', `/api/homework/${hwId}?s=${encodeURIComponent(s)}`);
  check('the link opens the homework', pubHw.status === 200 && pubHw.data.recapId === recapId);
  const hwQs = (pubHw.data.homework || pubHw.data).questions || [];
  check('…without the answer key', hwQs.length > 0 && hwQs.every((q) => q.correctIndex === undefined && !q.sampleAnswer), JSON.stringify(hwQs[0]).slice(0, 160));
  check('…and no hint that gives the answer away', !pubHw.text.includes('Γιατί 2+2=4'));

  const answers = {};
  for (const q of hwQs) answers[q.id] = q.type === 'mcq' ? 0 : 'κάτι αρκετά μεγάλο για τον παλιό κανόνα των οκτώ χαρακτήρων';
  answers['not-a-question'] = 'x'.repeat(10000);
  const sub0 = await call('POST', `/api/homework/${hwId}/submit`, { body: { studentName: 'Μαρία'.repeat(40), answers, shareToken: s } });
  const sub = { ...sub0, status: sub0.status === 201 ? 200 : sub0.status };
  check('a student submits with the link', sub0.status === 200 || sub0.status === 201, String(sub0.status));
  check('…unknown answers are dropped', sub.status === 200 && !('not-a-question' in sub.data.submission.answers));
  check('…the name is capped', sub.status === 200 && sub.data.submission.studentName.length <= 80);
  check('…and gets the answer key back after submitting', sub.status === 200 && Array.isArray(sub.data.answerKey));
  const subs = await call('GET', `/api/homework/${hwId}/submissions`, { token });
  check('the teacher sees the submission', subs.status === 200 && JSON.stringify(subs.data).includes('Μαρία'));

  const off = await call('POST', `/api/recaps/${recapId}/share`, { body: { enabled: false }, token });
  check('the teacher stops sharing', off.status === 200 && !off.data.recap.shareToken);
  check('the old link no longer opens the recap', (await call('GET', `/api/recaps/${recapId}?s=${encodeURIComponent(s)}`)).status === 404);
  check('the old link no longer opens the homework', (await call('GET', `/api/homework/${hwId}?s=${encodeURIComponent(s)}`)).status === 404);
  check('the old link can no longer submit', [403, 404].includes((await call('POST', `/api/homework/${hwId}/submit`, { body: { studentName: 'x', answers: {}, shareToken: s } })).status));
  const again = await call('POST', `/api/recaps/${recapId}/share`, { body: { enabled: true }, token });
  check('sharing again makes a new link', again.status === 200 && again.data.shareToken && again.data.shareToken !== s);

  // ---------- URL importer ----------
  for (const url of [`${API.replace('localhost', '127.0.0.1')}/api/health`, 'http://169.254.169.254/latest/meta-data/', `${API}/`, 'file:///etc/passwd']) {
    const r2 = await call('POST', `/api/sources/fetch-url`, { body: { url }, token });
    check(`importer refuses ${url}`, r2.status >= 400 && r2.status !== 404 && !String(r2.text).includes('"service":"luminaboard"'), `${r2.status} ${String(r2.text).slice(0, 100)}`);
  }

  for (const c of [teacher, student, late, fake]) c.ws.close();
  finish();
})().catch((e) => {
  console.error(e);
  check('probe ran', false, e.message);
  finish();
});

function finish() {
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
