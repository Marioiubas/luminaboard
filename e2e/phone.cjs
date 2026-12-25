// The boards and the front page on a small phone: nothing to press lies outside the screen, every button has
// a name, and every window that opens from a menu says what it is, fits, and closes with Escape.
// AXE=<path to axe.min.js> also runs that checker on every window (it is not part of the project).
const { chromium } = require('playwright');
const path = require('path');
const lib = require('./lib.cjs');
const { run, startServer, OUT } = require('./lib.cjs');

const check = (ok, what, why = '') => lib.check(ok, ok || !why ? what : `${what}: ${why}`);

/** What a person cannot reach: controls outside the screen (unless their row scrolls) and controls with no name. */
const troubles = () => {
  const shown = [...document.querySelectorAll('button, input, select, a[href], textarea')].filter((e) => {
    const b = e.getBoundingClientRect();
    return b.width > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0';
  });
  const scrolls = (e) => {
    for (let q = e.parentElement; q; q = q.parentElement) if (/auto|scroll/.test(getComputedStyle(q).overflowX) && q.scrollWidth > q.clientWidth) return true;
    return false;
  };
  const say = (e) => (e.getAttribute('aria-label') || e.textContent || e.title || e.placeholder || e.outerHTML).trim().slice(0, 60);
  // An example such as «K7M9P2» is no name when the real one stands beside it, tied to nothing.
  const unlinked = (e) => [e.previousElementSibling, e.parentElement?.previousElementSibling].some((q) => q?.tagName === 'LABEL' && !q.control);
  const out = shown.filter((e) => {
    const b = e.getBoundingClientRect();
    return (b.left < -1 || b.right > innerWidth + 1) && !scrolls(e);
  });
  const nameless = shown.filter((e) => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.title || e.labels?.length || (e.placeholder && !unlinked(e)) || e.querySelector('img[alt]:not([alt=""])') || e.type === 'hidden'));
  return [...out.map((e) => `outside: ${say(e)}`), ...nameless.map((e) => `no name: ${say(e)}`)];
};

run(async () => {
  const server = await startServer(4151, { NODE_ENV: 'test', API_RATE_LIMIT_PER_MIN: '3000' });
  const post = async (p, body) => (await fetch(server.url + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
  const { room, teacherToken } = await post('/api/rooms', { title: 'Κρούσεις', subject: 'Φυσική', language: 'el' });
  const { studySpace } = await post('/api/study-spaces', { title: 'Μελέτη', subject: 'Φυσική', studentName: 'Μαρία' });
  const { course } = await post('/api/courses', { name: 'Φυσική Γ1', subject: 'Φυσική' });
  const browser = await chromium.launch();
  const errors = [];
  let windows = 0;

  const open = async (where) => {
    const c = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'el-GR' });
    await c.addInitScript(([code, token]) => {
      localStorage.setItem('luminaboard:lang', 'el');
      sessionStorage.setItem(`luminaboard:teacher-token:${code}`, token);
    }, [room.code, teacherToken]);
    const p = await c.newPage();
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push(`${where}: ${e.message}`));
    await p.goto(server.url + where);
    await p.waitForTimeout(1500);
    return p;
  };
  const look = async (p, what) => {
    const bad = await p.evaluate(troubles);
    if (process.env.AXE) {
      await p.addScriptTag({ path: process.env.AXE });
      const found = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] })).violations.map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes[0].html.replace(/\s+/g, ' ').slice(0, 230)}`));
      for (const f of found) console.log(`  axe ${what}: ${f}`);
    }
    return bad;
  };
  const dialog = (p) => p.locator('[role=dialog]').last();
  /** One window: opened by `press`, looked at, closed with Escape. */
  const windowOf = async (p, name, press) => {
    await press();
    await p.waitForTimeout(350);
    if (!(await p.locator('[role=dialog]').count())) return false;
    windows += 1;
    const title = await dialog(p).evaluate((e) => e.getAttribute('aria-label') || document.getElementById(e.getAttribute('aria-labelledby') || '')?.textContent || '');
    const bad = await look(p, name);
    const inside = await dialog(p).evaluate((e) => e.contains(document.activeElement));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
    const gone = (await p.locator('[role=dialog]').count()) === 0;
    check(Boolean(title) && inside && gone && !bad.length, `window «${name}»: named, takes the keyboard, fits, closes with Escape`, [title ? '' : 'no title', inside ? '' : 'keyboard left outside', gone ? '' : 'stayed open', ...bad.slice(0, 5)].filter(Boolean).join(' | '));
    if (!gone) { await p.reload(); await p.waitForTimeout(1500); }
    return true;
  };

  // ---- the front page
  const front = async () => {
    for (const where of ['/', `/?course=${course.permanentCode}`]) {
      const p = await open(where);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const bad = await look(p, where);
      check(wide <= 1 && !bad.length, `front page ${where.slice(0, 9)}: fits`, `${wide}px ${bad.slice(0, 5).join(' | ')}`);
      if (where === '/') {
        await p.screenshot({ path: path.join(OUT, 'phone-front.png') });
        for (const name of ['Είσοδος', 'Σύνδεση']) await windowOf(p, name, () => p.locator('header').getByRole('button', { name, exact: true }).click());
      }
      await p.context().close();
    }
  };

  // ---- the three boards
  const board = async (what, where, menus) => {
    const p = await open(where);
    if (what === 'teacher') await p.getByRole('button', { name: 'Όχι τώρα' }).click().catch(() => {});
    await p.waitForTimeout(300);
    const rest = await look(p, what);
    check(!rest.length, `${what}: everything within the screen`, rest.slice(0, 6).join(' | '));
    await p.screenshot({ path: path.join(OUT, `phone-${what}.png`) });
    const paper = await p.locator('canvas').first().evaluate((e) => e.getBoundingClientRect().width);
    check(paper >= 340, `${what}: the board has the whole width`, `${Math.round(paper)}px`);

    for (const menu of menus) {
      const button = p.locator('header').getByRole('button', { name: menu });
      await button.click();
      const list = p.locator('header .shadow-float');
      const bad = await look(p, menu);
      check(!bad.length, `${what} › ${menu}: the menu fits`, bad.slice(0, 5).join(' | '));
      const names = (await list.locator('button').evaluateAll((all) => all.map((b) => b.textContent.trim())));
      await p.keyboard.press('Escape');
      for (let i = 0; i < names.length; i++) {
        if (/Τέλος|Διαγραφ|^\d|λ$|Κλείδωμα|Έναρξη/.test(names[i])) continue;
        if (!(await list.count())) await button.click();
        const item = list.locator('button').nth(i);
        if (!(await item.isEnabled().catch(() => false))) continue;
        await windowOf(p, `${what} › ${names[i]}`, () => item.click());
      }
    }
    // The menus of the toolbar.
    const tools = p.locator('[role=toolbar] button');
    for (let i = 0; i < await tools.count(); i++) {
      if (!(await tools.nth(i).isVisible())) continue;
      const name = await tools.nth(i).evaluate((e) => (e.getAttribute('aria-label') || e.title || e.textContent).trim().slice(0, 40));
      if (/Καθαρισμός|Αναίρεση/.test(name)) continue;
      await p.locator('[role=toolbar] > div > button, [role=toolbar] > button').first().waitFor();
      await tools.nth(i).click().catch(() => {});
      await p.waitForTimeout(120);
      const bad = await p.evaluate(troubles);
      if (bad.length) check(false, `${what} toolbar «${name}»: its menu fits`, bad.slice(0, 5).join(' | '));
      await p.keyboard.press('Escape');
      if (await p.locator('[role=toolbar] .shadow-float, [role=toolbar] .shadow-modal').count()) await tools.nth(i).click().catch(() => {});
    }
    // The side panel covers the board and goes away again.
    const side = p.locator('header button').last();
    await side.click();
    await p.waitForTimeout(300);
    const panel = p.locator('aside:visible').last();
    const width = await panel.evaluate((e) => e.getBoundingClientRect().width);
    const bad = await look(p, `${what} panel`);
    check(width >= 355 && !bad.length, `${what}: the side panel takes the screen`, `${Math.round(width)}px ${bad.slice(0, 4).join(' | ')}`);
    await side.click();
    check(!(await panel.isVisible().catch(() => false)), `${what}: and closes`);
    await p.context().close();
  };

  await Promise.all([
    front(),
    board('teacher', `/?role=teacher&room=${room.code}`, ['Τάξη', 'Ρυθμίσεις']),
    board('study', `/?view=study&id=${studySpace.id}`, []),
    board('student', `/?role=student&room=${room.code}&name=Μαρία`, []),
  ]);
  check(windows >= 12, 'the windows were really opened', `${windows}`);
  check(!errors.length, 'no page errors', errors.slice(0, 3).join(' | '));
  await browser.close();
});
