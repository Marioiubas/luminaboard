// The board on a tablet and on a phone: nothing in the header lies on something else, and the
// tools put on the board can be read, opened in full with a tap, and keep what was typed in them.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const { OUT, check: tell, run, onExit, startServer } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));

/** Buttons and titles of the header whose middle, or either end, is under something else. */
const hidden = () =>
  [...document.querySelectorAll('header button, header h1, [data-testid="lesson-clock"]')]
    .filter((e) => e.getClientRects().length && e.getBoundingClientRect().width > 1)
    .flatMap((e) => {
      const r = e.getBoundingClientRect();
      const under = [r.left + 3, r.left + r.width / 2, r.right - 3].some((x) => {
        const top = document.elementFromPoint(x, r.top + r.height / 2);
        return !top || !(e.contains(top) || top.contains(e));
      });
      return under ? [(e.getAttribute('aria-label') || e.title || e.textContent || '').trim().slice(0, 30)] : [];
    });

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'small-screens');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4177, { API_RATE_LIMIT_PER_MIN: '2000' });
  const browser = await chromium.launch();
  onExit(() => browser.close());

  const board = async (width, height) => {
    const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα στο τάμπλετ', subject: 'Φυσική', language: 'el' }) })).json();
    const ctx = await browser.newContext({ viewport: { width, height }, locale: 'el-GR', hasTouch: true, reducedMotion: 'reduce' });
    await ctx.addInitScript(([code, token]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${code}`, token);
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    }, [room.code, teacherToken]);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${server.url}/?role=teacher&room=${room.code}`);
    await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]');
    await page.waitForTimeout(500);
    return { page, errors };
  };
  const insert = async (page, name) => {
    await page.getByRole('button', { name: /^Εισαγωγή/ }).first().click();
    await page.getByRole('button', { name }).last().click();
    await page.waitForSelector('[data-widget-id]');
    await page.waitForTimeout(500);
  };

  for (const [name, w, h] of [['tablet, wide', 1024, 768], ['tablet, tall', 820, 1180], ['laptop', 1280, 800], ['phone', 390, 844]]) {
    const { page, errors } = await board(w, h);
    const under = await page.evaluate(hidden);
    check(`${name}: nothing in the header lies on something else`, under.length === 0, under.join(' | '));
    const title = await page.locator('header h1').evaluate((e) => e.getBoundingClientRect().width);
    check(`${name}: the title of the lesson has room for a word`, title >= 40, `${Math.round(title)}px`);
    if (w >= 1024) {
      const [ideas, tools] = await Promise.all([page.locator('[data-testid="suggestions"]').boundingBox(), page.locator('[aria-label="Εργαλεία πίνακα"]').boundingBox()]);
      check(`${name}: the ideas are above the tools, not under them`, ideas && ideas.y + ideas.height <= tools.y + 1, JSON.stringify([ideas, tools]));
    }

    await insert(page, /Επιστημονική/);
    const card = page.locator('[data-widget-id]').first();
    const keys = await card.evaluate((c) => {
      const box = c.getBoundingClientRect();
      const all = [...c.querySelectorAll('button')].filter((b) => /^[0-9=]$/.test(b.textContent.trim())).map((b) => b.getBoundingClientRect());
      return { n: all.length, live: !c.querySelector('[inert]'), out: all.filter((r) => r.right > box.right + 1 || r.bottom > box.bottom + 1).length, width: Math.round(Math.min(...all.map((r) => r.width))) };
    });
    if (w >= 800) check(`${name}: every key of the calculator is on its card and can be pressed`, keys.n >= 11 && keys.out === 0 && keys.width >= 24, JSON.stringify(keys));

    const typed = () => page.locator('[data-widget-id] input').first();
    if (w >= 800) {
      await typed().fill('2+3');
      await page.getByRole('button', { name: /Πλήρης προβολή/ }).click();
    } else await card.getByRole('button', { name: /^Άνοιγμα: / }).click();
    const full = page.getByRole('dialog', { name: 'Επιστημονική αριθμομηχανή' });
    await full.waitFor();
    if (w >= 800) check(`${name}: the full view keeps what was typed`, (await full.locator('input').first().inputValue()) === '2+3');
    await full.locator('input').first().fill('7*6');
    await full.locator('input').first().press('Enter');
    check(`${name}: it works in the full view`, await full.getByText('42').first().waitFor({ timeout: 3000 }).then(() => true, () => false));
    await page.screenshot({ path: path.join(out, `full-${w}.png`) });
    await full.getByRole('button', { name: 'Πίσω στον πίνακα' }).click();
    check(`${name}: and the card has the result afterwards`, /42/.test(await card.innerText()), (await card.innerText()).slice(0, 80));
    await page.screenshot({ path: path.join(out, `board-${w}.png`) });
    check(`${name}: no errors`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // The header with everything in it: a chapter of the book, a long title, and more and more slides.
  {
    const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Επανάληψη στις συναρτήσεις και στις ευθείες', subject: 'Μαθηματικά', language: 'el' }) })).json();
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
    await new Promise((ok, no) => { ws.on('open', ok); ws.on('error', no); });
    const tell = (m) => ws.send(JSON.stringify(m));
    tell({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: 'header-probe', name: 'Probe' });
    const { subjectId, bookId, chapter } = require('../shared/books/lykeio.json').subjects.filter((s) => s.books.length).map((s) => ({ subjectId: s.id, bookId: s.books[0], chapter: undefined }))[0];
    tell({ type: 'room:set_lesson', lesson: { subjectId, bookId, chapter } });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR', reducedMotion: 'reduce' });
    await ctx.addInitScript(([code, token]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${code}`, token);
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    }, [room.code, teacherToken]);
    const page = await ctx.newPage();
    await page.goto(`${server.url}/?role=teacher&room=${room.code}`);
    await page.waitForSelector('[data-testid="lesson-clock"]');
    for (let slides = 1; slides <= 5; slides++) {
      if (slides > 1) tell({ type: 'board:page_add', background: 'plain' });
      await page.waitForTimeout(300);
      for (const width of [1024, 1160, 1280, 1366, 1440, 1536, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(80);
        const under = await page.evaluate(hidden);
        const cut = await page.evaluate(() => [...document.querySelectorAll('header button[title^="1. "]')].filter((b) => b.clientWidth && b.clientWidth < 64).length);
        check(`${width}px, ${slides} slides: a tab has room for the title of its slide`, cut === 0);
        if (under.length || slides === 3 || slides === 4) await page.screenshot({ path: path.join(out, `header-${width}-${slides}.png`), clip: { x: 0, y: 0, width, height: 60 } });
        check(`${width}px, ${slides} slides: all of the header can be seen`, under.length === 0, under.join(' | '));
      }
    }
    ws.close();
    await ctx.close();
  }

  // From the first page: a teacher starts a board, and the open tab can be seen on a phone.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'el-GR' });
  await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const page = await ctx.newPage();
  await page.goto(`${server.url}/?tab=archive`);
  const tab = page.locator('nav [aria-current="page"]');
  await tab.waitFor();
  const box = await tab.boundingBox();
  check('phone: the open tab is brought into view', box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  await page.goto(server.url);
  await page.locator('[data-start-board]').click();
  check('the first card for teachers starts a new board', await page.getByRole('button', { name: 'Επόμενο' }).or(page.getByRole('button', { name: /Συνέχεια/ })).first().waitFor({ timeout: 4000 }).then(() => true, () => false));
  await page.screenshot({ path: path.join(out, 'start.png') });
});
