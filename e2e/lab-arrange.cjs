// An experiment on a live board made the teacher's own: dragged in its picture, given a title, with
// settings left out, only its picture, a copy beside it to compare, both started together, a copy for
// each student, and its results written on the board. Then every handle in a picture, with the keys.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const lib = require('./lib.cjs');
const { WebSocket, check, onExit, run, startServer } = lib;

const OUT = process.env.E2E_OUT || path.join(lib.OUT, 'lab-arrange');
fs.mkdirSync(OUT, { recursive: true });
const until = async (test, ms = 6000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await test();
    if (v || Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 80));
  }
};

run(async () => {
  const server = await startServer(4172, { API_RATE_LIMIT_PER_MIN: '2000' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Βολή', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
  const asTeacher = (message) =>
    new Promise((resolve, reject) => {
      const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
      ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
      ws.on('message', (d) => {
        const m = JSON.parse(String(d));
        if (m.type !== 'room:state') return;
        if (message) ws.send(JSON.stringify(message(m.room)));
        setTimeout(() => { ws.close(); resolve(m.room); }, message ? 300 : 0);
      });
      ws.on('error', reject);
    });
  await asTeacher((r) => ({ type: 'widget:pin', widget: { id: 'wid-shot', pageId: r.currentPageId, artifactId: 'lab:projectile:e2e1', widgetKind: 'lab:projectile', x: 280, y: 80, width: 1040, height: 660 } }));

  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  const context = async (tok) => {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'el-GR' });
    await ctx.addInitScript(([c, t]) => {
      if (t) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
      localStorage.setItem('lumina.lang', 'el');
    }, [room.code, tok]);
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    return p;
  };
  const open = async (url, tok) => {
    const p = await context(tok);
    await p.goto(`${server.url}${url}`);
    await p.locator('[data-lab-frame]').first().waitFor({ timeout: 15000 });
    return p;
  };
  const [teacher, student] = await Promise.all([open(`/?role=teacher&room=${room.code}`, teacherToken), open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Ελένη')}`, '')]);
  const shot = (p, name) => p.waitForTimeout(350).then(() => p.screenshot({ path: path.join(OUT, `${name}.png`) }));
  const frame = (p, i = 0) => p.locator('[data-lab-frame]').nth(i);
  const angle = (p, i = 0) => frame(p, i).locator('[data-setting="Γωνία"] input[type=range]').inputValue();
  const drag = async (p, handle, dx, dy) => {
    let b = await handle.locator('[data-grip] circle').nth(1).boundingBox();
    // A card that was just opened may still be finding its place.
    for (let was = null, n = 0; n < 40 && !(was && b && was.x === b.x && was.y === b.y); n += 1) { was = b; await p.waitForTimeout(120); b = await handle.locator('[data-grip] circle').nth(1).boundingBox(); }
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy, { steps: 8 });
    const under = await handle.locator('[data-grip] circle').nth(1).boundingBox();
    await p.mouse.up();
    return Math.hypot(under.x + under.width / 2 - (b.x + b.width / 2 + dx), under.y + under.height / 2 - (b.y + b.height / 2 + dy));
  };

  // ---- dragged in the picture
  const aim = (p, i = 0) => frame(p, i).getByRole('button', { name: /Ταχύτητα και γωνία της βολής/ });
  const height = frame(teacher).getByRole('button', { name: /Ύψος της βολής/ });
  await aim(teacher).waitFor();
  const from = await angle(teacher);
  const off = await drag(teacher, aim(teacher), 15, -60);
  check(off < 8, `the handle stays under the hand (${off.toFixed(1)} px away)`);
  check((await angle(teacher)) !== from && (await until(async () => (await angle(student)) === (await angle(teacher)))), `the throw is aimed by hand, and the class sees it (${from}° → ${await angle(teacher)}°)`);
  check((await drag(teacher, height, 0, -40)) < 8 && Number(await frame(teacher).locator('[data-setting="Ύψος"] input[type=range]').inputValue()) > 0, 'its height too, though the picture fits itself to the numbers');
  check((await aim(student).count()) === 0, 'a student who follows has no handles');
  await shot(teacher, '1-dragged');

  // ---- its own title, and what it shows
  const customise = teacher.getByRole('button', { name: 'Προσαρμογή', exact: true });
  await customise.click();
  const panel = teacher.locator('[data-lab-arrange]');
  await panel.getByLabel('Τίτλος').fill('Βολή στο γήπεδο');
  await panel.getByRole('button', { name: 'Γωνία', exact: true }).click();
  await panel.getByRole('button', { name: 'Μέγιστο ύψος', exact: true }).click();
  await shot(teacher, '2-customise');
  check(await until(async () => (await student.getByText('Βολή στο γήπεδο').count()) > 0), 'the class sees the teacher’s title');
  check(await until(async () => (await student.locator('[data-setting="Γωνία"]').count()) === 0 && !/Μέγιστο ύψος/.test(await student.locator('[data-lab-readouts]').innerText())), 'what is left out is left out for the class');
  await panel.getByRole('button', { name: 'Γωνία', exact: true }).click();
  await panel.getByRole('button', { name: 'Μέγιστο ύψος', exact: true }).click();
  check(await until(async () => (await student.locator('[data-setting="Γωνία"]').count()) === 1), 'and it comes back');

  // ---- only the picture
  await panel.getByLabel(/Μόνο η εικόνα/).click();
  const sliders = (p) => p.locator('[data-lab-frame] input[type=range]:visible').count();
  check(await until(async () => (await sliders(student)) === 0 && (await sliders(teacher)) === 0), 'only the picture, for the teacher and the class');
  check((await teacher.locator('[data-lab-play]:visible').count()) === 1, 'the start button stays, under the picture');
  const fits = await teacher.evaluate(() => { const card = document.querySelector('[data-lab-frame]').parentElement.closest('.overflow-auto, .overflow-y-auto') ?? document.querySelector('[data-lab-frame]').parentElement; return card.scrollHeight - card.clientHeight; });
  check(fits <= 2, `the picture fits its card (${fits} px over)`);
  const wasAt = await angle(teacher);
  check((await drag(teacher, aim(teacher), -30, -20)) < 8 && (await angle(teacher)) !== wasAt, 'and it is still dragged');
  await shot(teacher, '3-picture');
  await shot(student, '3-picture-student');
  await teacher.getByRole('button', { name: 'Δείξτε τις ρυθμίσεις' }).first().click();
  check(await until(async () => (await sliders(student)) > 0), 'the sliders come back');

  // ---- one more beside it
  await teacher.getByRole('button', { name: 'Ένα ακόμη δίπλα του, για σύγκριση' }).click();
  check(await until(async () => (await teacher.locator('[data-lab-frame]').count()) === 2 && (await student.locator('[data-lab-frame]').count()) === 2), 'one more beside it, for the class too');
  const cards = (await asTeacher()).pinnedWidgets;
  const [a, b] = cards;
  check(a.x + a.width <= b.x && a.y === b.y && b.x + b.width <= 1600, 'side by side, on nothing of each other');
  check(await until(async () => (await teacher.getByText('Βολή στο γήπεδο Α').count()) + (await teacher.getByText('Βολή στο γήπεδο Β').count()) >= 1), 'with names that tell them apart');
  await frame(teacher, 1).locator('[data-setting="Γωνία"] input[type=range]').fill('75');
  check(await until(async () => (await angle(student, 1)) === '75' && (await angle(student, 0)) !== '75'), 'each has its own settings');
  await teacher.getByRole('button', { name: 'Ξεκινήστε τα όλα μαζί' }).first().click();
  const pauses = (p) => p.locator('[data-lab-play] button[aria-label="Παύση"], [data-lab-play] button:has-text("Παύση")').count();
  check(await until(async () => (await pauses(teacher)) === 2), 'both start together');
  await teacher.waitForTimeout(500);
  await shot(teacher, '4-together');
  await shot(student, '4-together-student');

  // ---- a copy for each student
  await customise.first().click();
  await panel.getByLabel(/Κάθε μαθητής μόνος του/).check();
  const own = student.locator('[data-lab-own]');
  await own.first().waitFor();
  const teachers = await angle(teacher, 0);
  await frame(student, 0).locator('[data-setting="Γωνία"] input[type=range]').fill('15');
  await student.waitForTimeout(400);
  check((await angle(student, 0)) === '15' && (await angle(teacher, 0)) === teachers, 'a student changes their own copy, and only that');
  await frame(teacher, 0).locator('[data-setting="Ύψος"] input[type=range]').fill('33');
  await student.waitForTimeout(400);
  check((await angle(student, 0)) === '15', 'the teacher’s changes do not undo it');
  await shot(student, '5-own-copy');
  await own.first().getByRole('button', { name: 'Οι ρυθμίσεις του εκπαιδευτικού' }).click();
  check(await until(async () => (await angle(student, 0)) === teachers && (await frame(student, 0).locator('[data-setting="Ύψος"] input[type=range]').inputValue()) === '33'), 'one press brings the teacher’s settings');
  await panel.getByLabel(/Κάθε μαθητής μόνος του/).uncheck();
  check(await until(async () => (await own.count()) === 0), 'and the class follows again');

  // ---- the results on the board
  await teacher.getByRole('button', { name: 'Γράψτε ρυθμίσεις και αποτελέσματα στον πίνακα' }).first().click();
  check(await until(async () => { const r = await asTeacher(); return /Βεληνεκές/.test(JSON.stringify(r.pages.flatMap((p) => p.elements))); }), 'settings and results are written on the board');
  await shot(teacher, '6-written');

  // ---- every handle in a picture moves something, with the arrow keys
  const alone = await context('');
  // As on a busy computer: whatever the page puts off for later comes 120 ms late. A key pressed must show at once all the same.
  await alone.addInitScript(() => {
    const post = MessagePort.prototype.postMessage;
    MessagePort.prototype.postMessage = function late(...a) { setTimeout(() => post.apply(this, a), 120); };
  });
  let handles = 0;
  for (const id of ['projectile', 'freefall', 'pendulum', 'circular', 'incline', 'collision', 'oscillation', 'motion', 'derivative', 'integral', 'transform', 'conics', 'quadratic', 'linear-system', 'titration', 'enzyme']) {
    await alone.goto(`${server.url}/?view=lab&id=${id}`);
    await alone.locator('[data-lab-frame]').waitFor({ timeout: 15000 });
    await alone.waitForTimeout(150);
    const all = alone.locator('[data-lab-frame] svg [role=button][aria-label*="ετακινήστε"], [data-lab-frame] svg [role=button][aria-label*="τραβήξτε"]');
    const names = await all.evaluateAll((l) => l.map((e) => e.getAttribute('aria-label')));
    const state = () => alone.evaluate(() => [...document.querySelectorAll('[data-lab-frame] input')].map((i) => i.value).join('|') + document.querySelector('[data-lab-readouts]')?.textContent);
    const dead = [];
    for (let i = 0; i < names.length; i += 1) {
      let moved = false;
      for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown']) {
        const before = await state();
        await all.nth(i).focus();
        await alone.keyboard.press(key);
        await alone.waitForTimeout(40);
        if ((await state()) !== before) { moved = true; break; }
      }
      if (!moved) dead.push(names[i]);
    }
    handles += names.length;
    check(names.length > 0 && !dead.length, `${id}: ${names.length} handle(s) move${dead.length ? `, but not ${dead.join('; ')}` : ''}`);
    await alone.screenshot({ path: path.join(OUT, `h-${id}.png`) });
  }
  check(handles >= 20, `${handles} handles in all`);
  check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
});
