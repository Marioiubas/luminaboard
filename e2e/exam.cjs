// Practice papers: choosing one, writing, leaving and coming back, handing in, marks by section,
// marks a person gives, and the clock running out.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'exam');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
/** The answers of a paper, from the same code the server runs. */
const keysOf = (subject, seed, scope) => JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', '-e',
  `import('./server/exam/paper.ts').then((m) => { const p = m.makePaper('${subject}', ${seed}, '${scope}'); console.log(JSON.stringify({ items: p.view.questions.flatMap((q) => q.items.map((i) => ({ id: i.id, kind: i.kind, marks: i.marks }))), keys: Object.fromEntries(Object.entries(p.keys).map(([k, v]) => [k, v.key])) })); })`],
  { cwd: path.join(__dirname, '..'), encoding: 'utf8' }));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (query, size, lang = 'el', clock = false) => {
    const ctx = await browser.newContext({ ...size, locale: lang });
    await ctx.addInitScript((l) => localStorage.setItem('lumina.lang', l), lang);
    const p = await ctx.newPage();
    if (clock) await p.clock.install();
    p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    await p.goto(`${BASE}/${query}`);
    return p;
  };
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  const total = async (p) => Number((await p.locator('[data-total]').textContent()).replace(',', '.'));
  const fill = async (p, { items, keys }) => {
    for (const { id } of items) {
      const k = keys[id];
      const at = p.locator(`[data-item="${id}"]`);
      if (k.k === 'choice') await at.locator('input[type=radio]').nth(k.right).check();
      else if (k.k === 'truth') for (let i = 0; i < k.right.length; i++) await at.locator('[role=radiogroup]').nth(i).getByRole('radio', { name: k.right[i] ? 'Σωστό' : 'Λάθος' }).click();
      else if (k.k === 'match') for (let i = 0; i < k.right.length; i++) await at.locator('select').nth(i).selectOption(String(k.right[i]));
      else if (k.k === 'number') await at.locator('input').fill(String(Number(k.v.toFixed(6))).replace('.', ','));
      else if (k.k === 'numbers') await at.locator('input').fill(k.v.join(' '));
      else if (k.k === 'formula') await at.locator('input').fill(k.src);
      else if (k.k === 'set') await at.locator('input').fill(k.v.map((s) => `${s[2] ? '[' : '('}${s[0] ?? '-∞'}; ${s[1] ?? '+∞'}${s[3] ? ']' : ')'}`).join(' ∪ '));
    }
  };

  // From the books to a paper.
  let p = await open('?tab=books', { viewport: { width: 1280, height: 900 } });
  await p.locator('[data-exam-link]').click();
  await p.waitForSelector('[data-start]');
  check('the books tab leads to the exam page', (await p.locator('h1').first().textContent()).includes('εξετάσεις'));
  const inGroup = (name) => p.getByRole('group', { name }).locator('[data-subject]');
  check('ten national subjects, and those of the school apart', (await inGroup('Πανελλαδικές').count()) === 10 && (await inGroup('Ενδοσχολικές εξετάσεις').allInnerTexts()).join('|') === 'Άλγεβρα, Α΄ Λυκείου|Άλγεβρα, Β΄ Λυκείου|Μαθηματικά Προσανατολισμού, Β΄ Λυκείου|Μαθηματικά (Ανθρωπιστικών Σπουδών), Γ΄ Λυκείου|Γεωμετρία, Α΄ Λυκείου|Γεωμετρία, Β΄ Λυκείου|Φυσική, Α΄ Λυκείου|Φυσική Προσανατολισμού, Β΄ Λυκείου|Χημεία, Α΄ Λυκείου|Βιολογία, Β΄ Λυκείου|Ιστορία, Α΄ Λυκείου|Ιστορία, Β΄ Λυκείου|Ιστορία (Γενικής Παιδείας), Γ΄ Λυκείου|Λατινικά, Β΄ Λυκείου|Αρχαία Ελληνική Γλώσσα και Γραμματεία, Α΄ Λυκείου|Αρχαία Ελληνική Γλώσσα και Γραμματεία (Προσανατολισμού), Β΄ Λυκείου|Νεοελληνική Γλώσσα και Λογοτεχνία, Α΄ Λυκείου|Νεοελληνική Γλώσσα και Λογοτεχνία, Β΄ Λυκείου', (await p.locator('[data-subject]').allInnerTexts()).join('|'));
  await p.screenshot({ path: path.join(OUT, '1-choose.png') });

  // A part of economics, all right.
  await p.locator('[data-subject="C-2086"]').click();
  await p.locator('[data-scope]').selectOption('Δ');
  await p.locator('[data-seed]').fill('12');
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  const eco = keysOf('C-2086', 12, 'Δ');
  check('the clock shows the part’s share of the three hours', /^4[45]:\d\d$/.test(await p.locator('[data-clock]').innerText()), await p.locator('[data-clock]').innerText());
  await fill(p, eco);
  await p.screenshot({ path: path.join(OUT, '2-writing.png'), fullPage: true });
  // Reload in the middle: nothing is lost and the clock goes on.
  await p.reload();
  await p.locator('[data-continue]').click();
  const first = eco.items[0].id;
  check('after a reload the answers are there', (await p.locator(`[data-answer="${first}"]`).first().inputValue()) !== '');
  check('and the clock goes on', /^4[45]:\d\d$/.test(await p.locator('[data-clock]').innerText()));
  await p.locator('[data-hand-in]').click();
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  const written = eco.items.filter((i) => i.kind === 'written').reduce((a, i) => a + i.marks, 0);
  check('right answers get all their marks', (await total(p)) === 25 - written, `${await total(p)} of 25`);
  check('marks are shown for each section of the book', (await p.locator('[data-result] [data-section]').count()) > 0);
  check('a section links to the official book', (await p.locator('[data-result] a[href*="ebooks.edu.gr"]').count()) > 0);
  await p.screenshot({ path: path.join(OUT, '3-result.png'), fullPage: true });

  // Physics part Β: choices right, the reasons marked by a person.
  p = await open('?view=exam&id=C-2357&n=5&p=%CE%92', { viewport: { width: 1280, height: 900 } });
  await p.waitForSelector('[data-start]');
  check('a link with a paper’s number fills it in, from either book of the subject', (await p.locator('[data-seed]').inputValue()) === '5' && (await p.locator('[data-subject="C-2358"]').getAttribute('aria-checked')) === 'true' && (await p.locator('[data-scope]').inputValue()) === 'Β');
  await p.locator('[data-timed]').uncheck();
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  check('without a clock there is none', (await p.locator('[data-clock]').count()) === 0);
  await fill(p, keysOf('C-2358', 5, 'Β'));
  await p.locator('[data-hand-in]').click();
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('what is written waits for a person', (await total(p)) === 6 && (await p.locator('[data-open]').count()) === 1);
  for (const s of await p.locator('[data-give]').all()) await s.selectOption({ index: (await s.locator('option').count()) - 1 });
  check('the marks a person gives are added', (await total(p)) === 25 && (await p.locator('[data-open]').count()) === 0);
  await p.getByRole('button', { name: 'Άλλο διαγώνισμα' }).click();
  check('the paper is in the history, once', (await p.locator('[data-history] li b').first().textContent()).startsWith('25') && (await p.locator('[data-history] > ul > li').count()) === 1);
  check('nothing is offered for continuing after it', (await p.locator('[data-left]').count()) === 0);

  // Wrong answers in maths: weak sections, and practice on one of them.
  await p.locator('[data-subject="C-2355"]').click();
  await p.locator('[data-scope]').selectOption('Α');
  await p.locator('[data-seed]').fill('3');
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  const a = keysOf('C-2355', 3, 'Α').keys['Α4'].right;
  for (let i = 0; i < a.length; i++) await p.locator('[data-item="Α4"] [role=radiogroup]').nth(i).getByRole('radio', { name: a[i] ? 'Λάθος' : 'Σωστό' }).click();
  await p.locator('[data-hand-in]').click();
  check('it says what has no answer before handing in', /από τα/.test(await p.locator('[role=dialog]').textContent()));
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('wrong answers get nothing, with the reason next to them', (await total(p)) === 0 && (await p.locator('[data-mark="Α4"] li').count()) === 5);
  await p.screenshot({ path: path.join(OUT, '4-maths-wrong.png'), fullPage: true });
  await p.getByRole('button', { name: 'Άλλο διαγώνισμα' }).click();
  await p.locator('[data-history] [data-section] button').first().click();
  await p.waitForSelector('[data-question]');
  check('a weak section opens practice on that section', !(await p.url()).includes('p=%CE%91') && /p=\d+/.test(p.url()), p.url());

  // Usual mistakes in physics: each is named, with the right answer under it.
  p = await open('?view=exam&id=C-2358&n=11&p=%CE%93', { viewport: { width: 375, height: 740 } });
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  const phys = keysOf('C-2358', 11, 'Γ');
  for (const { id } of phys.items) if (phys.keys[id].slips) await p.locator(`[data-item="${id}"] input`).fill(String(phys.keys[id].slips[0][0]).replace('.', ','));
  await p.locator('[data-hand-in]').click();
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('a usual mistake is named', (await p.locator('[data-slip]').count()) === phys.items.filter((i) => phys.keys[i.id].slips).length && (await total(p)) === 0, await p.locator('[data-slip]').first().innerText());
  check('and fits the phone', await fits(p));
  await p.screenshot({ path: path.join(OUT, '10-mistakes.png'), fullPage: true });

  // An exam inside the school: two hours, Θέματα 1 to 4, and who sets each. On a phone.
  p = await open('?view=exam&id=A-2027&n=4&p=3', { viewport: { width: 375, height: 740 } });
  await p.waitForSelector('[data-start]');
  check('a school subject says its time and which parts come from the bank', /120 λεπτά.*Θέματα 2, 4/.test(await p.locator('[data-school-form]').innerText()) && (await p.locator('[data-scope]').inputValue()) === '3', await p.locator('[data-school-form]').innerText());
  await p.screenshot({ path: path.join(OUT, '8-school-choose.png'), fullPage: true });
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  check('Θέμα 3 has half an hour of the two', /^(?:30:00|29:\d\d)$/.test(await p.locator('[data-clock]').innerText()) && /ΘΕΜΑ 3ο/.test(await p.locator('[data-question]').first().innerText()), await p.locator('[data-clock]').innerText());
  await fill(p, keysOf('A-2027', 4, '3'));
  check('the school paper doesn’t scroll sideways', await fits(p));
  await p.screenshot({ path: path.join(OUT, '9-school-paper.png'), fullPage: true });
  await p.locator('[data-hand-in]').click();
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('and right answers get all of it', (await total(p)) === 25, String(await total(p)));

  // Informatics: a program is marked on hidden values. On a phone.
  p = await open('?view=exam&id=C-2079&n=7&p=%CE%93', { viewport: { width: 375, height: 740 } });
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question] textarea');
  check('the phone page doesn’t scroll sideways', await fits(p));
  await p.screenshot({ path: path.join(OUT, '5-phone-code.png'), fullPage: true });
  await p.locator('textarea').first().fill('ΠΡΟΓΡΑΜΜΑ Χ\nΑΡΧΗ\n  ΓΡΑΨΕ\nΤΕΛΟΣ');
  await p.locator('[data-hand-in]').click();
  await p.locator('[data-confirm-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('a program that does not run is said to', /συντακτικό/.test(await p.locator('[data-mark]').first().textContent()));
  check('the phone result doesn’t scroll sideways', await fits(p));
  await p.screenshot({ path: path.join(OUT, '6-phone-result.png'), fullPage: true });

  // Time runs out: the paper hands itself in, first without a network.
  p = await open('?view=exam&id=C-2355&n=9&p=%CE%93', { viewport: { width: 1280, height: 900 } }, 'en', true);
  await p.locator('[data-start]').click();
  await p.waitForSelector('[data-question]');
  await p.locator('[data-question] input[type=text]').first().fill('δεν ξέρω');
  await p.locator('[data-question] input[type=text]').nth(1).click();
  check('what can’t be read is said while writing', (await p.locator('[data-item] [role=status]').count()) === 1);
  await p.route('**/api/exam/mark', (r) => r.abort());
  await p.clock.fastForward(46 * 60_000);
  await p.waitForSelector('[role=alert]');
  check('with no network at the end, the answers stay and it says so', /kept in this browser/.test(await p.locator('[role=alert]').textContent()) && (await p.locator('[data-question] input[type=text]').first().isDisabled()));
  await p.unroute('**/api/exam/mark');
  await p.locator('[data-hand-in]').click();
  await p.waitForSelector('[data-result]');
  check('and it can be handed in after', (await p.locator('[data-mark][data-state="hand"]').count()) > 0);
  await p.screenshot({ path: path.join(OUT, '7-english-result.png'), fullPage: true });

  check('no errors in the browser', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('FAIL ', e.message.slice(0, 900)); process.exit(1); });
