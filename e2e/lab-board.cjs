// The function study on a live board: the teacher's own function with a letter in it, the class seeing
// the same, each step answered by the student first, its method, a question to Lumina, a point that
// moves on the curve, and steps written on the board without landing on anything.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const lib = require('./lib.cjs');
const { WebSocket, check, onExit, run, startServer } = lib;

const OUT = process.env.E2E_OUT || path.join(lib.OUT, 'lab-board');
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
  const server = await startServer(4171, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, API_RATE_LIMIT_PER_MIN: '2000', AI_RATE_LIMIT_PER_MIN: '300' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μελέτη', subject: 'Μαθηματικά', background: 'white', language: 'el' }) })).json();
  /** As the teacher's second screen: sends something, or only reads the board. */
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
  await asTeacher((r) => ({ type: 'widget:pin', widget: { id: 'wid-study', pageId: r.currentPageId, artifactId: 'lab:maths-studio:e2e1', widgetKind: 'lab:maths-studio', x: 812, y: 60, width: 740, height: 800 } }));

  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  const open = async (url, teacher) => {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: 'el-GR' });
    await ctx.addInitScript(([c, tok]) => {
      if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
      localStorage.setItem('lumina.lang', 'el');
    }, [room.code, teacher ? teacherToken : '']);
    const p = await ctx.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await p.goto(`${server.url}${url}`);
    await p.locator('[data-solver-steps]').waitFor({ timeout: 15000 });
    return p;
  };
  const [teacher, student] = await Promise.all([open(`/?role=teacher&room=${room.code}`, true), open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Ελένη')}`)]);
  const f = (p) => p.locator('[data-solver-f] annotation').first().textContent();
  const step = (p, id) => p.locator(`[data-solver-block=${id}]`);

  // ---- the teacher's own function, with a letter
  const box = teacher.getByLabel('f(x) =', { exact: true });
  await box.fill('x^2 - 2κx + 5');
  const slider = teacher.locator('[data-lab-frame] input[type=range]').first();
  await slider.waitFor();
  check(true, 'a letter in the function gets its own slider');
  await slider.fill('3');
  check(await until(async () => /6/.test(await f(student))), `the class sees the teacher's function with κ = 3 (${await f(student)})`);
  check(await until(async () => /[-−]4/.test(await student.locator('[data-solver-steps]').innerText())), 'and its full study, with the minimum −4');
  check((await student.getByLabel('f(x) =', { exact: true }).isDisabled()) || !(await student.getByLabel('f(x) =', { exact: true }).isEditable()), 'a student who follows does not change it');
  await teacher.screenshot({ path: path.join(OUT, '1-own-function.png') });

  // ---- keys for what a keyboard has not
  await box.fill('');
  await teacher.getByRole('button', { name: 'ln', exact: true }).click();
  await teacher.keyboard.type('x');
  check((await box.inputValue()) === 'ln(x)', `the keys write into the box, at the cursor (${await box.inputValue()})`);
  await box.fill('x^2 - 2κx + 5');

  // ---- a point on the curve
  await teacher.getByRole('button', { name: 'Σημείο στην καμπύλη' }).click();
  check(await until(async () => (await student.locator('[data-solver-point]').count()) === 1), 'the moving point is on the students’ screens too');
  const before = await student.locator('[data-solver-point]').innerText();
  const plot = await teacher.locator('[data-lab-frame] svg[role=img]').first().boundingBox();
  await teacher.mouse.move(plot.x + plot.width * 0.5, plot.y + plot.height * 0.5);
  await teacher.mouse.down();
  await teacher.mouse.move(plot.x + plot.width * 0.62, plot.y + plot.height * 0.5, { steps: 6 });
  await teacher.mouse.up();
  check(await until(async () => (await student.locator('[data-solver-point]').innerText()) !== before), `dragged by the teacher, it moves for the class (${before} → ${await student.locator('[data-solver-point]').innerText()})`);
  await teacher.getByRole('button', { name: 'Μεγέθυνση' }).last().click();
  await teacher.screenshot({ path: path.join(OUT, '2-point.png') });

  // ---- steps on the board
  const write = (id) => step(teacher, id).getByRole('button', { name: 'Γράψτε στον πίνακα' }).click();
  await write('domain');
  await write('monotony');
  const onBoard = async () => { const r = await asTeacher(); return r.pages.find((p) => p.id === r.currentPageId).elements; };
  const els = await until(async () => { const e = await onBoard(); return e.length >= 4 && e; });
  const card = { x1: 812, y1: 60, x2: 1552, y2: 860 };
  const rect = (e) => ({ x1: e.x, y1: e.y, x2: e.x + (e.width || 200), y2: e.y + (e.height || (e.fontSize || 28)) });
  const meet = (a, b) => a.x1 < b.x2 - 2 && b.x1 < a.x2 - 2 && a.y1 < b.y2 - 2 && b.y1 < a.y2 - 2;
  const rects = (els || []).map(rect);
  check(rects.length >= 4 && !rects.some((r, i) => meet(r, card) || rects.slice(i + 1).some((o) => meet(r, o))), `two steps written on the board, on nothing else (${rects.length} lines)`);
  check(rects.length > 0 && Math.min(...rects.map((r) => r.y1)) < 120, 'they start at the top of the slide');
  await teacher.waitForTimeout(400);
  await teacher.screenshot({ path: path.join(OUT, '3-steps-on-board.png') });
  check((await step(student, 'domain').getByRole('button', { name: 'Γράψτε στον πίνακα' }).count()) === 0, 'only the teacher can write them');

  // ---- you first
  await teacher.getByLabel('Πρώτα εσείς: απαντήστε κάθε βήμα').check();
  check(await until(async () => (await student.locator('[data-solver-block]').count()) === 1 && (await step(student, 'domain').getAttribute('data-asked')) === 'true'), 'you first: the student sees one step, and it asks');
  const answer = async (text) => {
    const at = student.locator('[data-asked] [data-try]:not([data-try=right])').first();
    await at.getByLabel('Η απάντησή σας').fill(text);
    await at.getByRole('button', { name: 'Έλεγχος' }).click();
    return (await at.count()) ? at.locator('[role=status]').innerText() : 'Σωστό.';
  };
  check(/Δεν είναι αυτό/.test(await answer('(0, +∞)')), 'a wrong answer is told so, without the right one');
  await student.screenshot({ path: path.join(OUT, '4-you-first.png') });
  await answer('ℝ');
  check(await until(async () => (await student.locator('[data-asked]').count()) === 0), 'ℝ is right, and the step opens');
  // The teacher goes on until the derivative.
  await teacher.getByRole('button', { name: 'Δείξτε μου το βήμα' }).click();
  while ((await step(teacher, 'monotony').count()) === 0) {
    const show = teacher.getByRole('button', { name: 'Δείξτε μου το βήμα' });
    if (await show.count()) await show.click();
    await teacher.getByRole('button', { name: 'Επόμενο βήμα' }).click();
  }
  await until(async () => (await step(student, 'monotony').count()) === 1);

  // ---- the method, and Lumina
  await step(student, 'monotony').getByRole('button', { name: 'Μέθοδος' }).click();
  const guide = student.locator('[data-solver-guide]');
  check(/Συχνό λάθος/.test(await guide.innerText()), 'a student opens the method on their own screen');
  check((await teacher.locator('[data-solver-guide]').count()) === 0, '…and it does not open for the class');
  const ask = async (q) => { await guide.getByLabel('Ρωτήστε τη Lumina για αυτό το βήμα').fill(q); await guide.locator('button[type=submit]').click(); };
  await ask('Πώς ξεκινάω;');
  await guide.locator('[data-solver-reply]').waitFor();
  check(/Ποιος κανόνας/.test(await guide.locator('[data-solver-reply]').innerText()), 'Lumina helps with the method');
  await student.screenshot({ path: path.join(OUT, '5-method.png') });
  await ask('ΦΑΝΕΡΩΣΕ την απάντηση');
  await guide.getByRole('alert').waitFor().catch(async () => { console.log(await guide.innerText(), server.log.slice(-600)); });
  check(!/2x/.test(await guide.innerText()), 'a reply that gives the answer away is not shown');
  await answer('2x-6');
  check((await student.locator('[data-try=right]').count()) === 1, 'the derivative, typed, is right');
  await student.screenshot({ path: path.join(OUT, '6-derivative.png') });

  // ---- exercises for the study: a ready one, the teacher's own function, one from the book
  await teacher.getByLabel('Πρώτα εσείς: απαντήστε κάθε βήμα').uncheck();
  await teacher.getByRole('button', { name: 'Ασκήσεις', exact: true }).click();
  const list = teacher.locator('[data-study-exercises]');
  check((await list.locator('[data-study]').count()) >= 8, 'the ready exercises of a class');
  await list.locator('[data-lab-books]').waitFor();
  check((await list.getByText('Επίσημες λύσεις (PDF)').count()) > 0, 'with the book’s own and their official solutions');
  await teacher.screenshot({ path: path.join(OUT, '7-exercises.png') });
  await list.locator('textarea').fill('Δίνεται η συνάρτηση f(x) = x³ − 12x. Να τη μελετήσετε ως προς τη μονοτονία.');
  await list.getByRole('button', { name: 'Βάλτε την στο πείραμα' }).click();
  await list.getByRole('button', { name: 'Ναι, ξεκινήστε την' }).click();
  const task = (p) => p.locator('[data-study-task]');
  check(await until(async () => (await task(student).count()) === 1 && /12/.test(await task(student).innerText())), 'a pasted exercise starts for the class, once the teacher agrees');
  await teacher.screenshot({ path: path.join(OUT, '8-pasted.png') });
  const had = (await onBoard()).length;
  await task(teacher).getByRole('button', { name: 'Στον πίνακα', exact: true }).click();
  check(await until(async () => (await onBoard()).length > had), 'the exercise is written on the board');
  await teacher.waitForTimeout(400);
  await teacher.screenshot({ path: path.join(OUT, '9-on-board.png') });

  // ---- an exercise of a physics experiment: from the book, changed, written on the board
  await asTeacher(() => ({ type: 'board:page_add', title: 'Κίνηση', background: 'white' }));
  const slide = (await asTeacher()).pages.at(-1).id;
  await asTeacher(() => ({ type: 'board:page_switch', pageId: slide }));
  await asTeacher(() => ({ type: 'widget:pin', widget: { id: 'wid-motion', pageId: slide, artifactId: 'lab:motion:e2e2', widgetKind: 'lab:motion', x: 700, y: 60, width: 840, height: 800 } }));
  const tools = teacher.getByRole('toolbar').getByRole('button', { name: 'Άσκηση', exact: true });
  await tools.waitFor({ timeout: 15000 });
  await tools.click();
  const ex = teacher.locator('[data-lab-exercise]');
  await ex.waitFor();
  await ex.getByRole('button', { name: 'Όλες οι ασκήσεις' }).click();
  await ex.locator('textarea').fill('ΤΡΙΒΗ: σώμα ολισθαίνει σε τραχύ δάπεδο με μ = 0,2. Πόσο έργο παράγει η τριβή;');
  await ex.getByRole('button', { name: 'Βάλτε την στο πείραμα' }).click();
  check(await until(async () => /δεν λύνει αυτή την άσκηση/.test(await ex.locator('[data-paste-exercise]').innerText())), 'what the experiment cannot work out is said so');
  await ex.locator('textarea').fill('ΚΕΝΟ: αυτοκίνητο κινείται με 20 m/s και φρενάρει με 5 m/s². Σε πόσα μέτρα σταματά;');
  await ex.getByRole('button', { name: 'Βάλτε την στο πείραμα' }).click();
  await ex.getByRole('button', { name: 'Ναι, ξεκινήστε την' }).waitFor();
  check(/δεν υπάρχουν στο κείμενό σας: 4\./.test(await ex.locator('[data-paste-found]').innerText()), 'a number that is not in the pasted text is pointed out');
  await teacher.screenshot({ path: path.join(OUT, '10-check.png') });
  await ex.getByRole('button', { name: 'Ναι, ξεκινήστε την' }).click();
  await teacher.locator('[data-own=a]').click();
  await teacher.keyboard.type('5');
  await teacher.keyboard.press('Enter');
  check(await until(async () => /20 m\/s.*5 m\/s²/.test(await student.locator('[data-lab-exercise]').innerText().catch(() => ''))), 'the class sees the exercise with the teacher’s numbers');
  await student.locator('[data-lab-exercise] input').fill('40');
  await student.locator('[data-lab-exercise] button[type=submit]').click();
  check(await until(async () => /Σωστά: 1 από 1/.test(await teacher.locator('[data-exercise-tally]').innerText().catch(() => ''))), 'and its right answer counts');
  await ex.getByRole('button', { name: 'Λύση', exact: true }).click();
  await ex.getByRole('button', { name: 'Στον πίνακα με τη λύση' }).click();
  check(await until(async () => JSON.stringify(await onBoard()).includes('40')), 'the exercise and its solution are written on the board');
  await teacher.waitForTimeout(500);
  await teacher.screenshot({ path: path.join(OUT, '11-solution-on-board.png') });

  check(!errors.length, `no page errors ${errors.slice(0, 3).join(' | ')}`);
});
