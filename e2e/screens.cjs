// Second pass: Copilot "fits" placement, student view, Study Lab tools, landing page (desktop + 390px).
const { chromium, devices } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'screens');
const API = process.env.E2E_URL;
const BASE = process.env.E2E_URL;
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function probeState(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'probe-' + Math.random(), name: 'Probe' })));
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { ws.close(); resolve(m.room); }
    });
    ws.on('error', reject);
  });
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const watch = (page, tag) => {
    page.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && errors.push(`${tag} console: ${m.text()}`));
  };

  // ---- 1. Copilot answer fits on a lightly used slide ----
  const { room, teacherToken } = await (await fetch(`${API}/api/rooms`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Cell Division', subject: 'Biology', background: 'white' }),
  })).json();
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await tctx.addInitScript(([c, t]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t);
    localStorage.setItem('luminaboard:ai-settings:v1', JSON.stringify({ provider: 'demo' }));
  }, [room.code, teacherToken]);
  const teacher = await tctx.newPage();
  watch(teacher, 'teacher');
  await teacher.goto(`${BASE}/?role=teacher&room=${room.code}`);
  await teacher.waitForSelector('[aria-label="Whiteboard tools"]');
  await wait(500);
  const box = await teacher.locator('canvas').first().boundingBox();
  const toScreen = (bx, by) => ({ x: box.x + (bx * box.width) / 1600, y: box.y + (by * box.height) / 900 });
  // A quick note on the left so there is existing work to avoid
  await teacher.keyboard.press('t');
  const tp = toScreen(80, 120);
  await teacher.mouse.click(tp.x, tp.y);
  await teacher.keyboard.type('Mitosis: PMAT');
  await teacher.keyboard.press('Enter');
  await wait(300);
  await teacher.getByRole('tab', { name: 'Copilot' }).click();
  await teacher.getByRole('button', { name: 'Misconceptions' }).click();
  await teacher.getByText('Watch for: Mitosis').waitFor({ timeout: 15000 });
  await teacher.getByRole('button', { name: /Place on board/ }).first().click();
  await wait(600);
  const label = await teacher.getByRole('button', { name: /On board|Added on a new slide/ }).first().innerText();
  const st = await probeState(room.code);
  const pg = st.pages.find((p) => p.id === st.currentPageId);
  check('Copilot answer lands on the current slide when there is room', /On board/.test(label) && pg.elements.length > 4, `${label}, ${pg.elements.length} elements`);
  const note = pg.elements.find((e) => e.kind === 'text' && e.text === 'Mitosis: PMAT');
  const placed = pg.elements.filter((e) => e !== note);
  const minPlacedX = Math.min(...placed.map((e) => e.x));
  check('Placed answer stays clear of the existing note', note && minPlacedX > note.x + 300, `note x=${note && note.x}, answer starts x=${minPlacedX}`);
  await teacher.screenshot({ path: path.join(OUT, '20-copilot-fits.png') });

  // ---- 2. Student view still renders the new element types ----
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const student = await sctx.newPage();
  watch(student, 'student');
  await student.goto(`${BASE}/?role=student&room=${room.code}`);
  const nameInput = student.locator('input').first();
  if (await nameInput.isVisible().catch(() => false)) {
    // Some flows ask for a name first
    const join = student.getByRole('button', { name: /join/i }).first();
    if (await join.count()) {
      await nameInput.fill('Grace');
      await join.click().catch(() => {});
    }
  }
  await wait(2500);
  await student.screenshot({ path: path.join(OUT, '21-student-view.png') });
  check('Student view loads with the board', (await student.locator('canvas').count()) > 0);

  // ---- 3. Study Lab: toolbar tools and Select move work on the local board ----
  const space = await (await fetch(`${API}/api/study-spaces`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Chem revision', subject: 'Chemistry', studentName: 'Grace' }),
  })).json();
  const spaceId = space.space?.id || space.id || space.studySpace?.id;
  const lctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const lab = await lctx.newPage();
  watch(lab, 'studylab');
  await lab.goto(`${BASE}/?view=study&id=${encodeURIComponent(spaceId)}`);
  await lab.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(600);
  const lbox = await lab.locator('canvas').first().boundingBox();
  const L = (bx, by) => ({ x: lbox.x + (bx * lbox.width) / 1600, y: lbox.y + (by * lbox.height) / 900 });
  await lab.getByRole('button', { name: 'Sticky note (N)' }).click();
  const sp = L(300, 300);
  await lab.mouse.click(sp.x, sp.y);
  await lab.keyboard.type('n = m / M');
  await lab.keyboard.press('Enter');
  await wait(300);
  await lab.keyboard.press('v');
  const from = L(330, 320), to = L(630, 420);
  await lab.mouse.move(from.x, from.y);
  await lab.mouse.down();
  await lab.mouse.move(to.x, to.y, { steps: 8 });
  await lab.mouse.up();
  await wait(1800); // let autosave run
  const saved = await (await fetch(`${API}/api/study-spaces/${spaceId}`)).json();
  const sspace = saved.space || saved.studySpace || saved;
  const spage = sspace.pages.find((p) => p.id === sspace.currentPageId) || sspace.pages[0];
  const sticky = spage.elements.find((e) => e.kind === 'text' && e.boxColor);
  check('Study Lab: sticky placed and moved by the Select tool (saved)', sticky && Math.abs(sticky.x - 600) < 12, sticky ? `x=${sticky.x}, ${spage.elements.length} element(s)` : 'no sticky saved');
  await lab.getByRole('button', { name: 'Insert', exact: true }).click();
  await lab.getByRole('tab', { name: 'Science' }).click();
  await lab.getByRole('button', { name: /Molar Mass Calculator/ }).click();
  await wait(500);
  check('Study Lab: toolkit pins from the gallery', (await lab.getByText('Molar Mass Calculator').count()) > 0);
  await lab.screenshot({ path: path.join(OUT, '22-study-lab.png') });

  // ---- 4. Landing page: Prism cards on desktop and at 390px ----
  const dctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const home = await dctx.newPage();
  watch(home, 'landing');
  await home.goto(BASE);
  await wait(1200);
  const prisms = await home.locator('.awfx-prism').count();
  check('Landing page uses Prism cards for board & deck tiles', prisms >= 3, `${prisms} cards`);
  const firstDeck = home.locator('.awfx-prism').nth(1);
  const fb = await firstDeck.boundingBox();
  await home.mouse.move(fb.x + fb.width * 0.8, fb.y + fb.height * 0.2, { steps: 5 });
  await wait(400);
  const transform = await firstDeck.evaluate((el) => el.style.transform);
  check('Prism card tilts toward the cursor on hover', /rotateX/.test(transform), transform.slice(0, 60));
  await home.screenshot({ path: path.join(OUT, '23-landing-hover.png') });

  const mctx = await browser.newContext({ ...devices['iPhone 13'] });
  const mobile = await mctx.newPage();
  watch(mobile, 'mobile');
  await mobile.goto(BASE);
  await wait(1200);
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('Landing page has no horizontal scroll at 390px', overflow <= 1, `overflow=${overflow}px`);
  await mobile.screenshot({ path: path.join(OUT, '24-landing-390.png'), fullPage: false });

  const relevant = errors.filter((e) => !/favicon|DevTools|WebSocket connection to 'ws:\/\/localhost/.test(e));
  check('No console/page errors across these flows', relevant.length === 0, relevant.slice(0, 4).join(' | '));
  console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})().catch((e) => {
  console.error('crashed', e);
  process.exit(2);
});
