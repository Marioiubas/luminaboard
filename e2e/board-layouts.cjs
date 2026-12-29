// Tables, charts, covers, copies, dice: by Lumina's live voice (played by this script) and by hand
// from the Insert menu. What it guards: laid out without overlaps, changed in place, students do not
// see through a cover, and every step can be undone.
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'board-layouts');
  fs.mkdirSync(out, { recursive: true });
  const gem = { conn: null, got: [] };
  const wss = new WebSocketServer({ port: 4474 });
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
  const server = await startServer(4174, { GEMINI_LIVE_URL: 'ws://localhost:4474', GEMINI_LIVE_KEY: 'test-key' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Βιολογία', language: 'el' }) })).json();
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
  const cells = (el) => JSON.stringify(el?.spec ?? '');

  // ---- a table, and one more row in the same one
  let r = await ask('Λούμινα, κάνε έναν πίνακα που να συγκρίνει τη μίτωση με τη μείωση', 'organise', { layout: 'table', title: 'Μίτωση και μείωση', columns: ['', 'Μίτωση', 'Μείωση'], rows: ['Διαιρέσεις | 1 | 2', 'Κύτταρα | 2 διπλοειδή | 4 απλοειδή'] });
  let els = await items();
  check(r.status === 'done' && els.length === 1 && els[0].spec.type === 'table' && els[0].style === 'clean', `a comparison is a table (${r.summary})`);
  check(els[0].spec.head.join() === ',Μίτωση,Μείωση', 'each name over its own column');
  check(Math.abs(els[0].x + els[0].width / 2 - 800) < 60, 'in the middle of the board');
  r = await ask('πρόσθεσε και μια γραμμή για τον σκοπό', 'organise', { add: true, rows: ['Σκοπός | ανάπτυξη | αναπαραγωγή'] });
  els = await items();
  check(els.length === 1 && /Διαιρέσεις/.test(cells(els[0])) && /αναπαραγωγή/.test(cells(els[0])), `«πρόσθεσε γραμμή» changes that table (${r.summary})`);
  await shot('1-table');
  r = await ask('χρωμάτισε πράσινη την πρώτη στήλη', 'organise', { cells: 'column 1', color: 'green' });
  await ask('και κόκκινη τη γραμμή με τα κύτταρα', 'organise', { target: 'it', cells: 'row Κύτταρα', color: 'red' });
  els = await items();
  check(r.status === 'done' && els.length === 1 && JSON.stringify(els[0].spec.tint) === JSON.stringify([{ col: 0, color: 'green' }, { row: 2, color: 'red' }]) && /αναπαραγωγή/.test(cells(els[0])), `a column and a row of that table take their colours (${r.summary})`);
  await shot('1-table-coloured');

  // ---- covered, shown to the class only when the teacher wants
  r = await ask('κρύψε τον πίνακα', 'cover', { target: 'it' });
  els = await items();
  check(r.status === 'done' && els.filter((e) => e.cover).length === 1, `the table is covered (${r.summary})`);
  const student = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'el-GR' })).newPage();
  student.on('pageerror', (e) => errors.push(`student: ${e.message}`));
  await student.goto(`${server.url}/?role=student&room=${room.code}&name=${encodeURIComponent('Μαρία')}`);
  const nameBox = student.getByPlaceholder(/όνομα/i).first();
  if (await nameBox.isVisible().catch(() => false)) { await nameBox.fill('Μαρία'); await student.keyboard.press('Enter'); }
  const veil = student.locator('[data-testid="cover"]');
  await veil.first().waitFor({ timeout: 10_000 }).catch(() => {});
  check((await veil.count()) === 1 && (await veil.getByRole('button').count()) === 0, 'students see the cover and cannot lift it');
  await student.screenshot({ path: path.join(out, '2-student-covered.png') });
  await shot('2-covered');
  await page.locator('[data-testid="cover"]').getByRole('button').click();
  check(await until(async () => !(await items()).some((e) => e.cover)), 'the teacher lifts it from the board');
  await ask('κρύψε το κάτω μισό', 'cover', { position: 'bottom' });
  await ask('κρύψε και το πάνω μισό', 'cover', { position: 'top' });
  await ask('δείξε το επόμενο', 'uncover', { which: 'next' });
  els = await items();
  check(els.filter((e) => e.cover).length === 1 && els.find((e) => e.cover).y1 === 450, '«δείξε το επόμενο» lifts the top one first');
  await ask('αποκάλυψέ τα όλα', 'uncover', {});
  check(!(await items()).some((e) => e.cover), 'all shown');

  // ---- charts, a number line, a concept map
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('ραβδόγραμμα με τους βαθμούς', 'organise', { layout: 'bar_chart', title: 'Βαθμοί', columns: ['Τμήμα', 'Μέσος όρος'], rows: ['Α1 | 14,5', 'Α2 | 16', 'Α3 | 12,8'] });
  r = await ask('το διάστημα από το μείον 2 ως το 3', 'organise', { layout: 'number_line', rows: ['(-2, 3]'] });
  els = await items();
  check(els.length === 2 && els[0].y + els[0].height <= els[1].y + 2 || els[0].x + els[0].width <= els[1].x + 2 || els[1].y + els[1].height <= els[0].y + 2 || els[1].x + els[1].width <= els[0].x + 2, `a chart and a number line side by side (${r.summary})`);
  await shot('3-chart');
  r = await ask('ραβδόγραμμα χωρίς αριθμούς', 'organise', { layout: 'bar_chart', rows: ['Αθήνα | πολλοί'] });
  check(r.status !== 'done' && /αριθμό|number/i.test(JSON.stringify(r)), `no numbers, no chart, and she says why (${JSON.stringify(r).slice(0, 160)})`);

  // ---- a shape, two copies, a frame, everything but one gone
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('σχεδίασε ένα κουτί που να γράφει m', 'add_shape', { shape: 'rect', label: 'm' });
  r = await ask('κάνε δύο αντίγραφα', 'copy_element', { target: 'it', count: 2 });
  els = await items();
  check(els.filter((e) => e.kind === 'shape').length === 3 && els.filter((e) => e.kind === 'text').length === 3, `two copies, each with its letter (${r.summary}; ${els.length} items)`);
  await ask('σημείωσε τα δεδομένα', 'organise', { layout: 'table', columns: ['Δεδομένα', 'Ζητούμενα'], rows: ['$m = 2\\,\\text{kg}$ | $a = ?$', '$F = \\frac{10}{2}\\,\\text{N}$ | $\\upsilon = ?$'] });
  await ask('γράψε: Νόμος του Νεύτωνα', 'write_on_board', { text: 'Νόμος του Νεύτωνα' });
  await ask('κύκλωσέ το', 'highlight_element', { target: 'new', style: 'circle' });
  await ask('ρίξε δύο ζάρια', 'chance', { chance: 'dice', count: 2 });
  await ask('ρίξε ένα ζάρι χίλιες φορές', 'chance', { chance: 'dice', times: 1000 });
  els = await items();
  check(els.some((e) => e.shapeType === 'ellipse' && !e.fillColor) && els.some((e) => /[⚀-⚅] [⚀-⚅]/.test(e.text || '')), 'circled, and two dice on the board');
  const rolls = els.find((e) => e.spec?.type === 'chart');
  check(rolls && rolls.spec.series[0].values.reduce((a, b) => a + b, 0) === 1000, 'a thousand throws as a chart of six bars');
  await shot('4-items');

  // ---- a lever to scale, then a full slide: the next line goes where it can be read
  await ask('νέα διαφάνεια', 'new_slide', {});
  r = await ask('σχεδίασε έναν μοχλό σε ισορροπία', 'draw_diagram', { text: 'μοχλός σε ισορροπία με φορτίο 20 N και δύναμη 5 N' });
  els = await items();
  check(els[0]?.spec.type === 'scene' && els[0].spec.panels[0].parts.some((p) => p.kind === 'pivot'), `the lever turns on a pivot (${r.summary})`);
  await shot('5-lever');
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε την ταχύτητα', 'write_on_board', { text: 'Ταχύτητα: υ(t) = 4 + 2t (m/s)' });
  await ask('γράψε το διάστημα', 'write_formula', { text: 'S', latex: 'S = \\int_{0}^{3} (4 + 2t)\\,dt', label: 'Διάστημα' });
  await ask('υπολόγισέ το', 'calculate', { expr: '4*3+3^2', label: 'S', unit: 'm', onBoard: true });
  await ask('σχεδίασε την y = x² - 4x + 3', 'plot', { functions: ['x^2-4*x+3'] });
  r = await ask('γράψε από κάτω ποια είναι τα σημεία τομής με τον άξονα x', 'write_on_board', { text: 'Σημεία τομής με τον άξονα x: x = 1 και x = 3' });
  const last = (await items()).find((e) => /Σημεία τομής/.test(e.text || ''));
  check(last && !(last.x < 620 && last.y + last.fontSize * 1.3 > 780), `the line is not behind the live panel (${JSON.stringify(last && [last.x, last.y])})`);
  await shot('5-full-slide');
  // The slide of the live test: longer lines at the top, a graph under them down to the edge.
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε την ταχύτητα', 'write_on_board', { text: 'Το σώμα έχει ταχύτητα υ(t) = 4 + 2t (m/s)' });
  await ask('γράψε τι είναι', 'write_on_board', { text: 'Το διάστημα είναι το ολοκλήρωμα της ταχύτητας:\nS = ∫₀³ υ(t) dt' });
  await ask('γράψε το διάστημα', 'write_formula', { text: 'S', latex: 'S = \\int_0^3 (4 + 2t)\\,dt = \\left[4t + t^2\\right]_0^3 = 12 + 9 = 21\\,\\text{m}' });
  await ask('σχεδίασε την y = x² - 4x + 3', 'plot', { functions: ['x^2-4*x+3'] });
  await ask('γράψε από κάτω τα σημεία τομής με τον άξονα x', 'write_on_board', { text: 'Σημεία τομής με τον άξονα x: x = 1 και x = 3' });
  els = await items();
  const answer = els.find((e) => /Σημεία τομής/.test(e.text || ''));
  const first = els.find((e) => /Το σώμα/.test(e.text || ''));
  check(answer && (!first || answer.y > first.y), `the answer is not written over what came before it (${JSON.stringify(answer && [answer.x, answer.y, answer.fontSize])})`);
  await shot('5-answer');
  // A tall sum over the graph: the answer about the graph stands beside the graph, not beside the sum.
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε το διάστημα', 'write_formula', { text: 's', latex: '\\begin{aligned} s &= \\int_0^3 (4+2t)\\,dt \\\\ &= \\left[4t + t^2\\right]_0^3 \\\\ &= (4 \\cdot 3 + 3^2) - (0) \\\\ &= 12 + 9 \\\\ &= 21\\,\\text{m} \\end{aligned}', label: 'Λύση' });
  await ask('σχεδίασε την y = x² - 4x + 3', 'plot', { functions: ['x^2-4*x+3'] });
  await ask('γράψε από κάτω ποια είναι τα σημεία τομής με τον άξονα x', 'write_on_board', { text: 'Σημεία τομής με τον άξονα x: A(1, 0) και B(3, 0)' });
  els = await items();
  const graph = els.find((e) => e.kind === 'diagram');
  const beside = els.find((e) => /Σημεία τομής/.test(e.text || ''));
  check(graph && beside && beside.y >= graph.y - 5, `the answer is level with the graph or under it (${JSON.stringify([graph && [graph.x, graph.y, graph.width, graph.height], beside && [beside.x, beside.y, beside.fontSize]])})`);
  await shot('5-beside');

  // ---- a formula changed where it stands
  await ask('νέα διαφάνεια', 'new_slide', {});
  await ask('γράψε τον τύπο E = mc²', 'write_formula', { text: 'E=mc^2', latex: 'E=mc^2' });
  const [formula] = await items();
  r = await ask('κάνε το c στο τετράγωνο, u στο τετράγωνο', 'edit_element', { target: 'new', latex: 'E=mu^2' });
  els = await items();
  check(els.length === 1 && els[0].id === formula.id && els[0].latex === 'E=mu^2' && els[0].x === formula.x, `the formula is changed in place (${r.summary} ${els[0].latex})`);

  // ---- a tool card opens and closes
  r = await ask('άνοιξε τον περιοδικό πίνακα', 'open_tool', { tool: 'periodic_table' });
  const pinned = (await state()).pinnedWidgets.length;
  await ask('κλείσε τον', 'open_tool', { tool: 'periodic_table', show: false });
  check(pinned === 1 && (await state()).pinnedWidgets.length === 0, `the periodic table opens and closes (${r.summary})`);

  // ---- by hand: Insert → Table or chart
  await ask('νέα διαφάνεια', 'new_slide', {});
  await page.getByRole('button', { name: /^Εισαγωγή/ }).first().click();
  await page.locator('[data-testid="open-table"]').click();
  const box = page.getByRole('dialog', { name: 'Πίνακας ή γράφημα' });
  await box.waitFor();
  await shot('5-window');
  await box.locator('[data-testid="kind-bar_chart"]').click();
  await box.locator('[data-cell="-1-0"]').focus();
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData('text/plain', 'Μήνας\tΒροχή\nΙαν\t56,9\nΦεβ\t46,7\nΜαρ\t40,7\n');
    document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await sleep(200);
  await shot('6-pasted');
  await box.getByRole('button', { name: 'Προσθήκη στον πίνακα' }).click();
  const chart = await until(async () => (await items()).find((e) => e.spec?.type === 'chart'));
  check(chart && chart.spec.labels?.length === 3 && /Φεβ/.test(cells(chart)), `cells pasted from a spreadsheet become a chart (${cells(chart).slice(0, 160)})`);
  const canvas = page.locator('canvas').first();
  const area = await canvas.boundingBox();
  const k = area.width / 1600;
  await page.mouse.dblclick(area.x + (chart.x + chart.width / 2) * k, area.y + (chart.y + chart.height / 2) * k);
  check(await box.waitFor({ timeout: 4000 }).then(() => true, () => false), 'double-click opens it again');
  check((await box.locator('[data-cell="1-1"]').inputValue()) === '46,7', 'with what it says');
  await box.locator('[data-cell="1-1"]').fill('50');
  await box.getByRole('button', { name: 'Ενημέρωση' }).click();
  check(await until(async () => { const e = await items(); return e.length === 1 && e[0].id === chart.id && /50/.test(cells(e[0])); }), 'and is updated in place');
  await shot('7-by-hand');
  // ---- formulas asked for beside a drawing: a column at its side
  await ask('νέα διαφάνεια', 'new_slide', {});
  const both = 'σχεδίασε την ομαλή κυκλική κίνηση και γράψε δίπλα τους τύπους';
  await ask(both, 'draw_diagram', { text: 'ομαλή κυκλική κίνηση' });
  await ask(both, 'write_formula', { latex: 'v = \\frac{2\\pi r}{T}', label: 'Ταχύτητα' });
  await ask(both, 'write_formula', { latex: 'a = \\frac{v^2}{r}', label: 'Κεντρομόλος επιτάχυνση' });
  els = await items();
  const drawn = els.find((e) => e.kind === 'diagram'), [one, two] = els.filter((e) => e.kind === 'math');
  await shot('8-formulas-beside');
  check(drawn && one && two && one.x >= drawn.x + drawn.width && one.y >= drawn.y - 20 && one.y < drawn.y + drawn.height, `the formula stands beside the drawing (${JSON.stringify([drawn && [drawn.x, drawn.y, drawn.width, drawn.height], one && [one.x, one.y]])})`);
  check(two && Math.abs(two.x - one.x) < 2 && two.y > one.y, `and the next one under it (${JSON.stringify(two && [two.x, two.y])})`);
  check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
});
