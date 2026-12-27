// Exercises made from an experiment: alone in the laboratory, and with a class that answers.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'exercises');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const link = (state) => Buffer.from(JSON.stringify(state)).toString('base64url');
const until = async (test, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await test().catch(() => false)) return true;
  return false;
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (o) => {
    const ctx = await browser.newContext({ locale: 'el-GR', viewport: { width: 1280, height: 900 }, ...o });
    await ctx.addInitScript(() => {
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    return p;
  };
  const ex = (p) => p.locator('[data-lab-exercise]');
  const does = (p, name) => ex(p).getByRole('button', { name, exact: true }).click();
  const says = (p) => ex(p).getByRole('status').innerText();
  const reads = (p, name) => p.locator(`[data-reading="${name}"] dd`).innerText();
  const answer = async (p, text) => {
    await ex(p).getByRole('textbox').fill(text);
    await does(p, 'Έλεγχος');
  };

  // 1. Alone: the numbers are new each time, the results wait, the marking explains.
  const a = await open();
  await a.goto(`${BASE}/?view=lab&id=motion`);
  await a.waitForSelector('[data-lab-frame]');
  await a.getByRole('toolbar').getByRole('button', { name: 'Άσκηση', exact: true }).click();
  await ex(a).waitFor();
  const first = await ex(a).locator('p').first().innerText();
  await does(a, 'Επόμενη άσκηση');
  check('the next exercise is another one', await until(async () => (await ex(a).locator('p').first().innerText()) !== first));
  await a.goto(`${BASE}/?view=lab&id=motion&s=${link({ x0: 0, v0: 14, a: -2, T: 7, t: 0, _hide: true, _ex: 'motion-stop:3' })}`);
  await ex(a).waitFor();
  check('a link opens the same exercise', /14 m\/s/.test(await ex(a).innerText()));
  check('its results are hidden', (await reads(a, 'Θέση')) === '?');
  await answer(a, '4900 cm');
  check('another unit is fine', (await says(a)) === 'Σωστά!', await says(a));
  await answer(a, '50000');
  check('a wrong answer is said to be wrong', !/Σωστά/.test(await says(a)), await says(a));
  await does(a, 'Λύση');
  check('the solution is worked out', /Απάντηση: 49 m/.test(await a.locator('[data-exercise-solution]').innerText()));
  await does(a, 'Δείξτε το στο πείραμα');
  check('the experiment shows it', await until(async () => /^49 m/.test(await reads(a, 'Θέση'))), await reads(a, 'Θέση'));
  await a.screenshot({ path: path.join(OUT, 'alone.png'), fullPage: true });

  // The teacher's own numbers, written in the exercise itself.
  const own = async (k, text) => { await a.locator(`[data-own=${k}]`).click(); await a.keyboard.type(text); await a.keyboard.press('Enter'); };
  await own('v0', '10');
  check('a number of the text is written anew', await until(async () => /10 m\/s/.test(await ex(a).locator('p').first().innerText())), await ex(a).locator('p').first().innerText());
  check('the focus stays on it', await until(async () => (await a.evaluate(() => document.activeElement?.getAttribute('data-own'))) === 'v0'));
  await answer(a, '25 m');
  check('the answer follows the new number', (await says(a)) === 'Σωστά!', await says(a));
  await own('v0', '5000');
  check('a number the experiment cannot take is refused with the reason', /από .* ως /.test(await a.locator('[data-own-refused]').innerText()), await a.locator('[data-own-refused]').innerText());
  await a.keyboard.press('Escape');
  check('…and the exercise stays as it was', /10 m\/s/.test(await ex(a).locator('p').first().innerText()));
  await does(a, 'Όλες οι ασκήσεις');
  check('all the exercises of the experiment are listed', (await a.locator('[data-exercise-list] li').count()) >= 4);
  check('and where it is in the school book, once', /Κεφάλαιο 1/.test(await a.locator('[data-lab-books]').innerText()));
  await a.screenshot({ path: path.join(OUT, 'own.png'), fullPage: true });
  await a.locator('[data-exercise-list] button').nth(1).click();
  check('one of the list starts', await until(async () => /motion-move/.test(await ex(a).getAttribute('data-lab-exercise'))), await ex(a).getAttribute('data-lab-exercise'));
  await does(a, 'Κλείσιμο άσκησης');
  await until(async () => (await ex(a).count()) === 0);
  await a.getByLabel('Αρχική ταχύτητα: γράψτε αριθμό').fill('7');
  await a.keyboard.press('Enter');
  await until(async () => (await a.locator('[data-setting="Αρχική ταχύτητα"]').getAttribute('data-value')) === '7');
  await a.waitForTimeout(400);
  await a.getByRole('toolbar').getByRole('button', { name: 'Άσκηση', exact: true }).click();
  await ex(a).waitFor();
  await does(a, 'Αριθμοί από το πείραμα');
  check('or the numbers come from the experiment', await until(async () => /(^|\D)7 m\/s/.test(await ex(a).locator('p').first().innerText())), `${await ex(a).locator('p').first().innerText()} ${await a.locator('[data-own-refused]').innerText()}`);
  await does(a, 'Κλείσιμο άσκησης');
  check('closing it brings the experiment back', await until(async () => (await ex(a).count()) === 0 && (await reads(a, 'Θέση')) !== '?'));

  // 2. With a class: three students answer, the teacher sees how many got it.
  const t = await open();
  await t.goto(`${BASE}/?view=lab&id=motion&s=${link({ x0: 0, v0: 14, a: -2, T: 7, t: 0, _hide: true, _ex: 'motion-stop:3' })}`);
  await ex(t).waitFor();
  await t.getByRole('button', { name: 'Χρήση σε μάθημα' }).click();
  await t.waitForURL(/room=|mode=teacher|role=teacher/, { timeout: 20000 }).catch(() => {});
  await t.waitForSelector('[data-lab-exercise]', { timeout: 20000 });
  const code = await t.evaluate(() => (location.href.match(/[?&/](?:room|code)=?([A-Z0-9-]{4,12})/i) || [])[1] || (document.body.innerText.match(/\b[A-Z0-9]{3}-?[A-Z0-9]{3}\b/) || [])[0]);
  check('the exercise comes along to the lesson', Boolean(code), code);
  const kids = [];
  for (const name of ['Άννα', 'Νίκος', 'Ελένη']) {
    const k = await open({ viewport: { width: 1024, height: 800 } });
    await k.goto(`${BASE}/?room=${code}&role=student&name=${encodeURIComponent(name)}`);
    kids.push(k);
  }
  for (const k of kids) await ex(k).waitFor({ timeout: 20000 });
  check('a student sees it without the solution or its buttons', (await ex(kids[0]).getByRole('button', { name: 'Λύση' }).count()) === 0 && (await kids[0].locator('[data-exercise-solution]').count()) === 0);
  await answer(kids[0], '49');
  await answer(kids[1], '98');
  await answer(kids[2], '−49');
  check('each is told at once', /Σωστά/.test(await says(kids[0])) && !/Σωστά/.test(await says(kids[1])), await says(kids[1]));
  check('the one who got it sees the working', (await kids[0].locator('[data-exercise-solution]').count()) === 1);
  check('the teacher sees 1 of 3', await until(async () => /Σωστά: 1 από 3 /.test(await t.locator('[data-exercise-tally]').innerText())), await t.locator('[data-exercise-tally]').innerText().catch(() => 'none'));
  await t.screenshot({ path: path.join(OUT, 'teacher.png') });
  await kids[1].screenshot({ path: path.join(OUT, 'student.png') });
  await answer(kids[1], '49 m');
  check('a second try counts', await until(async () => /Σωστά: 2 από 3 /.test(await t.locator('[data-exercise-tally]').innerText())));
  await does(t, 'Λύση');
  check('the teacher shows everyone the solution', await until(async () => (await kids[2].locator('[data-exercise-solution]').count()) === 1));
  check('no student is told the class counts', (await kids[0].locator('[data-exercise-tally]').count()) === 0);

  // 3. An exercise about setting the experiment: each student works on their own copy.
  await does(t, 'Επόμενη άσκηση');
  for (let i = 0; i < 12 && (await ex(t).getByRole('textbox').count()); i++) {
    const was = await ex(t).getAttribute('data-lab-exercise');
    await does(t, 'Επόμενη άσκηση');
    await until(async () => (await ex(t).getAttribute('data-lab-exercise')) !== was);
  }
  const key = await ex(t).getAttribute('data-lab-exercise');
  check('one of them asks for the experiment to be set', /^motion-brake:/.test(key), key);
  const k = kids[0];
  await until(async () => (await ex(k).getAttribute('data-lab-exercise')) === key);
  const [v0, x] = (await ex(k).locator('p').first().innerText()).match(/\d+(?:,\d+)?/g).map((n) => Number(n.replace('.', '').replace(',', '.')));
  await does(k, 'Έλεγχος των ρυθμίσεων');
  check('the starting settings are not the solution', !/Σωστά/.test(await says(k)), await says(k));
  const a0 = k.getByLabel('Επιτάχυνση: γράψτε αριθμό');
  check('the student may move the sliders', await a0.isEnabled());
  await a0.fill(String(-(v0 * v0) / (2 * x)).replace('.', ','));
  await a0.press('Enter');
  await does(k, 'Έλεγχος των ρυθμίσεων');
  check('the right setting is right', await until(async () => /Σωστά/.test(await says(k))), `υ₀ ${v0}, x ${x}: ${await says(k)}`);
  check('and the teacher counts it', await until(async () => /Σωστά: 1 από 1 /.test(await t.locator('[data-exercise-tally]').innerText())));
  check('nobody else’s sliders moved', (await kids[1].getByLabel('Επιτάχυνση: γράψτε αριθμό').inputValue()) === '-3' || /-3/.test(await kids[1].locator('[data-lab-frame]').innerText()));
  await k.screenshot({ path: path.join(OUT, 'set-it.png') });

  // 4. A phone.
  const m = await open({ viewport: { width: 390, height: 844 } });
  await m.goto(`${BASE}/?view=lab&id=acid-table&s=${link({ _hide: true, _ex: 'ph-weak:3' })}`);
  await ex(m).waitFor();
  check('it fits a phone', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await does(m, 'Λύση');
  await m.screenshot({ path: path.join(OUT, 'phone.png'), fullPage: true });

  check('no errors on any page', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
