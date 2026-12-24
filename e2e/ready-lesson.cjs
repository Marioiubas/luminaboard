// «Κρούσεις»: a whole lesson, opened and taught from the first prediction to the homework, with no AI at all.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { sleep, startServer } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'ready-lesson');
fs.mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const until = async (f, ms = 10000) => {
  for (const end = Date.now() + ms; ;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(80); }
};

(async () => {
  const server = await startServer(Number(process.env.E2E_LIVE_PORT) + 300, { ANTHROPIC_API_KEY: '', GEMINI_LIVE_KEY: '' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const BASE = server.url;
    const open = async (o, init, arg) => {
      const ctx = await browser.newContext({ locale: 'el-GR', ...o });
      await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* the empty page a new tab starts with */ } });
      if (init) await ctx.addInitScript(init, arg);
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
      return p;
    };
    const { room, teacherToken } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Φυσική Γ΄', subject: 'Φυσική', background: 'white', language: 'el' }) })).json();
    check('the list is for the teacher only', (await fetch(`${BASE}/api/rooms/${room.code}/lessons`)).status === 403 && (await fetch(`${BASE}/api/rooms/${room.code}/lesson-change`)).status === 403);
    const t = await open({ viewport: { width: 1440, height: 900 } }, ([c, tok]) => sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok), [room.code, teacherToken]);
    await t.goto(`${BASE}/?role=teacher&room=${room.code}`);
    await t.waitForSelector('canvas');
    const sent = [];
    const student = async (name, size) => {
      const p = await open(size ?? { viewport: { width: 1200, height: 850 } });
      p.on('websocket', (ws) => ws.on('framereceived', (f) => sent.push(String(f.payload))));
      await p.goto(`${BASE}/?role=student&room=${room.code}&name=${encodeURIComponent(name)}`);
      await p.waitForSelector('canvas');
      return p;
    };
    const anna = await student('Άννα', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const vas = await student('Βασίλης');

    /* Before the lesson */
    await t.getByRole('button', { name: 'Τάξη', exact: true }).click();
    await t.getByRole('button', { name: 'Σχέδιο μαθήματος', exact: true }).click();
    const plan = t.locator('[data-plan]'), card = plan.locator('[data-ready-lesson="collisions"]');
    await card.waitFor();
    check('it says that no teacher has approved it yet', /Κανένας εκπαιδευτικός/.test(await card.innerText()));
    await card.locator('summary').click();
    check('the whole lesson can be read first', /Συχνές ιδέες/.test(await card.innerText()) && /Λυμένο παράδειγμα/.test(await card.innerText()));
    await t.screenshot({ path: path.join(OUT, 'card.png') });
    await card.locator('summary').click();
    await card.locator('[data-open-lesson]').click();
    check('its plan fills the lesson', await until(async () => await plan.locator('[data-part]').count() === 7 && /^45 από 45/.test((await plan.locator('[data-sum]').innerText()).trim())));
    await t.screenshot({ path: path.join(OUT, 'plan.png') });
    await plan.getByRole('button', { name: 'Έναρξη μαθήματος' }).click();
    const strip = t.locator('[data-plan-strip]');
    await strip.waitFor();
    const next = async () => { const was = await strip.getAttribute('data-plan-strip'); await strip.getByRole('button', { name: /^(Επόμενο|Τέλος)/ }).click(); await until(async () => (await strip.getAttribute('data-plan-strip')) !== was); await sleep(400); };

    /* Predictions */
    await sleep(600);
    await t.screenshot({ path: path.join(OUT, 'board-1.png') });
    check('the teacher’s notes stay closed until asked for', !/Δεν βαθμολογείται/.test(await t.locator('body').innerText()));
    await t.locator('[data-notes]').click();
    check('and open', /Δεν βαθμολογείται/.test(await t.locator('[data-part-help]').innerText()));
    await t.screenshot({ path: path.join(OUT, 'notes.png') });
    await t.locator('[data-notes]').click();
    await strip.getByRole('button', { name: 'Δώστε τις ερωτήσεις' }).click();
    const reveal = t.getByRole('button', { name: 'Εμφάνιση απαντήσεων και εξηγήσεων' });
    await reveal.waitFor();
    check('the teacher’s screen does not show the answers', !/ανταλλάσσουν ταχύτητες/.test(await t.locator('body').innerText()));
    await t.screenshot({ path: path.join(OUT, 'questions.png') });
    /** Answers with the options that hold these words, and hands in. */
    const answer = async (p, words) => {
      for (const w of words) await p.getByRole('button').filter({ hasText: w }).first().click();
      await p.getByRole('button', { name: 'Υποβολή απαντήσεων' }).click();
    };
    await anna.getByText('Τι γίνεται μετά;').waitFor();
    await answer(anna, ['μπροστά με 2 m/s', /^[A-D]\s*2 m\/s/, 'Ούτε η ορμή']);
    await answer(vas, ['Το πρώτο σταματά', /^[A-D]\s*2 m\/s/, 'Η ορμή του συστήματος, όχι όμως']);
    check('a student is told it was sent, not how it went', await until(async () => /Οι προβλέψεις σας στάλθηκαν/.test(await vas.locator('body').innerText())) && !/βαθμολογία σας/.test(await vas.locator('body').innerText()));
    check('and nothing is marked wrong before the answers are shown', await vas.locator('.border-rose-300').count() === 0 && !/Εξήγηση:/.test(await vas.locator('body').innerText()));
    await vas.screenshot({ path: path.join(OUT, 'student-sent.png') });
    await anna.screenshot({ path: path.join(OUT, 'phone-sent.png') });
    check('the phone page does not scroll sideways', await anna.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await t.keyboard.press('Escape');
    if (await reveal.isVisible()) await t.locator('[title="Κλείσιμο"]').last().click();

    /* The experiment */
    await next();
    check('the board follows the lesson', await until(async () => /Παρατήρηση/.test(await strip.innerText())));
    const runs = t.locator('[data-run]');
    check('the four trials are one press each', await runs.count() === 4);
    const reading = async () => (await t.locator('[data-reading]').allInnerTexts()).join(' | ');
    check('the questions no longer cover the students’ board', await until(async () => await vas.getByText('Οι προβλέψεις σας στάλθηκαν').count() === 0));
    await runs.nth(1).click();
    const show = t.getByRole('button', { name: 'Εμφάνιση αποτελεσμάτων' }).last();
    await show.waitFor();
    check('the results wait for the class to say what it expects', !/3(,0+)?\s*m\/s/.test(await reading()));
    const heights = await t.locator('[data-widget-id] svg rect[stroke-dasharray]').evaluateAll((all) => all.map((r) => r.getAttribute('height')));
    check('and the bars do not give them away', heights.length === 8 && new Set(heights).size <= 2, heights.join(' '));
    await t.screenshot({ path: path.join(OUT, 'expect.png') });
    await show.click();
    const second = await until(async () => { const r = await reading(); return /3(,0+)?\s*m\/s/.test(r) && r; });
    check('the large one on the small one: 3 m/s', Boolean(second), await reading());
    await t.screenshot({ path: path.join(OUT, 'experiment.png') });
    await runs.nth(3).click();
    await show.click();
    check('the next trial changes the same experiment', await until(async () => (await reading()) !== second) && await t.locator('[data-widget-id]').count() === 1);
    await next();
    await t.screenshot({ path: path.join(OUT, 'board-3.png') });
    await next();
    await t.screenshot({ path: path.join(OUT, 'board-4.png') });

    /* Groups */
    await next();
    await strip.getByRole('button', { name: 'Φτιάξτε τις ομάδες' }).click();
    const box = t.locator('[data-groups]');
    await box.locator('[data-group="1"]').waitFor();
    check('the groups’ exercises are on this chapter', await until(async () => /^2408\/5\./.test(await box.getByRole('combobox', { name: 'Ενότητα για την ομάδα 1' }).inputValue())));
    await t.screenshot({ path: path.join(OUT, 'groups.png') });
    await t.keyboard.press('Escape');

    /* After */
    await next();
    await strip.getByRole('button', { name: 'Δώστε τις ερωτήσεις' }).click();
    await reveal.waitFor();
    await vas.getByText('όμοια ακίνητη σφαίρα').waitFor();
    await answer(anna, ['0 και 6 m/s', /^[A-D]\s*8 m\/s/, 'με 2 m/s και χάνονται 3 J']);
    await answer(vas, ['0 και 6 m/s', /^[A-D]\s*5 m\/s/, 'με 2 m/s και χάνονται 3 J']);
    check('after the lesson the score is shown', await until(async () => /3 \/ 3/.test(await anna.locator('body').innerText())));
    await reveal.click();
    check('and the explanation, when the teacher reveals it', await until(async () => /Τα 2 και 4 m\/s διατηρούν την ορμή/.test(await vas.locator('body').innerText())));
    await t.locator('[title="Κλείσιμο"]').last().click();
    await t.locator('[data-notes]').click();
    const ideas = t.locator('[data-idea]');
    await until(async () => await ideas.count() === 3);
    const rows = (await ideas.allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    check('what changed, idea by idea', /1 2 2$/.test(rows[0]) && /0 1 2$/.test(rows[1]) && /1 2 2$/.test(rows[2]), rows.join(' | '));
    await t.screenshot({ path: path.join(OUT, 'change.png') });

    /* Homework */
    await next();
    await t.screenshot({ path: path.join(OUT, 'board-7.png') });
    await strip.getByRole('button', { name: 'Φτιάξτε την εργασία' }).click();
    await t.locator('[data-create]').waitFor();
    await until(async () => (await t.locator('[data-new-scope] option').count()) > 5);
    check('the homework is filled in: chapter, title, no clock', (await t.locator('[data-new-scope]').inputValue()) === '2408/5.3' && (await t.locator('[data-new-title]').inputValue()) === 'Εργασία: Κρούσεις' && !(await t.locator('[data-new-timed]').isChecked()));
    await t.screenshot({ path: path.join(OUT, 'homework.png') });
    await t.locator('[data-create]').click();
    check('and has a link for the class', await t.locator('[data-link]').first().waitFor().then(() => true, () => false));

    const notes = sent.find((x) => /Δεν βαθμολογείται|"say":/.test(x));
    check('no student was sent the notes', sent.length > 5 && !notes, notes?.slice(0, 200) ?? '');
    check('no page error', !errors.length, errors.join(' | ').slice(0, 300));
  } catch (e) {
    failed++;
    console.log('FAIL  stopped:', e.message.slice(0, 600));
    for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: path.join(OUT, `stopped-${i}.png`) }).catch(() => {});
  } finally {
    await browser.close();
    await server.stop?.();
  }
  process.exit(failed ? 1 : 0);
})();
