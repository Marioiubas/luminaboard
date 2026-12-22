// The ΓΛΩΣΣΑ workbench: running, stops, one command at a time, the value table filled in by hand,
// and exercises marked by the server.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'glossa');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

const PASS = (sign) => `ΠΡΟΓΡΑΜΜΑ Βαθμοί
ΜΕΤΑΒΛΗΤΕΣ
  ΠΡΑΓΜΑΤΙΚΕΣ: α, β
ΑΡΧΗ
  ΔΙΑΒΑΣΕ α, β
  ΑΝ (α + β) / 2 ${sign} 10 ΤΟΤΕ
    ΓΡΑΨΕ 'Ο μαθητής περνά'
  ΑΛΛΙΩΣ
    ΓΡΑΨΕ 'Δεν περνά'
  ΤΕΛΟΣ_ΑΝ
ΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ`;

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (size, lang = 'el') => {
    const ctx = await browser.newContext({ ...size, locale: lang });
    await ctx.addInitScript((l) => localStorage.setItem('lumina.lang', l), lang);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}/?view=lab&id=glossa`);
    await p.waitForSelector('[data-lab-frame] textarea');
    return p;
  };
  const press = (p, name) => p.getByRole('button', { name, exact: true }).click();
  const told = (p) => p.locator('[data-glossa-told]').innerText();

  const running = async () => {
    const p = await open({ viewport: { width: 1280, height: 1000 } });
    await press(p, 'Εκτέλεση του προγράμματος');
    check('it runs', /15[.,]16/.test(await p.locator('[data-glossa-output]').innerText()), await p.locator('[data-glossa-output]').innerText());

    await press(p, 'Εντολή εντολή');
    check('step by step starts before the first command', (await p.locator('[data-glossa-output]').innerText()) === '');
    for (let i = 0; i < 3; i++) await press(p, 'Επόμενη εντολή');
    check('the last command and the values so far', /βαθμός ← 15/.test(await told(p)) && /πλήθος/.test(await p.locator('[data-glossa-vars]').innerText()), await told(p));
    await press(p, 'Επόμενη εντολή');
    check('what a condition came to', /συνθήκη: ΑΛΗΘΗΣ/.test(await told(p)));
    await press(p, 'Μία εντολή πίσω');
    check('and back', /βαθμός ← 15/.test(await told(p)));

    await press(p, 'Στάση στη γραμμή 12');
    await press(p, 'Εκτέλεση του προγράμματος');
    const vars = () => p.locator('[data-glossa-vars]').innerText();
    check('a run stops at the marked line', /άθροισμα\s*15/.test(await vars()) && /πλήθος\s*0/.test(await vars()));
    await press(p, 'Ως την επόμενη στάση');
    check('and at the next time round', /άθροισμα\s*33/.test(await vars()) && /πλήθος\s*1/.test(await vars()));
    await p.screenshot({ path: path.join(OUT, 'steps.png'), fullPage: true });
    await press(p, 'Στο τέλος');

    await p.getByRole('tab', { name: 'Πίνακας τιμών' }).click();
    await press(p, 'Συμπληρώστε τον εσείς');
    const cells = p.locator('[data-glossa-table] input');
    const n = await cells.count();
    for (const [i, v] of ['0', '0', '15', '15', '2'].entries()) await cells.nth(i).fill(v);
    await press(p, 'Έλεγχος πίνακα');
    check('a table filled in by hand is marked', (await p.locator('[data-table-mark]').innerText()).startsWith(`4 από ${n}`), await p.locator('[data-table-mark]').innerText());
    await p.screenshot({ path: path.join(OUT, 'table.png'), fullPage: true });
    await p.context().close();
  };

  const marking = async () => {
    const p = await open({ viewport: { width: 1280, height: 1000 } });
    await p.getByLabel('Πρόγραμμα', { exact: true }).selectOption('pass');
    check('an exercise shows its question', /τουλάχιστον 10/.test(await p.locator('[data-glossa-task=pass]').innerText()));
    const editor = p.getByLabel('Πρόγραμμα σε ΓΛΩΣΣΑ');
    const mark = async (code) => {
      await editor.fill(code);
      await press(p, 'Έλεγχος του προγράμματος');
      const box = p.locator('[data-glossa-mark]');
      await box.waitFor();
      return { kind: await box.getAttribute('data-glossa-mark'), text: await box.innerText() };
    };
    const near = await mark(PASS('>'));
    check('> for >= is caught on hidden values', near.kind === 'wrong' && /ακριβώς 10/.test(near.text), near.text.split('\n').slice(0, 3).join(' | '));
    await p.screenshot({ path: path.join(OUT, 'wrong.png'), fullPage: true });
    const right = await mark(PASS('>='));
    check('the right program passes everything', right.kind === 'right', right.text.split('\n')[0]);
    check('it counts as solved', /1 από 18/.test(await p.locator('[data-glossa-done]').innerText()));
    await p.screenshot({ path: path.join(OUT, 'right.png'), fullPage: true });
    const broken = await mark(PASS('>=').replace('ΤΟΤΕ', ''));
    check('a syntax mistake has its line', broken.kind === 'wrong' && /Γραμμή 6/.test(broken.text), broken.text);
    const wrongName = await mark(PASS('>=').replace("ΓΡΑΨΕ 'Δεν περνά'", "γ <- 1\nΓΡΑΨΕ 'Δεν περνά'"));
    check('an undeclared name is named', /Το γ δεν/.test(await p.locator('[data-glossa-warnings]').innerText()), await p.locator('[data-glossa-warnings]').innerText() + ' ' + wrongName.kind);
    await p.context().close();
  };

  const phone = async () => {
    const p = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, 'en');
    await p.getByLabel('Program', { exact: true }).selectOption('gcd');
    await press(p, 'Step by step');
    await press(p, 'Next command');
    check('on a phone, in English', (await p.locator('[data-glossa-steps]').innerText()).includes('commands done'));
    check('nothing wider than the phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: path.join(OUT, 'phone.png'), fullPage: true });
    await p.context().close();
  };

  await Promise.all([running(), marking(), phone()]);
  check('no errors in the page', errors.length === 0, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
