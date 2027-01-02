// A lesson of informatics, spoken: a stand-in for Gemini Live writes down words as the live site did («κάνε απόσβεση»)
// and picks the wrong tool for them. The teacher's words decide what happens on the board.
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'spoken');
  fs.mkdirSync(out, { recursive: true });
  const wss = new WebSocketServer({ port: 4479 }), got = [];
  let voice;
  onExit(() => wss.close());
  wss.on('connection', (ws) => {
    voice = ws;
    ws.on('message', (d) => { const m = JSON.parse(String(d)); got.push(m); if (m.setup) ws.send(JSON.stringify({ setupComplete: {} })); });
  });
  const server = await startServer(4159, { GEMINI_LIVE_URL: 'ws://localhost:4479', GEMINI_LIVE_KEY: 'test-key', ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Πληροφορική', background: 'white', language: 'el' }) })).json();
  const slide = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { ws.close(); resolve({ ...m.room.pages.find((p) => p.id === m.room.currentPageId), count: m.room.pages.length }); } });
    ws.on('error', reject);
  });
  const until = async (find, ms = 9000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const hit = await find(); if (hit) return hit; }
    return null;
  };
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  onExit(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'el-GR', permissions: ['microphone'], hasTouch: true });
  await context.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    for (const [k, v] of [['luminaboard:teacher-checklist-dismissed', '1'], ['luminaboard:tour-seen:live-walkthrough-v1', '1'], ['lumina.lang', 'el'], ['lumina.speechLang', 'el-GR']]) localStorage.setItem(k, v);
  }, [room.code, teacherToken]);
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${server.url}/?role=teacher&room=${room.code}`);
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  check('the live voice starts', await until(() => got.some((m) => m.setup)));
  const setup = got.find((m) => m.setup)?.setup;
  check('it listens for the words of the lesson', setup?.inputAudioTranscription?.customVocabulary?.includes('απώθηση'));

  let n = 0;
  /** What was heard, and the tools the model picks for it. Returns what each was told. */
  const say = async (heard, ...tools) => {
    if (heard) voice.send(JSON.stringify({ serverContent: { inputTranscription: { text: `Λούμινα, ${heard}` } } }));
    const ids = tools.map(() => `c${++n}`);
    for (const [i, [name, args]] of tools.entries()) voice.send(JSON.stringify({ toolCall: { functionCalls: [{ id: ids[i], name, args }] } }));
    const answers = await until(() => { const all = got.flatMap((m) => m.toolResponse?.functionResponses ?? []); const mine = ids.map((id) => all.find((r) => r.id === id)?.response); return mine.every(Boolean) ? mine : null; }, 12_000);
    voice.send(JSON.stringify({ serverContent: { turnComplete: true } }));
    await sleep(300);
    return answers ?? [];
  };
  const drawn = async (title) => (await slide()).elements.filter((e) => e.kind === 'diagram' && (e.spec.title || '').startsWith(title));
  const cells = async (title) => JSON.stringify((await drawn(title)).map((e) => e.spec.rows));
  const texts = async () => (await slide()).elements.filter((e) => e.kind === 'text').map((e) => e.text).join('\n');
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  await say('σχεδίασε έναν πίνακα όταν με τις τιμές 5, 8, 3, 12, 7.', ['organise', { layout: 'table', title: 'x | x²', rows: ['1 | 1'] }]);
  check('an array with the values that were said', await until(async () => (await cells('Πίνακας Α[5]')) === '[[["5","8","3","12","7"]]]'), await cells(''));
  await say('κύκλωσε το 12.', ['plot', { functions: ['y = x^2'] }]);
  check('a ring around 12, no graph', await until(async () => (await drawn('')).length === 1 && (await drawn('Πίνακας'))[0].spec.tint?.some((t) => t.ring && t.col === 3)), await cells(''));
  await say('αντιμετάθεσε το πρώτο με το τέταρτο.', ['as_said', { words: 'αντιμετάθεσε το πρώτο με το τέταρτο' }], ['edit_element', { target: '#1', text: 'x' }]);
  check('two cells change places, once', await until(async () => (await cells('Πίνακας Α[5]')) === '[[["12","8","3","5","7"]]]'), await cells(''));
  await shot('1-array');

  const before = (await slide()).count;
  const [fresh] = await say('νέα διαφάνεια.', ['new_slide', {}]);
  check('a slide is a slide', await until(async () => (await slide()).count === before + 1), `${JSON.stringify(fresh)} ${(await slide()).count}`);
  await say('σχεδίασε μια στιβά με τρία, εφτά, εννέα.', ['visualise', { text: 'οι νόμοι της θερμοδυναμικής' }]);
  await say('κάνε αύξηση στο 5.', ['edit_element', { target: '#1', size: 'bigger' }]);
  check('a stack, and 5 pushed on it', await until(async () => (await drawn('Στοίβα'))[0]?.spec.rows[0][1] === '5' && (await drawn('')).length === 1), await cells(''));
  const [out1] = await say('κάνε απόσβεση.', ['delete_element', { target: '#1' }]);
  check('popped, not deleted, and she is told it is done', await until(async () => (await drawn('Στοίβα'))[0]?.spec.rows[0][1] === '9') && out1?.status === 'done', `${await cells('')} ${JSON.stringify(out1)}`);
  // The model hands the sentence over again in a turn of its own.
  const [again] = await say('', ['as_said', { words: 'κάνε απώθηση' }]);
  check('handed over again, it is not done twice', (await drawn('Στοίβα'))[0]?.spec.rows[0][1] === '9' && again?.status === 'done', `${await cells('')} ${JSON.stringify(again)}`);
  await shot('2-stack');

  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 2);
  await say('φτιάξε ένα πρόγραμμα στη γλώσσα C που εμφανίζει για', ['as_said', { words: 'φτιάξε ένα πρόγραμμα στη γλώσσα C που εμφανίζει για' }]);
  check('a program in ΓΛΩΣΣΑ that greets', await until(async () => /ΠΡΟΓΡΑΜΜΑ[^]*ΓΡΑΨΕ 'Γεια'/.test(await texts())), await texts());
  const [told] = await say('γράψε τη συριακή ένα-σύτηση.', ['as_said', { words: 'γράψε τη σειριακή αναζήτηση' }]);
  check('the sequential search of the book', await until(async () => /Αλγόριθμος Σειριακή_αναζήτηση/.test(await texts())) && told?.status === 'done', await texts());
  await shot('3-programs');
  // A program that takes a while shows as being written, and the flowchart asked for meanwhile waits for it.
  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 3);
  const program = say('γράψε πρόγραμμα για τις θερμοκρασίες τριάντα πόλεων.', ['as_said', { words: 'γράψε πρόγραμμα για τις θερμοκρασίες τριάντα πόλεων' }]);
  check('a long program shows as being written', await page.getByText('Δουλεύω…').first().waitFor({ timeout: 2300 }).then(() => true, () => false) && !/Θερμοκρασίες/.test(await texts()));
  await shot('4-working');
  voice.send(JSON.stringify({ serverContent: { turnComplete: true } }));
  const [chart] = await say('κάνε το διάγραμμα ροής δίπλα.', ['as_said', { words: 'κάνε το διάγραμμα ροής δίπλα' }]);
  await program;
  check('the flowchart of the program that was still being written', await until(async () => /ΠΡΟΓΡΑΜΜΑ Θερμοκρασίες/.test(await texts()) && (await drawn('')).length === 1) && chart?.status === 'done', `${JSON.stringify(chart)} ${await cells('')}`);
  await shot('5-flowchart');
  // Heard well, and she only says that she did not hear: the app does it. Values that were lost are asked for.
  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 4);
  await sleep(2600);
  const [lost] = await say('σχεδίασε μια στοίβα με 3 θα εννέα.', ['as_said', { words: 'σχεδίασε μια στοίβα με 3 στοιχεία' }]);
  check('a stack whose values were lost is asked for again, not made up', /Πείτε τις ξανά/.test(lost?.summary ?? '') && !(await drawn('')).length, `${JSON.stringify(lost)} ${await cells('')}`);
  await sleep(2600);
  await say('σχεδίασε μια στοίβα με 3, 7, 9.');
  check('a command she left undone is carried out by the app', await until(async () => (await drawn('Στοίβα')).length === 1 && (await drawn('Στοίβα'))[0].spec.rows[0][1] === '9'), await cells(''));
  await sleep(1500);
  check('and only once', (await drawn('')).length === 1, await cells(''));
  // Words that came out wrong, and tools picked at random for them.
  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 5);
  await say('βάλε μια άρια στήτα.', ['set_background', { background: 'black' }]);
  await say('βάλε μες το τόκτο.', ['split_board', { how: 'columns', count: 2 }]);
  check('an empty stack and 8 in it, no black board and no columns', await until(async () => (await drawn('Στοίβα'))[0]?.spec.rows[0][1] === '8' && (await slide()).elements.length === 1), JSON.stringify((await slide()).elements.map((e) => e.kind)));
  await sleep(2600);
  const [lostWords] = await say('βάλε το μπαλ τόξο.', ['split_board', { how: 'columns', count: 2 }]);
  check('a sentence nobody could make out changes nothing', /Πείτε το ξανά/.test(lostWords?.summary ?? '') && (await slide()).elements.length === 1, JSON.stringify(lostWords));
  await sleep(2600);
  const [noTimer] = await say('βάλε το μπαλ τόξο.', ['start_timer', { seconds: 600 }]);
  check('no timer nobody asked for', /Πείτε το ξανά/.test(noTimer?.summary ?? ''), JSON.stringify(noTimer));
  // A program of her own in place of the teacher's words.
  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 6);
  await say('γράψε πώς διαβάζουμε έναν πίνακα.', ['as_said', { words: 'γράψε πώς διαβάζουμε έναν πίνακα' }]);
  await until(async () => /Διάβασε Α\[i\]/.test(await texts()));
  await sleep(2600);
  const [below] = await say('γράψε από κάτω και πώς βγαίνουν όλα αυτά στην οθόνη.', ['as_said', { words: 'Για i από 1 μέχρι Ν\n   Γράψε Α[i]\nΤέλος_επανάληψης' }]);
  check('her own program goes below the one there, not over it', await until(async () => { const t = (await slide()).elements.filter((e) => e.kind === 'text'); return t.length === 2 && /Διάβασε/.test(t[0].text) && /Γράψε/.test(t[1].text) && t[1].y > t[0].y; }), `${JSON.stringify(below)} ${await texts()}`);
  await shot('own-program');
  // Misheard, and she would write it into the algorithm.
  await say('νέα διαφάνεια.', ['new_slide', {}]);
  await until(async () => (await slide()).count === before + 7);
  await say('γράψε τον αλγόριθμο της δυαδικής αναζήτησης.', ['as_said', { words: 'γράψε τον αλγόριθμο της δυαδικής αναζήτησης' }]);
  await until(async () => /Δυαδική_αναζήτηση/.test(await texts()));
  await sleep(2600);
  const [beside] = await say('διάβασε δίπλα από ό,τι τη χρησιμοποιούμε.', ['edit_element', { target: '#1', text: 'Αλγόριθμος Δυαδική_αναζήτηση // σε ταξινομημένο πίνακα //' }]);
  check('when it is used goes beside the algorithm, on the same slide', await until(async () => { const t = (await slide()).elements.filter((e) => e.kind === 'text'); return t.length === 2 && /Όσο/.test(t[0].text) && /Χρησιμοποιούμε/.test(t[1].text) && t[1].x > t[0].x + 300; }), `${JSON.stringify(beside)} ${await texts()}`);
  await shot('beside-program');
  check('no page errors', !errors.length, errors.join(' | '));
});
