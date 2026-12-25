// «Check my steps» of the study space: what exact algebra shows, what the AI only thinks, and what nobody knows
// have different words, on the server and on the screen.
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const { check, run, onExit, startServer, OUT } = require('./lib.cjs');

run(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer(4154, { NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key' });
  const post = async (url, body) => (await fetch(server.url + url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-lumina-lang': 'el' }, body: JSON.stringify(body) })).json();
  const { studySpace } = await post('/api/study-spaces', { title: 'Μελέτη', subject: 'Μαθηματικά', studentName: 'Μαρία' });
  // The stand-in for the AI finds everything right, whatever is written.
  const grade = async (work) => (await post(`/api/study-spaces/${studySpace.id}/grade-steps`, { extractedText: work })).result;
  const of = (r) => r.steps.map((s) => s.verdict).join();
  const right = await grade('ΟΛΑ-ΣΩΣΤΑ\n3x+5=11\n3x=6\nx=2');
  check(right.verdict === 'proven' && of(right) === 'given,proven,proven', `a right solution is proven (${of(right)})`);
  const wrong = await grade('ΟΛΑ-ΣΩΣΤΑ\n3x+5=11\n3x=16\nx=16/3');
  check(wrong.verdict === 'wrong' && wrong.firstWrongStep === 2, `a mistake the AI missed is found (${of(wrong)})`);
  const words = await grade('ΟΛΑ-ΣΩΣΤΑ\nΗ ορμή διατηρείται\nΆρα το σώμα σταματά');
  check(words.verdict === 'likely' && of(words) === 'likely,likely', `what cannot be proved is only probably right (${of(words)})`);

  const browser = await chromium.launch();
  onExit(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'el-GR' });
  await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const p = await ctx.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  let work = '';
  await p.route('**/grade-steps', (r) => r.continue({ postData: JSON.stringify({ ...r.request().postDataJSON(), extractedText: work }) }));
  await p.goto(`${server.url}/?view=study&id=${studySpace.id}`);
  const box = p.locator('[data-step-grades]');
  for (const [name, text, badge, seen] of [
    ['proven', 'ΟΛΑ-ΣΩΣΤΑ\n3x+5=11\n3x=6\nx=2', 'Αποδείχθηκε', /Κάθε βήμα προκύπτει/],
    ['likely', 'ΟΛΑ-ΣΩΣΤΑ\nΗ ορμή διατηρείται\nΆρα το σώμα σταματά', 'Πιθανόν σωστό', /Δεν έχει όμως αποδειχθεί/],
    ['wrong', 'ΟΛΑ-ΣΩΣΤΑ\n3x+5=11\n3x=16\nx=16/3', 'Ελέγξτε το βήμα 2', /πρώτο λάθος είναι στο βήμα 2/],
  ]) {
    work = text;
    await p.locator('[data-grade-steps]').first().click();
    await p.locator(`[data-step-grades] [data-verdict="${name}"]`).waitFor();
    const all = await box.innerText();
    check((await box.locator('[data-verdict]').innerText()) === badge && seen.test(all), `${name}: the screen says «${badge}»`);
    if (name === 'likely') check(!/Αποδείχθηκε|Σωστό\b/.test(all), 'and nowhere that it is right');
    await box.screenshot({ path: path.join(OUT, `${name}.png`) });
  }
  check(!errors.length, `no error on the page ${errors.join(' | ')}`);
});
