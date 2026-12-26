// Under an exercise told in words the student can ask whether the formula fits them. The AI is a stand-in.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { check, run, onExit, startServer, OUT } = require('./lib.cjs');

run(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer(4155, { NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key' });
  const post = async (text) => (await fetch(`${server.url}/api/tutor/fit`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-lumina-lang': 'el' }, body: JSON.stringify({ text }) }));
  for (const [text, status, said] of [['', 400, /Γράψτε πρώτα την άσκηση/], [7, 400, /δεν ήταν δυνατό να διαβαστεί/], ['μία γραμμή', 400, /Γράψτε πρώτα/], ['α\n'.repeat(41), 400, /μία άσκηση/], [`α\n${'β'.repeat(4100)}`, 400, /μία άσκηση/]]) {
    const r = await post(text), body = await r.json();
    check(r.status === status && said.test(body.error), `refused in words: ${String(text).slice(0, 12).replace(/\n/g, ' ')}… (${r.status} ${body.error})`);
  }

  const browser = await chromium.launch();
  onExit(() => browser.close());
  const errors = [];
  for (const [name, viewport] of [['wide', { width: 1280, height: 1000 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport, locale: 'el-GR' });
    await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await p.goto(`${server.url}/?view=tutor`);
    const box = p.locator('[data-solution] textarea'), ask = p.getByRole('button', { name: 'Ρωτήστε τη Lumina αν ο τύπος ταιριάζει με τα λόγια' });
    const go = async (text) => { await box.fill(text); await p.getByRole('button', { name: 'Έλεγχος', exact: true }).click(); await p.locator('[data-verdict]').waitFor(); await p.waitForTimeout(200); };
    const words = (extra) => `Ένα αυτοκίνητο έκανε διαδρομή διακοσίων χιλιομέτρων μέσα σε 4 ώρες με σταθερή ταχύτητα. Να βρείτε την ταχύτητά του. ${extra}`;
    await go('x^2-5x+6=0\nx=2 ή x=3');
    check((await ask.count()) === 0, `${name}: nothing to ask under a bare equation`);
    await go(`${words('')}\n200 = 4x\nx = 60`);
    check((await ask.count()) === 0, `${name}: a mistake in the steps comes first`);
    for (const [extra, fits, seen] of [['', 'yes', /δεν βρήκε στον τύπο σας/], ['ΑΒΕΒΑΙΟ', 'unsure', /δεν είναι βέβαιη/], ['ΑΝΤΙΣΤΡΟΦΑ', 'no', /τύπο της γραμμής 2.*μέσα σε 4 ώρες[\s\S]*Τι διαιρούμε/]]) {
      await go(`${words(extra)}\n200 = 4x\nx = 50`);
      check((await p.locator('[data-fits]').getAttribute('data-fits')) === '', `${name}: nothing is asked until the student asks`);
      await ask.click();
      const said = p.locator(`[data-fits="${fits}"]`);
      await said.waitFor();
      const all = await said.innerText();
      check(seen.test(all) && /όχι απόδειξη/.test(all), `${name}: ${fits} is said as an opinion (${all.replace(/\s+/g, ' ')})`);
      if (fits === 'no') await said.scrollIntoViewIfNeeded().then(() => p.screenshot({ path: path.join(OUT, `${name}.png`) }));
    }
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: nothing is cut off at the side`);
    await box.press('End');
    await p.keyboard.type(' ');
    await box.fill(`${words('')}\n200 = 5x`);
    check((await p.locator('[data-fits]').count()) === 0, `${name}: the opinion goes when the solution changes`);
    await ctx.close();
  }
  check(!errors.length, `no error on the page ${errors.join(' | ')}`);
});
