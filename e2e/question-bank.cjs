// Question bank and polls in Greek: decimals, choosing the correct answer, topic kept, launch errors.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const made = await (await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Ταχύτητα', subject: 'Φυσική', language: 'el' }) })).json();
  const code = made.room.code;
  const student = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((r) => student.on('open', r));
  student.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 's1', name: 'Ελένη' }));
  let room, published;
  student.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'room:state') room = m.room; if (m.type === 'ai:artifact_published') published = m.artifact; });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'el-GR', viewport: { width: 1360, height: 900 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(([c, t]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, t), [code, made.teacherToken]);
  await p.goto(`${BASE}/?role=teacher&room=${code}`);
  await p.waitForSelector('canvas', { timeout: 20000 });
  await sleep(800);
  await p.keyboard.press('Escape');

  const teacher = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((r) => teacher.on('open', r));
  teacher.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', clientId: 't2', name: 'T', teacherToken: made.teacherToken }));
  await sleep(300);
  teacher.send(JSON.stringify({ type: 'poll:create', question: 'Πόση είναι η ταχύτητα;', options: ['3,5 m/s', '4,5 m/s', '5 m/s', '6 m/s', '7,5 m/s'] }));
  await sleep(500);

  const openBank = async () => {
    await p.keyboard.press('Control+k');
    await p.keyboard.type('Τράπεζα');
    await sleep(300);
    await p.keyboard.press('Enter');
    await p.waitForSelector('#question-bank-title', { timeout: 5000 });
  };
  await openBank();
  const dlg = p.locator('[role=dialog][aria-labelledby=question-bank-title]');
  const before = (await (await fetch(`${API}/api/question-bank`)).json()).items.length;
  await sleep(600);
  check(!(await p.locator('[data-testid=walkthrough]').isVisible()), 'the first-steps card does not cover the open window');

  // The topic survives class updates.
  const topic = dlg.locator('form input').nth(0);
  await topic.fill('Μέση ταχύτητα');
  student.send(JSON.stringify({ type: 'qa:ask', text: 'Τι είναι;', anonymous: true }));
  await sleep(700);
  check((await topic.inputValue()) === 'Μέση ταχύτητα', 'the typed topic survives a class update');

  await dlg.getByRole('button', { name: /ψηφοφορία/i }).first().click();
  const sel = dlg.locator('select');
  const opts = await sel.locator('option').allTextContents();
  check(opts.length === 6 && opts[1].includes('3,5 m/s') && opts[5].includes('7,5'), `every poll option can be the correct one: ${opts.join(' / ')}`);
  await dlg.locator('button[type=submit]').click();
  check(await dlg.getByRole('alert').isVisible(), `saving without a correct answer asks for it: ${await dlg.getByRole('alert').textContent()}`);
  await p.screenshot({ path: `${process.env.E2E_OUT}/bank.png` });
  await sel.selectOption('4');
  await dlg.locator('button[type=submit]').click();
  await sleep(700);
  const items = (await (await fetch(`${API}/api/question-bank`)).json()).items;
  const mine = items.find((i) => i.prompt === 'Πόση είναι η ταχύτητα;' && i.topic === 'Μέση ταχύτητα');
  check(items.length === before + 1 && mine?.correctIndex === 4 && mine.options.length === 5 && mine.sourceKind === 'poll', `saved once, with the fifth answer correct (${mine?.options?.[mine?.correctIndex]})`);

  // Launch it: the class gets it and the correct one survives the cut to four.
  await dlg.getByRole('button', { name: /Επιλογή Πόση|Πόση/ }).first().click();
  await dlg.locator('button.bg-emerald-700').click();
  await sleep(900);
  const quiz = published;
  check(!!quiz && /Φυσική/.test(quiz.title) && quiz.questions[0].options.includes('7,5 m/s'), `students get the exit ticket: ${quiz?.title}`);
  check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
  for (const i of items) if (i.id === mine?.id) await fetch(`${API}/api/question-bank/${i.id}`, { method: 'DELETE' });
  student.close(); teacher.close();
  await browser.close();
})().catch((e) => { console.log('FAIL', e.message); failed++; }).finally(() => { console.log(failed ? `${failed} failed` : 'all passed'); process.exit(failed ? 1 : 0); });
