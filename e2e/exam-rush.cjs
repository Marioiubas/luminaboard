/**
 * A school writes the same paper: everybody starts at once, the server is replaced (a deploy), then
 * dies without warning, and everybody hands in at once while it dies again. All behind one address,
 * as in a school, on the built app with the live settings and a Postgres copy, slowed to a fraction
 * of a CPU like the free hosting plan.
 *
 * The students are simulated and do what the page does (ClassExamPage.tsx): what the server confirmed
 * is theirs no longer, everything else they send again. One more is a real browser on a phone.
 * What counts: no answer that the server confirmed may be missing at the end.
 *
 *   node e2e/exam-rush.cjs [--students 120] [--cpu 0.25]
 */
const fs = require('node:fs');
const { OUT, check, run, onExit, sleep, startServer, liveSettings, slowDown, router, postgres, percentile } = require('./lib.cjs');
const { chromium } = require('playwright');
const arg = (name, d) => (process.argv.includes(`--${name}`) ? Number(process.argv[process.argv.indexOf(`--${name}`) + 1]) : d);
const STUDENTS = arg('students', 120);
const CPU = arg('cpu', 0.25);
const LIMITS = { startP95: 12_000, handInP95: 15_000 };

// A mistake in this script must not leave its servers running.
process.on('unhandledRejection', () => {});

run(async () => {
  const pg = await postgres(5546);
  if (!pg) throw new Error('This check needs Postgres (or E2E_DATABASE_URL).');
  const settings = { ...liveSettings(), DATABASE_URL: pg.url };
  let port = 4131;
  fs.mkdirSync(OUT, { recursive: true });
  let server = await startServer(port, settings);
  const { url, switchTo } = await router(4130, port);
  let fullSpeed = slowDown(server.proc, CPU);
  onExit(() => fullSpeed());
  const next = async () => {
    const s = await startServer(++port, settings);
    fullSpeed();
    fullSpeed = slowDown(s.proc, CPU);
    server = s;
    switchTo(port);
  };
  /** The process is gone from one moment to the next, and its disk with it. */
  const dies = async () => {
    fullSpeed();
    server.proc.kill('SIGKILL');
    await server.exited;
  };

  let cookie = '';
  const teacher = async (path, body) => {
    const res = await fetch(url + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', origin: url, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (res.headers.getSetCookie?.().length) cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    if (!res.ok) throw new Error(`${path}: ${res.status} ${text.slice(0, 200)}`);
    return JSON.parse(text);
  };
  await teacher('/api/auth/register', { name: 'Καθηγητής', email: 'exam-rush@example.com', password: 'Rehearsal-2026!' });
  const { room } = await teacher('/api/rooms', { title: 'Γ΄ Λυκείου', subject: 'Μαθηματικά', language: 'el' });
  const { paper } = await teacher(`/api/rooms/${room.code}/exams`, { subject: 'C-2355', seed: 7, scope: 'full', timed: true });
  const base = `/api/exams/${paper.id}`, share = `?s=${encodeURIComponent(paper.shareToken)}`;

  // ---- Students ----
  const answersSeen = {};
  const took = { start: [], keep: [], handIn: [] };
  const refused = {};
  const call = async (kind, path, body, key) => {
    const at = Date.now();
    let r;
    try {
      const res = await fetch(`${url}${base}${path}${share}`, {
        method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', origin: url, ...(key ? { 'x-sheet-key': key } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000),
      });
      const text = await res.text();
      r = { status: res.status, body: text.startsWith('{') ? JSON.parse(text) : null };
    } catch {
      r = { status: 0, body: null };
    }
    answersSeen[r.status] = (answersSeen[r.status] || 0) + 1;
    if (r.status !== 200 && r.status !== 201) (refused[kind] ||= {})[r.status] = (refused[kind][r.status] || 0) + 1;
    else if (took[kind]) took[kind].push(Date.now() - at);
    return r;
  };
  const again = (n) => sleep(Math.min(20_000, 1500 * 2 ** n) * (0.5 + Math.random()));
  const worthIt = (status) => status === 0 || status === 429 || status >= 500;
  const lost = [];
  const people = Array.from({ length: STUDENTS }, (_, i) => ({ i, name: `Μαθητής ${i + 1}`, key: `student-key-${i}-${'x'.repeat(20)}`, answers: {}, pending: {}, sure: {}, handed: false }));
  const start = async (s) => {
    for (let n = 0; ; n++) {
      if ((await call('about', '/about')).status === 200) {
        const r = await call('start', '/start', { name: s.name, studentKey: s.key });
        if (r.status === 201) {
          Object.assign(s, { sheetId: r.body.sheetId, sheetKey: r.body.sheetKey, no: r.body.sheet.no });
          s.items = r.body.sheet.view.questions.flatMap((q) => q.items).filter((x) => ['number', 'formula', 'set'].includes(x.kind)).map((x) => x.id);
          return;
        }
      }
      if (n >= 6) return;
      await again(n);
    }
  };
  /** What the page does with the server's answer: anything confirmed before must be in it. */
  const compare = (s, sheet, when) => {
    for (const [id, v] of Object.entries(s.sure)) if (sheet.answers[id] !== v && !(id in s.pending)) { lost.push(`${s.name}, ${when}: ${id} was ${v}, now ${sheet.answers[id] ?? 'missing'}`); delete s.sure[id]; }
  };
  const edits = (s) => Object.fromEntries(Object.entries(s.pending).map(([id, at]) => [id, { v: s.answers[id], ago: Date.now() - at }]));
  const write = (s) => {
    if (!s.items) return;
    const id = s.items[Math.floor(Math.random() * s.items.length)];
    s.answers[id] = String(Math.floor(Math.random() * 9000) + 1000);
    s.pending[id] = Date.now();
  };
  const keep = async (s, when) => {
    if (!s.sheetId || !Object.keys(s.pending).length) return;
    const sent = { ...s.pending }, said = { ...s.answers };
    const r = await call('keep', `/mine/${s.sheetId}`, { edits: edits(s) }, s.sheetKey);
    if (r.status !== 200) return;
    if (r.body.kept) for (const [id, at] of Object.entries(sent)) { s.sure[id] = said[id]; if (s.pending[id] === at) delete s.pending[id]; }
    compare(s, r.body.sheet, when);
  };
  const handIn = async (s, when) => {
    if (!s.sheetId) return;
    for (let n = 0; n < 10; n++) {
      const r = await call('handIn', `/mine/${s.sheetId}`, { handIn: true, edits: edits(s) }, s.sheetKey);
      if (r.status === 200) {
        if (r.body.safe !== false) {
          Object.assign(s.sure, Object.fromEntries(Object.keys(s.pending).map((id) => [id, s.answers[id]])));
          s.pending = {};
          s.handed = Boolean(r.body.sheet.handedAt);
          compare(s, r.body.sheet, when);
          return;
        }
      } else if (!worthIt(r.status)) return;
      await again(n);
    }
  };
  /** The class writes for a while; everybody saves on their own clock, faster than in reality. */
  const writing = async (ms, when) => {
    const end = Date.now() + ms;
    await Promise.all(people.map(async (s) => {
      await sleep(Math.random() * 3000);
      while (Date.now() < end) { write(s); await keep(s, when); await sleep(2500 + Math.random() * 1500); }
    }));
  };
  const report = (what) => console.log(`${what}: ${server.cpuSeconds().toFixed(1)} s CPU, ${server.memoryMb()} MB, refused ${JSON.stringify(refused)}`);

  // ---- Everybody starts ----
  let at = Date.now();
  await Promise.all(people.map(async (s) => { await sleep(Math.random() * 3000); await start(s); }));
  const began = people.filter((s) => s.sheetId).length;
  report('start');
  check(began === STUDENTS, `${began} of ${STUDENTS} students started within ${((Date.now() - at) / 1000).toFixed(0)} s (95% of the starts: ${percentile(took.start, 95)} ms)`);
  check(!refused.start?.[429] && !refused.about?.[429], 'nobody is turned away because the school has one address');
  check(percentile(took.start, 95) < LIMITS.startP95, `a start takes less than ${LIMITS.startP95 / 1000} s`);

  // ---- A real student on a phone ----
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const phone = await browser.newPage({ viewport: { width: 375, height: 740 }, locale: 'el-GR' });
  await phone.clock.install();
  await phone.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  await phone.goto(`${url}/?view=class-exam&id=${paper.id}${share.replace('?', '&')}`);
  await phone.locator('[data-name]').fill('Ελένη');
  await phone.locator('[data-start]').click();
  const box = phone.locator('[data-item] input[type=text]').first();
  await box.waitFor({ timeout: 20_000 });
  await box.fill('4321');

  // ---- A deploy, then a crash, while they write ----
  let class1 = writing(9000, 'after the deploy');
  await sleep(2500);
  const old = server, stopSlow = fullSpeed;
  fullSpeed = () => {};
  await next();
  stopSlow();
  old.proc.kill('SIGTERM');
  await class1;
  report('deploy');
  check(!lost.length, `a deploy loses no confirmed answer${lost.length ? `: ${lost.length}, such as ${lost[0]}` : ''}`);
  lost.length = 0;

  class1 = writing(9000, 'after the crash');
  await sleep(3500);
  await dies();
  await next();
  await class1;
  report('crash');
  check(!lost.length, `a crash loses no confirmed answer${lost.length ? `: ${lost.length}, such as ${lost[0]}` : ''}`);
  lost.length = 0;

  // ---- Time is up: everybody hands in, and the server dies in the middle ----
  people.forEach((s) => { if (s.items) { write(s); write(s); } });
  at = Date.now();
  const all = Promise.all(people.map(async (s) => { await sleep(Math.random() * 1000); await handIn(s, 'when handing in'); }));
  await sleep(1800);
  await dies();
  // The phone's clock reaches the end while there is no server. The student touches nothing from here on.
  await phone.clock.fastForward('03:00:05');
  await sleep(1500);
  check((await phone.locator('[data-trying]').count()) === 1, 'the real student is told that the paper is not in yet and is sent again');
  await phone.screenshot({ path: `${OUT}/exam-rush-phone.png` });
  await next();
  await all;
  const secs = Math.round((Date.now() - at) / 1000);
  report('hand in');
  const handed = people.filter((s) => s.handed).length;
  check(handed === STUDENTS, `${handed} of ${STUDENTS} handed in within ${secs} s, through a crash (95% of the requests: ${percentile(took.handIn, 95)} ms)`);
  check(percentile(took.handIn, 95) < LIMITS.handInP95, `handing in takes less than ${LIMITS.handInP95 / 1000} s`);
  let mine = false;
  for (let i = 0; i < 40 && !mine; i++) { await phone.clock.fastForward(2000).catch(() => {}); await sleep(500); mine = (await phone.locator('[data-handed]').count()) > 0; }
  check(mine, 'the real student’s paper goes in by itself once the server is back');

  // ---- What the teacher has, after one more crash ----
  await sleep(500);
  await dies();
  await next();
  let short = 0, open = 0;
  const desk = await teacher(`${base}/marking`);
  for (const s of people) {
    const sheet = desk.sheets.find((x) => x.id === s.sheetId);
    if (!sheet) { open++; continue; }
    if (Object.entries(s.answers).some(([id, v]) => sheet.answers[id] !== v)) short++;
  }
  const real = desk.sheets.find((x) => x.name === 'Ελένη');
  check(!open && !short, `the teacher has every sheet with every answer, also after another crash (${open} missing, ${short} incomplete)`);
  check(Boolean(real) && Object.values(real.answers).includes('4321'), 'also the real student’s');
});
