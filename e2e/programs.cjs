// An informatics lesson in Greek on a touch board of 1920 × 1080: programs with their steps set in, run, traced, changed by hand and by voice.
// The AI is a stand-in (fake-ai.mjs).
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));
const SPEECH = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
  };
};

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'programs');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4157, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Πληροφορική', background: 'white', language: 'el' }) })).json();
  const state = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { ws.close(); resolve(m.room); } });
    ws.on('error', reject);
  });
  const until = async (find, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const hit = await find(); if (hit) return hit; }
    return null;
  };
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  onExit(() => browser.close());
  const errors = [];
  const open = async (url, teacher, size) => {
    const context = await browser.newContext({ viewport: size, hasTouch: true, locale: 'el-GR', permissions: ['microphone'] });
    await context.addInitScript(([c, tok]) => {
      if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      for (const [k, v] of [['luminaboard:teacher-checklist-dismissed', '1'], ['luminaboard:tour-seen:live-walkthrough-v1', '1'], ['lumina.lang', 'el'], ['lumina.speechLang', 'el-GR'], ['lumina.realtimeAuto', '0']]) localStorage.setItem(k, v);
    }, [room.code, teacher ? teacherToken : '']);
    await context.addInitScript(SPEECH);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(server.url + url);
    return page;
  };
  const page = await open(`/?role=teacher&room=${room.code}`, true, { width: 1920, height: 1080 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  /** A room takes 30 commands a minute, so a longer lesson waits for its turn. */
  const sent = [];
  const say = async (words) => {
    if (sent.length >= 28) await sleep(Math.max(0, sent[sent.length - 28] + 61_000 - Date.now()));
    sent.push(Date.now());
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const items = async () => (await slide()).elements;
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });

  const box = (e) => (e.kind === 'shape' ? { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) } : { x: e.x, y: e.y, w: e.width ?? Math.max(...(e.text || '').split('\n').map((l) => l.length)) * (e.fontSize || 20) * 0.45, h: e.height ?? (e.text || '').split('\n').length * (e.fontSize || 20) * 1.25 });
  const over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 6 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 6;
  const inSight = (e) => { const b = box(e); return b.x >= 0 && b.y >= 0 && b.x + b.w <= 1600 && b.y + b.h <= 900 && !over(b, { x: 0, y: 806, w: 596, h: 94 }); };
  /** Everything on the slide in sight and nothing on top of anything else. */
  const tidy = (all) => all.every(inSight) && all.every((a, i) => all.slice(i + 1).every((b) => !over(box(a), box(b))));
  const told = (all) => JSON.stringify(all.map((e) => [e.text || e.shapeType || e.kind, box(e)]));
  const once = (find) => until(async () => { const all = await items(); return find(all) ? all : null; });

  const programs = (all) => all.filter((e) => e.code);
  const clean = async () => { await say('πήγαινε σε νέα διαφάνεια'); await once((all) => all.length === 0); };
  const tap = async (id) => { const b = page.locator(`[data-testid="${id}"]`); const size = await b.boundingBox(); await b.tap(); return size; };
  const choose = async (el) => {
    await page.keyboard.press('Escape'); await page.keyboard.press('v');
    const b = await page.locator('[data-board-surface]').first().boundingBox(), k = b.width / 1600;
    await page.touchscreen.tap(b.x + (el.x + 40) * k, b.y + (el.y + el.fontSize * 0.7) * k);
    await sleep(300);
  };

  await say('γράψε έναν αλγόριθμο που βρίσκει το άθροισμα των αριθμών από το 1 ως το 100');
  let all = await once((list) => programs(list).length === 1);
  const sum = programs(all || [])[0];
  check('an algorithm is written at once, its steps set in, large enough for a class', /\n {3}Για i από 1 μέχρι 100\n {6}Σ ← Σ \+ i\n/.test(sum?.text) && sum.fontSize >= 24, JSON.stringify(sum));
  await shot('1-algorithm');

  await choose(sum);
  const run = await tap('program-run');
  check('its buttons are large enough for a finger', run && run.width >= 44 && run.height >= 44, JSON.stringify(run));
  all = await once((list) => list.some((e) => /5050/.test(e.text || '')));
  check('one touch runs it and writes what it shows', Boolean(all), told(await items()));
  await choose(sum);
  await tap('program-table');
  all = await once((list) => list.some((e) => e.kind === 'diagram' && /5050/.test(JSON.stringify(e.spec))));
  check('one touch writes the table of values beside it, in sight', all && tidy(all), told(all || await items()));
  await shot('2-table');

  await clean();
  await say('γράψε τον αλγόριθμο της φυσαλίδας');
  await once((list) => programs(list).length === 1);
  await shot('3-bubble');
  await say('κάνε τον πίνακα τιμών');
  all = await once((list) => list.length === 2);
  check('the bubble sort and its table of values fit one slide', all && tidy(all), told(all || await items()));
  await shot('4-bubble-table');

  await clean();
  await say('γράψε έναν αλγόριθμο που ελέγχει αν ο μαθητής περνάει το μάθημα');
  all = await once((list) => programs(list).length === 1);
  const passes = programs(all || [])[0];
  check('a program of the AI that does not run is written again before the class sees it', /\n {3}Τέλος_αν\n/.test(passes?.text), passes?.text);
  await say('άλλαξε το 10 σε 9.5');
  all = await once((list) => /β >= 9\.5/.test(programs(list)[0]?.text));
  check('a number of it changes by voice, in its place', all && all.length === 1 && all[0].id === passes.id, told(await items()));
  await choose(programs(await items())[0]);
  await tap('edit-text');
  const editor = page.locator('textarea[data-testid="text-editor"], [data-board-surface] textarea').first();
  await editor.press('Control+End');
  await editor.press('Enter');
  await editor.pressSequentially('! τέλος');
  await shot('5-editor');
  await page.keyboard.press('Control+Enter');
  all = await once((list) => /! τέλος/.test(programs(list)[0]?.text));
  check('it is changed by hand, line by line', all && /\n {3}Τέλος_αν\nΤέλος Βαθμός\n/.test(programs(all)[0].text), told(await items()));
  await choose(programs(await items())[0]);
  await tap('program-lab');
  await page.getByText(/Αποσφαλμάτωση|Βήμα|Εκτέλεση/).first().waitFor({ timeout: 8000 }).catch(() => {});
  await sleep(700);
  const lab = await (await state()).pinnedWidgets.find((w) => /lab:glossa/.test(w.artifactId));
  check('one touch takes it to the ΓΛΩΣΣΑ laboratory', Boolean(lab), JSON.stringify(lab));
  await page.getByRole('button', { name: 'Εκτέλεση του προγράμματος' }).tap();
  await sleep(500);
  await shot('6-lab');

  await clean();
  await say('σχεδίασε μια στοίβα με τα στοιχεία 5, 7, 2');
  await once((list) => list.length === 1);
  await say('κάνε ώθηση το 9');
  const pushed = await once((list) => list.length === 1 && list[0].spec?.rows?.length === 4);
  check('a push goes on top of the stack that is drawn', pushed && pushed[0].spec.rows[0][1] === '9', JSON.stringify((await items()).map((e) => e.spec?.rows)));
  await shot('7-push');
  await say('κάνε απώθηση');
  check('a pop takes it off again', Boolean(await once((list) => list.length === 1 && list[0].spec?.rows?.length === 3)), JSON.stringify((await items()).map((e) => e.spec?.rows)));
  await say('σχεδίασε έναν πίνακα με πέντε θέσεις και τιμές 3, 8, 1, 9, 4');
  all = await once((list) => list.length === 2);
  check('a stack and an array are drawn as cells', all && tidy(all) && !/bar/.test(JSON.stringify(all.map((e) => e.spec?.type))), told(all || await items()));
  await shot('7-cells');
  await clean();
  await say('γράψε τη σύνταξη της εντολής Αν');
  await once((list) => list.length === 1);
  await say('γράψε ένα παράδειγμα δίπλα');
  all = await once((list) => list.length === 2);
  check('an example beside the syntax keeps a clear gap', all && tidy(all) && all[1].x - (all[0].x + Math.max(...all[0].text.split('\n').map((l) => l.length)) * all[0].fontSize * 0.6) >= 40, told(all || await items()));
  await shot('7-beside');
  await say('αναίρεση');
  await once((list) => list.length === 1);
  await say('γράψε ένα παράδειγμα από κάτω');
  all = await once((list) => list.length === 2);
  check('an example asked for underneath stands under the syntax', all && tidy(all) && all[1].y > all[0].y + 100, told(all || await items()));
  await shot('7-under');
  await clean();
  await say('γράψε Άσκηση: να γραφεί αλγόριθμος που διαβάζει δέκα αριθμούς και εμφανίζει τον μεγαλύτερο από αυτούς και τη θέση του');
  await once((list) => list.length === 1);
  await say('γράψε τον αλγόριθμο της σειριακής αναζήτησης');
  all = await once((list) => list.length === 2);
  const [words, code] = all ? [box(all[0]), box(all[1])] : [];
  check('a program under an exercise keeps clear of its last line', all && tidy(all) && (code.y >= words.y + words.h + 18 || code.x >= words.x + words.w || code.x + code.w <= words.x), told(all || await items()));
  await shot('7-exercise');
  await clean();
  const drawing = async (kind, values) => { const d = await once((list) => list.some((e) => e.kind === 'diagram' && e.spec.type === 'nodes' && e.spec.kind === kind && e.spec.data.join() === values)); return d || items(); };
  const drawn = (list, n) => list.length === 1 && list[0].kind === 'diagram' && list[0].layout.prims.filter((p) => p.t === 'ellipse' || (p.t === 'rect' && p.fill === '#dbeafe')).length === n;
  const look = (list) => JSON.stringify(list.map((e) => [e.kind, e.spec]));
  await say('σχεδίασε μια συνδεδεμένη λίστα με 5, 8, 12');
  await drawing('list', '5,8,12');
  await say('βάλε τον κόμβο 10 ανάμεσα στο 8 και στο 12');
  let nodes = await drawing('list', '5,8,10,12');
  check('a node goes between two others of the linked list', drawn(nodes, 4), look(nodes));
  await shot('7-list');
  await clean();
  await say('σχεδίασε ένα δυαδικό δέντρο αναζήτησης με τις τιμές 50, 30, 70, 20, 40');
  await drawing('searchtree', '50,30,70,20,40');
  await say('βάλε το 60 στο δέντρο');
  await drawing('searchtree', '50,30,70,20,40,60');
  await say('διάγραψε το 30');
  nodes = await drawing('searchtree', '50,40,70,20,60');
  check('the search tree takes a value in and gives one out', drawn(nodes, 5), look(nodes));
  await shot('7-tree');
  await clean();
  await say('σχεδίασε έναν δισδιάστατο πίνακα με τις τιμές 1, 2, 3 και 4, 5, 6');
  const grid = await once((list) => list.length === 1);
  check('a table of two dimensions has a row for each group', grid && JSON.stringify(grid[0].spec.rows) === '[["1","1","2","3"],["2","4","5","6"]]', look(grid || await items()));
  await shot('7-grid');
  await clean();
  await say('γράψε έναν αλγόριθμο που βρίσκει τον μεγαλύτερο από τρεις αριθμούς');
  await once((list) => programs(list).length === 1);
  await say('κάνε το διάγραμμα ροής');
  let flow = await once((list) => list.length === 2), chart = flow?.find((e) => e.kind === 'diagram');
  check('the flowchart is drawn from the program itself, beside it', chart?.spec.type === 'programchart' && tidy(flow) && chart.x > flow.find((e) => e.code).x + 300 && chart.layout.prims.filter((p) => p.t === 'poly' && p.pts[0][0] === p.pts[2][0]).length === 2, look(flow || await items()));
  await shot('7-flow');
  await clean();
  await say('σχεδίασε το διάγραμμα ροής της φυσαλίδας');
  flow = await once((list) => list.length === 1);
  check('the flowchart of a classic algorithm by its name', flow?.[0].spec.type === 'programchart' && tidy(flow), look(flow || await items()));
  await shot('7-flow-bubble');
  await clean();
  await say('γράψε τη συγχώνευση δύο πινάκων');
  flow = await once((list) => programs(list).length === 1);
  const merged = flow?.[0], foot = await page.evaluate(() => { const b = document.querySelector('[data-board-surface]').getBoundingClientRect(), p = document.querySelector('[data-live-panel]').getBoundingClientRect(); return { top: ((p.top - b.top) * 900) / b.height, right: ((p.right - b.left) * 1600) / b.width }; });
  check('a very long program stands clear of the live panel, all of it on the board', merged && merged.y + merged.text.split('\n').length * merged.fontSize * 1.32 <= 896 && (merged.x >= foot.right || merged.y + merged.text.split('\n').length * merged.fontSize * 1.32 <= foot.top), JSON.stringify([merged, foot]));
  await shot('7-merge');
  await clean();
  await say('γράψε σημειώσεις για τα υποπρογράμματα');
  const notes = await once((list) => programs(list).length === 1 && list.length === 5), fn = notes && programs(notes)[0];
  check('a program inside the notes keeps its lines and colours, and what ΓΛΩΣΣΑ does not have is asked for again', fn && /\n {3}Εμβαδόν ← α \* β\n/.test(fn.text) && tidy(notes) && !notes.some((e) => /ΕΠΙΣΤΡΕΨΕ/.test(e.text)), told(notes || await items()));
  await shot('7-notes');
  await clean();
  await say('γράψε σημειώσεις για τις δομές επανάληψης');
  const loops = await once((list) => programs(list).length === 2 && list.length === 8), whole = loops && programs(loops)[1];
  check('the form of a command sent as a formula is a program, and a program stays in one piece', whole && /^Όσο συνθήκη επανάλαβε\n {3}εντολές\n/.test(programs(loops)[0].text) && /^ΠΡΟΓΡΑΜΜΑ ΓΙΝΟΜΕΝΑ\n[^]*ΓΡΑΨΕ i \* j[^]*ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ$/.test(whole.text) && tidy(loops), told(loops || await items()));
  await page.waitForTimeout(400);
  const lowest = await page.evaluate(() => { const b = document.querySelector('[data-board-surface]').getBoundingClientRect(); return Math.max(...[...document.querySelectorAll('.katex-display .katex-html > span')].map((e) => ((e.getBoundingClientRect().bottom - b.top) * 900) / b.height)); });
  const under = loops?.find((e) => /^Ισχύουν/.test(e.text || ''));
  check('lines of a formula one under the other end above what follows', under && lowest > 0 && lowest <= under.y && under.x < 400, JSON.stringify([lowest, under?.x, under?.y]));
  await shot('7-loops');
  await clean();
  await say('βάλε μαύρο φόντο');
  await say('γράψε τη δομή επιλογής');
  await once((list) => programs(list).length === 1);
  const forms = programs(await items())[0], corner = await page.evaluate(() => { const b = document.querySelector('[data-board-surface]').getBoundingClientRect(), p = document.querySelector('[data-live-panel]').getBoundingClientRect(); return { top: ((p.top - b.top) / b.width) * 1600, right: ((p.right - b.left) / b.width) * 1600 }; });
  check('a long program ends above the live panel, or stands beside it', forms.x >= corner.right || forms.y + forms.text.split('\n').length * forms.fontSize * 1.32 <= corner.top, JSON.stringify([forms, corner]));
  check('it is light on the chalkboard', (await slide()).background === 'chalkboard' && /^#f/i.test(forms.color), forms.color);
  await say('γράψε τη διαφορά ανάμεσα στο Όσο και στο Μέχρις ότου');
  await sleep(600);
  await shot('8-chalkboard');
  await clean();
  await say('βάλε λευκό φόντο');
  await say('φτιάξε ένα πρόγραμμα σε γλώσσα που εμφανίζει γεια');
  const hi = await once((list) => programs(list).length === 1);
  check('a program that says hello is written at once', hi && /ΓΡΑΨΕ 'Γεια'/.test(programs(hi)[0].text), JSON.stringify(await items()));
  await clean();
  await say('γράψε σε γλώσσα ένα πρόγραμμα για το ταμείο ενός σινεμά');
  const cinema = await once((list) => programs(list).length === 1), made = cinema && programs(cinema)[0].text;
  check('its variables are named after the problem, its words are in capitals, money is a real number', made && /ΠΡΑΓΜΑΤΙΚΕΣ: τιμή, εισπράξεις/.test(made) && /ΑΝ ηλικία < 12 ΤΟΤΕ/.test(made) && /εισπράξεις ← εισπράξεις \+ τιμή/.test(made) && !/Τέλος_|Σ ←/.test(made), made);
  await shot('9-names');
  await clean();
  const emptyOne = (await slide()).id;
  await say('φτιάξε πρόγραμμα σε γλώσσα που διαβάζει τις πωλήσεις 10 καταστημάτων για 12 μήνες και εμφανίζει το καλύτερο κατάστημα');
  await until(async () => (await state()).pages.some((p) => p.elements.some((e) => /Πωλήσεις_καταστημάτων/.test(e.text || ''))));
  await sleep(400);
  const shops = programs(await items())[0], rows = shops?.text.split('\n') ?? [], foot2 = await page.evaluate(() => { const b = document.querySelector('[data-board-surface]').getBoundingClientRect(), p = document.querySelector('[data-live-panel]').getBoundingClientRect(); return ((p.right - b.left) * 1600) / b.width; });
  check('the longest program stays on its empty slide, clear of the live panel, all of it on the board', shops && (await slide()).id === emptyOne && shops.x >= foot2 && shops.y + rows.length * shops.fontSize * 1.32 <= 900 && shops.x + Math.max(...rows.map((l) => l.length)) * shops.fontSize * 0.6 <= 1600 && shops.fontSize >= 16, JSON.stringify([shops, foot2, emptyOne]));
  const card = await toasts.last().boundingBox(), board = await page.locator('[data-board-surface]').first().boundingBox(), panelTop_ = await page.evaluate(() => document.querySelector('[data-live-panel]').getBoundingClientRect().top);
  check('the card of Lumina stands beside it, over the live panel, not on its last lines', card && card.x >= 0 && card.x + card.width <= board.x + (shops.x * board.width) / 1600 && card.y + card.height <= panelTop_, JSON.stringify([card, panelTop_]));
  await shot('9-longest');
  check('no page errors', !errors.length, errors.join(' | '));
});
