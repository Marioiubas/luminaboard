// Latin in the laboratory and in the exam studio, in Greek: tables read and filled in, a form
// recognised, a sentence turned, and a set of exam questions answered and marked.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'latin');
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
    const p = await open('/?view=lab&id=latin-words');
    await p.waitForSelector('[data-forms-table]');
    check('a noun is declined', /puellam/.test(await table(p)) && /puellarum/.test(await table(p)));
    await choose(p, 'Συμπλήρωση');
    const cells = p.locator('[data-cell]');
    check('twelve forms to fill in, none shown', (await cells.count()) === 12 && !/puellam/.test(await table(p)));
    await p.locator('[data-cell="1.0"]').fill('Puellae');
    await p.locator('[data-cell="3.0"]').fill('puella');
    await press(p, 'Έλεγχος');
    check('they are marked, with the right form beside the wrong ones', /^1 από 12/.test(await p.locator('[data-forms-score]').innerText()) && /puellam/.test(await table(p)), await p.locator('[data-forms-score]').innerText());
    await p.screenshot({ path: path.join(OUT, 'fill.png') });
    await p.getByRole('combobox', { name: 'Λέξη' }).selectOption({ label: 'bonus, bona, bonum' });
    await choose(p, 'Πίνακας');
    await choose(p, 'Συγκριτικός');
    check('an adjective in the comparative', /meliorem/.test(await table(p)) && /meliora/.test(await table(p)));
    check('nothing runs off the page', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'adjective.png') });
  };

  const verbs = async () => {
    const p = await open('/?view=lab&id=latin-verbs', { width: 390, height: 844 });
    await p.waitForSelector('[data-forms-table]');
    check('a verb with all its tenses', /amabam/.test(await table(p)) && /amavero/.test(await table(p)));
    await choose(p, 'Παθητική');
    await choose(p, 'Υποτακτική');
    check('the passive subjunctive', /amaretur/.test(await table(p)) && /amatus esset/.test(await table(p)));
    check('nothing runs off the phone’s screen', !(await wide(p)));
    await p.screenshot({ path: path.join(OUT, 'verb-phone.png'), fullPage: true });
  };

  const forms = async () => {
    const p = await open('/?view=lab&id=latin-read');
    await p.getByLabel('Γράψτε έναν τύπο').fill('Laudare');
    const said = await p.locator('[data-latin-read]').innerText();
    check('a form with its three readings', /προστακτική/.test(said) && /απαρέμφατο/.test(said) && /οριστική/.test(said));
    await p.getByLabel('Γράψτε έναν τύπο').fill('xyz');
    check('an unknown form says so', /Δεν είναι τύπος/.test(await p.locator('[data-latin-read]').innerText()));
  };

  const turns = async () => {
    const p = await open('/?view=lab&id=latin-turns');
    const answer = p.getByLabel('Η απάντησή σας');
    await answer.fill('nescio');
    check('a wrong answer is not accepted', (await p.locator('[data-turn-status]').getAttribute('data-turn-status')) === 'no');
    await press(p, 'Εμφάνιση απάντησης');
    const want = (await p.locator('[data-turn-answer] p').first().innerText()).split(' / ')[0];
    await answer.fill(want.replace(/[.!?]/g, '').split(' ').reverse().join(' ').replace(/(\S+) (ab?)(?= |$)/, '$2 $1'));
    check('the right one is, in another order', (await p.locator('[data-turn-status]').getAttribute('data-turn-status')) === 'right', want);
    await p.screenshot({ path: path.join(OUT, 'turn.png') });
    await press(p, 'Άλλη πρόταση');
    check('the next sentence starts empty', (await answer.inputValue()) === '' && !(await p.locator('[data-turn-answer]').count()));
    await p.getByRole('combobox', { name: 'Μετατροπή' }).selectOption({ index: 5 });
    await press(p, 'Εμφάνιση απάντησης');
    check('every kind has its steps', (await p.locator('[data-turn-answer] li').count()) >= 2);
  };

  const exam = async () => {
    const p = await open('/?view=exam&id=C-2073&p=%CE%93&n=5');
    await p.locator('[data-start]').click();
    await p.waitForSelector('[data-question]');
    await p.screenshot({ path: path.join(OUT, 'exam.png'), fullPage: true });
    const inputs = p.locator('[data-question] input[type="text"], [data-question] input:not([type])');
    check('grammar questions with a line for each form', (await inputs.count()) > 5, String(await inputs.count()));
    await inputs.first().fill('regem');
    await p.locator('[data-hand-in]').click();
    await p.locator('[data-confirm-hand-in]').click();
    await p.waitForSelector('[data-result]');
    await p.screenshot({ path: path.join(OUT, 'marks.png'), fullPage: true });
    check('they are marked, with the forms that count', /altissimae/.test(await p.locator('body').innerText()));
    const whole = await open('/?view=exam&id=C-2073&p=full&n=5');
    await whole.locator('[data-start]').click();
    await whole.waitForSelector('[data-question]');
    check('a whole paper has four parts; for part Α the student opens the book', (await whole.locator('[data-question]').count()) === 4 && /βιβλίο/.test(await whole.locator('[data-question]').first().innerText()));
    await whole.screenshot({ path: path.join(OUT, 'whole.png'), fullPage: true });
  };

  const parts = { words, verbs, forms, turns, exam };
  await Promise.all(Object.entries(parts).map(([name, fn]) => fn().catch((e) => check(name, false, e.message.split('\n').slice(0, 3).join(' ')))));
  check('no errors in the page', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
