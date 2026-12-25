// What someone with a class's code, a course's link or another account can get out of it. The rules of
// the live server: sign-in required. Three people: the teacher, a student with an account, a stranger.
const WebSocket = require('ws');
const { check, run, startServer, liveSettings, sleep } = require('./lib.cjs');

const KEY = 'ABCD-EFGH-JKMN';

run(async () => {
  const server = await startServer(4150, { ...liveSettings(), NODE_ENV: 'test', LUMINA_DEMO_CONTENT: 'true', API_RATE_LIMIT_PER_MIN: '3000', AI_RATE_LIMIT_PER_MIN: '300' });
  const call = async (method, path, { as = '', body, key } = {}) => {
    const res = await fetch(server.url + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(as ? { cookie: as } : {}), ...(key ? { 'x-teacher-token': key } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, text, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const account = async (name, role) => (await call('POST', '/api/auth/register', { body: { email: `${name}@check.test`, name, password: 'password-12', role } })).cookie;
  const [teacher, other, pupil] = [await account('teacher', 'teacher'), await account('other', 'teacher'), await account('pupil', 'student')];
  const join = (code, role, extra) => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${code}`);
    const msgs = [];
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role, clientId: `${role}-1`, name: role === 'teacher' ? 'Κ' : 'Μαρία', ...extra })));
    ws.on('message', (d) => { const m = JSON.parse(d.toString()); msgs.push(m); if (m.type === 'room:state') resolve({ ws, msgs, room: m.room }); });
    ws.on('error', reject);
    setTimeout(() => reject(new Error('no room')), 8000).unref();
  });

  // ---- the course and its link
  const course = (await call('POST', '/api/courses', { as: teacher, body: { name: 'Φυσική Γ1', subject: 'Φυσική', description: 'Ο Νίκος θέλει προσοχή', studentRoster: ['Μαρία Παππά', 'Νίκος Κανάς'] } })).data.course;
  const link = `/api/courses/${course.permanentCode}`;
  const first = (await call('POST', '/api/rooms', { as: teacher, body: { title: 'Κρούσεις', courseId: course.id, language: 'el' } })).data;
  const code = first.room.code;
  const open = await call('GET', link);
  check(open.status === 200 && open.data.course.name === 'Φυσική Γ1' && open.data.course.activeRoomCode === code, 'the course link leads to the live class');
  check(!/Παππά|Κανάς|προσοχή|analytics|usr-/.test(open.text), 'and says nothing about the students, the notes or the teacher’s account');
  check(open.data.course.mine === false && (await call('GET', link, { as: teacher })).data.course.mine === true, 'only its teacher is offered to start a class on it');
  const listed = await call('GET', '/api/courses', { as: teacher });
  check(/Μαρία Παππά/.test(listed.text), 'the teacher still sees the list of students');
  check((await call('POST', '/api/rooms', { as: other, body: { title: 'Ξένο', courseId: course.id } })).status === 403, 'another teacher cannot open a class on it');
  check((await call('GET', link)).data.course.activeRoomCode === code, 'so the link still leads to the right class');
  const theirs = (await call('POST', '/api/courses', { as: other, body: { name: 'Άλλο' } })).data.course;
  const taken = await call('POST', '/api/courses', { as: other, body: { id: theirs.id, name: 'Άλλο', permanentCode: course.permanentCode } });
  check(taken.status === 409 && /κωδικό|code/.test(taken.data.error), 'a code that is taken is refused in words', `${taken.status}`);
  const odd = (await call('POST', '/api/courses', { as: other, body: { name: 'x'.repeat(9000), mode: 'zz', studentRoster: Array(2000).fill('Α'.repeat(500)) } })).data.course;
  check(odd.name.length === 160 && odd.mode === 'classroom' && odd.studentRoster.length === 300 && odd.studentRoster[0].length === 80, 'a course keeps to sensible sizes');

  // ---- a test that is still open, a student's private note, homework
  const t = await join(code, 'teacher', { teacherToken: first.teacherToken });
  const s = await join(code, 'student', { studentKey: KEY });
  const quiz = (id, secret) => ({
    id, kind: 'quiz', title: `Τεστ ${id}`, createdAt: 1, providerUsed: 'check', liveOnStudents: true, sourceSummary: '', revealed: false,
    questions: [{ id: 'q', prompt: 'Πόσο είναι;', type: 'mcq', options: ['3', '4'], correctIndex: 1, explanation: secret }],
  });
  t.ws.send(JSON.stringify({ type: 'ai:publish_artifact', artifact: quiz('open', 'ΜΥΣΤΙΚΗ-ΛΥΣΗ') }));
  t.ws.send(JSON.stringify({ type: 'ai:publish_artifact', artifact: quiz('shown', 'ΦΑΝΕΡΗ-ΛΥΣΗ') }));
  s.ws.send(JSON.stringify({ type: 'heatmap:pin', pageId: s.room.currentPageId, x: 10, y: 10, note: 'ΔΙΚΗ-ΜΟΥ-ΑΠΟΡΙΑ', topic: 'Ορμή' }));
  await sleep(400);
  t.ws.send(JSON.stringify({ type: 'quiz:reveal', artifactId: 'shown', revealed: true }));
  t.ws.send(JSON.stringify({ type: 'listener:intelligence_update', intelligence: {
    updatedAt: 1, providerUsed: 'check', backgroundNotes: [], examSignals: [], studentClarifications: [], spottedQuestions: [],
    blindSpots: [{ id: 'b', title: 'x', detail: 'ΤΥΦΛΟ-ΣΗΜΕΙΟ', severity: 'high', relatedTopic: 'Ενέργεια' }], topicConfusion: [{ topic: 'Ορμή', confusedCount: 1, topMisconception: 'ΔΙΚΗ-ΜΟΥ-ΑΠΟΡΙΑ' }],
  } }));
  await sleep(500);
  check(t.msgs.some((m) => m.type === 'listener:intelligence_updated' && /ΤΥΦΛΟ/.test(JSON.stringify(m))), 'the teacher gets the whole picture of the class');
  const heard = s.msgs.filter((m) => m.type === 'listener:intelligence_updated');
  check(heard.length > 0 && !/ΤΥΦΛΟ|ΑΠΟΡΙΑ/.test(JSON.stringify(heard)), 'students get it without what others find hard');
  const recap = (await call('POST', `/api/rooms/${code}/recap`, { as: teacher, body: { provider: 'demo' } })).data;
  // The homework arrives as a set that says which homework it was.
  const key = `HW:${recap?.homework?.id}`;
  check(recap?.homework?.questions.length > 0, 'there is homework', JSON.stringify(recap).slice(0, 120));

  const space = async (as, extra = {}) => (await call('POST', '/api/study-spaces', { as, body: { title: 'Μελέτη', ...extra } })).data?.studySpace;
  const mine = await space(pupil);
  const take = (as, id, extra = {}) => call('POST', `/api/study-spaces/${id}/import-lesson`, { as, body: { roomCode: code, ...extra } });
  const got = await take(pupil, mine.id);
  const pulled = await call('POST', `/api/study-spaces/${mine.id}/pull-exercises`, { as: pupil, body: { roomCode: code, courseId: course.id } });
  const made = await call('POST', '/api/study-spaces', { as: pupil, body: { title: 'Νέος', importRoomCode: code } });
  for (const [how, r] of [['taking the lesson', got], ['pulling its exercises', pulled], ['a new study space', made]]) {
    check(r.status < 300 && /ΦΑΝΕΡΗ/.test(r.text) && !/ΜΥΣΤΙΚΗ/.test(r.text), `${how}: the test that was shown, not the one still open`, `${r.status}`);
    check(!r.text.includes(key), `${how}: no answer key of homework not handed in`);
    check(!/ΑΠΟΡΙΑ|ΤΥΦΛΟ/.test(r.text), `${how}: nothing a classmate wrote`);
  }
  check(got.data.importedSummary.waiting === 1, 'the student is told that one test waits');
  check(/ΔΙΚΗ-ΜΟΥ/.test((await take(pupil, (await space(pupil)).id, { studentKey: KEY })).text), 'with their own code, a student takes their own question along');
  const again = await take(pupil, mine.id);
  check(again.data.importedSummary.addedSlides === 0 && again.data.studySpace.pages.length === got.data.studySpace.pages.length, 'taken twice, the slides are there once');
  t.ws.send(JSON.stringify({ type: 'quiz:reveal', artifactId: 'open', revealed: true }));
  await sleep(300);
  check(/ΜΥΣΤΙΚΗ/.test((await take(pupil, mine.id)).text), 'once its answers are shown, the test comes too');
  const share = (await call('POST', `/api/recaps/${recap.recap.id}/share`, { as: teacher, body: { enabled: true } })).data.shareToken;
  await call('POST', `/api/homework/${recap.homework.id}/submit`, { body: { studentName: 'Μαρία', studentKey: KEY, answers: {}, shareToken: share } });
  check((await take(pupil, mine.id, { studentKey: KEY })).text.includes(key), 'homework that was handed in comes with its answers');
  const all = (await take(teacher, (await space(teacher)).id)).text;
  check(/ΤΥΦΛΟ/.test(all) && all.includes(key), 'the teacher takes everything');

  // ---- the class picture, the list of hard topics, a closed class
  for (const as of ['', pupil, other]) check((await call('POST', '/api/ai/listen-analyze', { as, body: { roomCode: code } })).status === 403, 'only its teacher can ask for the picture of the class');
  check((await call('POST', '/api/ai/listen-analyze', { as: teacher, body: { roomCode: code, provider: 'demo' } })).status === 200, 'and the teacher can');
  const topics = async (as) => (await call('GET', '/api/rooms', { as })).data.topConfusingTopics;
  const own = await topics(teacher);
  check(own.length === 1 && own[0].topic === 'Ορμή' && own[0].confusionTotal === 1, 'the teacher sees which topics were hard', JSON.stringify(own));
  check((await topics(other)).length === 0, 'another school does not');
  const shut = (await call('POST', '/api/rooms', { as: teacher, body: { title: 'Κλειστή', locked: true } })).data;
  const no = await call('POST', '/api/study-spaces', { as: pupil, body: { title: 'x', importRoomCode: shut.room.code, studentKey: KEY } });
  check(no.status === 403, 'a closed class gives nothing to someone who was not let in', `${no.status}`);

  await call('DELETE', `/api/rooms/${code}`, { as: teacher });
  check((await call('GET', link)).data.course.activeRoomCode === null, 'after the class is deleted, the link says there is none');
  for (const x of [t, s]) x.ws.close();
  check(!/failed:/.test(server.log), 'nothing failed on the server', server.log.split('\n').filter((l) => /failed/.test(l)).slice(0, 3).join(' | '));
});
