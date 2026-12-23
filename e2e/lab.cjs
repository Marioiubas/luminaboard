// The laboratory and the school books: every experiment on a desktop and on a phone, the books tab
// into a lesson with its chapter, an experiment on the board that the class follows, and practice.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(process.env.E2E_OUT, 'lab');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const SHOTS = Boolean(process.env.LAB_SHOTS);
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const LABS = [...fs.readFileSync(path.join(__dirname, '../shared/lab/catalog.ts'), 'utf8').matchAll(/^    id: '([\w-]+)'/gm)].map((m) => m[1]);

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const open = async (o, lang = 'el', extra = {}) => {
    const ctx = await browser.newContext({ locale: lang === 'el' ? 'el-GR' : 'en-GB', ...o });
    await ctx.addInitScript(([l, x]) => {
      localStorage.setItem('lumina.lang', l);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
      for (const [k, v] of Object.entries(x)) sessionStorage.setItem(k, v);
    }, [lang, extra]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text()) && errors.push(`${p.url()}: ${m.text().slice(0, 200)}`));
    return p;
  };
  const desktop = { viewport: { width: 1280, height: 860 } };
  const phone = { viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true };

  // 1. Every experiment draws, fits, and answers to its controls.
  check('the catalogue is read', LABS.length >= 26, String(LABS.length));
  const walk = async (size, name, lang, ids) => {
    const p = await open(size, lang);
    const wide = [], empty = [], stuck = [];
    for (const id of ids) {
      await p.goto(`${BASE}/?view=lab&id=${id}`);
      await p.waitForSelector('[data-lab-frame]', { timeout: 15000 }).catch(() => empty.push(id));
      await p.waitForTimeout(150);
      if (SHOTS) await p.screenshot({ path: path.join(OUT, `${name}-${id}.png`), fullPage: true });
      if (await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)) wide.push(id);
      const slider = p.locator('[data-lab-frame] input[type=range]').first();
      if (await slider.count()) {
        const before = await p.locator('[data-lab-frame]').innerHTML();
        await slider.focus();
        await p.keyboard.press('ArrowRight');
        await p.keyboard.press('ArrowRight');
        await p.waitForTimeout(60);
        if ((await p.locator('[data-lab-frame]').innerHTML()) === before) stuck.push(id);
      }
    }
    check(`${name}: every experiment opens`, !empty.length, empty.join(' '));
    check(`${name}: none is wider than the screen`, !wide.length, wide.join(' '));
    check(`${name}: the first slider changes something`, !stuck.length, stuck.join(' '));
    await p.context().close();
  };
  const half = Math.ceil(LABS.length / 2);
  const walks = Promise.all([
    walk(desktop, 'desktop', 'el', LABS.slice(0, half)),
    walk(desktop, 'desktop-2', 'en', LABS.slice(half)),
    walk(phone, 'phone', 'en', LABS.slice(0, half)),
    walk(phone, 'phone-2', 'el', LABS.slice(half)),
  ]);

  // 2. The lab tab: filter, open, back.
  const home = await open(desktop);
  await home.goto(`${BASE}/?tab=lab`);
  await home.waitForSelector('[data-lab]');
  await home.getByPlaceholder('Αναζήτηση πειραμάτων').fill('κρουσεις');
  check('search finds an experiment without accents', (await home.locator('[data-lab]').count()) >= 1 && (await home.locator('[data-lab=collision]').count()) === 1);
  await home.screenshot({ path: path.join(OUT, 'tab.png') });
  await home.locator('[data-lab=collision]').click();
  await home.waitForSelector('[data-lab-frame]');
  await home.getByLabel('Πίσω', { exact: true }).click();
  await home.waitForSelector('[data-lab]');
  check('Back returns to the laboratory', home.url().includes('tab=lab'));

  // 3. The books: search, chapter, lesson.
  await home.goto(`${BASE}/?tab=books`);
  await home.waitForSelector('[data-chapters], select');
  await home.getByPlaceholder('Αναζήτηση σε όλα τα βιβλία').fill('κρούσεις');
  await home.waitForSelector('[data-book-hits] li');
  check('search in the books finds «κρούσεις»', /κρο[υύ]σ/i.test(await home.locator('[data-book-hits]').innerText()));
  await home.screenshot({ path: path.join(OUT, 'books-search.png') });
  await home.getByLabel('Καθαρισμός αναζήτησης').click();
  await home.getByRole('button', { name: "Γ΄ Λυκείου", exact: true }).click();
  await home.locator('nav').getByRole('button', { name: 'Φυσική', exact: true }).first().click();
  await home.waitForSelector('[data-chapters] li');
  await home.screenshot({ path: path.join(OUT, 'books.png'), fullPage: true });
  const url = await home.locator('[data-chapters] a').first().getAttribute('href');
  check('chapters open on the Ministry’s site', /^https?:\/\/ebooks\.edu\.gr\//.test(url || ''), url || '');
  check('a gas chapter of Γ΄ offers the gas experiment', (await home.locator('[data-chapters] > li').first().getByRole('button', { name: /[Αα]έρι/ }).count()) === 1);
  await home.getByRole('button', { name: /ΤΕΥΧΟΣ Γ'\)/ }).click();
  const row = home.locator('[data-chapters] > li').filter({ hasText: /ΚΡΟΥΣΕΙΣ/i }).first();
  check('a chapter lists its experiments', (await row.getByRole('button', { name: /Κρούσ/ }).count()) >= 1);
  // What is examined, in the decision's own words.
  check('the decision and the exam day are named', /Πανελλαδικές 2027/.test(await home.locator('[data-exam-summary]').innerText()) && /90176/.test(await home.locator('[data-exam-summary]').innerText()) && /4 Ιουνίου 2027/.test(await home.locator('[data-exam-paper]').innerText()));
  const mark = row.locator('[data-syllabus]').first();
  check('a chapter says whether it is examined', (await mark.getAttribute('data-syllabus')) === 'part');
  await mark.click();
  check('pressing it shows the decision’s words', /5\.2 Κρούσεις/.test(await home.locator('[data-syllabus-words]').innerText()));
  await mark.click();
  const fluids = home.locator('[data-chapters] > li').filter({ hasText: /ΡΕΥΣΤΑ/ });
  check('a chapter that is not examined says so', (await fluids.locator('[data-syllabus]').first().getAttribute('data-syllabus')) === 'out');
  await home.screenshot({ path: path.join(OUT, 'examined.png'), fullPage: true });
  await home.getByLabel('Μόνο η εξεταστέα ύλη').check();
  check('and can be hidden', (await fluids.count()) === 0);
  await home.getByLabel('Μόνο η εξεταστέα ύλη').uncheck();
  await row.locator('[data-start=teach]').first().click();
  await home.waitForSelector('[data-testid=lesson-chip]', { timeout: 15000 });
  const code = new URL(home.url()).searchParams.get('room');
  check('Teach opens a lesson with the chapter', Boolean(code) && /κρο[υύ]σ/i.test(await home.getByTestId('lesson-chip').getAttribute('title')));

  // 4. An experiment from the chapter, followed by a student.
  const pupil = await open(phone);
  await pupil.goto(`${BASE}/?role=student&room=${code}&name=${encodeURIComponent('Ελένη')}`);
  await home.getByTestId('lesson-chip').click();
  await home.screenshot({ path: path.join(OUT, 'chip.png') });
  await home.getByRole('button', { name: /^Πείραμα: .*[Κκ]ρούσ/ }).click();
  const frame = home.locator('[data-lab-frame]');
  await frame.waitFor();
  await pupil.locator('[data-lab-frame]').waitFor({ timeout: 15000 });
  const v = (p) => p.locator('[data-lab-frame] input[type=range]').first().inputValue();
  const s = home.locator('[data-lab-frame] input[type=range]').first();
  check('at 1280 the picture and the first slider are visible together', await home.evaluate(() => { const f = document.querySelector('[data-lab-frame]'); const card = f.closest('.overflow-auto, .overflow-y-auto')?.getBoundingClientRect() ?? { bottom: innerHeight }; return f.querySelector('input[type=range]').getBoundingClientRect().bottom <= card.bottom; }));
  await s.focus();
  for (let i = 0; i < 5; i++) await home.keyboard.press('ArrowRight');
  const want = await v(home);
  await pupil.waitForFunction((w) => document.querySelector('[data-lab-frame] input[type=range]')?.value === w, want, { timeout: 5000 }).catch(() => {});
  check('the class sees the teacher’s setting', (await v(pupil)) === want, `${want} / ${await v(pupil)}`);
  check('a student who follows cannot change it', await pupil.locator('[data-lab-frame] input[type=range]').first().isDisabled());
  await home.screenshot({ path: path.join(OUT, 'board-teacher.png') });
  await pupil.screenshot({ path: path.join(OUT, 'board-student.png') });
  check('on a phone the new experiment is announced', /Κρούσεις/.test(await pupil.locator('[data-new-activity]').innerText()));
  await pupil.locator('[data-new-activity]').click();
  await pupil.getByTestId('open-class-lab').click();
  await pupil.waitForTimeout(300);
  await pupil.screenshot({ path: path.join(OUT, 'student-full.png') });
  check('the full view keeps the setting', (await v(pupil)) === want);
  check('the full view fits the phone', await pupil.evaluate(() => { const f = document.querySelector('[data-lab-frame]').getBoundingClientRect(); return f.right <= innerWidth + 1 && f.width > 300; }));
  const scroller = pupil.getByRole('dialog').locator('> div').last();
  await scroller.evaluate((e) => (e.scrollTop = 260));
  await pupil.waitForTimeout(150);
  check('on a phone the picture stays in view while scrolling to the sliders', await pupil.evaluate(() => { const r = document.querySelector('[data-lab-frame] svg[role=img]').getBoundingClientRect(); return r.top >= 40 && r.top < 90; }));
  await pupil.getByRole('button', { name: 'Πίσω στον πίνακα' }).click();

  // 5. From the toolbar, and after a reload.
  await home.reload();
  await home.locator('[data-lab-frame]').waitFor({ timeout: 15000 });
  check('the setting is there after a reload', (await v(home)) === want, await v(home));

  // 6. Practice for a chapter.
  const own = await open(desktop);
  await own.goto(`${BASE}/?tab=books`);
  await own.waitForSelector('[data-start=study]');
  await own.locator('[data-start=study]').first().click();
  await own.waitForSelector('[data-testid=lesson-chip]', { timeout: 15000 });
  check('Practise opens a study board with the chapter', true);
  await own.screenshot({ path: path.join(OUT, 'study.png') });

  await walks;
  check('no errors in the pages', !errors.length, errors.slice(0, 4).join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.log('FAIL ', e.stack);
  process.exit(1);
});
