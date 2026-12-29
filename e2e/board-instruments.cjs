// Undo and redo, selecting several items, and the ruler, protractor and compass: by hand and by
// Lumina's live voice (played by this script).
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'board-instruments');
  fs.mkdirSync(out, { recursive: true });
  const gem = { conn: null, got: [] };
  const wss = new WebSocketServer({ port: 4475 });
  onExit(() => wss.close());
  wss.on('connection', (ws) => {
    gem.conn = ws;
    ws.on('message', (d) => gem.got.push(JSON.parse(String(d))));
  });
  const say = (m) => gem.conn.send(JSON.stringify(m));
  const until = async (find, ms = 12_000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) {
      const hit = await find();
      if (hit) return hit;
    }
    return null;
  };
  const server = await startServer(4175, { GEMINI_LIVE_URL: 'ws://localhost:4475', GEMINI_LIVE_KEY: 'test-key' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Μαθηματικά', language: 'el' }) })).json();
  const state = () =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
      ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
      ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        if (m.type === 'room:state') { ws.close(); resolve(m.room); }
      });
      ws.on('error', reject);
    });
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };
  const items = async () => (await slide()).elements;

  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  onExit(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR', permissions: ['microphone'] });
  await context.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', 'el');
  }, [room.code, teacherToken]);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${server.url}/?role=teacher&room=${room.code}`);
  await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await until(() => gem.got.some((m) => m.setup));
  say({ setupComplete: {} });
  await sleep(700);

  let n = 0;
  const ask = async (words, name, args) => {
    const id = `t${++n}`;
    say({ serverContent: { inputTranscription: { text: words } } });
    await sleep(120);
    say({ toolCall: { functionCalls: [{ id, name, args }] } });
    const r = await until(() => gem.got.flatMap((m) => m.toolResponse?.functionResponses || []).find((x) => x.id === id), 20_000);
    say({ serverContent: { turnComplete: true } });
    await sleep(250);
    return r?.response || {};
  };
  const shot = (name) => page.screenshot({ path: path.join(out, `${name}.png`) });
  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  const k = box.width / 1600;
  const at = (x, y) => [box.x + x * k, box.y + y * k];
  const drag = async (from, to, keys) => {
    if (keys) await page.keyboard.down(keys);
    await page.mouse.move(...at(...from));
    await page.mouse.down();
    await page.mouse.move(...at((from[0] + to[0]) / 2, (from[1] + to[1]) / 2), { steps: 4 });
    await page.mouse.move(...at(...to), { steps: 4 });
    await page.mouse.up();
    if (keys) await page.keyboard.up(keys);
    await sleep(350);
  };
  const box4 = (el) => [Math.min(el.x1, el.x2), Math.min(el.y1, el.y2), Math.abs(el.x2 - el.x1), Math.abs(el.y2 - el.y1)];
  const shapes = async () => (await items()).filter((el) => el.kind === 'shape');
  const near = (a, b, d = 6) => Math.abs(a - b) <= d;

  // ---------- by voice: shapes, then line them up
  await ask('φτιάξε ένα τετράγωνο με το Α', 'add_shape', { shape: 'rect', label: 'Α', position: 'top-left', size: 'small' });
  await ask('κι ένα δεξιά με το Β', 'add_shape', { shape: 'rect', label: 'Β', position: 'right', size: 'small' });
  let all = await items();
  const [a, b] = all.filter((el) => el.kind === 'shape');
  let r = await ask('στοίχισέ τα σε μια σειρά', 'arrange', { how: 'middle' });
  all = await items();
  const after = all.filter((el) => el.kind === 'shape').map(box4);
  check('Lumina lines the shapes up at one height', after.length === 2 && near(after[0][1] + after[0][3] / 2, after[1][1] + after[1][3] / 2, 2), JSON.stringify([r.result ?? r, after]));
  const words = all.filter((el) => el.kind === 'text');
  check('the words went along with their shapes', words.length === 2 && words.every((w, i) => w.y > after[i][1] && w.y < after[i][1] + after[i][3]), JSON.stringify(words.map((w) => w.y)));
  await ask('αναίρεση', 'undo', {});
  await sleep(400);
  const back = (await shapes()).map(box4);
  check('"undo" puts them back', JSON.stringify(back) === JSON.stringify([a, b].map(box4)), JSON.stringify(back));
  await ask('ξανακάνε το', 'redo', {});
  await sleep(400);
  check('"do it again" lines them up again', JSON.stringify((await shapes()).map(box4)) === JSON.stringify(after), JSON.stringify((await shapes()).map(box4)));

  // ---------- by hand: a frame round both, drag, undo, redo
  await page.keyboard.press('v');
  await drag([10, 15], [1590, 885]);
  check('a frame selects both shapes and their words', (await page.getByTestId('chosen').count()) === 4, String(await page.getByTestId('chosen').count()));
  await shot('01-several');
  const start = (await items()).map((el) => el.x ?? el.x1);
  const grab = after[0];
  await drag([grab[0] + 8, grab[1] + 8], [grab[0] + 68, grab[1] + 108]);
  let now = (await items()).map((el) => el.x ?? el.x1);
  check('dragging one takes all four', now.every((x, i) => near(x - start[i], 60, 3)), JSON.stringify([start, now]));
  await page.keyboard.press('Control+z');
  await sleep(500);
  check('one Ctrl+Z puts all four back', (await items()).every((el, i) => near(el.x ?? el.x1, start[i], 1)));
  await page.keyboard.press('Control+Shift+z');
  await sleep(500);
  check('Ctrl+Shift+Z moves them again', (await items()).every((el, i) => near(el.x ?? el.x1, now[i], 1)));
  await page.keyboard.press('Control+c');
  await page.keyboard.press('Control+v');
  await sleep(500);
  check('Ctrl+C, Ctrl+V: four more', (await items()).length === 8, String((await items()).length));
  await page.keyboard.press('Delete');
  await sleep(500);
  check('Delete removes the copies, all at once', (await items()).length === 4);
  await page.getByRole('button', { name: 'Αναίρεση', exact: true }).last().click();
  await sleep(500);
  check('the undo button brings them back', (await items()).length === 8);
  await page.getByRole('button', { name: 'Ακύρωση αναίρεσης', exact: true }).click();
  await sleep(500);
  check('the redo button removes them again', (await items()).length === 4);

  // ---------- the ruler
  r = await ask('βάλε έναν χάρακα', 'instrument', { tool: 'ruler' });
  const ruler = page.getByTestId('instrument-ruler');
  check('Lumina lays a ruler on the board; the slide stays as it was', (await ruler.count()) === 1 && (await items()).length === 4, JSON.stringify(r));
  await page.keyboard.press('p');
  await drag([600, 458], [860, 440]);
  const line = (await items()).find((el) => el.kind === 'stroke');
  check('the pen beside it draws a straight line on its edge', Boolean(line) && line.points.length === 2 && near(line.points[0].y, 450, 2) && near(line.points[1].y, 450, 2), JSON.stringify(line?.points));
  await shot('02-ruler');
  await drag([600, 250], [860, 290]);
  const free = (await items()).filter((el) => el.kind === 'stroke');
  check('away from it the pen is free', free.length === 2 && free[1].points.length > 2, String(free[1]?.points.length));
  r = await ask('στρέψε τον χάρακα 30 μοίρες', 'instrument', { tool: 'ruler', degrees: 30 });
  check('turned by voice', /30°/.test(await ruler.innerText()), await ruler.innerText());
  await ruler.getByRole('slider').focus();
  await page.keyboard.press('ArrowUp');
  check('and by one degree with the arrow keys', /31°/.test(await ruler.innerText()), await ruler.innerText());

  // ---------- the compass and the protractor
  await ask('σχεδίασε έναν κύκλο με ακτίνα 3', 'instrument', { tool: 'compass', units: 3, draw: true });
  const circle = (await shapes()).find((el) => el.shapeType === 'ellipse' && Math.abs(el.x2 - el.x1) > 50);
  check('"a circle with radius 3" has radius 3 squares', Boolean(circle) && near(Math.abs(circle.x2 - circle.x1), 240, 1), JSON.stringify(circle && box4(circle)));
  await shot('03-compass');
  await page.keyboard.press('Control+z');
  await sleep(500);
  check('one undo takes the circle and its middle', !(await shapes()).some((el) => el.shapeType === 'ellipse'));
  await page.getByRole('button', { name: 'Σχήματα', exact: true }).click();
  await page.getByRole('button', { name: 'Μοιρογνωμόνιο', exact: true }).click();
  const pro = page.getByTestId('instrument-protractor');
  check('by hand: the protractor from the shapes menu', (await pro.count()) === 1 && (await page.getByTestId('instrument-compass').count()) === 0);
  await pro.getByRole('button', { name: 'Σχεδίασε τη γωνία' }).click();
  await sleep(500);
  check('it draws the angle with its size', (await items()).some((el) => el.kind === 'text' && el.text === '60°'));
  await shot('04-protractor');
  await pro.getByRole('button', { name: 'Μάζεψέ το' }).click();
  check('and is put away', (await pro.count()) === 0);
  // ---------- what to say: ideas under the slide
  await ask('νέα διαφάνεια', 'new_slide', {});
  const ideas = page.getByTestId('suggestions');
  await until(() => ideas.count(), 15_000);
  check('an empty maths slide shows maths ideas', /άξονες/i.test(await ideas.innerText()), await ideas.innerText());
  const [bar, tools] = [await ideas.boundingBox(), await page.locator('[aria-label="Εργαλεία πίνακα"]').first().boundingBox()];
  const panel = await page.locator('[data-tour="live-dock"]').boundingBox();
  check('they cover neither the toolbar nor the panel', bar.y + bar.height <= tools.y && bar.x >= panel.x + panel.width, JSON.stringify([bar, tools, panel]));
  await shot('05-ideas');
  await ideas.getByRole('button', { name: /άξονες/i }).click();
  const graph = await until(async () => (await items()).find((el) => el.kind === 'diagram' && el.spec.type === 'graph'));
  check('tapping one does it', Boolean(graph));
  await until(() => ideas.count(), 15_000);
  check('then the ideas are about the graph', /παράγωγό της/.test(await ideas.innerText()), await ideas.innerText().catch(() => 'none'));
  await shot('06-next-ideas');
  await ideas.getByRole('button', { name: 'Απόκρυψη των ιδεών' }).click();
  check('they can be put away', (await ideas.count()) === 0);
  await page.getByTestId('open-voice-help').click();
  await page.getByText('Εμφάνιση ιδεών κάτω από τη διαφάνεια').click();
  await page.getByTestId('voice-cheatsheet-close').click();
  check('and brought back from the list of commands', (await ideas.count()) === 1);

  // ---------- a solution hidden, a wide copy
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε και λύσε', 'write_formula', { latex: '\\begin{aligned} x^2 - 5x + 6 &= 0 \\\\ (x-2)(x-3) &= 0 \\\\ x &= 2 \\quad \\text{ή} \\quad x = 3 \\end{aligned}', label: 'Εξίσωση δευτέρου βαθμού' });
  await ask('κρύψε τη λύση', 'cover', { target: 'new' });
  const hidden = await until(async () => (await page.getByTestId('cover').count()) && page.getByTestId('cover').boundingBox());
  // The formula as it is really drawn, not as it was estimated.
  const drawn = await page.locator('.katex-html').first().evaluate((el) => { const rs = [...el.querySelectorAll('.mord,.mrel')].map((x) => x.getBoundingClientRect()).filter((r) => r.width); return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)) }; });
  check('the question shows, the whole solution is under the cover', hidden && hidden.y > drawn.top + 12 && hidden.y < drawn.top + (drawn.bottom - drawn.top) * 0.45 && hidden.x <= drawn.left && hidden.x + hidden.width >= drawn.right && hidden.y + hidden.height >= drawn.bottom - 2, JSON.stringify([hidden, drawn]));
  await shot('07-solution');
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('σχεδίασε την x στο τετράγωνο', 'plot', { expressions: ['x^2'] });
  await ask('κάνε ένα αντίγραφο δίπλα', 'copy_element', { target: 'new' });
  await sleep(500);
  const two = (await items()).filter((el) => el.kind === 'diagram').sort((x, y) => x.x - y.x);
  check('a copy stands beside the first, not on it', two.length === 2 && two[0].x + two[0].width <= two[1].x && two[1].x + two[1].width <= 1600, JSON.stringify(two.map((el) => [el.x, el.y, el.width, el.height])));
  await shot('08-copy');

  // ---------- the AI picks "a picture" or "a diagram": what is exact is drawn exactly, without asking it
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('σχεδίασε έναν κύκλο με ακτίνα 3', 'visualise', { text: 'κύκλος με ακτίνα 3' });
  const round = await until(async () => (await items()).find((el) => el.kind === 'shape'));
  check('a circle of radius 3 is three squares wide each way', Boolean(round) && near(box4(round)[2], 240, 2) && near(box4(round)[3], 240, 2), JSON.stringify(round));
  // Two more at once, while the compass is still in sight: each beside the others.
  await ask('σχεδίασε έναν κύκλο με ακτίνα 2', 'instrument', { tool: 'compass', units: 2, draw: true });
  await ask('κάνε μια γωνία 60 μοιρών', 'instrument', { tool: 'protractor', degrees: 60, draw: true });
  await sleep(500);
  const three = (await items()).filter((el) => el.kind === 'shape').map(box4).filter((q) => q[2] > 20 || q[3] > 20);
  const [big, small, ...sides] = three;
  const angle = [Math.min(...sides.map((q) => q[0])), Math.min(...sides.map((q) => q[1])), Math.max(...sides.map((q) => q[0] + q[2])), Math.max(...sides.map((q) => q[1] + q[3]))];
  const apart = (p, q) => p[0] >= q[2] || q[0] >= p[2] || p[1] >= q[3] || q[1] >= p[3];
  const ends = ([x, y, w, h]) => [x, y, x + w, y + h];
  check('two circles and an angle stand beside each other', sides.length === 2 && near(small[2], 160, 2) && apart(ends(big), ends(small)) && apart(ends(big), angle) && apart(ends(small), angle), JSON.stringify(three));
  await ask('βάλε στον άξονα των αριθμών το μείον δύο και το τρία', 'draw_diagram', { text: 'βάλε στον άξονα των αριθμών το μείον δύο και το τρία' });
  check('the compass has gone away by itself', Boolean(await until(async () => !(await page.getByTestId('instrument-compass').count()), 6000)));
  const onLine = await until(async () => (await items()).find((el) => el.kind === 'diagram'));
  check('the numbers are on the number line', JSON.stringify(onLine?.spec.points?.map((q) => q.at)) === '[-2,3]', JSON.stringify(onLine?.spec));
  await shot('08-exact');

  // ---------- words and a formula on one line: drawn to the last letter
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε', 'write_on_board', { text: '$r=3$, δηλαδή η απόσταση από το κέντρο ΩΩ' });
  await sleep(1500);
  await shot('09-mixed-line');
  // It ends in two letters that are the same: the last one is as wide as the one before it, in what is seen.
  const board = await page.locator('canvas').first().boundingBox();
  const seen = (await page.screenshot({ clip: { x: board.x, y: board.y + 10, width: board.width * 0.75, height: board.height * 0.35 } })).toString('base64');
  const letters = await page.evaluate(async (png) => {
    const img = new Image();
    img.src = `data:image/png;base64,${png}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').drawImage(img, 0, 0);
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const dark = new Set();
    for (let i = 0; i < data.length; i += 4) if (data[i] < 110 && data[i + 1] < 110) dark.add((i / 4) % c.width);
    const runs = [];
    for (const x of [...dark].sort((a, b) => a - b)) { const run = runs[runs.length - 1]; if (run && x - run[1] <= 1) run[1] = x; else runs.push([x, x]); }
    return runs.map(([a, b]) => b - a + 1);
  }, seen);
  check('a line of words and a formula is drawn to its last letter', letters.length > 20 && letters.at(-1) > 6 && Math.abs(letters.at(-1) - letters.at(-2)) <= 2, JSON.stringify(letters));

  // ---------- the slide in parts, each filled from its top
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('χώρισε τον πίνακα στα δύο με τίτλους Θεωρία και Ασκήσεις', 'split_board', { how: 'columns', count: 2, columns: ['Θεωρία', 'Ασκήσεις'] });
  await sleep(300);
  const parts = await items();
  const [cut, heads] = [parts.filter((el) => el.kind === 'shape'), parts.filter((el) => el.kind === 'text')];
  check('the board is divided in the middle, with a heading over each part', cut.length === 1 && cut[0].x1 === 800 && cut[0].x2 === 800 && heads.length === 2 && heads[0].x < 800 && heads[1].x > 800, JSON.stringify(parts));
  await ask('γράψε δεξιά', 'write_on_board', { text: 'Να βρεθεί η παράγωγος της συνάρτησης στο σημείο που η γραφική της παράσταση τέμνει τον άξονα', position: 'right' });
  await ask('γράψε δεξιά', 'write_on_board', { text: 'Δεύτερη άσκηση', position: 'right' });
  await ask('γράψε αριστερά', 'write_formula', { text: 'παράγωγος', latex: "f'(x) = \\lim_{h \\to 0} \\frac{f(x+h)-f(x)}{h}", position: 'left' });
  await sleep(500);
  const filled = (await items()).filter((el) => !parts.some((p) => p.id === el.id));
  await shot('10-parts');
  const [long, second, formula] = filled;
  const wide = (el) => Math.max(...el.text.split('\n').map((l) => l.length)) * el.fontSize * 0.56;
  check('what is written on the right starts under its heading and stays in its part', filled.length === 3 && long.x > 800 && long.x + wide(long) < 1600 && long.y > heads[1].y + 30 && long.y < 200, JSON.stringify(filled));
  check('the next line goes under it, and the left part is filled on its own', second?.x === long?.x && second.y > long.y + 30 && formula?.x < 200 && formula.y < 200, JSON.stringify(filled));
  await ask('αναίρεση', 'undo', {});
  await sleep(300);
  check('undo takes back only the last thing', (await items()).length === parts.length + 2, String((await items()).length));
  check('no errors on the page', errors.length === 0, errors.join(' | '));
});
