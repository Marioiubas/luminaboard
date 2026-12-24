// A class paper: the teacher gives it, students write it (one loses the connection), two markers and
// a third mark it, the marks are given, and the paper is deleted.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('node:child_process');
const OUT = path.join(process.env.E2E_OUT, 'class-exam');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

/** Physics, Θέμα Γ of paper 11: the right answers and one usual mistake for each, from the server's own code. */
const physics = () => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '-e',
  "import('./server/exam/paper.ts').then((m) => console.log(JSON.stringify(Object.fromEntries(Object.entries(m.makePaper('C-2358', 11, 'Γ').keys).filter(([, k]) => k.key.slips).map(([id, k]) => [id, { v: k.key.v, slip: k.key.slips[0][0] }])))))"],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const person = async (size = { viewport: { width: 1280, height: 900 } }) => {
    const ctx = await browser.newContext({ ...size, locale: 'el' });
    await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    return p;
  };
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const room = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Γ4 Οικονομία', subject: 'Οικονομία' }) })).json();
  const code = room.room?.code ?? room.code;

  const t = await person();
  await t.addInitScript(([c, k]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, k), [code, room.teacherToken]);
  await t.goto(`${BASE}/?role=teacher&room=${code}`);
  await t.waitForSelector('canvas');
  await t.waitForTimeout(500);
  await t.keyboard.press('Control+k');
  await t.keyboard.type('Διαγωνίσματα τάξης');
  await t.keyboard.press('Enter');
  const box = t.locator('[data-class-exams]');
  await box.waitFor();
  await box.locator('[data-new]').click();
  await box.locator('[data-new-scope]').selectOption('Γ');
  check('the class’s subject is chosen already', (await box.locator('[data-new-subject]').inputValue()) === 'C-2086');
  await box.locator('[data-new-title]').fill('Διαγώνισμα Δεκεμβρίου');
  await box.locator('[data-new-two]').check();
  await box.locator('[data-new-approved]').check();
  await box.locator('[data-create]').click();
  await box.getByRole('alert').first().waitFor();
  check('a paper of approved questions only says when there are not enough', /εγκεκριμένες/.test(await box.getByRole('alert').first().innerText()));
  await box.locator('[data-new-approved]').uncheck();
  // The safe copy is late once, then the server that promised it is gone.
  let state = 'waiting';
  await t.route('**/api/rooms/*/exams', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), safe: false, receipt: 'slow' } });
  });
  await t.route('**/api/saved/slow', (route) => new Promise((go) => { setTimeout(go, 300); }).then(() => route.fulfill({ json: { state } })));
  await box.locator('[data-create]').click();
  await t.locator('[data-saved="late"]').waitFor();
  check('a late copy is said in plain words', /Κρατήστε τη σελίδα ανοιχτή/.test(await t.locator('[data-saved]').innerText()));
  await t.screenshot({ path: path.join(OUT, 'late-copy.png') });
  state = 'safe';
  await t.locator('[data-saved]').waitFor({ state: 'detached' });
  check('and the notice goes when it is there', true);
  await t.unroute('**/api/rooms/*/exams');
  const link = async (id) => (await box.locator(`[data-link="${id}"]`).inputValue()).replace(/^https?:\/\/[^/]+/, BASE);
  const forStudents = await link('students');
  const forSecond = await link('second');
  check('there is a link for the students and one for the second marker', /class-exam/.test(forStudents) && /marking/.test(forSecond));

  // Two students. One on a phone, and her connection goes for a while.
  const write = async (name, size) => {
    const p = await person(size);
    await p.goto(forStudents);
    await p.locator('[data-name]').fill(name);
    await p.locator('[data-start]').click();
    await p.waitForSelector('[data-question]');
    return p;
  };
  const maria = await write('Μαρία', { viewport: { width: 375, height: 740 } });
  const nikos = await write('Νίκος');
  check('the phone page doesn’t scroll sideways', await fits(maria));
  check('the clock runs', /^4[45]:/.test(await maria.locator('[data-clock]').innerText()));
  const no = /\d{3}/.exec(await maria.locator('[data-no]').innerText())[0];
  await maria.locator('[data-item] input[type=text]').first().fill('12345');
  await shot(maria, '1-phone-writing');
  await maria.reload();
  await maria.waitForSelector('[data-question]');
  check('after a reload the student is back on the same sheet with the answers', (await maria.locator('[data-no]').innerText()).includes(no) && (await maria.locator('[data-item] input[type=text]').first().inputValue()) === '12345');
  // The same student on a second device: each keeps what the other wrote last.
  const store = await maria.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => /student-profiles/.test(k))));
  const tablet = await person();
  await tablet.addInitScript((kept) => { for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v); }, store);
  await tablet.goto(forStudents);
  await tablet.locator('[data-name]').fill('Μαρία');
  await tablet.locator('[data-start]').click();
  await tablet.waitForSelector('[data-question]');
  check('on a second device the student has the same sheet', (await tablet.locator('[data-no]').innerText()).includes(no));
  const field = (p, i) => p.locator('[data-item] input[type=text]').nth(i);
  const saved = (p) => p.waitForResponse((r) => /\/mine\//.test(r.url()) && r.request().method() === 'POST', { timeout: 40000 });
  const both = Promise.all([saved(tablet), saved(maria)]);
  await field(tablet, 1).fill('222');
  await field(maria, 0).fill('12345');
  await both;
  await maria.reload();
  await maria.waitForSelector('[data-question]');
  check('and the first device gets what was written on the second', (await field(maria, 1).inputValue()) === '222' && (await field(maria, 0).inputValue()) === '12345', `${await field(maria, 0).inputValue()} / ${await field(maria, 1).inputValue()}`);
  await tablet.close();
  // The server has lost the sheet: what was written on this phone comes along when the same student starts again.
  await maria.route('**/api/exams/*/mine/**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"gone"}' }));
  await field(maria, 1).fill('333');
  await maria.waitForTimeout(700); // the page keeps it on the phone
  await maria.reload();
  await maria.locator('[data-start]').waitFor();
  await maria.unroute('**/api/exams/*/mine/**');
  await maria.locator('[data-name]').fill('Μαρία');
  await maria.locator('[data-start]').click();
  await maria.waitForSelector('[data-question]');
  check('a lost sheet does not lose the answers', (await field(maria, 1).inputValue()) === '333' && (await field(maria, 0).inputValue()) === '12345', `${await field(maria, 0).inputValue()} / ${await field(maria, 1).inputValue()}`);
  const handIn = async (p) => { await p.locator('[data-hand-in]').click(); await p.locator('[data-confirm-hand-in]').click(); };
  await maria.route('**/api/exams/**', (r) => r.abort());
  await handIn(maria);
  await maria.waitForSelector('[data-trying]');
  check('without a connection the paper is not lost', (await maria.locator('[data-item] input[type=text]').first().inputValue()) === '12345');
  await maria.unroute('**/api/exams/**');
  await maria.waitForSelector('[data-handed]');
  check('and it goes in by itself when the connection is back', (await maria.locator('[data-trying]').count()) === 0);
  check('no marks before the teacher gives them', (await maria.locator('[data-mark], [data-total]').count()) === 0);

  // Νίκος does not hand in; the teacher takes it.
  await box.locator('[data-student="Νίκος"] [data-collect]').waitFor({ timeout: 15000 });
  await box.locator('[data-student="Νίκος"] [data-collect]').click();
  await box.locator('[data-student="Νίκος"] [data-collect]').waitFor({ state: 'detached' });
  check('the teacher can take in a sheet nobody handed in', true);

  // Marks: gives every open item a mark, `full` or none, and finishes.
  const markSheet = async (p, sheet, full) => {
    await p.locator(`[data-desk] [data-sheet="${sheet}"]`).click();
    await p.waitForSelector(`[data-marking="${sheet}"]`);
    for (const s of await p.locator('[data-give]').all()) await s.selectOption({ index: full ? (await s.locator('option').count()) - 1 : 1 });
    await p.waitForTimeout(300);
    await p.locator('[data-finish]').click();
    await p.waitForSelector('[data-desk]');
  };
  await box.locator('[data-mark-sheets]').click();
  await box.locator('[data-desk="1"]').waitFor();
  check('the teacher sees names with the numbers', (await box.locator('[data-desk]').innerText()).includes(`Μαρία (${no})`));
  await box.locator(`[data-sheet="${no}"]`).click();
  await shot(t, '2-first-marker');
  await box.getByRole('button', { name: 'Όλα τα γραπτά' }).click();
  await markSheet(t, no, true);

  const second = await person();
  await second.goto(forSecond);
  await second.waitForSelector('[data-desk="2"]');
  check('the second marker sees numbers and no names', (await second.locator('[data-desk]').innerText()).includes(no) && !/Μαρία|Νίκος/.test(await second.content()));
  check('and does not see that the first has finished', !/Ολοκληρώθηκε/.test(await second.locator('[data-desk]').innerText()));
  await markSheet(second, no, false);
  await shot(second, '3-second-marker');

  // Far apart: a third is needed, and gets only that sheet.
  await box.locator('header button').first().click();
  await box.locator('[data-link="third"]').waitFor({ timeout: 15000 });
  check('far apart: it asks for a third marker', /τρίτο βαθμολογητή/.test(await box.locator('[data-student="Μαρία"]').innerText()));
  check('marks can’t be given before one is final', await box.locator('[data-release]').isDisabled());
  const third = await person();
  await third.goto(await link('third'));
  await third.waitForSelector('[data-desk="3"]');
  check('the third marker gets only that sheet', (await third.locator('[data-sheet]').count()) === 1);
  await markSheet(third, no, true);
  await box.locator('[data-student="Μαρία"] b', { hasText: '/ 20' }).waitFor({ timeout: 15000 });
  check('the two highest count: 20 of 20', /^20 \/ 20/.test(await box.locator('[data-student="Μαρία"] b').innerText()), await box.locator('[data-student="Μαρία"] b').innerText());
  check('the class’s marks by section are shown', (await box.locator('[data-section]').count()) > 0);
  await box.locator('[data-release]').click();
  await shot(t, '4-teacher');

  await maria.reload();
  await maria.waitForSelector('[data-result]');
  check('the student sees the mark and each answer', (await maria.locator('[data-total]').innerText()) === '20' && (await maria.locator('[data-mark]').count()) > 3);
  const own = await maria.evaluate(() => JSON.parse(localStorage.getItem('lumina-class-marks') ?? '[]'));
  check('the marks of each section reach the student’s own page, once', own.length === 1 && own[0].sections.length > 0 && own[0].sections.every((x) => x.max > 0), JSON.stringify(own).slice(0, 200));
  check('the phone result doesn’t scroll sideways', await fits(maria));
  await shot(maria, '5-phone-marks');
  await nikos.reload();
  await nikos.waitForSelector('[data-handed]');
  check('a sheet that isn’t finished shows no mark', (await nikos.locator('[data-total]').count()) === 0);

  // Another student on the same device.
  await maria.locator('[data-another]').click();
  await maria.locator('[data-name]').fill('Ελένη');
  await maria.locator('[data-start]').click();
  await maria.waitForSelector('[data-question]');
  check('somebody else can write on the same device', !(await maria.locator('[data-no]').innerText()).includes(no) && (await maria.locator('[data-item] input[type=text]').first().inputValue()) === '');

  // What the links do not open.
  const id = new URL(forStudents).searchParams.get('id');
  const s = new URL(forStudents).searchParams.get('s');
  const codes = await Promise.all([`/api/rooms/${code}/exams`, `/api/exams/${id}/marking`, `/api/exams/${id}/marking?s=${s}`, `/api/exams/${id}/about?s=nothing`].map(async (u) => (await fetch(BASE + u)).status));
  check('the students’ link opens no marking and no list', JSON.stringify(codes) === '[403,404,404,404]', codes.join(' '));

  await box.locator('[data-delete]').click();
  await box.locator('[data-delete-sure]').click();
  await box.locator('[data-new]').waitFor();
  check('a deleted paper is gone for its students too', (await fetch(`${BASE}/api/exams/${id}/about?s=${s}`)).status === 404);

  // Two students make the same mistake and a third does not: the teacher sees it before marking anything.
  const post = async (url, body, headers = {}) => (await fetch(BASE + url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })).json();
  const { paper } = await post(`/api/rooms/${code}/exams`, { subject: 'C-2358', seed: 11, scope: 'Γ', title: 'Φυσική' }, { 'x-teacher-token': room.teacherToken });
  const slips = physics();
  for (const [name, wrong] of [['Άννα', true], ['Πέτρος', true], ['Σοφία', false]]) {
    const mine = await post(`/api/exams/${paper.id}/start?s=${paper.shareToken}`, { name });
    const answers = Object.fromEntries(Object.entries(slips).map(([id, k]) => [id, String(wrong ? k.slip : k.v)]));
    await post(`/api/exams/${paper.id}/mine/${mine.sheetId}?s=${paper.shareToken}`, { answers, handIn: true }, { 'x-sheet-key': mine.sheetKey });
  }
  await t.reload();
  await t.waitForSelector('canvas');
  await t.waitForTimeout(500);
  await t.keyboard.press('Control+k');
  await t.keyboard.type('Διαγωνίσματα τάξης');
  await t.keyboard.press('Enter');
  await box.locator(`[data-paper="${paper.id}"]`).click();
  const alike = box.locator('[data-common-mistakes]');
  await alike.waitFor({ timeout: 15000 });
  const said = await alike.innerText();
  check('the mistakes several students made are listed, with how many', (await alike.locator('li').count()) === Object.keys(slips).length && /2\/3/.test(said) && !/Άννα|Πέτρος/.test(said), said.slice(0, 160).replace(/\n/g, ' '));
  await shot(t, '6-common-mistakes');

  check('no errors in the browser', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('FAIL ', e.message.slice(0, 900)); process.exit(1); });
