// The ready lessons beside «Κρούσεις»: their place on the list in their own class, every slide, every trial, the questions.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { sleep, startServer } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'ready-subjects');
fs.mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const until = async (f, ms = 10000) => {
  for (const end = Date.now() + ms; ;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(80); }
};
const LESSONS = [
  { id: 'derivative', subject: 'Μαθηματικά', ref: '2433/2.1', runs: 6, title: 'Η έννοια της παραγώγου' },
  { id: 'equilibrium', subject: 'Χημεία', ref: '5592/4.2', runs: 4, title: 'Θέση χημικής ισορροπίας' },
  { id: 'elasticity', subject: 'Οικονομία', ref: '2392/2', runs: 4, title: 'Ελαστικότητα ζήτησης και συνολική δαπάνη' },
  { id: 'mendel', subject: 'Βιολογία', ref: '2407/5', runs: 4, title: 'Διασταυρώσεις και πιθανότητες' },
  { id: 'loops', subject: 'Πληροφορική', ref: '2411/8.2.1', runs: 5, title: 'ΟΣΟ και ΜΕΧΡΙΣ_ΟΤΟΥ με πίνακα τιμών' },
  { id: 'induction', later: true, subject: 'Φυσική', ref: '2404/5.2', runs: 5, title: 'Ηλεκτρομαγνητική επαγωγή και κανόνας του Lenz' },
  { id: 'integral', later: true, subject: 'Μαθηματικά', ref: '2433/3.7', runs: 5, title: 'Ορισμένο ολοκλήρωμα και εμβαδόν' },
  { id: 'titration', later: true, subject: 'Χημεία', ref: '5592/5.6', runs: 4, title: 'Ογκομέτρηση οξέος με βάση και δείκτες' },
  { id: 'market', later: true, subject: 'Οικονομία', ref: '2392/5', runs: 4, title: 'Ισορροπία της αγοράς και επιβολή τιμών' },
  { id: 'gene', later: true, subject: 'Βιολογία', ref: '2407/2', runs: 5, title: 'Από το γονίδιο στο πεπτίδιο και γονιδιακές μεταλλάξεις' },
  { id: 'sorting', later: true, subject: 'Πληροφορική', ref: '2411/3.7', runs: 4, title: 'Ταξινόμηση ευθείας ανταλλαγής (φυσαλίδα)' },
  // Not of the last year: a class opened from its book is the one that knows its own lessons.
  { id: 'projectile', grade: 'Β΄', book: { subjectId: 'B-2056', bookId: '2425' }, subject: 'Φυσική', ref: '2425/1.1', runs: 4, title: 'Οριζόντια βολή' },
  { id: 'quadratic', grade: 'Α΄', book: { subjectId: 'A-2027', bookId: '2364' }, subject: 'Άλγεβρα', ref: '2364/4.2', runs: 5, title: 'Πρόσημο τριωνύμου και ανισώσεις 2ου βαθμού' },
  { id: 'latin-passive', subject: 'Λατινικά', ref: 'latin/ablative', runs: 4, title: 'Από την ενεργητική στην παθητική σύνταξη' },
];

(async () => {
  const server = await startServer(Number(process.env.E2E_LIVE_PORT) + 320, { ANTHROPIC_API_KEY: '', GEMINI_LIVE_KEY: '' });
  const browser = await chromium.launch();
  const errors = [];
  const teach = async (L) => {
    const BASE = server.url;
    const { room, teacherToken } = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: `${L.subject} ${L.grade ?? 'Γ΄'}`, subject: L.subject, lesson: L.book, background: 'white', language: 'el' }) })).json();
    const open = async (o, url, init) => {
      const ctx = await browser.newContext({ locale: 'el-GR', ...o });
      await ctx.addInitScript(([c, tok]) => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok); } catch { /* the empty page a new tab starts with */ } }, [room.code, init]);
      const p = await ctx.newPage();
      p.setDefaultTimeout(15000);
      p.on('pageerror', (e) => errors.push(`${L.id}: ${e.message}`));
      await p.goto(BASE + url);
      await p.waitForSelector('canvas');
      return p;
    };
    const t = await open({ viewport: { width: 1440, height: 900 } }, `/?role=teacher&room=${room.code}`, teacherToken);
    const s = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, `/?role=student&room=${room.code}&name=${encodeURIComponent('Άννα')}`);
    const shot = (name) => t.screenshot({ path: path.join(OUT, `${L.id}-${name}.png`) });
    await t.keyboard.press('Escape');
    await t.getByRole('button', { name: 'Τάξη', exact: true }).click();
    await t.getByRole('button', { name: 'Σχέδιο μαθήματος', exact: true }).click();
    const plan = t.locator('[data-plan]');
    await plan.locator('[data-ready-lesson]').first().waitFor();
    const list = await plan.locator('[data-ready-lesson]').evaluateAll((x) => x.map((e) => e.getAttribute('data-ready-lesson')));
    check(`${L.id}: ${L.later ? 'second' : 'first'} in a class of its subject`, list.indexOf(L.id) === (L.later ? 1 : 0), list.join(' '));
    await plan.locator(`[data-ready-lesson="${L.id}"] [data-open-lesson]`).click();
    await until(async () => (await plan.locator('[data-part]').count()) === 7);
    await plan.getByRole('button', { name: 'Έναρξη μαθήματος' }).click();
    const strip = t.locator('[data-plan-strip]');
    await strip.waitFor();
    const next = async () => { const was = await strip.getAttribute('data-plan-strip'); await strip.getByRole('button', { name: /^(Επόμενο|Τέλος)/ }).click(); await until(async () => (await strip.getAttribute('data-plan-strip')) !== was); await sleep(500); };
    await sleep(700);
    await shot('1');
    await strip.getByRole('button', { name: 'Δώστε τις ερωτήσεις' }).click();
    await t.getByRole('button', { name: 'Εμφάνιση απαντήσεων και εξηγήσεων' }).waitFor();
    await shot('questions');
    const send = s.getByRole('button', { name: 'Υποβολή απαντήσεων' });
    await send.waitFor();
    await s.screenshot({ path: path.join(OUT, `${L.id}-phone.png`) });
    const text = await s.locator('body').innerText();
    check(`${L.id}: the student reads the questions as text, not as code`, !/\\frac|\$/.test(text), text.match(/.{0,30}(\\frac|\$).{0,30}/)?.[0]);
    check(`${L.id}: nothing runs off the phone`, await s.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await t.keyboard.press('Escape');
    if (await t.locator('[title="Κλείσιμο"]').count()) await t.locator('[title="Κλείσιμο"]').last().click();
    await next();
    const runs = t.locator('[data-run]');
    check(`${L.id}: its trials`, (await runs.count()) === L.runs);
    const seen = [];
    for (let i = 0; i < L.runs; i++) {
      await runs.nth(i).click();
      await t.locator('[data-reading], [data-glossa-steps]').first().waitFor();
      await sleep(L.id === 'equilibrium' ? 2600 : 350);
      // Where the class says first what it expects.
      const show = t.getByRole('button', { name: 'Εμφάνιση αποτελεσμάτων' }).last();
      if (await show.count()) { await show.click(); await sleep(150); }
      // A program stopped at its start has no reading yet: its text tells the trials apart.
      seen.push(L.id === 'latin-passive' ? await t.locator('[data-latin-turn]').innerText() : L.id === 'loops' ? await t.locator('[data-widget-id] textarea').first().inputValue() : (await t.locator('[data-reading]').allInnerTexts()).join(' | ').replace(/\s+/g, ' ')
        // Twice the turns a second and twice the windings give the same voltage; the curves differ.
        + (L.id === 'induction' ? ` #${(await t.locator('[data-lab-frame] svg').first().innerHTML()).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)}` : ''));
      await shot(`run-${i + 1}`);
    }
    check(`${L.id}: each trial shows something else`, new Set(seen).size === L.runs, seen.join(' || '));
    check(`${L.id}: in one experiment`, (await t.locator('[data-widget-id]').count()) === 1);
    for (const k of ['3', '4', '5', '6']) { await next(); await shot(k); }
    await next();
    await shot('7');
    await strip.getByRole('button', { name: 'Φτιάξτε την εργασία' }).click();
    await t.locator('[data-create]').waitFor();
    await until(async () => (await t.locator('[data-new-scope] option').count()) > 5);
    check(`${L.id}: homework from its own section`, (await t.locator('[data-new-scope]').inputValue()) === L.ref && (await t.locator('[data-new-title]').inputValue()) === `Εργασία: ${L.title}`);
    await Promise.all([t, s].map((p) => p.context().close()));
  };
  try {
    // Five lessons at a time: with all fifteen open at once (30 pages) a page could take more than its time.
    const done = [], left = LESSONS.map((_, i) => i);
    await Promise.all([1, 2, 3, 4, 5].map(async () => { for (let i = left.shift(); i !== undefined; i = left.shift()) [done[i]] = await Promise.allSettled([teach(LESSONS[i])]); }));
    for (const [i, d] of done.entries()) if (d.status === 'rejected') { failed++; console.log(`FAIL  ${LESSONS[i].id} stopped:`, d.reason.message.slice(0, 600)); }
    if (failed) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: path.join(OUT, `stopped-${i}.png`) }).catch(() => {});
    check('no page error', !errors.length, errors.join(' | ').slice(0, 300));
  } finally {
    await browser.close();
    await server.stop?.();
  }
  process.exit(failed ? 1 : 0);
})();
