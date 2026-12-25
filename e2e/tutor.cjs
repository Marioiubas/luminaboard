// The student's own page: the first wrong step of a solution, slips that come back, and advice with its evidence.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'tutor');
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
  const open = async (o, log) => {
    const ctx = await browser.newContext({ locale: 'el-GR', ...o });
    await ctx.addInitScript((l) => { localStorage.setItem('lumina.lang', 'el'); if (l && !localStorage.getItem('lumina-exam-log')) localStorage.setItem('lumina-exam-log', JSON.stringify(l)); }, log ?? null);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    return p;
  };
  const p = await open({ viewport: { width: 1280, height: 1000 } });
  await p.goto(`${BASE}/?tab=books`);
  await p.locator('[data-tutor-link]').click();
  await p.getByRole('heading', { name: 'Έλεγχος της λύσης μου' }).waitFor();
  check('a new student is told what to do first', (await p.locator('[data-advice]').innerText()).includes('Διαλέξτε μια ενότητα για να αρχίσετε'));
  const box = p.locator('[data-solution] textarea');
  const go = async (text) => {
    await box.fill(text);
    await p.getByRole('button', { name: 'Έλεγχος', exact: true }).click();
    await p.locator('[data-verdict]').waitFor();
    await p.waitForTimeout(150);
    return { verdict: await p.locator('[data-verdict]').innerText(), lines: await p.locator('[data-line]').evaluateAll((els) => els.map((e) => e.getAttribute('data-status'))) };
  };
  let r = await go('x^2-5x+6=0\nΔ=25-24=1\nx=(5±1)/2\nx=3 ή x=2');
  check('a right solution is called right', r.verdict === 'Κάθε βήμα προκύπτει από το προηγούμενο.' && r.lines.join() === 'start,ok,ok,ok', JSON.stringify(r));
  r = await go('5-(2x-3)=4\n5-2x-3=4\n2-2x=4\nx=-1');
  check('the first wrong line is found', r.verdict === 'Πρώτο λάθος: γραμμή 2.' && r.lines.join() === 'start,wrong,follows,follows', JSON.stringify(r));
  const wrong = p.locator('[data-status="wrong"]');
  check('the reason waits until it is asked for', !(await wrong.innerText()).includes('όλους'));
  await p.getByRole('button', { name: 'Τι πήγε λάθος;' }).click();
  check('then it names the slip', (await wrong.innerText()).includes('αλλάζει το πρόσημο σε όλους τους όρους'), await wrong.innerText());
  await p.getByRole('button', { name: 'Τι πρέπει να ισχύει εδώ;' }).click();
  check('and at last what should hold', /x=2/.test((await wrong.innerText()).replace(/\s/g, '')));
  check('formulas are typeset', !(await p.locator('[data-steps]').innerText()).includes('\\') && (await wrong.locator('.katex').count()) > 0);
  await p.screenshot({ path: path.join(OUT, 'wrong.png'), fullPage: true });
  check('one slip is not a habit', (await p.locator('[data-habits]').count()) === 0);
  await go('7-(x+2)=1\n7-x+2=1\nx=8');
  await p.locator('[data-habits]').waitFor();
  check('the same slip in a second exercise is', (await p.locator('[data-habits]').innerText()).includes('2 ασκήσεις'));
  await go('7-(x+2)=1\n7-x+2=1\nx=8');
  check('checking again adds nothing', (await p.locator('[data-habits]').innerText()).includes('2 ασκήσεις'));
  r = await go('2ημx=1\nx=2κπ+π/6 ή x=2κπ+5π/6');
  check('a general solution is called right', r.lines.join() === 'start,ok' && r.verdict === 'Κάθε βήμα προκύπτει από το προηγούμενο.', JSON.stringify(r));
  r = await go('Διανύσματα με |α|=1, |β|=2\n|α-2β|²=α²-4αβ+4β²');
  check('what cannot be proved is not called wrong', r.lines.join() === 'start,unsure' && /δεν μπόρεσαν να ελεγχθούν/.test(r.verdict), JSON.stringify(r));
  r = await go('f(x)=|x|/x\nlim_{x→0} f(x) = 1');
  check('a limit that differs on the two sides is a mistake', r.lines.join() === 'start,wrong' && r.verdict === 'Πρώτο λάθος: γραμμή 2.', JSON.stringify(r));
  r = await go('Έστω x > 0 και f(t) = ln(1 + t) στο [0, x]\n0 < ξ < x ⇒ 1 < 1 + ξ < 1 + x\nΟπότε 1 < 1/(1 + ξ) < 1/(1 + x)');
  check('a line that nobody judged is not praised', /δεν μπόρεσαν να ελεγχθούν/.test(r.verdict), JSON.stringify(r));
  await box.fill('');
  await p.getByRole('button', { name: 'Γράψτε √' }).click();
  await p.keyboard.type('x+1');
  check('a sign button leaves the cursor inside', (await box.inputValue()) === '√(x+1)', await box.inputValue());
  await p.reload();
  await p.locator('[data-habits]').waitFor();
  check('the slips are still there after a reload', true);

  // Two papers behind the advice, and a weakness that was mended.
  const day = (n) => Date.now() - n * 86400000;
  const row = (n, sections) => ({ subjectId: 'C-2433', seed: n, scope: 'full', at: day(n), got: 1, max: 2, sections });
  const subjects = await (await p.request.get(`${BASE}/api/exam/subjects`)).json();
  const maths = subjects.subjects.find((s) => /^C-/.test(s.id) && s.sections.length > 5);
  const [a, b] = maths.sections.filter((s) => s.questions >= 2);
  const log = [{ ...row(1, [{ at: a.ref, got: 2, max: 10 }, { at: b.ref, got: 10, max: 10 }]), subjectId: maths.id }, { ...row(5, [{ at: a.ref, got: 3, max: 10 }, { at: b.ref, got: 0, max: 10 }]), subjectId: maths.id }];
  const q = await open({ viewport: { width: 1280, height: 1000 } }, log);
  await q.goto(`${BASE}/?view=tutor`);
  const first = q.locator(`[data-ref="${a.ref}"]`);
  await first.waitFor();
  const said = await first.innerText();
  check('advice gives its evidence, paper by paper', said.includes('5 από 20 μονάδες') && said.includes('2/10 στις') && said.includes('3/10 στις'), said.replace(/\s+/g, ' '));
  check('a section mended since is not brought up', (await q.locator(`[data-ref="${b.ref}"]`).count()) === 0);
  await first.getByRole('link', { name: 'Γράψτε ένα θέμα πάνω σε αυτή' }).click();
  await q.locator('[data-scope]').waitFor();
  check('it leads to practice on that section', (await q.locator('[data-scope]').inputValue()) === a.ref, await q.locator('[data-scope]').inputValue());
  await q.goBack();
  await first.waitFor();
  await q.screenshot({ path: path.join(OUT, 'advice.png'), fullPage: true });

  // The same checker as an experiment, with ready mistakes to discuss.
  await p.goto(`${BASE}/?view=lab&id=solution-check`);
  await p.locator('[data-verdict]').waitFor();
  check('the experiment opens on a solution with a mistake', (await p.locator('[data-verdict]').innerText()) === 'Πρώτο λάθος: γραμμή 2.');
  check('it says that the check can be mistaken', /μπορεί να κάνει λάθος/.test(await p.locator('[data-doubt]').innerText()));
  await p.screenshot({ path: path.join(OUT, 'lab.png'), fullPage: true });

  const m = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, log);
  await m.goto(`${BASE}/?view=tutor`);
  await m.locator('[data-solution] textarea').fill('x^2=9\nx=3');
  await m.getByRole('button', { name: 'Έλεγχος', exact: true }).click();
  await m.locator('[data-verdict]').waitFor();
  check('no sideways scroll on a phone', await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await m.screenshot({ path: path.join(OUT, 'phone.png'), fullPage: true });
  check('no errors in the browser', !errors.length, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
