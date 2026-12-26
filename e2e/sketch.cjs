// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'sketch');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

function probeState(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => { ws.terminate(); reject(new Error('probe timeout')); }, 6000);
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'probe-' + Math.random().toString(36).slice(2), name: 'Probe' }))
    );
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { clearTimeout(t); ws.close(); resolve(m.room); }
    });
    ws.on('error', reject);
  });
}

// Fake speech recognition: records instances; the test drives results and ends.
const FAKE_SPEECH = () => {
  window.__recs = [];
  class FakeRec {
    constructor() {
      this.continuous = false; this.interimResults = false; this.lang = ''; this.maxAlternatives = 1;
      this.onresult = null; this.onerror = null; this.onend = null; this.onstart = null;
      this.running = false; this.finals = [];
      window.__recs.push(this);
    }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.running = false; this.aborted = true; setTimeout(() => this.onend && this.onend(), 10); }
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  const live = () => window.__recs.filter((r) => r.running).slice(-1)[0];
  // Chrome keeps earlier results in ev.results and points resultIndex at the first changed one.
  window.__interim = (text) => {
    const r = live(); if (!r) return false;
    const res = [...r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })), Object.assign([{ transcript: text }], { isFinal: false })];
    r.onresult({ resultIndex: r.finals.length, results: res });
    return true;
  };
  window.__final = (text) => {
    const r = live(); if (!r) return false;
    r.finals.push(text);
    const res = r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true }));
    r.onresult({ resultIndex: r.finals.length - 1, results: res });
    return true;
  };
  window.__end = () => { const r = live(); if (!r) return false; r.running = false; r.onend && r.onend(); return true; };
  window.__deny = () => { const r = live(); if (!r) return false; r.onerror && r.onerror({ error: 'not-allowed' }); r.running = false; r.onend && r.onend(); return true; };
};

(async () => {
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Δυνάμεις', subject: 'Φυσική', background: 'white', language: 'el' }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  const teacherState = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const tm = setTimeout(() => { ws.terminate(); reject(new Error('probe timeout')); }, 6000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', teacherToken, clientId: 'tprobe-' + Math.random().toString(36).slice(2), name: 'Probe' })));
    ws.on('message', (d) => { const m = JSON.parse(d.toString()); if (m.type === 'room:state') { clearTimeout(tm); ws.close(); resolve(m.room); } });
    ws.on('error', reject);
  });
  const sketchNow = async () => (await teacherState()).sketch;
  const images = async () => { const st = await probeState(code); return st.pages.find((p) => p.id === st.currentPageId).elements.filter((e) => e.kind === 'image'); };

  const browser = await chromium.launch();
  const errors = [];
  const fontReqs = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'el-GR' });
  await tctx.addInitScript(([c, tok]) => { sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok); localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1'); localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.speechLang', 'el-GR'); }, [code, teacherToken]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  teacher.on('pageerror', (e) => errors.push(e.message));
  teacher.on('console', (m) => { if (m.type() === 'error' && !/Permissions policy violation: unload/.test(m.text()) && !REFUSED_FALLBACK.test(m.text())) errors.push(m.text()); });
  // Fonts that arrived. The browser also names the library's fallback address (esm.sh) for every font
  // it declares and refuses it at once, because our rules allow only our own site: that is not a load.
  const fontArrived = (r) => { if (/woff2/.test(r.url()) && r.ok()) fontReqs.push(r.url()); };
  const REFUSED_FALLBACK = /^Loading the font 'https:\/\/esm\.sh\/@excalidraw/;
  teacher.on('response', fontArrived);
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(1000);
  const excalidrawLoadedEarly = await teacher.evaluate(() => performance.getEntriesByType('resource').some((e) => /@excalidraw|SketchCanvas/.test(e.name)));
  check('Excalidraw is not loaded before the sketch opens', !excalidrawLoadedEarly);

  // Student joins first
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'el-GR' });
  await sctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const student = await sctx.newPage();
  const studentFonts = [];
  student.on('response', (r) => { if (/excalidraw-assets.*woff2/.test(r.url()) && r.ok()) studentFonts.push(r.url()); });
  student.on('pageerror', (e) => errors.push('student ' + e.message));
  student.on('console', (m) => { if (m.type() === 'error' && !/Permissions policy violation: unload/.test(m.text()) && !REFUSED_FALLBACK.test(m.text())) errors.push('student ' + m.text()); });
  await student.goto(`${BASE}/?role=student&room=${code}&name=Μαρία`);
  await wait(3000);
  check('student: no sketch before the teacher opens one', (await student.getByTestId('student-sketch').count()) === 0);

  // Insert → Καμβάς σχεδίου
  await teacher.getByRole('button', { name: 'Εισαγωγή', exact: true }).click();
  await teacher.getByRole('button', { name: 'Καμβάς σχεδίου', exact: true }).click();
  const panel = teacher.getByTestId('sketch-panel');
  await panel.waitFor({ timeout: 5000 });
  await teacher.waitForSelector('[data-testid="sketch-panel"] .excalidraw canvas.interactive', { timeout: 20000 });
  await wait(800);
  check('sketch panel opens beside the board', await panel.isVisible());
  const titles = await teacher.locator('[data-testid="sketch-panel"] .excalidraw [title]').evaluateAll((els) => els.map((e) => e.getAttribute('title')).join(' | '));
  check('Excalidraw is in Greek', /[Α-Ωα-ω]{4}/.test(titles), titles.slice(0, 160));
  let sk = await sketchNow();
  check('server: sketch open and live', sk && sk.open === true && sk.live === true, JSON.stringify(sk && { open: sk.open, live: sk.live }));
  await student.getByTestId('student-sketch').waitFor({ timeout: 8000 }).catch(() => {});
  check('student: live sketch appears', (await student.getByTestId('student-sketch').count()) === 1);
  await teacher.screenshot({ path: path.join(OUT, '01-open.png') });

  // Draw a rectangle (Excalidraw: R, drag)
  const ic = teacher.locator('[data-testid="sketch-panel"] .excalidraw canvas.interactive');
  const b = await ic.boundingBox();
  await teacher.mouse.click(b.x + b.width - 40, b.y + b.height - 40);
  await teacher.keyboard.press('r');
  await teacher.mouse.move(b.x + 120, b.y + 140);
  await teacher.mouse.down();
  await teacher.mouse.move(b.x + 260, b.y + 230, { steps: 8 });
  await teacher.mouse.move(b.x + 340, b.y + 260, { steps: 8 });
  await teacher.mouse.up();
  await wait(700);
  sk = await sketchNow();
  check('rectangle reaches the server', sk.elements.some((e) => e.type === 'rectangle'), sk.elements.map((e) => e.type).join(','));
  const boardTool = await teacher.locator('[aria-label="Εργαλεία πίνακα"] [aria-pressed="true"]').first().getAttribute('aria-label').catch(() => '');
  check('the R key stayed in the sketch (board tool unchanged)', !/Ορθογώνιο/.test(boardTool || ''), boardTool);

  // Greek text
  await teacher.keyboard.press('Escape');
  await teacher.keyboard.press('t');
  await teacher.mouse.click(b.x + 140, b.y + 320);
  await wait(200);
  await teacher.keyboard.type('Δύναμη F = m·α');
  await teacher.keyboard.press('Escape');
  await wait(700);
  sk = await sketchNow();
  check('Greek text reaches the server', sk.elements.some((e) => e.type === 'text' && e.text === 'Δύναμη F = m·α'));

  // Student shows it
  await wait(800);
  const inked = async (page) => page.evaluate(() => {
    const c = document.querySelector('[data-testid="student-sketch"] canvas.static') || document.querySelector('[data-testid="student-sketch"] canvas');
    if (!c) return -1;
    const ctx = c.getContext('2d'); const { width, height } = c; const d = ctx.getImageData(0, 0, width, height).data;
    let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 120 && d[i + 1] < 120 && d[i + 2] < 120 && d[i + 3] > 200) n++;
    return n;
  });
  const ink1 = await inked(student);
  check('student: the drawing shows up live', ink1 > 50, `dark px ${ink1}`);
  await student.screenshot({ path: path.join(OUT, '02-student-live.png') });

  // Ask Lumina to draw (preset, no AI needed)
  await panel.getByTestId('sketch-ask').fill('σώμα σε κεκλιμένο επίπεδο');
  await panel.getByTestId('sketch-ask-go').click();
  await wait(1500);
  sk = await sketchNow();
  const groups = new Set(sk.elements.flatMap((e) => e.groupIds || []));
  check('Ask Lumina draws editable parts into the sketch', sk.elements.length > 15 && groups.size >= 1, `${sk.elements.length} elements`);
  check('labels became plain text, vector arrows drawn as shapes', sk.elements.some((e) => e.type === 'text' && e.text === 'B') && !sk.elements.some((e) => e.type === 'text' && /[$\\\u20D7]/.test(e.text)) && sk.elements.filter((e) => e.type === 'arrow' && e.strokeWidth === 1).length >= 3);
  check('arrows keep their heads', sk.elements.filter((e) => e.type === 'arrow' && e.endArrowhead === 'arrow').length >= 3);
  await teacher.screenshot({ path: path.join(OUT, '03-ask-lumina.png') });
  await wait(600);
  await student.screenshot({ path: path.join(OUT, '04-student-diagram.png') });

  // Live off → student loses it, server hides the drawing from students
  await panel.getByTestId('sketch-live').click();
  await wait(800);
  check('Live off: student view closes', (await student.getByTestId('student-sketch').count()) === 0);
  const asStudent = await probeState(code);
  check('Live off: students get no drawing', asStudent.sketch && asStudent.sketch.elements.length === 0 && asStudent.sketch.live === false);
  await panel.getByTestId('sketch-live').click();
  await wait(1000);
  check('Live on again: student view returns', (await student.getByTestId('student-sketch').count()) === 1);

  // Students can't change the sketch
  await new Promise((resolve) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'evil-1', name: 'Evil' }));
      setTimeout(() => { ws.send(JSON.stringify({ type: 'sketch:update', open: false, live: false, elements: [] })); setTimeout(() => { ws.close(); resolve(); }, 400); }, 400);
    });
  });
  sk = await sketchNow();
  check('a student cannot change the sketch', sk.open && sk.elements.length > 15);

  // Reload: the sketch comes back
  const before = sk.elements.length;
  await teacher.reload();
  await teacher.waitForSelector('[data-testid="sketch-panel"] .excalidraw canvas.interactive', { timeout: 20000 });
  await wait(1500);
  sk = await sketchNow();
  check('after reload the sketch is open with the same drawing', sk.open && sk.elements.length === before, `${sk.elements.length} vs ${before}`);

  // Place on board
  await teacher.getByTestId('sketch-place').click();
  // Making the picture takes longer on a busy computer.
  await panel.waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await wait(500);
  let imgs = await images();
  check('Place on board adds a picture with the drawing attached', imgs.length === 1 && imgs[0].sketch && imgs[0].sketch.elements.length === before && /^data:image\/png/.test(imgs[0].dataUrl), imgs[0] && `${imgs[0].width}x${imgs[0].height}`);
  check('picture fits on the slide at a readable size', imgs[0] && imgs[0].width <= 900 && imgs[0].height <= 600 && (imgs[0].width >= 600 || imgs[0].height >= 400) && imgs[0].x >= 0 && imgs[0].y >= 0, imgs[0] && `${imgs[0].width}x${imgs[0].height}`);
  check('panel closes after placing', (await panel.count()) === 0);
  const toast = await teacher.locator('[aria-label="Φωνητικές εντολές"]').innerText().catch(() => '');
  check('toast: placed, with Undo', /Το σχέδιο μπήκε στον πίνακα/.test(toast) && /Αναίρεση/.test(toast), toast.replace(/\s+/g, ' '));
  sk = await sketchNow();
  check('sketch closed and emptied on the server', !sk.open && sk.elements.length === 0);
  await wait(800);
  check('student view closes', (await student.getByTestId('student-sketch').count()) === 0);
  await teacher.screenshot({ path: path.join(OUT, '05-placed.png') });
  await student.screenshot({ path: path.join(OUT, '06-student-board.png') });

  // Double-click the picture → edit → update
  await teacher.keyboard.press('v');
  await wait(300);
  const img = imgs[0];
  const boardCanvas = teacher.locator('canvas').first();
  const bb = await boardCanvas.boundingBox();
  // Board is 1600×900 units mapped onto the canvas box
  const sx = bb.width / 1600, sy = bb.height / 900;
  const s1 = Math.min(sx, sy);
  const offX = bb.x + (bb.width - 1600 * s1) / 2, offY = bb.y + (bb.height - 900 * s1) / 2;
  await teacher.mouse.dblclick(offX + (img.x + img.width / 2) * s1, offY + (img.y + img.height / 2) * s1);
  await wait(500);
  const reopened = await teacher.getByTestId('sketch-panel').isVisible().catch(() => false);
  check('double-click the picture reopens it in the sketch', reopened && /Επεξεργασία σχεδίου από τον πίνακα/.test(await teacher.getByTestId('sketch-panel').innerText()));
  if (reopened) {
    await teacher.waitForSelector('[data-testid="sketch-panel"] .excalidraw canvas.interactive', { timeout: 20000 });
    await wait(800);
    const b2 = await teacher.locator('[data-testid="sketch-panel"] .excalidraw canvas.interactive').boundingBox();
    await teacher.mouse.click(b2.x + b2.width - 30, b2.y + b2.height - 30);
    await teacher.keyboard.press('o');
    await teacher.mouse.move(b2.x + 40, b2.y + b2.height - 160);
    await teacher.mouse.down();
    await teacher.mouse.move(b2.x + 140, b2.y + b2.height - 80, { steps: 6 });
    await teacher.mouse.up();
    await wait(400);
    await teacher.getByTestId('sketch-place').click();
    await wait(2000);
    const imgs2 = await images();
    check('Update on board replaces the same picture', imgs2.length === 1 && imgs2[0].id === img.id && imgs2[0].sketch.elements.length === before + 1 && imgs2[0].dataUrl !== img.dataUrl, `${imgs2.length} ${imgs2[0]?.sketch?.elements.length}`);
    await teacher.locator('[aria-label="Φωνητικές εντολές"]').getByRole('button', { name: 'Αναίρεση' }).last().click();
    await wait(800);
    const imgs3 = await images();
    check('Undo restores the previous picture', imgs3.length === 1 && imgs3[0].sketch.elements.length === before);
  }

  // Diagram window → Edit freely in sketch
  await teacher.getByRole('button', { name: 'Εισαγωγή', exact: true }).click();
  await teacher.getByRole('button', { name: 'Διάγραμμα', exact: true }).click();
  const dlg = teacher.getByRole('dialog', { name: 'Διάγραμμα' });
  await dlg.getByRole('button', { name: 'Κύκλωμα σε σειρά' }).click().catch(async () => { await dlg.getByRole('button').filter({ hasText: 'σειρά' }).first().click(); });
  await wait(900);
  await dlg.getByTestId('diagram-to-sketch').click();
  await teacher.waitForSelector('[data-testid="sketch-panel"] .excalidraw canvas.interactive', { timeout: 20000 });
  await wait(2000);
  sk = await sketchNow();
  check('«Ελεύθερη επεξεργασία στο σχέδιο» breaks the diagram into the sketch', sk.open && sk.elements.length > 8, `${sk.elements.length}`);
  await teacher.screenshot({ path: path.join(OUT, '07-diagram-to-sketch.png') });

  // Voice with the sketch open draws into it
  await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await teacher.getByRole('region', { name: 'Ζωντανό μάθημα' }).waitFor({ timeout: 5000 });
  await wait(600);
  const n0 = (await sketchNow()).elements.length;
  await teacher.evaluate((t) => window.__final(t), 'Λούμινα, κάνε τη γραφική παράσταση της y = x² - 4');
  const end = Date.now() + 8000; let vt = '';
  while (Date.now() < end) { vt = (await teacher.locator('[aria-label="Φωνητικές εντολές"]').innerText().catch(() => '')).replace(/\s+/g, ' '); if (/στον καμβά/.test(vt)) break; await wait(150); }
  check('voice draws into the open sketch', /Σχεδιάστηκε στον καμβά/.test(vt), vt);
  await wait(800);
  sk = await sketchNow();
  check('voice graph parts added to the sketch', sk.elements.length > n0 + 5, `${n0} → ${sk.elements.length}`);
  const boardDiagrams = (await probeState(code)).pages[0].elements.filter((e) => e.kind === 'diagram').length;
  check('…and not onto the board', boardDiagrams === 0);
  const boxes = {};
  for (const e of sk.elements) for (const g of e.groupIds || []) { const b = boxes[g] || (boxes[g] = [Infinity, Infinity, -Infinity, -Infinity]); b[0] = Math.min(b[0], e.x); b[1] = Math.min(b[1], e.y); b[2] = Math.max(b[2], e.x + e.width); b[3] = Math.max(b[3], e.y + e.height); }
  const bl = Object.values(boxes);
  const overlaps = bl.some((a, i) => bl.some((b, j) => j > i && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]));
  check('Lumina drawings sit beside each other, not on top', bl.length >= 2 && !overlaps, JSON.stringify(bl.map((b) => b.map(Math.round))));
  await teacher.screenshot({ path: path.join(OUT, '08-voice-in-sketch.png') });
  await student.screenshot({ path: path.join(OUT, '09-student-voice.png') });

  // Close keeps the drawing
  await teacher.getByTestId('sketch-close').click();
  await wait(600);
  sk = await sketchNow();
  check('Close keeps the drawing on the server', !sk.open && sk.elements.length > n0 + 5);

  // Fonts from our own site
  const own = fontReqs.filter((u) => u.startsWith(BASE + '/excalidraw-assets/'));
  const cdn = fontReqs.filter((u) => !u.startsWith(BASE) && /Excalifont|Nunito|Virgil|Assistant|Cascadia|Liberation|Lilita|ComicShanns/.test(u));
  check('fonts load from our own site', own.length > 0 && studentFonts.length > 0 && cdn.length === 0, `own ${own.length}, student ${studentFonts.length}, other ${cdn.slice(0, 2).join(' ')}`);

  check('no page errors', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} FAILED` : `ALL PASS (${results.length})`);
  process.exit(failed ? 1 : 0);
})();
