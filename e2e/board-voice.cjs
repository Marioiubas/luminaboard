// A teacher's own trial of Lumina's live voice, replayed: axes, then a function «on the existing
// graph»; laws written and then shown as pictures; notes; exercises for the class. What it guards:
// drawings in the middle, one graph and not two, nothing on top of anything, everything once.
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'board-voice');
  fs.mkdirSync(out, { recursive: true });
  const gem = { conn: null, got: [] };
  const wss = new WebSocketServer({ port: 4467 });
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
  const server = await startServer(4167, { GEMINI_LIVE_URL: 'ws://localhost:4467', GEMINI_LIVE_KEY: 'test-key', ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, API_RATE_LIMIT_PER_MIN: '2000', AI_RATE_LIMIT_PER_MIN: '300' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Μαθηματικά', background: 'white', language: 'el' }) })).json();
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

  /** The board where the text of a slide begins is not under the Live lesson panel. */
  const dock = await page.locator('[data-tour="live-dock"]').boundingBox();
  const canvas = await page.locator('canvas').first().boundingBox();
  check(dock.y > canvas.y + canvas.height * 0.6 && dock.x < canvas.x + 40, `the Live lesson panel leaves the top of the slide free (${Math.round(dock.y)} of ${Math.round(canvas.y)}–${Math.round(canvas.y + canvas.height)})`);

  let n = 0;
  /** The teacher says it, Lumina calls the tool, the board answers. */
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
  const width = (el) => (el.kind === 'text' ? Math.max(...el.text.split('\n').map((l) => l.length)) * el.fontSize * 0.45 : el.kind === 'math' ? 120 : el.width);
  const height = (el) => (el.kind === 'text' ? el.text.split('\n').length * el.fontSize * 1.2 : el.kind === 'math' ? el.fontSize * 1.3 : el.height);
  const meeting = (els) => {
    for (const [i, a] of els.entries()) for (const b of els.slice(i + 1)) if (a.x < b.x + width(b) && b.x < a.x + width(a) && a.y < b.y + height(b) && b.y < a.y + height(a)) return `${a.text || a.latex || a.id} / ${b.text || b.latex || b.id}`;
    return '';
  };
  const middle = (el) => [el.x + el.width / 2, el.y + el.height / 2];

  // ---- axes, then a function on them
  let r = await ask('Λούμινα, σχεδίασε άξονες x και y', 'plot', {});
  const [axes] = (await slide()).elements;
  check(r.status === 'done' && axes?.spec?.type === 'graph' && !axes.spec.curves.length, `axes on their own (${r.summary})`);
  check(Math.abs(middle(axes)[0] - 800) < 40 && Math.abs(middle(axes)[1] - 450) < 60 && axes.width > 700, `…in the middle of the board, large (${middle(axes)}, ${axes.width} wide)`);
  await shot('1-axes');
  r = await ask('Σχεδίασε τη συνάρτηση x στο τετράγωνο στο υπάρχον γράφημα', 'plot', { functions: ['x^2'] });
  let els = (await slide()).elements;
  check(els.length === 1 && els[0].id === axes.id && els[0].spec.curves.length === 1, `x² went on the graph that was there: ${els.length} item, ${els[0].spec.curves.length} curve (${r.summary})`);
  await ask('Και την παράγωγό της, και την εφαπτομένη στο 1', 'plot', { derivative: true });
  await ask('και την εφαπτομένη στο 1', 'plot', { at: '1' });
  await ask('βρες πού τέμνονται', 'plot', { find: 'intersections' });
  els = (await slide()).elements;
  check(els.length === 1 && els[0].spec.points.filter((q) => Math.abs(q.x - 2) < 1e-6 && Math.abs(q.y - 4) < 1e-6).length === 1, `where they meet is marked on it (${JSON.stringify(els[0].spec.points)})`);
  check(els.length === 1 && els[0].spec.curves.length === 3, `its derivative and a tangent on the same axes (${els[0].spec.curves.map((c) => c.label || c.expr).join(' · ')})`);
  await shot('2-graph');
  // The voice session may also use the drawing tool for the same thing: still the same graph.
  r = await ask('πρόσθεσε και το ημίτονο στο ίδιο γράφημα', 'draw_diagram', { text: 'την ημίτονο x στο υπάρχον γράφημα' });
  els = (await slide()).elements;
  check(els.length === 1 && els[0].spec.curves.length === 4, `«στο υπάρχον γράφημα» through the drawing tool too (${r.summary})`);

  // ---- laws in writing, then as pictures
  await ask('Λούμινα, νέα διαφάνεια', 'new_slide', {});
  const laws = ['1ος νόμος: Q = ΔU + W', '2ος νόμος: η θερμότητα δεν πηγαίνει μόνη της από το ψυχρό στο θερμό', '3ος νόμος: στο απόλυτο μηδέν η εντροπία γίνεται ελάχιστη'];
  for (const law of laws) await ask('γράψε τους νόμους της θερμοδυναμικής', 'write_on_board', { text: law });
  await ask('γράψε τους νόμους της θερμοδυναμικής', 'write_on_board', { text: laws[0] });
  els = (await slide()).elements;
  check(els.length === 3 && els.every((e) => e.kind === 'text') && !meeting(els), `three laws in words, one under the other, none twice (${els.length}) ${meeting(els)}`);
  await shot('3-laws');
  r = await ask('Οπτικοποίησέ τους', 'visualise', { text: 'οι τρεις πρώτοι νόμοι της θερμοδυναμικής' });
  let here = await slide();
  const drawn = (await state()).pages.flatMap((p) => p.elements).find((e) => e.spec?.type === 'scene');
  check(r.status === 'done' && drawn?.spec.panels.length === 3 && !meeting(here.elements), `«visualise them»: a picture for each law (${r.summary}) ${meeting(here.elements)}`);
  await shot('4-pictures');
  r = await ask('δείξε μας τι παθαίνει το νερό στη φύση', 'visualise', { text: 'τι παθαίνει το νερό στη φύση' });
  check(r.status === 'done' && !meeting((await slide()).elements), `something with no ready picture is put together (${r.summary}) ${meeting((await slide()).elements)}`);
  await shot('5-water');

  // ---- notes
  await ask('νέα διαφάνεια', 'new_slide', {});
  r = await ask('γράψε σημειώσεις για παραγώγους και ολοκληρώματα', 'write_notes', { text: 'παράγωγοι και ολοκληρώματα' });
  here = await slide();
  check(r.status === 'done' && here.elements.length >= 10 && !meeting(here.elements) && !here.elements.some((e) => /σ(?![\p{L}])/u.test(e.text || '')), `full notes, laid out as one page (${here.elements.length} items) ${meeting(here.elements)}`);
  // The formulas as the page draws them, not as the app reckons them: each box ends above what comes under it.
  const boxes = await page.evaluate(() => [...document.querySelectorAll('div.absolute .katex-display')].map((k) => k.closest('div.absolute')).map((b) => ({ x: b.offsetLeft, y: b.offsetTop, h: b.offsetHeight })));
  const formulas = here.elements.filter((e) => e.kind === 'math');
  const scale = boxes.length ? Math.max(...boxes.map((b) => b.x)) / Math.max(...formulas.map((e) => e.x)) : 0;
  const under = formulas.map((e) => {
    const box = boxes.find((b) => Math.abs(b.x - e.x * scale) < 3 && Math.abs(b.y - e.y * scale) < 3);
    const next = here.elements.filter((o) => o.id !== e.id && Math.abs(o.x - e.x) < 3 && o.y > e.y).sort((a, b) => a.y - b.y)[0];
    return { latex: e.latex.slice(0, 24), free: !box ? -999 : next ? Math.round(next.y - (box.y + box.h) / scale) : 99 };
  });
  check(formulas.length >= 3 && under.every((u) => u.free >= 4), `no line of the notes touches the formula above it (${JSON.stringify(under)})`);
  await shot('6-notes');

  // ---- exercises for the class
  await ask('νέα διαφάνεια', 'new_slide', {});
  const integrals = ['\\int x^2\\,dx = ?', '\\int \\cos x\\,dx = ?', '\\int (\\ln x + \\tan x)\\,dx = ?'];
  for (const latex of integrals) await ask('γράψε ένα ολοκλήρωμα για εξάσκηση, άσε κενό μετά το ίσον', 'write_formula', { text: 'ολοκλήρωμα', latex, label: 'Ολοκλήρωμα ln(x) + tan(x)' });
  await ask('χωρίς την απάντηση', 'write_formula', { text: 'ολοκλήρωμα', latex: '\\int (\\ln x + \\tan x) dx =' });
  els = (await slide()).elements;
  check(els.length === 3 && els.every((e) => /=$/.test(e.latex) && !e.label) && !meeting(els), `each integral once, ending at «=» (${els.map((e) => e.latex).join(' ; ')})`);
  await shot('7-integrals');

  // ---- the notes of the lesson hold the lesson, not the requests
  say({ serverContent: { inputTranscription: { text: 'Η παράγωγος δείχνει πόσο γρήγορα αλλάζει μια συνάρτηση.' } } });
  say({ serverContent: { turnComplete: true } });
  const noted = await until(async () => { const s = await state(); return s.liveNotes?.doc.sections.length ? s.liveNotes.doc : null; }, 9000);
  const text = JSON.stringify(noted);
  check(noted && /πόσο γρήγορα/.test(text) && !/γράψε|σχεδίασε|Οπτικοποίησ/.test(text), `lesson talk is noted, requests are not (${text})`);
  check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
});
