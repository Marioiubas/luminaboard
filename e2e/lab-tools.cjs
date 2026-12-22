// The laboratory's own tools: ready and saved set-ups, typed values, hidden results, a question for
// the class, the measurement table, picture, link, the circuit builder and an own formula.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'lab-tools');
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
  const open = async (o) => {
    const ctx = await browser.newContext({ locale: 'el-GR', acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], ...o });
    await ctx.addInitScript(() => {
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    return p;
  };
  const p = await open({ viewport: { width: 1280, height: 860 } });
  const go = async (id, rest = '') => {
    await p.goto(`${BASE}/?view=lab&id=${id}${rest}`);
    await p.waitForSelector('[data-lab-frame]');
  };
  const read = (name, q = p) => q.locator(`[data-reading="${name}"] dd`).innerText();
  const button = (name) => p.getByRole('toolbar').getByRole('button', { name, exact: true });
  const shot = (name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });

  // 1. A ready set-up brings its question and hides the results.
  await go('motion');
  await button('Διατάξεις').click();
  await p.getByRole('button', { name: /^Φρενάρισμα/ }).click();
  check('a set-up shows its question', /Σε πόσα μέτρα/.test(await p.locator('[data-lab-ask]').innerText()));
  check('and hides the results', (await read('Θέση')) === '?');
  check('its values are on the sliders', (await p.getByLabel('Επιτάχυνση', { exact: true }).inputValue()) === '-4');
  await shot('setup');
  await p.locator('[data-lab-ask]').getByRole('button', { name: 'Εμφάνιση αποτελεσμάτων' }).click();
  check('the results come back', /m/.test(await read('Θέση')));

  // 2. A typed value: finer than the slider, and never past its ends.
  const exact = p.getByLabel('Αρχική ταχύτητα: γράψτε αριθμό');
  await exact.fill('12,25');
  await exact.press('Enter');
  check('a typed number is taken as it is', (await exact.inputValue()) === '12,25', await exact.inputValue());
  await exact.fill('999');
  await exact.press('Enter');
  check('a number past the end stops there', (await exact.inputValue()).replace(/,0$/, '') === '20', await exact.inputValue());
  await exact.fill('αβγ');
  await exact.press('Enter');
  check('letters change nothing', (await exact.inputValue()).startsWith('20'));

  // 3. A named set-up stays on the device.
  await button('Διατάξεις').click();
  await p.getByLabel('Όνομα για τις ρυθμίσεις που έχετε τώρα').fill('Το δικό μου');
  await p.getByRole('button', { name: 'Αποθήκευση διάταξης' }).click();
  await p.reload();
  await p.waitForSelector('[data-lab-frame]');
  await button('Διατάξεις').click();
  await p.getByRole('button', { name: 'Το δικό μου', exact: true }).click();
  check('a saved set-up is there after a reload', (await p.getByLabel('Αρχική ταχύτητα', { exact: true }).inputValue()) === '20' && (await p.getByLabel('Επιτάχυνση', { exact: true }).inputValue()) === '-4');
  await button('Αρχικές ρυθμίσεις').click();
  check('the starting settings come back', (await p.getByLabel('Αρχική ταχύτητα', { exact: true }).inputValue()) === '8');

  // 4. Measurements: a row a click, a graph, a spreadsheet.
  await go('quadratic');
  await go('circuit');
  const E = p.locator('[data-lab-frame] input[type=range]').first();
  for (let i = 0; i < 4; i++) {
    await E.focus();
    for (let k = 0; k < 3; k++) await p.keyboard.press('ArrowRight');
    await button('Καταγραφή').click();
  }
  const table = p.locator('[data-lab-table]');
  check('four measurements are in the table', (await table.locator('tbody tr').count()) === 4);
  check('what stayed the same is said once', /Ίδια σε όλες:/.test(await table.innerText()));
  await table.getByText('Ευθεία που ταιριάζει καλύτερα').click();
  check('the best line is worked out', /r² = 1/.test(await table.innerText()), (await table.innerText()).split('\n').find((l) => /r²/.test(l)));
  await shot('table');
  const [csv] = await Promise.all([p.waitForEvent('download'), table.getByRole('button', { name: 'Για υπολογιστικό φύλλο' }).click()]);
  const text = fs.readFileSync(await csv.path(), 'utf8');
  check('the spreadsheet has a heading and four rows', text.trim().split('\r\n').length === 5 && text.includes(';'), text.split('\r\n')[1]);
  await table.getByRole('button', { name: 'Διαγραφή μέτρησης 1' }).click();
  check('a measurement can be deleted', (await table.locator('tbody tr').count()) === 3);

  // 5. Picture and link.
  const [png] = await Promise.all([p.waitForEvent('download'), button('Αποθήκευση εικόνας').click()]);
  await png.saveAs(path.join(OUT, 'picture.png'));
  check('the picture is a real PNG', fs.statSync(path.join(OUT, 'picture.png')).size > 5000);
  await button('Ερώτηση').click();
  await p.getByLabel('Ερώτηση για την τάξη').fill('Πόσο ρεύμα περιμένετε;');
  await p.getByRole('button', { name: 'Τέλος', exact: true }).or(p.getByRole('button', { name: 'Έτοιμο', exact: true })).first().click();
  const volts = await E.inputValue();
  await button('Αντιγραφή συνδέσμου με αυτές τις ρυθμίσεις').click();
  await p.waitForTimeout(100);
  const link = await p.evaluate(() => navigator.clipboard.readText());
  const other = await open({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  await other.goto(link);
  await other.waitForSelector('[data-lab-frame]');
  check('the link opens the same settings', (await other.locator('[data-lab-frame] input[type=range]').first().inputValue()) === volts, link.slice(0, 80));
  check('with the question', /Πόσο ρεύμα/.test(await other.locator('[data-lab-ask]').innerText()));
  check('nothing is wider than the phone', await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await other.screenshot({ path: path.join(OUT, 'phone-link.png'), fullPage: true });
  await other.goto(`${BASE}/?view=lab&id=circuit&s=%7Bbroken`);
  await other.waitForSelector('[data-lab-frame]');
  check('a broken link opens the experiment as usual', (await other.locator('[data-lab-frame] input[type=range]').first().inputValue()) === '12');

  // 6. The circuit builder.
  await go('circuit-builder');
  check('the first circuit works', /1,[01]\d? A/.test(await read('Ρεύμα από E₁')), await read('Ρεύμα από E₁'));
  await p.getByRole('button', { name: 'Άδειασμα του πίνακα' }).click();
  const svg = p.locator('[data-lab-frame] svg[role=img]').first();
  const put = async (tool, x1, y1, x2, y2) => {
    await p.locator('[data-lab-frame] button').getByText(tool, { exact: true }).or(p.locator(`[data-lab-frame] button:text-is("${tool}")`)).first().click();
    const b = await svg.boundingBox();
    const k = b.width / 640;
    const at = (x, y) => [b.x + (54 + x * 76) * k, b.y + (38 + y * 76) * k];
    await p.mouse.move(...at(x1, y1));
    await p.mouse.down();
    await p.mouse.move(...at((x1 + x2) / 2, (y1 + y2) / 2));
    await p.mouse.move(...at(x2, y2));
    await p.mouse.up();
  };
  await put('Πηγή', 1, 3, 1, 1);
  await put('Αντιστάτης', 1, 1, 4, 1);
  await put('Αμπερόμετρο', 4, 1, 4, 3);
  await put('Καλώδιο', 4, 3, 1, 3);
  const I = await read('A₁').catch(() => 'none');
  check('a circuit drawn by hand works: 12 V, 6 Ω + 1 Ω', /^1,71 A/.test(I), I);
  await put('Βολτόμετρο', 1, 1, 4, 1);
  const U = await read('V₁').catch(() => 'none');
  check('a voltmeter drawn over a resistor goes round it', /^10,29 V/.test(U) && (await read('A₁')) === I, U);
  await button('Απόκρυψη αποτελεσμάτων').click();
  check('hidden results are hidden in the drawing too', !/1,71|10,29/.test(await p.locator('[data-lab-frame]').innerHTML()));
  await button('Εμφάνιση αποτελεσμάτων').click();
  await shot('builder');
  await put('Καλώδιο', 1, 1, 0, 1);
  await put('Καλώδιο', 0, 1, 0, 3);
  await put('Καλώδιο', 0, 3, 1, 3);
  await put('Καλώδιο', 1, 1, 1, 1);
  check('a short circuit (through 1 Ω) carries 12 A', /12 A/.test(await read('Ρεύμα από E₁')), await read('Ρεύμα από E₁'));

  // 7. An own formula: its letters become sliders.
  await go('custom');
  await p.getByLabel('f(x) =').fill('k*x^2 + m');
  check('the letters become sliders', (await p.getByLabel('k', { exact: true }).count()) === 1 && (await p.getByLabel('m', { exact: true }).count()) === 1);
  await p.getByLabel('f(x) =').fill('k*x^');
  check('an unfinished formula is said to be so', /Δεν μπορώ να το διαβάσω/.test(await p.locator('[data-lab-frame]').innerText()));
  await p.getByLabel('f(x) =').fill('k*x^2 + m');
  await shot('own-formula');

  // 8. In a lesson: the class sees the question and the table, and gets no tools.
  await go('gas');
  await button('Καταγραφή').click();
  await button('Ερώτηση').click();
  await p.getByLabel('Ερώτηση για την τάξη').fill('Τι θα κάνει η πίεση;');
  await p.waitForTimeout(200);
  await p.getByRole('button', { name: 'Χρήση στο μάθημα' }).or(p.getByRole('button', { name: /μάθημα/ })).first().click();
  await p.waitForURL(/room=/, { timeout: 15000 });
  await p.waitForSelector('[data-lab-frame]', { timeout: 15000 });
  const code = new URL(p.url()).searchParams.get('room');
  const pupil = await open({ viewport: { width: 1100, height: 800 } });
  await pupil.goto(`${BASE}/?role=student&room=${code}&name=${encodeURIComponent('Νίκος')}`);
  await pupil.waitForSelector('[data-lab-frame]', { timeout: 15000 });
  check('the class sees the question', /Τι θα κάνει η πίεση/.test(await pupil.locator('[data-lab-ask]').innerText()));
  check('the class sees the measurements', (await pupil.locator('[data-lab-table] tbody tr').count()) === 1);
  check('a student who follows has no tools', (await pupil.locator('[data-lab-bench] [role=toolbar]').count()) === 0);
  await p.getByRole('toolbar', { name: 'Εργαλεία του πειράματος' }).getByRole('button', { name: 'Απόκρυψη αποτελεσμάτων' }).click();
  await pupil.waitForFunction(() => document.querySelector('[data-reading] dd')?.textContent === '?', null, { timeout: 5000 }).catch(() => {});
  check('hiding the results hides them for the class', (await pupil.locator('[data-reading] dd').first().innerText()) === '?');
  await p.screenshot({ path: path.join(OUT, 'lesson-teacher.png') });
  await pupil.screenshot({ path: path.join(OUT, 'lesson-student.png') });

  check('no errors in the pages', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.log('FAIL ', e.stack);
  process.exit(1);
});
