// Before and after: the teacher gives a short test, the class writes its two versions, the same class
// writes them the other way round after the lesson, and the teacher reads what changed.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('node:child_process');
const OUT = path.join(process.env.E2E_OUT, 'before-after');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
/** The right answers of both versions, from the server's own code. */
const keysOf = (seed, ref) => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '-e',
  `import('./server/exam/paper.ts').then((m) => console.log(JSON.stringify(m.makePair('C-2358', ${seed}, m.chapterRefs('C-2358', '${ref}')).map((p) => ({ first: JSON.stringify(p.view.questions[0].items[0]), right: Object.fromEntries(Object.entries(p.keys).map(([id, { key: k }]) => [id, k.k === 'number' ? String(k.v) : k.k === 'truth' ? k.right.map(Number) : k.k === 'numbers' ? k.v.join(' ') : k.k === 'formula' ? k.src : k.right])) })))))`],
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
  const room = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Γ2 Φυσική', subject: 'Φυσική' }) })).json();
  const code = room.room?.code ?? room.code;
  const t = await person();
  await t.addInitScript(([c, k]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, k), [code, room.teacherToken]);
  await t.goto(`${BASE}/?role=teacher&room=${code}`);
  await t.waitForSelector('canvas');
  await t.waitForTimeout(500);
  await t.keyboard.press('Control+k');
  await t.keyboard.type('Διαγωνίσματα τάξης');
  await t.keyboard.press('Enter');
  await t.locator('[data-class-exams]').waitFor();
  await t.locator('[data-checks]').click();
  const box = t.locator('[data-class-checks]');
  await box.locator('[data-new-check]').click();
  await box.locator('[data-check-about] option').first().waitFor({ state: 'attached' });
  check('the class’s subject is chosen already, and whole chapters come first', (await box.locator('[data-check-subject]').inputValue()) === 'C-2358' && (await box.locator('[data-check-about]').inputValue()).startsWith('*'));
  const [asked] = await Promise.all([t.waitForRequest((r) => /\/checks$/.test(r.url()) && r.method() === 'POST'), box.locator('[data-make-check]').click()]);
  const { seed, ref } = asked.postDataJSON();
  const keys = keysOf(seed, ref);
  const link = async (round) => { const f = box.locator(`[data-link="check-${round}"]`); await f.waitFor(); return (await f.inputValue()).replace(/^https?:\/\/[^/]+/, BASE); };
  const before = await link(1);
  check('there is no result and no «after» before anybody has written', (await box.locator('[data-change]').count()) === 0 && (await box.locator('[data-give-after]').isDisabled()));
  await t.screenshot({ path: path.join(OUT, '1-given.png') });

  await box.locator('[data-check-see]').click();
  const paper = t.locator('[data-check-questions]');
  const one = await paper.locator('[data-question]').first().innerText();
  await paper.locator('[data-version="2"]').click();
  check('the teacher can read both versions before giving them', one.length > 80 && (await paper.locator('[data-question]').first().innerText()) !== one);
  await t.screenshot({ path: path.join(OUT, '1b-questions.png') });
  await paper.locator('button').first().click();

  /** A student without a page. `good`: the share of their answers that are right. */
  const send = async (url, name, good) => {
    const { id, s } = Object.fromEntries(new URL(url).searchParams);
    const post = async (at, body, headers = {}) => (await fetch(`${BASE}/api/exams/${at}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })).json();
    const r = await post(`${id}/start?s=${encodeURIComponent(s)}`, { name });
    const at = r.paper ?? { id, token: s };
    const v = keys.findIndex((k) => k.first === JSON.stringify(r.sheet.view.questions[0].items[0]));
    const ids = Object.keys(keys[v].right);
    const answers = Object.fromEntries(ids.slice(0, Math.round(ids.length * good)).map((k) => [k, keys[v].right[k]]));
    await post(`${at.id}/mine/${r.sheetId}?s=${encodeURIComponent(at.token)}`, { handIn: true, answers }, { 'x-sheet-key': r.sheetKey });
    return v;
  };
  const names = ['Άννα', 'Βασίλης', 'Γιώργος', 'Δήμητρα', 'Ελένη', 'Ζωή', 'Ηλίας'];
  const first = [];
  for (const [i, n] of names.entries()) first.push(await send(before, n, i % 3 ? 0 : 0.34));

  // One of them on a phone, on the version that is not the one of the link.
  const s = await person({ viewport: { width: 375, height: 740 } });
  await s.goto(before);
  await s.locator('[data-check-note]').waitFor();
  check('the student is told what it is for', /Μη μαντεύετε/.test(await s.locator('[data-check-note]').innerText()));
  await s.locator('[data-name]').fill('Θάνος');
  await s.locator('[data-start]').click();
  await s.waitForSelector('[data-question]');
  const statement = (p) => p.locator('[data-question]').first().innerText();
  const was = await statement(s);
  await s.reload();
  await s.waitForSelector('[data-question]');
  check('after a reload the student has the same version', (await statement(s)) === was);
  check('the phone page doesn’t scroll sideways', await s.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await s.screenshot({ path: path.join(OUT, '2-phone.png'), fullPage: true });
  await s.locator('[data-hand-in]').click();
  await s.locator('[data-confirm-hand-in]').click();
  await s.locator('[data-handed]').waitFor();
  check('the versions are shared out evenly', first.filter((v) => v === 0).length === 4 && first.filter((v) => v === 1).length === 3, first.join(''));

  await box.locator('[data-give-after]:not([disabled])').waitFor({ timeout: 15000 });
  await box.locator('[data-give-after]').click();
  const after = await link(2);
  check('the «after» has a link of its own', after !== before);
  await s.goto(before);
  await s.locator('[data-handed]').waitFor();
  check('the student does not see the answers of the first test yet', (await s.locator('[data-result]').count()) === 0);
  const second = [];
  for (const n of names) second.push(await send(after, n, 1));
  check('everybody gets the version they have not written', second.every((v, i) => v === 1 - first[i]), `${first.join('')} ${second.join('')}`);
  await s.goto(after);
  await s.locator('[data-name]').fill('Θάνος');
  await s.locator('[data-start]').click();
  await s.waitForSelector('[data-question]');
  check('also on a phone', (await statement(s)) !== was);
  await send(after, 'Καινούριος', 1);

  await box.locator('[data-change="up"]').waitFor({ timeout: 15000 });
  const said = await box.locator('[data-change]').innerText();
  check('the teacher reads that the class got better, and how sure that is', /βελτιώθηκε/.test(said) && /από \+\d+ έως \+\d+/.test(said) && (await box.locator('[data-after]').innerText()) === '100', said.replace(/\s+/g, ' ').slice(0, 200));
  check('who wrote only once is named and not counted', /Καινούριος/.test(said) && /μαθητές: 7\)/.test(said));
  await box.locator('[data-students]').click();
  check('each student has a line', (await box.locator('[data-pair]').count()) === 7);
  await t.screenshot({ path: path.join(OUT, '3-result.png') });
  await box.locator('[data-check-mistakes]').click();
  await box.getByText('Κανένα λάθος', { exact: false }).waitFor();
  await box.locator('[data-check-release]').click();
  await s.goto(before);
  await s.locator('[data-result]').waitFor();
  check('then the students see their results, of the first test too', true);

  // The same in the window that shows how the class is doing, on a phone.
  await t.keyboard.press('Escape');
  await t.waitForTimeout(300);
  await t.locator('button').filter({ hasText: /^Τάξη\d*$/ }).first().click();
  await t.locator('[data-testid="open-class-learning"]').click();
  const learning = t.locator('[data-testid="before-after"]');
  await learning.waitFor();
  await t.setViewportSize({ width: 390, height: 800 });
  await learning.locator('[data-change="up"]').waitFor();
  check('and it is in the class’s progress', await learning.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await learning.locator('[data-students]').click();
  await t.screenshot({ path: path.join(OUT, '4-progress-phone.png') });
  const other = await fetch(`${BASE}/api/rooms/${code}/checks`);
  check('nobody else can read it', other.status === 403);
  await learning.locator('[data-check-delete]').click();
  await learning.locator('[data-check-delete-sure]').click();
  await learning.locator('[data-check]').waitFor({ state: 'detached' });
  await s.goto(after);
  await s.getByRole('alert').waitFor();
  check('a deleted test is gone for the students too', true);
  check('no page error', !errors.length, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
