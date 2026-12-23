// Ancient Greek in the laboratory and in the exam studio, in Greek: tables with accents read and filled
// in with the mark buttons, a form recognised with and without accents, and Θέμα Γ on an unseen text.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'greek');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, viewport = { width: 1280, height: 900 }) => {
    const ctx = await browser.newContext({ viewport, locale: 'el' });
    await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* about:blank */ } });
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}${url}`);
    return p;
  };
  const press = (p, name) => p.getByRole('button', { name, exact: true }).click();
  const choose = (p, name) => p.getByRole('radio', { name, exact: true }).click();
  const table = (p) => p.locator('[data-forms-table]').innerText();
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

  const words = async () => {
    const p = await open('/?view=lab&id=greek-words');
    await p.waitForSelector('[data-forms-table]');
    check('a noun is declined with its accents', /χῶραι/.test(await table(p)) && /χωρῶν/.test(await table(p)) && /χώρᾳ/.test(await table(p)));
    await choose(p, 'Συμπλήρωση');
    const first = p.locator('[data-cell="0.1"]');
    await first.click();
    await p.keyboard.type('χω');
    await press(p, 'Περισπωμένη');
    await p.keyboard.type('ραι');
    check('a mark goes on the letter before the cursor and typing goes on', (await first.inputValue()) === 'χῶραι', await first.inputValue());
    await p.locator('[data-cell="1.1"]').fill('χωρων');
    await p.locator('[data-cell="2.0"]').fill('χωρα');
    await p.locator('[data-cell="3.1"]').fill('χώραι');
    await press(p, 'Έλεγχος');
    const how = (id) => p.locator(`[data-cell="${id}"]`).getAttribute('data-how');
    check('right, right but for the accent, wrong', (await how('0.1')) === 'true' && (await how('1.1')) === 'letters' && (await how('3.1')) === 'false');
    const score = await p.locator('[data-forms-score]').innerText();
    check('the score tells them apart', /^1 από 10/.test(score) && /2 ακόμη με λάθος τόνο/.test(score), score);
    await p.screenshot({ path: path.join(OUT, 'fill.png') });
    await p.getByRole('combobox', { name: 'Λέξη' }).selectOption({ label: 'ἀγαθός, ἀγαθή, ἀγαθόν' });
    await choose(p, 'Πίνακας');
    await choose(p, 'Συγκριτικός');
    check('irregular degrees with their short forms', /βελτίους/.test(await table(p)) && /ἀμείνω/.test(await table(p)));
    check('nothing runs off the page', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'adjective.png') });
  };

  const verbs = async () => {
    const p = await open('/?view=lab&id=greek-verbs', { width: 390, height: 844 });
    await p.waitForSelector('[data-forms-table]');
    check('a verb with all its tenses', /ἔλυον/.test(await table(p)) && /λελύκασι/.test(await table(p)));
    await choose(p, 'Παθητική');
    await choose(p, 'Μετοχή');
    await choose(p, 'Αόριστος');
    check('a participle declined', /λυθεισῶν/.test(await table(p)) && /λυθέντος/.test(await table(p)));
    await p.getByRole('combobox', { name: 'Ρήμα' }).selectOption({ label: 'οἶδα (γνωρίζω)' });
    check('a verb with its own forms', /οἶσθα/.test(await p.locator('body').innerText()) || /εἰδώς/.test(await p.locator('body').innerText()));
    check('nothing runs off the phone’s screen', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'verb-phone.png'), fullPage: true });
  };

  const forms = async () => {
    const p = await open('/?view=lab&id=greek-read');
    const box = p.getByLabel('Γράψτε έναν τύπο'), said = p.locator('[data-greek-read]');
    await box.fill('ἴσθι');
    await said.getByText('γνωρίζω').waitFor();
    check('a form of two verbs', /είμαι/.test(await said.innerText()) && /προστακτική/.test(await said.innerText()));
    await box.fill('βουλευσαι');
    await said.getByText('βούλευσαι').waitFor();
    check('without accents: every form with these letters', /βουλεῦσαι/.test(await said.innerText()) && /βουλεύσαι/.test(await said.innerText()));
    await p.screenshot({ path: path.join(OUT, 'read.png') });
    await box.fill('xyz');
    await said.getByText('Δεν είναι τύπος').waitFor();
    check('an unknown form says so', true);
  };

  const exam = async () => {
    const p = await open('/?view=exam&id=C-2062&p=%CE%93&n=5', { width: 390, height: 844 });
    check('no part is missing', (await p.locator('[data-missing-parts]').count()) === 0);
    await p.locator('[data-start]').click();
    await p.waitForSelector('[data-question]');
    check('the text with its source is on the paper', (await p.locator('[data-reading] blockquote').innerText()).length > 300 && /\d/.test(await p.locator('[data-reading] figcaption').innerText()));
    const inputs = p.locator('[data-question] input[type="text"]');
    check('ten forms to write', (await inputs.count()) === 10, String(await inputs.count()));
    await inputs.first().fill('α');
    await p.locator('[data-mark-key="smooth"]').click();
    check('mark buttons work in the paper', (await inputs.first().inputValue()) === 'ἀ');
    check('nothing runs off the phone’s screen', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'exam-phone.png'), fullPage: true });
    await p.locator('[data-hand-in]').click();
    await p.locator('[data-confirm-hand-in]').click();
    await p.waitForSelector('[data-result]');
    const all = await p.locator('body').innerText();
    check('the translation is marked by a person, with our own beside each phrase', (await p.locator('[data-state="hand"]').count()) === 2 && /ενδεικτική/.test(all));
    await p.screenshot({ path: path.join(OUT, 'marks.png'), fullPage: true });

    const whole = await open('/?view=exam&id=C-2062&p=full&n=5', { width: 390, height: 844 });
    await whole.locator('[data-start]').click();
    await whole.waitForSelector('[data-question]');
    check('a whole paper has three parts; the taught text is folded the second time', (await whole.locator('[data-question]').count()) === 3 && (await whole.locator('[data-reading]').count()) === 3 && (await whole.locator('[data-same-text]').count()) === 1);
    check('the whole paper fits the phone', !(await wide(whole)));
    await whole.screenshot({ path: path.join(OUT, 'whole-phone.png'), fullPage: true });
  };

  const parts = { words, verbs, forms, exam };
  await Promise.all(Object.entries(parts).map(([name, fn]) => fn().catch((e) => check(name, false, e.message.split('\n').slice(0, 3).join(' ')))));
  check('no errors in the page', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
