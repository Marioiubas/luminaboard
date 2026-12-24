// Students are people, not names: two students called Μαρία on one school computer, one of them
// continuing on another device with their code, homework handed in under the same name, and the
// teacher joining two entries that are one student (and taking it back).
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.env.E2E_OUT, 'identity');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const until = async (f, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(150)) {
    const v = await f().catch(() => null);
    if (v) return v;
  }
  return null;
};

(async () => {
  const post = (url, body, headers = {}) => fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const { room, teacherToken } = await (await post('/api/rooms', { title: 'Ορμή', subject: 'Φυσική', background: 'white', language: 'el' })).json();
  const code = room.code;
  const auth = { 'x-teacher-token': teacherToken };
  const report = async () => (await (await fetch(`${BASE}/api/rooms/${code}/learning`, { headers: auth })).json()).report;

  let live = room;
  const tws = new WebSocket(`${BASE.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((resolve) => {
    tws.on('open', () => tws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', teacherToken, clientId: 'teacher-probe', name: 'T' })));
    tws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { live = m.room; resolve(); }
      if (m.type === 'presence:update') live = { ...live, students: m.students };
    });
  });
  const questions = [1, 2, 3].map((n) => ({ id: `q${n}`, prompt: `Ερώτηση ${n} για την ορμή;`, topic: 'Ορμή', type: 'mcq', options: ['σωστή απάντηση', 'λάθος απάντηση'], correctIndex: 0, explanation: '' }));
  tws.send(JSON.stringify({ type: 'ai:publish_artifact', artifact: { id: 'quiz-id', kind: 'quiz', title: 'Τεστ ορμής', createdAt: Date.now(), providerUsed: 'test', liveOnStudents: true, sourceSummary: '', revealed: false, questions } }));

  const browser = await chromium.launch();
  const errors = [];
  const device = async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'el-GR' });
    ctx.setDefaultTimeout(8000);
    await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    return ctx;
  };
  const open = async (ctx, url) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(BASE + url);
    return page;
  };
  /** The join form on the front page, filled in. */
  const form = async (ctx) => {
    const page = await open(ctx, `/?room=${code}`);
    const box = page.locator('form', { has: page.locator('input[placeholder="K7M9P2"]') }).first();
    await box.locator('input').nth(1).fill('Μαρία');
    return { page, box, who: box.locator('[data-testid="student-identity"]') };
  };
  const enter = async ({ page, box }) => {
    await box.locator('button[type="submit"]').click();
    await page.locator('h4', { hasText: 'Ερώτηση 1' }).first().waitFor();
  };
  const answer = async ({ page }, text) => {
    for (const n of [1, 2, 3]) {
      const card = page.locator('h4', { hasText: `Ερώτηση ${n}` }).first().locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
      await card.getByRole('button', { name: text }).first().click();
    }
    await page.getByRole('button', { name: /Υποβολή/ }).first().click();
  };

  // ------------------------------------------------------------- one school computer, two students
  const school = await device();
  const one = await form(school);
  check('a new name is simply new here', (await one.who.getAttribute('data-known')) === 'no');
  await enter(one);
  await answer(one, 'σωστή απάντηση');
  await wait(400);

  const two = await form(school);
  check('the computer says it knows this name', (await two.who.getAttribute('data-known')) === 'yes' && /γνωρίζει/.test(await two.who.innerText()));
  await two.box.locator('[data-testid="another-student"]').click();
  await two.page.screenshot({ path: path.join(OUT, 'join.png') });
  await enter(two);
  await answer(two, 'λάθος απάντηση');

  const both = await until(async () => {
    const r = await report();
    return r.students.length === 2 && r;
  });
  check('two students called Μαρία are two students', Boolean(both), both && both.students.map((s) => `${s.student} ${s.overall}`).join(', '));
  const [strong, weak] = both ? [...both.students].sort((a, b) => b.overall - a.overall) : [];
  check('their results are not mixed', strong && strong.overall > 0.7 && weak.overall < 0.4 && strong.student !== weak.student);
  check('classmates do not receive ids', !(await one.page.evaluate(() => document.documentElement.outerHTML)).includes('stu-'));

  // ------------------------------------------------------------- the first one, on another device
  const again = await form(school);
  // This tab starts as the last one used: the second Μαρία. The first one's code comes from their own tab.
  const firstCode = await one.page.evaluate(() => {
    const id = sessionStorage.getItem('luminaboard:student-profile');
    return JSON.parse(localStorage.getItem('luminaboard:student-profiles:v1')).find((p) => p.id === id).code;
  });
  await again.who.getByRole('button', { name: 'Ο κωδικός μου' }).click();
  const shown = await again.who.locator('[data-testid="student-code"]').innerText();
  check('the code can be read, in groups of four', /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/.test(shown) && shown.replace(/-/g, '') !== firstCode, shown.length + ' characters');
  await again.page.close();

  const home = await device();
  const three = await form(home);
  await three.who.getByRole('button', { name: 'Έχω κωδικό' }).click();
  await three.who.locator('input').fill('λάθος');
  await three.who.getByRole('button', { name: 'Χρήση' }).click();
  check('a wrong code is explained', /δεν είναι κωδικός/.test(await three.who.innerText()));
  await three.who.locator('input').fill(firstCode.toLowerCase());
  await three.who.getByRole('button', { name: 'Χρήση' }).click();
  await enter(three);
  const joined = await until(async () => live.students.filter((s) => s.studentId === strong.id).length === 2);
  check('with the code, the other device is the same student', Boolean(joined) && (await report()).students.length === 2);

  // ------------------------------------------------------------- homework under the same name
  const recap = await (await post(`/api/rooms/${code}/recap`, {}, auth)).json();
  const hw = recap.homework;
  const share = await (await post(`/api/recaps/${recap.recap.id}/share`, { enabled: true }, auth)).json();
  const token = share.shareToken;
  if (token) {
    const page = await open(home, `/?view=homework&id=${hw.id}&s=${token}`);
    await page.locator('#homework-student-name').fill('Μαρία');
    check('homework knows the student too', (await page.locator('[data-testid="student-identity"]').getAttribute('data-known')) === 'yes');
    await page.screenshot({ path: path.join(OUT, 'homework.png') });
    // The server's safe copy is late, and then the server is another one: the page hands in again by itself.
    const sent = [];
    let asked = 0;
    await page.route('**/api/homework/*/submit', async (route) => {
      sent.push(route.request().postDataJSON());
      const res = await route.fetch(), body = await res.json();
      sent[sent.length - 1].got = body.submission.id;
      await route.fulfill({ response: res, json: sent.length === 1 ? { ...body, safe: false, receipt: 'other-server' } : body });
    });
    await page.route('**/api/saved/other-server', (route) => new Promise((go) => { setTimeout(go, 700); }).then(() => route.fulfill({ json: { state: ++asked < 3 ? 'waiting' : 'unknown' } })));
    await page.locator('form button[type="submit"]').click();
    const unfinished = page.locator('form .bg-amber-50 button').last();
    await unfinished.waitFor();
    check('questions left empty are announced in Greek', /ερωτήσεις δεν έχουν απάντηση|Μία ερώτηση/.test(await page.locator('form .bg-amber-50').last().innerText()));
    await unfinished.click();
    await page.locator('[data-copying]').waitFor();
    check('the student is told that the copy is late', /Κράτα τη σελίδα ανοιχτή/.test(await page.locator('[data-copying]').innerText()));
    await page.locator('[data-copying]').waitFor({ state: 'detached' });
    const kept = (await (await fetch(`${BASE}/api/homework/${hw.id}/submissions`, { headers: auth })).json()).submissions;
    check('what was handed in goes again by itself, and is there once', sent.length === 2 && sent[1].again === sent[0].got && sent[1].got === sent[0].got && kept.length === 1, JSON.stringify({ n: sent.length, kept: kept.length }));
    const sub = await until(async () => (await (await fetch(`${BASE}/api/homework/${hw.id}/submissions`, { headers: auth })).json()).submissions[0]);
    check('the answer sheet belongs to the right Μαρία', sub && sub.studentId === strong.id && sub.studentName === strong.student, sub && sub.studentName);
  } else check('the homework can be shared', false, JSON.stringify(share).slice(0, 160));

  // ------------------------------------------------------------- the teacher joins two entries
  const tctx = await device();
  await tctx.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
  }, [code, teacherToken]);
  const teacher = await open(tctx, `/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]');
  await teacher.locator('button', { has: teacher.locator('svg') }).filter({ hasText: /^Τάξη\d*$/ }).first().click();
  await teacher.locator('[data-testid="open-class-learning"]').click();
  const chips = teacher.locator('[data-testid="learning-student"]');
  await chips.first().waitFor();
  check('the teacher sees two different names', (await chips.count()) === 2, (await chips.allInnerTexts()).join(' | '));
  await chips.filter({ hasText: '(2)' }).click();
  await teacher.locator('[data-testid="same-student-as"]').selectOption({ index: 1 });
  check('joined: one student', Boolean(await until(async () => (await chips.count()) === 1)));
  await teacher.locator('[data-testid="same-student"]').waitFor();
  await teacher.screenshot({ path: path.join(OUT, 'same-student.png') });
  await teacher.locator('[data-testid="same-student"] button').click();
  check('separated again: two students', Boolean(await until(async () => (await chips.count()) === 2)));
  const stranger = await post(`/api/rooms/${code}/students/same`, { studentId: strong.id, into: weak.id });
  check('only the teacher can do this', stranger.status === 403, String(stranger.status));

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  tws.close();
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
