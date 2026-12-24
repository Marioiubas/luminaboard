// End-to-end check of the new whiteboard tools, toolkits, Copilot and picker.
// Verifies results through an independent WebSocket probe of the server's room state.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');

const OUT = path.join(process.env.E2E_OUT, 'board-tools');
require('fs').mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

function probeState(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => {
      ws.terminate();
      reject(new Error('probe timeout'));
    }, 6000);
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'probe-' + Math.random().toString(36).slice(2), name: 'Probe' }))
    );
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') {
        clearTimeout(t);
        ws.close();
        resolve(m.room);
      }
    });
    ws.on('error', reject);
  });
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const res = await fetch(`${API}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Projectile Motion', subject: 'Physics', background: 'grid' }),
  });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  console.log('room', code);

  // A connected "student" so the picker has a real online name
  const student = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((r) => student.on('open', r));
  student.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'stu-ada', name: 'Ada' }));

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(
    ([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:ai-settings:v1', JSON.stringify({ provider: 'demo' }));
    },
    [code, teacherToken]
  );
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });

  await page.goto(`${BASE}/?role=teacher&room=${code}`);
  await page.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(800);

  const canvas = page.locator('canvas').first();
  const box = await canvas.boundingBox();
  const sx = box.width / 1600;
  const sy = box.height / 900;
  const toScreen = (bx, by) => ({ x: box.x + bx * sx, y: box.y + by * sy });
  const pageEls = async () => {
    const st = await probeState(code);
    const pg = st.pages.find((p) => p.id === st.currentPageId);
    return { st, els: pg.elements };
  };
  const baseCount = (await pageEls()).els.length;

  // --- A. Hold-to-snap circle -------------------------------------------------
  await page.keyboard.press('p');
  {
    const cx = 300, cy = 520, r = 90;
    const p0 = toScreen(cx + r, cy);
    await page.mouse.move(p0.x, p0.y);
    await page.mouse.down();
    for (let i = 1; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2 * 1.02;
      const jitter = Math.sin(i * 1.7) * 3;
      const p = toScreen(cx + (r + jitter) * Math.cos(a), cy + (r + jitter) * 0.92 * Math.sin(a));
      await page.mouse.move(p.x, p.y);
      await wait(6);
    }
    await wait(750); // hold still → snap
    await page.mouse.up();
  }
  await wait(400);
  let { els } = await pageEls();
  let last = els[els.length - 1];
  check('Hold-to-snap turns a rough circle into an ellipse', last && last.kind === 'shape' && last.shapeType === 'ellipse', last ? `${last.kind}/${last.shapeType || last.tool}` : 'none');

  // --- B. Quick handwriting is NOT snapped ------------------------------------
  {
    const start = toScreen(520, 460);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      const p = toScreen(520 + i * 6, 460 + Math.sin(i / 2) * 25);
      await page.mouse.move(p.x, p.y);
      await wait(5);
    }
    await page.mouse.up();
  }
  await wait(400);
  ({ els } = await pageEls());
  last = els[els.length - 1];
  check('Quick wavy stroke stays freehand ink', last && last.kind === 'stroke', last ? last.kind : 'none');

  // --- C. Hold-to-snap straight line -------------------------------------------
  {
    const s = toScreen(200, 760);
    await page.mouse.move(s.x, s.y);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) {
      const p = toScreen(200 + i * 12, 760 + (i % 3) - 1 + i * 0.4);
      await page.mouse.move(p.x, p.y);
      await wait(5);
    }
    await wait(700);
    await page.mouse.up();
  }
  await wait(400);
  ({ els } = await pageEls());
  last = els[els.length - 1];
  check('Hold-to-snap straightens a line', last && last.kind === 'shape' && last.shapeType === 'line', last ? `${last.kind}/${last.shapeType || last.tool}` : 'none');
  await page.screenshot({ path: path.join(OUT, '01-snap.png') });

  // --- D. Select, drag, duplicate, delete --------------------------------------
  ({ els } = await pageEls());
  const ellipse = els.find((e) => e.kind === 'shape' && e.shapeType === 'ellipse');
  await page.keyboard.press('v');
  {
    const ecx = (ellipse.x1 + ellipse.x2) / 2;
    const ecy = (ellipse.y1 + ellipse.y2) / 2;
    const from = toScreen(ecx, ecy);
    const to = toScreen(ecx + 120, ecy - 60);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.screenshot({ path: path.join(OUT, '02-dragging.png') });
    await page.mouse.up();
  }
  await wait(400);
  ({ els } = await pageEls());
  const moved = els.find((e) => e.id === ellipse.id);
  const dx = moved ? moved.x1 - ellipse.x1 : NaN;
  check('Select tool moves an element (synced to server)', moved && Math.abs(dx - 120) < 6 && Math.abs(moved.y1 - ellipse.y1 + 60) < 6, `dx=${dx?.toFixed?.(1)}`);
  await page.screenshot({ path: path.join(OUT, '03-selected.png') });
  const countBeforeDup = els.length;
  await page.keyboard.press('Control+d');
  await wait(400);
  ({ els } = await pageEls());
  check('Ctrl+D duplicates the selection', els.length === countBeforeDup + 1, `${countBeforeDup} → ${els.length}`);
  await page.keyboard.press('Delete');
  await wait(400);
  ({ els } = await pageEls());
  check('Delete removes the selection', els.length === countBeforeDup, `${els.length}`);

  // --- E. Sticky note ----------------------------------------------------------
  await page.keyboard.press('n');
  {
    const p = toScreen(1000, 150);
    await page.mouse.click(p.x, p.y);
    await page.keyboard.type('Remember: units on every answer!');
    await page.keyboard.press('Enter');
  }
  await wait(400);
  ({ els } = await pageEls());
  last = els[els.length - 1];
  check('Sticky note tool places a shared note', last && last.kind === 'text' && last.boxColor === 'amber', last ? `${last.kind} box=${last.boxColor}` : 'none');

  // Edit sticky with double click in select mode
  await page.keyboard.press('v');
  {
    const p = toScreen(last.x + 40, last.y + 30);
    await page.mouse.dblclick(p.x, p.y);
    await page.keyboard.press('Control+End');
    await page.keyboard.type(' (SI)');
    await page.keyboard.press('Enter');
  }
  await wait(400);
  ({ els } = await pageEls());
  const edited = els.find((e) => e.id === last.id);
  check('Double-click edits a sticky note in place', edited && edited.text.endsWith('(SI)'), edited ? JSON.stringify(edited.text) : 'missing');

  // --- F. Axes shape via the shapes flyout -------------------------------------
  await page.getByRole('button', { name: 'Shapes', exact: true }).click();
  await page.getByRole('button', { name: 'Axes', exact: true }).click();
  {
    const a = toScreen(980, 380);
    const b = toScreen(1380, 700);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
  }
  await wait(400);
  ({ els } = await pageEls());
  last = els[els.length - 1];
  check('Coordinate axes shape tool works', last && last.shapeType === 'axes', last ? last.shapeType : 'none');

  // --- G. Drag-to-erase --------------------------------------------------------
  await page.keyboard.press('p');
  for (const y of [600, 650]) {
    const s = toScreen(700, y);
    await page.mouse.move(s.x, s.y);
    await page.mouse.down();
    await page.mouse.move(toScreen(860, y + 10).x, toScreen(860, y + 10).y, { steps: 10 });
    await page.mouse.up();
    await wait(150);
  }
  await wait(300);
  ({ els } = await pageEls());
  const beforeErase = els.length;
  await page.keyboard.press('e');
  {
    const s = toScreen(780, 570);
    await page.mouse.move(s.x, s.y);
    await page.mouse.down();
    await page.mouse.move(toScreen(785, 690).x, toScreen(785, 690).y, { steps: 14 });
    await page.mouse.up();
  }
  await wait(500);
  ({ els } = await pageEls());
  check('Eraser drag removes every stroke it crosses', els.length === beforeErase - 2, `${beforeErase} → ${els.length}`);
  await page.screenshot({ path: path.join(OUT, '04-board-tools.png') });

  // --- H. Toolkit gallery + pin every toolkit -----------------------------------
  await page.getByRole('button', { name: 'Insert', exact: true }).click();
  await wait(300);
  await page.screenshot({ path: path.join(OUT, '05-insert-gallery.png') });
  const tkButtons = page.locator('[aria-label="Whiteboard tools"] .awfx-prism button');
  const tkCount = await tkButtons.count();
  check('Toolkit gallery lists 11 toolkits', tkCount === 11, `${tkCount}`);
  await page.keyboard.press('Escape');

  const titles = [];
  for (let i = 0; i < tkCount; i++) {
    await page.getByRole('button', { name: 'Insert', exact: true }).click();
    const btn = page.locator('[aria-label="Whiteboard tools"] .awfx-prism button').nth(i);
    titles.push((await btn.locator('span span').first().innerText()).trim());
    await btn.click();
    await wait(250);
  }
  await wait(600);
  const st = await probeState(code);
  const pinned = st.pinnedWidgets.filter((w) => w.pageId === st.currentPageId);
  check('All toolkits pin onto the board', pinned.length === 11, `${pinned.length} pinned`);
  const toolkitErrors = errors.filter((e) => !/favicon|DevTools/.test(e));
  check('No runtime errors after rendering every toolkit', toolkitErrors.length === 0, toolkitErrors.slice(0, 3).join(' | '));
  await page.screenshot({ path: path.join(OUT, '06-all-toolkits.png') });

  // Unpin all toolkits to keep the board usable for the next checks
  for (const w of pinned) {
    await page.evaluate(() => 0);
  }
  const unpinButtons = page.locator('button[title="Unpin from board"]');
  while ((await unpinButtons.count()) > 0) {
    await unpinButtons.last().click();
    await wait(120);
  }

  // --- I. Teaching Copilot --------------------------------------------------------
  await page.getByRole('tab', { name: 'Copilot' }).click();
  await wait(300);
  await page.getByRole('button', { name: 'Explain simply' }).click();
  await page.getByText('Projectile motion, simply').waitFor({ timeout: 15000 });
  await page.screenshot({ path: path.join(OUT, '07-copilot-explain.png') });
  ({ els } = await pageEls());
  const beforePlace = els.length;
  const oldEls = els.slice();
  const pagesBeforePlace = (await probeState(code)).pages.length;
  await page.getByRole('button', { name: /Place on board/ }).first().click();
  await wait(700);
  const afterPlace = await probeState(code);
  const placedLabel = await page.getByRole('button', { name: /On board|Added on a new slide/ }).first().innerText();
  // Rough bounds, mirroring the renderer's estimates
  const bounds = (e) => {
    if (e.kind === 'stroke') {
      const xs = e.points.map((p) => p.x), ys = e.points.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    }
    if (e.kind === 'shape') return { x: Math.min(e.x1, e.x2), y: Math.min(e.y1, e.y2), w: Math.abs(e.x2 - e.x1), h: Math.abs(e.y2 - e.y1) };
    if (e.kind === 'math') return { x: e.x, y: e.y, w: Math.min(700, Math.max(220, e.latex.length * 9 + 48)), h: 100 };
    if (e.kind === 'image') return { x: e.x, y: e.y, w: e.width, h: e.height };
    const lines = e.text.split('\n');
    const w = Math.max(...lines.map((l) => l.length), 4) * e.fontSize * 0.56 + (e.boxColor ? 32 : 0);
    const h = lines.length * e.fontSize * 1.32 + (e.boxColor ? 32 : 0);
    return { x: e.x, y: e.y, w, h };
  };
  const hit = (a, b) => !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  if (/new slide/.test(placedLabel)) {
    check('Crowded slide: Copilot answer goes to a new slide instead of covering work', afterPlace.pages.length === pagesBeforePlace + 1, placedLabel);
    const newPage = afterPlace.pages.find((p) => p.id === afterPlace.currentPageId);
    check('Placed answer includes a typeset formula', newPage.elements.some((e) => e.kind === 'math'));
    await page.keyboard.press('[');
    await wait(400);
  } else {
    const pg = afterPlace.pages.find((p) => p.id === afterPlace.currentPageId);
    const added = pg.elements.filter((e) => !oldEls.some((o) => o.id === e.id));
    const overlaps = added.filter((a) => oldEls.some((o) => hit(bounds(a), bounds(o)))).length;
    check('Copilot answer placed on the board without covering existing work', added.length > 4 && overlaps === 0, `+${added.length}, overlaps=${overlaps}`);
    check('Placed answer includes a typeset formula', added.some((e) => e.kind === 'math'));
  }
  await page.screenshot({ path: path.join(OUT, '08-copilot-placed.png') });

  const pagesBefore = (await probeState(code)).pages.length;
  await page.getByRole('button', { name: 'Lesson → slides' }).click();
  await page.getByRole('button', { name: /Build 5 slides/ }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /Build 5 slides/ }).click();
  await wait(800);
  const afterSlides = await probeState(code);
  check('Lesson outline builds 5 new slides', afterSlides.pages.length === pagesBefore + 5, `${pagesBefore} → ${afterSlides.pages.length}`);
  await page.screenshot({ path: path.join(OUT, '09-copilot-slides.png') });

  // Back to the first slide for the lasso check
  await page.keyboard.press('Escape');
  await page.evaluate(() => (document.activeElement && document.activeElement.blur && document.activeElement.blur()));
  for (let i = 0; i < 6; i++) await page.keyboard.press('[');
  await wait(500);

  // --- J. AI Lasso → Copilot Solve ------------------------------------------------
  await page.keyboard.press('l');
  {
    const a = toScreen(150, 380);
    const b = toScreen(560, 680);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
  }
  await page.getByText('Ask Copilot about this selection').waitFor({ timeout: 5000 });
  await page.screenshot({ path: path.join(OUT, '10-lasso-popover.png') });
  await page.getByRole('button', { name: 'Solve', exact: true }).click();
  await page.getByText('Worked example: Projectile motion').waitFor({ timeout: 15000 });
  const besideBtn = page.getByRole('button', { name: 'Place beside selection' });
  check('Lasso → Solve opens a Copilot answer with "Place beside selection"', (await besideBtn.count()) > 0);
  await page.screenshot({ path: path.join(OUT, '11-lasso-solve.png') });

  // --- K. Pick & Group --------------------------------------------------------------
  await page.getByRole('tab', { name: 'Pulse' }).click();
  await wait(300);
  await page.getByRole('button', { name: 'Pick a student' }).click();
  await wait(1300);
  const flapText = await page.locator('[aria-live="polite"]').filter({ hasText: /ADA|PROBE/ }).count();
  check('Picker reveals a connected student name', flapText > 0);
  await page.screenshot({ path: path.join(OUT, '12-picker.png') });
  await page.getByRole('tab', { name: 'Class list' }).click();
  await page.locator('#picker-roster').fill('Ada, Grace, Alan, Katherine, Tim, Hedy, Linus');
  await page.getByRole('button', { name: 'Make groups' }).click();
  ({ els } = await pageEls());
  const beforeGroups = els.length;
  await page.getByRole('button', { name: 'Put on board' }).click();
  await wait(600);
  ({ els } = await pageEls());
  check('Groups are placed on the board as sticky notes', els.length - beforeGroups >= 2 && els.slice(beforeGroups).every((e) => e.boxColor), `+${els.length - beforeGroups}`);
  await page.screenshot({ path: path.join(OUT, '13-groups.png') });

  const finalErrors = errors.filter((e) => !/favicon|DevTools/.test(e));
  check('No console/page errors during the whole run', finalErrors.length === 0, finalErrors.slice(0, 4).join(' | '));

  console.log('\nToolkits seen:', titles.join(', '));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
  student.close();
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((err) => {
  console.error('E2E crashed:', err);
  process.exit(2);
});
