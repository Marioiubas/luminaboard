// Accounts and the AI's empty answers, by the rules of the live server: signing out in the browser (also when
// the server does not answer), and what a class gets when the AI's reply has nothing in it (never ready-made content).
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('node:path');
const { check, run, onExit, startServer, liveSettings, sleep } = require('./lib.cjs');

run(async () => {
  // The stand-in for the AI answers {} to everything asked here.
  const server = await startServer(4153, { ...liveSettings(), NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key', API_RATE_LIMIT_PER_MIN: '3000', AI_RATE_LIMIT_PER_MIN: '300' });
  const call = async (method, url, { as, key, body } = {}) => {
    const res = await fetch(server.url + url, { method, headers: { 'Content-Type': 'application/json', 'x-lumina-lang': 'el', ...(as ? { cookie: as } : {}), ...(key ? { 'x-teacher-token': key } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
  };
  const as = (await call('POST', '/api/auth/register', { body: { email: 'teacher@lykeio.example', name: 'Άννα', password: 'password-12', role: 'teacher' } })).cookie;
  const made = (await call('POST', '/api/rooms', { as, body: { title: 'Ορμή', subject: 'Φυσική', language: 'el' } })).data;
  const code = made.room.code;
  const key = made.teacherToken;

  // ---- what the class is told in its own language
  const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${code}`);
  onExit(() => ws.terminate());
  await new Promise((ok, bad) => {
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', clientId: 't-1', name: 'Άννα', teacherToken: key })));
    ws.on('message', (d) => JSON.parse(d.toString()).type === 'room:state' && ok());
    ws.on('error', bad);
  });
  ws.send(JSON.stringify({ type: 'listener:intelligence_update', intelligence: {
    updatedAt: 1, providerUsed: 'check', studentClarifications: [], spottedQuestions: [], topicConfusion: [],
    backgroundNotes: [{ id: 'n', title: 'Ορμή', summary: 'Μάζα επί ταχύτητα', bullets: ['p = mv'], timestamp: 1 }], examSignals: [],
    blindSpots: [{ id: 'b', title: 'x', detail: 'ΤΥΦΛΟ-ΣΗΜΕΙΟ', severity: 'high', relatedTopic: 'Ορμή' }],
  } }));
  await sleep(500);
  const words = (o) => call('POST', '/api/ai/translate', { ...o, body: { roomCode: code, language: 'sq', ...o?.body } });
  const [mine, theirs] = [await words({ as, key }), await words()];
  check(mine.status === 200 && /ΤΥΦΛΟ/.test(JSON.stringify(mine.data)), 'the teacher can have all the notes in another language');
  check(theirs.status === 200 && /Μάζα/.test(JSON.stringify(theirs.data)) && !/ΤΥΦΛΟ/.test(JSON.stringify(theirs.data)), 'a student without what others find hard');
  check((await words({ body: { language: 'constructor' } })).status === 200, 'a language that does not exist changes nothing');
  check((await words({ body: { roomCode: 'ZZZZZZ' } })).status === 404 && (await words({ body: { roomCode: '' } })).status === 400, 'no class, no notes');

  // ---- an AI answer with nothing in it
  const slides = await call('POST', '/api/ai/source-to-board', { as, body: { title: 'Κρούσεις', rawText: 'Η ορμή διατηρείται σε κάθε κρούση.', authors: 7, pageCount: 'x', background: 'zz' } });
  check(slides.status === 502 && /δεν είχε διαφάνειες/.test(slides.data.error), 'a reading: says so in Greek instead of showing ready-made slides', JSON.stringify(slides.data).slice(0, 120));
  const recap = await call('POST', `/api/rooms/${code}/recap`, { as, key, body: {} });
  check(recap.status >= 500 && !recap.data.homework && /[α-ω]/.test(recap.data.error), 'a recap: no ready-made homework', JSON.stringify(recap.data).slice(0, 120));
  const kept = await call('GET', `/api/recaps?roomCode=${code}`, { as, key });
  check(kept.data.recaps.length === 0, 'and none is kept');
  const notes = [1, 2, 3, 4].map((i) => ({ id: `s${i}`, text: ['ορμή', 'κινητική ενέργεια', 'η ορμή διατηρείται', 'τι ώρα τελειώνουμε'][i - 1] }));
  const groups = await call('POST', '/api/ai/cluster', { as, key, body: { roomCode: code, notes } });
  check(groups.status === 502 && /[α-ω]{4}/.test(groups.data.error) && !/[A-Za-z]{4}/.test(groups.data.error.replace(/Lumina/g, '')), 'sticky notes: says in Greek that they could not be grouped', JSON.stringify(groups.data).slice(0, 200));

  // ---- the teacher's settings
  const prefs = (body) => call('PUT', '/api/memory/prefs', { as, body });
  await prefs({ quizLength: 6 });
  const before = (await prefs({ quizLength: 6 })).data.prefs.quizLength;
  check(before === 6 && (await prefs({ quizLength: null })).data.prefs.quizLength !== 3, 'an empty number of questions is not a wish for three');
  check((await call('PUT', '/api/memory/prefs', { body: { quizLength: 4 } })).status === 401, 'settings need an account');

  // ---- signing out in the browser
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); });
  await page.context().addCookies([{ name: as.slice(0, as.indexOf('=')), value: as.slice(as.indexOf('=') + 1), url: server.url }]);
  await page.goto(server.url);
  await page.evaluate(() => { sessionStorage.setItem('luminaboard:teacher-token:ABC123', 'κλειδί'); sessionStorage.setItem('other', '1'); });
  const signOut = async () => {
    await page.getByRole('button', { name: /Άννα/ }).first().click();
    await page.getByText('Αποσύνδεση', { exact: true }).click();
  };
  for (const [what, how] of [['no connection', (r) => r.abort()], ['a server error', (r) => r.fulfill({ status: 503, body: '{}' })]]) {
    await page.route('**/api/auth/logout', how);
    await signOut();
    const said = await page.getByText('Είστε ακόμη συνδεδεμένοι').waitFor({ timeout: 5000 }).then(() => true, () => false);
    check(said && (await page.getByRole('button', { name: /Άννα/ }).count()) > 0, `signing out with ${what}: says that they are still signed in`);
    await page.unroute('**/api/auth/logout');
    await page.reload();
  }
  await signOut();
  await page.getByRole('button', { name: /Άννα/ }).first().waitFor({ state: 'detached', timeout: 5000 });
  const left = await page.evaluate(() => Object.keys(sessionStorage));
  check(!left.some((k) => k.includes('teacher-token')) && left.includes('other'), 'signed out: the keys to the classes are gone from the computer');
  check((await call('GET', '/api/auth/me', { as })).data.user === null, 'and the old session opens nothing');
});
