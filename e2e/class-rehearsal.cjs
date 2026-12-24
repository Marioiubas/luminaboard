/**
 * A whole lesson with a class of 28 on a copy of the live setup: the built app with production
 * settings and a Postgres copy, slowed to a fraction of a CPU like the free hosting plan.
 *
 * 26 students are simulated connections that behave like the student's screen (own browser secret,
 * reconnect after a drop); one student and the teacher are real browsers. During the lesson some
 * phones drop out, and the server is replaced by a new one, as happens on a deploy.
 *
 *   node e2e/class-rehearsal.cjs [--students 26] [--cpu 0.25]
 */
const fs = require('node:fs');
const { OUT, WebSocket, check, run, onExit, sleep, startServer, liveSettings, slowDown, router, postgres, percentile } = require('./lib.cjs');
const { chromium } = require('playwright');
const arg = (name, d) => (process.argv.includes(`--${name}`) ? Number(process.argv[process.argv.indexOf(`--${name}`) + 1]) : d);
const STUDENTS = arg('students', 26);
const CPU = arg('cpu', 0.25);
const NAMES = ['Άννα', 'Βασίλης', 'Γιώργος', 'Δήμητρα', 'Ελένη', 'Ζωή', 'Ηλίας', 'Θανάσης', 'Ιωάννα', 'Κώστας', 'Λευτέρης', 'Μαρία', 'Νίκος'];
const LIMITS = { boardP95: 700, joinP95: 4000 };

run(async () => {
  const pg = await postgres(5545);
  if (!pg) throw new Error('This check needs Postgres (or E2E_DATABASE_URL).');
  const settings = { ...liveSettings(), DATABASE_URL: pg.url };
  let server = await startServer(4121, settings);
  const { url, switchTo } = await router(4120, 4121);
  let fullSpeed = slowDown(server.proc, CPU);
  onExit(() => fullSpeed());

  // The teacher signs up and opens a classroom.
  let cookie = '';
  const api = async (path, body, more = {}) => {
    const res = await fetch(url + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', origin: url, ...(cookie ? { cookie } : {}), ...more },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.headers.getSetCookie?.().length) cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    return { status: res.status, text, body: text.startsWith('{') ? JSON.parse(text) : null };
  };
  check((await api('/api/rooms', { title: 'x' })).status === 401, 'a classroom needs an account');
  await api('/api/auth/register', { name: 'Καθηγητής', email: 'rehearsal@example.com', password: 'Rehearsal-2026!' });
  const made = await api('/api/rooms', { title: 'Ορμή και κρούσεις', subject: 'Φυσική', language: 'el' });
  if (!made.body) throw new Error(`create room: ${made.status} ${made.text}`);
  const { code, currentPageId: firstPage } = made.body.room;
  const token = made.body.teacherToken;

  // ---- People ----
  const sentAt = new Map();
  const people = [];
  function person(name, role, extra) {
    const p = { name, role, pages: [], id: `${role}-${people.length}`, seen: new Set(), delays: [], bytes: 0, joins: 0, joinMs: [], errors: [], on: {}, wanted: true, ...extra };
    p.connect = () =>
      new Promise((resolve) => {
        const began = Date.now();
        const ws = new WebSocket(`${url.replace('http', 'ws')}/ws?room=${code}`, { headers: { origin: url } });
        p.ws = ws;
        ws.on('open', () =>
          ws.send(JSON.stringify({ type: 'room:join', litePages: true, roomCode: code, role, clientId: p.id, name, lang: 'el', ...(role === 'teacher' ? { teacherToken: token } : { clientKey: `secret-of-${p.id}` }) }))
        );
        ws.on('message', (raw) => {
          p.bytes += raw.length;
          const m = JSON.parse(raw);
          if (m.type === 'room:state') {
            p.state = m.room;
            p.mine = m.myQuizSubmissions;
            p.joins += 1;
            p.joinMs.push(Date.now() - began);
            for (const pageOf of m.room.pages) for (const el of pageOf.elements) p.seen.add(el.id);
            resolve(p);
          } else if (m.type === 'room:error') p.errors.push(m.message);
          else if (m.type === 'board:element_add' || m.type === 'board:stroke_end') {
            const el = m.element || m.stroke;
            p.seen.add(el.id);
            if (sentAt.has(el.id)) p.delays.push(Date.now() - sentAt.get(el.id));
          }
          (p.last ||= {})[m.type] = m;
          if (m.type === 'room:state') p.pages = m.room.pages;
          else if (m.type === 'board:pages_lite') {
            // What the screen does (shared/pageSync.ts): keep what it has, take what is new.
            const have = new Map(p.pages.map((x) => [x.id, x]));
            const items = new Map(p.pages.flatMap((x) => x.elements).map((x) => [x.id, x]));
            p.pages = m.pages.map((x) => (x.ref ? have.get(x.ref) : { ...x, elements: x.elements.map((e) => (e.ref ? items.get(e.ref) : e)) }));
            if (p.pages.some((x) => !x || x.elements.some((e) => !e))) p.errors.push('a slide update named something this screen never got');
            p.page = m.currentPageId;
          }
          p.on[m.type]?.(m);
        });
        ws.on('error', () => {});
        // Like the student's screen: back after 1–3 s, spread out so the class doesn't return in one instant.
        ws.on('close', () => p.wanted && setTimeout(() => p.connect(), 800 + Math.random() * 2000));
      });
    p.say = (msg) => p.ws.readyState === 1 && p.ws.send(JSON.stringify(msg));
    people.push(p);
    return p;
  }
  onExit(() => people.forEach((p) => ((p.wanted = false), p.ws?.terminate())));

  const phases = [];
  const phase = async (name, fn) => {
    const from = server;
    const cpu = server.cpuSeconds();
    const bytes = students.reduce((n, s) => n + s.bytes, 0);
    const at = Date.now();
    students.forEach((s) => (s.delays = []));
    await fn();
    const delays = students.flatMap((s) => s.delays);
    phases.push({
      phase: name,
      seconds: +((Date.now() - at) / 1000).toFixed(1),
      'delay half/95% (ms)': delays.length ? `${percentile(delays, 50)} / ${percentile(delays, 95)}` : '',
      'KB per student': Math.round((students.reduce((n, s) => n + s.bytes, 0) - bytes) / students.length / 1000),
      'server CPU (s)': from === server ? +(server.cpuSeconds() - cpu).toFixed(2) : '',
      'memory (MB)': server.memoryMb(),
    });
    return delays;
  };
  const until = async (ok, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (ok()) return true;
      await sleep(50);
    }
    return false;
  };

  const teacher = person('Καθηγητής', 'teacher');
  const students = Array.from({ length: STUDENTS }, (_, i) => person(`${NAMES[i % NAMES.length]} ${i + 1}`, 'student'));
  const board = [];
  let n = 0;
  const write = (pageId, text) => {
    const id = `el-${++n}`;
    board.push(id);
    sentAt.set(id, Date.now());
    teacher.say({ type: 'board:element_add', pageId, element: { id, kind: 'text', x: 60 + (n % 6) * 150, y: 60 + (n % 12) * 40, text, color: '#111827', fontSize: 24, createdAt: Date.now() } });
  };
  const draw = async (pageId, points = 40) => {
    const id = `ink-${++n}`;
    const stroke = { id, kind: 'stroke', tool: 'pen', color: '#1d4ed8', width: 3, opacity: 1, points: [{ x: 100, y: 200 }], createdAt: Date.now() };
    teacher.say({ type: 'board:stroke_start', pageId, stroke });
    for (let i = 0; i < points; i += 4) {
      const pts = Array.from({ length: 4 }, (_, k) => ({ x: 100 + (i + k) * 8, y: 200 + Math.sin((i + k) / 4) * 50 }));
      stroke.points.push(...pts);
      teacher.say({ type: 'board:stroke_point', pageId, strokeId: id, points: pts });
      await sleep(33);
    }
    board.push(id);
    sentAt.set(id, Date.now());
    teacher.say({ type: 'board:stroke_end', pageId, stroke });
  };

  // ---- The bell: everyone arrives within a few seconds ----
  await teacher.connect();
  await phase('arrival', async () => {
    await Promise.all(students.map(async (s, i) => (await sleep(i * 120), s.connect())));
  });
  check(percentile(students.flatMap((s) => s.joinMs), 95) < LIMITS.joinP95, `everyone is in; the slowest waited ${Math.max(...students.flatMap((s) => s.joinMs))} ms`);

  const browser = await chromium.launch();
  onExit(() => browser.close());
  const open = async (view, init) => {
    const ctx = await browser.newContext({ locale: 'el-GR', viewport: view });
    if (init) await ctx.addInitScript(init, [code, token]);
    const page = await ctx.newPage();
    page.problems = [];
    page.api = 0;
    page.on('request', (r) => r.url().includes('/api/') && (page.api += 1));
    page.on('pageerror', (e) => page.problems.push(e.message));
    return page;
  };
  const phone = await open({ width: 390, height: 844 });
  const desk = await open({ width: 1360, height: 850 }, ([c, t]) => {
    localStorage.setItem('lumina.walkthrough.seen', '1');
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t);
  });
  await Promise.all([
    phone.goto(`${url}/?role=student&room=${code}&name=${encodeURIComponent('Κινητό')}`),
    desk.goto(`${url}/?role=teacher&room=${code}`),
  ]);
  await Promise.all([phone.waitForSelector('canvas', { timeout: 30000 }), desk.waitForSelector('canvas', { timeout: 30000 })]);
  // A whole school shares one address: its limit is 180 requests a minute.
  check(phone.api <= 4, `opening the student's screen makes ${phone.api} server requests`);

  // ---- The lesson ----
  const writing = await phase('writing on the board', async () => {
    for (let i = 0; i < 12; i++) {
      if (i % 3 === 2) await draw(firstPage);
      else write(firstPage, `Σημείωση ${i + 1}`);
      if (i % 4 === 0) students[i].say({ type: 'pulse:update', pulse: i % 8 ? 'slow_down' : 'lost' });
      await sleep(180);
    }
    await until(() => students.every((s) => board.every((id) => s.seen.has(id))));
  });
  check(students.every((s) => board.every((id) => s.seen.has(id))), `all ${board.length} items reached all ${STUDENTS} students`);
  check(percentile(writing, 95) < LIMITS.boardP95, `95% of the board arrives within ${percentile(writing, 95)} ms (limit ${LIMITS.boardP95})`);

  await phase('importing 12 picture slides', async () => {
    const picture = `data:image/jpeg;base64,${Buffer.alloc(150_000, 7).toString('base64')}`;
    const pages = Array.from({ length: 12 }, (_, i) => ({ title: `Σελίδα ${i + 1}`, background: 'white', imageDataUrl: picture, width: 1280, height: 720 }));
    teacher.say({ type: 'board:import_pages', pages });
    await until(() => students.every((s) => (s.pages).length >= 13), 20000);
  });
  const slides = teacher.pages.map((p) => p.id);
  check(slides.length === 13 && students.every((s) => s.pages.length === 13 && s.pages[12].elements[0].dataUrl.length > 150_000), 'every student has the imported slides');
  const before = students[0].bytes;
  await phase('turning 5 slides', async () => {
    for (const id of slides.slice(1, 6)) {
      teacher.say({ type: 'board:page_switch', pageId: id });
      await until(() => students.every((s) => s.page === id), 8000);
      write(id, 'Πάνω στη διαφάνεια');
    }
    await until(() => students.every((s) => board.every((id) => s.seen.has(id))));
  });
  check(students[0].bytes - before < 400_000, `turning a slide costs a student ${Math.round((students[0].bytes - before) / 5000)} KB, not the whole deck again`);

  await phase('poll and questions', async () => {
    teacher.say({ type: 'poll:create', question: 'Διατηρείται η ορμή;', options: ['Ναι', 'Όχι'] });
    await until(() => students.every((s) => s.last['poll:updated']?.poll));
    const poll = students[0].last['poll:updated'].poll;
    students.forEach((s, i) => setTimeout(() => s.say({ type: 'poll:vote', pollId: poll.id, optionId: poll.options[i % 3 ? 0 : 1].id }), Math.random() * 1200));
    for (let i = 0; i < 6; i++) students[i].say({ type: 'qa:ask', text: `Απορία ${i + 1};`, anonymous: i % 2 === 0 });
    await until(() => teacher.last['poll:updated']?.poll.options.reduce((k, o) => k + o.votes, 0) === STUDENTS);
  });
  const votes = teacher.last['poll:updated'].poll.options.map((o) => o.votes);
  check(votes[0] + votes[1] === STUDENTS, `every vote counted: ${votes.join(' + ')}`);
  check(teacher.last['qa:updated'].questions.length === 6, 'the teacher has all 6 questions');

  await phase('mini-boards', async () => {
    teacher.say({ type: 'miniboard:assign', prompt: 'Σχεδιάστε την κρούση' });
    await until(() => students.every((s) => s.last['miniboard:prompt_updated']));
    const thumb = `data:image/png;base64,${Buffer.alloc(18_000, 3).toString('base64')}`;
    for (const submitted of [false, true]) {
      students.forEach((s, i) => setTimeout(() => s.say({ type: 'miniboard:update', thumbnailDataUrl: thumb, strokes: [], noteText: `Λύση ${i}`, submitted }), Math.random() * 1500));
      await sleep(1700);
    }
    teacher.boards ||= {};
    await sleep(600);
  });

  const quiz = {
    id: 'quiz-1', kind: 'quiz', title: 'Ορμή', createdAt: Date.now(), providerUsed: 'test', liveOnStudents: true, sourceSummary: '', revealed: false,
    questions: Array.from({ length: 5 }, (_, i) => ({ id: `q${i}`, prompt: `Ερώτηση ${i + 1}`, type: 'mcq', options: ['α', 'β', 'γ', 'δ'], correctIndex: i % 4, explanation: 'Γιατί έτσι.' })),
  };
  const answersOf = (i) => quiz.questions.map((q, k) => (k < i % 6 ? q.correctIndex : (q.correctIndex + 1) % 4));
  await phase('quiz on phones, 5 phones drop out', async () => {
    teacher.say({ type: 'ai:publish_artifact', artifact: quiz });
    await until(() => students.every((s) => s.last['ai:artifact_published']));
    students.forEach((s, i) => setTimeout(() => s.say({ type: 'quiz:submit', artifactId: quiz.id, answers: answersOf(i) }), Math.random() * 1500));
    await sleep(1700);
    for (const s of students.slice(0, 5)) s.ws.terminate();
    write(firstPage, 'Ενώ έλειπαν');
    await until(() => students.slice(0, 5).every((s) => s.joins === 2 && s.ws.readyState === 1));
    await until(() => students.every((s) => board.every((id) => s.seen.has(id))));
  });
  check(!JSON.stringify(students[0].last['ai:artifact_published']).includes('Γιατί έτσι'), 'phones get the quiz without its answers');
  check(teacher.last['quiz:results']?.results.totalResponses === STUDENTS, `all ${STUDENTS} answers are in`);
  check(students.slice(0, 5).every((s) => s.mine?.[quiz.id]), 'the phones that dropped out still have their answers');
  check(students.every((s) => board.every((id) => s.seen.has(id))), 'and got what was written meanwhile');

  // ---- Privacy: what one student's browser received about the others ----
  const spy = JSON.stringify(students[3].state) + JSON.stringify(students[3].last);
  const others = students.filter((s) => s !== students[3]);
  check(!/Λύση (?!3")\d/.test(spy), "no classmate's mini-board reached a student");
  const asked = students[3].last['qa:updated'].questions;
  check(asked.length === 6 && asked.every((q) => !q.clientId || q.clientId === students[3].id), "questions don't say which phone they came from");
  check(students[3].last['presence:update'].students.every((p) => p.clientId === students[3].id || p.pulse === 'following'), "no classmate's \"I'm lost\" is shown");
  const thief = new WebSocket(`${url.replace('http', 'ws')}/ws?room=${code}`, { headers: { origin: url } });
  const answer = await new Promise((resolve) => {
    thief.on('open', () => thief.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: others[0].id, name: 'Άλλος', clientKey: 'not-the-secret' })));
    thief.on('message', (raw) => resolve(JSON.parse(raw).type));
  });
  thief.close();
  check(answer === 'room:error', "nobody can sit in a classmate's place");

  // ---- A deploy in the middle of the lesson ----
  const lessonMemory = server.memoryMb();
  let gap = 0;
  await phase('a new server takes over', async () => {
    const next = await startServer(4122, settings);
    write(firstPage, 'Την ώρα της αναβάθμισης');
    await sleep(150);
    const old = server;
    const began = Date.now();
    switchTo(4122);
    fullSpeed();
    fullSpeed = slowDown(next.proc, CPU);
    server = next;
    students.forEach((s) => (s.joins = 0));
    const stopping = old.stop();
    await stopping;
    await until(() => students.every((s) => s.joins >= 1 && s.ws.readyState === 1) && teacher.ws.readyState === 1, 20000);
    gap = Date.now() - began;
    await sleep(400);
    write(firstPage, 'Μετά την αναβάθμιση');
    await until(() => students.every((s) => board.every((id) => s.seen.has(id))));
  }).catch((e) => check(false, `the takeover: ${e.message}`));
  check(students.every((s) => s.ws.readyState === 1 && s.joins >= 1), `the whole class is back after ${(gap / 1000).toFixed(1)} s`);
  check(students.every((s) => board.every((id) => s.seen.has(id))), 'nothing written on the board was lost');
  const late = person('Αργοπορημένος', 'student');
  await late.connect();
  const st = late.state;
  check(board.every((id) => late.seen.has(id)), 'a late student gets the whole board');
  check(st.activePoll?.options.reduce((k, o) => k + o.votes, 0) === STUDENTS && st.questions.length === 6, 'votes and questions survived');
  check(Object.keys(teacher.state.miniBoards).length === STUDENTS && Object.values(teacher.state.miniBoards).every((b) => b.submitted), 'so did all mini-boards');
  check(Object.keys(students[9].mine || {}).length === 1, 'and the quiz answers');

  // ---- After class ----
  const csv = await api(`/api/rooms/${code}/export-csv`, null, { 'x-teacher-token': token });
  check(csv.status === 200 && students.every((s) => csv.text.includes(s.name)), `the gradebook lists the whole class (${csv.status})`);
  await sleep(500);
  check(phone.problems.length === 0 && desk.problems.length === 0, `no errors on the teacher's or the student's screen ${[...phone.problems, ...desk.problems].slice(0, 2).join(' | ')}`);
  check((await phone.locator('canvas').count()) > 0 && (await desk.locator('canvas').count()) > 0, 'both screens are still in the lesson');
  if (process.env.E2E_SHOTS) {
    fs.mkdirSync(OUT, { recursive: true });
    await Promise.all([phone.screenshot({ path: `${OUT}/rehearsal-student.png` }), desk.screenshot({ path: `${OUT}/rehearsal-teacher.png` })]);
  }
  check(lessonMemory < 400, `the server used ${lessonMemory} MB of the 512 it has`);
  check(people.every((p) => p.errors.length === 0), `nobody was refused or lost track ${people.flatMap((p) => p.errors).slice(0, 2).join(' | ')}`);
  const problems = server.log.split('\n').filter((l) => /error|exception|unhandled|\[ws\] refused/i.test(l) && !/reportError|\[env\]/.test(l));
  check(problems.length === 0, `nothing went wrong in the server log ${problems.slice(0, 2).join(' | ')}`);
  console.table(phases);
});
