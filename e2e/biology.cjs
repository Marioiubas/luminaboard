// Biology: family trees, the new kinds of cross, and a paper with a family tree.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'biology');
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
    const ctx = await browser.newContext({ locale: 'el-GR', ...o });
    await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    return p;
  };
  const read = (p, k) => p.locator(`[data-reading="${k}"] dd`).innerText();
  const modes = (p) => p.locator('[data-mode]').evaluateAll((els) => els.filter((e) => e.dataset.possible === 'true').map((e) => e.dataset.mode).join());

  const p = await open({ viewport: { width: 1280, height: 1000 } });
  await p.goto(`${BASE}/?view=lab&id=pedigree`);
  await p.waitForSelector('[data-family-tree]');
  check('healthy parents, ill son: both recessive ways are possible', (await modes(p)) === 'AR,XR', await modes(p));
  check('the next child of a couple of carriers', (await read(p, 'Το επόμενο παιδί πάσχει (I1 × I2)').catch(() => '')) !== '');
  await p.screenshot({ path: path.join(OUT, 'pedigree.png'), fullPage: true });
  await p.getByRole('button', { name: 'Διατάξεις' }).click();
  await p.getByText('Υγιείς γονείς, κόρη που πάσχει').click();
  await p.waitForFunction(() => document.querySelectorAll('[data-person]').length === 6);
  await p.getByRole('button', { name: 'Εμφάνιση αποτελεσμάτων' }).first().click();
  check('healthy parents, ill daughter: only autosomal recessive', (await modes(p)) === 'AR', await modes(p));
  check('and the reason names the people', (await p.locator('[data-mode="XR"]').innerText()).includes('Η II1 πάσχει και πήρε το ένα X από τον I1'), await p.locator('[data-mode="XR"]').innerText());
  check('one in four for the next child', (await read(p, 'Το επόμενο παιδί πάσχει (I1 × I2)')) === '25%');
  await p.locator('[data-name="I1"]').click();
  check('an ill father makes other ways possible', (await modes(p)).split(',').length > 1, await modes(p));
  await p.locator('[data-name="I1"]').focus();
  await p.keyboard.press('Enter');
  check('the keyboard works too', (await modes(p)) === 'AR');
  const before = await p.locator('[data-family-tree]').getAttribute('aria-label');
  await p.getByRole('button', { name: 'Άλλη οικογένεια' }).click();
  check('another family', (await p.locator('[data-family-tree]').getAttribute('aria-label')) !== before && (await modes(p)).length > 0);

  await p.goto(`${BASE}/?view=lab&id=genetics`);
  const kind = p.getByLabel('Είδος διασταύρωσης');
  await kind.selectOption('blood');
  check('blood groups A and B with O parents: all four', (await read(p, 'Φαινοτυπική αναλογία')) === '1 : 1 : 1 : 1', await read(p, 'Φαινοτυπική αναλογία'));
  await p.screenshot({ path: path.join(OUT, 'blood.png'), fullPage: true });
  await kind.selectOption('lethal');
  check('a lethal allele: 2 : 1', (await read(p, 'Φαινοτυπική αναλογία')) === '2 : 1', await read(p, 'Φαινοτυπική αναλογία'));
  await p.screenshot({ path: path.join(OUT, 'lethal.png'), fullPage: true });
  await kind.selectOption('ax');
  check('an autosomal and an X-linked illness: 9 : 3 : 3 : 1', (await read(p, 'Φαινοτυπική αναλογία')).split(' : ').sort().join() === '1,3,3,9', await read(p, 'Φαινοτυπική αναλογία'));
  await p.screenshot({ path: path.join(OUT, 'ax.png'), fullPage: true });
  await p.context().close();

  const m = await open({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });
  for (const id of ['pedigree', 'genetics']) {
    await m.goto(`${BASE}/?view=lab&id=${id}`);
    await m.waitForSelector(id === 'pedigree' ? '[data-family-tree]' : 'svg text');
    await m.waitForTimeout(200);
    await m.screenshot({ path: path.join(OUT, `phone-${id}.png`), fullPage: true });
    check(`${id} fits a phone`, await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  }

  // A paper with a family tree, on a wide screen and on the phone.
  let seed = 0;
  for (let s = 1; s < 60 && !seed; s++) {
    const x = await (await m.request.get(`${BASE}/api/exam/paper?subject=C-2064&seed=${s}&scope=%CE%93`)).json();
    if (x.questions?.[0].items.some((i) => i.family)) seed = s;
  }
  check('a biology paper with a family tree', seed > 0, String(seed));
  const start = async (q) => {
    await q.goto(`${BASE}/?view=exam`);
    await q.locator('[data-subject="C-2064"]').click();
    await q.locator('[data-scope]').selectOption('Γ');
    await q.locator('[data-seed]').fill(String(seed));
    await q.locator('[data-start]').click();
    await q.waitForSelector('[data-family-tree]');
  };
  await start(m);
  check('the tree fits a phone', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await m.screenshot({ path: path.join(OUT, 'phone-paper.png'), fullPage: true });
  await m.context().close();
  const q = await open({ viewport: { width: 1100, height: 1000 } });
  await start(q);
  check('the tree of a paper cannot be changed', (await q.locator('[data-family-tree] [role="button"]').count()) === 0);
  await q.screenshot({ path: path.join(OUT, 'paper.png'), fullPage: true });
  check('no errors on the pages', !errors.length, errors.slice(0, 3).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
