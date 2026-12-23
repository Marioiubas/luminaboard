// Modern Greek: a practice answer typed on a phone and read by Lumina; a class essay with the teacher's
// remarks on the student's words, some of them Lumina's suggestions, that the student sees with the marks.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { startServer } = require('./lib.cjs');
const OUT = path.join(process.env.E2E_OUT, 'essay');
fs.mkdirSync(OUT, { recursive: true });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const ESSAY = 'Αγαπητοί συμμαθητές, ο ελεύθερος χρόνος είναι πολύτιμος για εμάς τους νέους. Όμως συχνά τον αφήνουμε να χάνεται μπροστά σε μια οθόνη.\n\nΓια παράδειγμα, το απόγευμα ανοίγουμε το κινητό για λίγο και περνούν δύο ώρες. Επομένως χρειάζεται να αποφασίζουμε εμείς πότε θα το κλείσουμε.';

(async () => {
  const server = await startServer(Number(process.env.E2E_LIVE_PORT) + 300, { NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}`, ANTHROPIC_API_KEY: 'test-key' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const BASE = server.url;
    const person = async (size = { viewport: { width: 1280, height: 900 } }) => {
      const ctx = await browser.newContext({ ...size, locale: 'el' });
      await ctx.addInitScript(() => { try { localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.walkthrough.seen', '1'); } catch { /* about:blank */ } });
      const p = await ctx.newPage();
      p.setDefaultTimeout(8000);
      p.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
      return p;
    };
    const shot = (p, name) => p.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    const handIn = async (p) => { await p.locator('[data-hand-in]').click(); await p.locator('[data-confirm-hand-in]').click(); };

    /* Practice. */
    const a = await person({ viewport: { width: 375, height: 740 } });
    await a.goto(`${BASE}/?view=exam&id=C-2074&n=5`);
    await a.locator('[data-start]').click();
    await a.waitForSelector('[data-question]');
    check('a whole paper: four parts, a text, a second one beside it and a literary one', (await a.locator('[data-question]').count()) === 4 && (await a.locator('[data-reading]:visible').count()) === 3 && (await a.locator('[data-same-text]').count()) === 2);
    const box = a.locator('textarea[data-answer="Α1"]');
    await box.fill('Τρεις μόνο λέξεις');
    check('the words are counted while typing', (await a.locator('[data-item="Α1"] [data-words]').innerText()) === '3 λέξεις (60-80)');
    await a.locator('textarea[data-answer="Δ1"]').fill(ESSAY);
    await a.locator('[data-same-text] summary').first().click();
    check('the text can be opened again in the next part', (await a.locator('[data-reading]:visible').count()) === 4);
    check('the phone page doesn’t scroll sideways', await fits(a));
    await shot(a, '1-phone-writing');
    await handIn(a);
    await a.waitForSelector('[data-result]');
    check('what was typed waits for a person', (await a.locator('[data-item="Δ1"] [data-state="hand"]').count()) === 1 && (await a.locator('[data-essay="Δ1"]').innerText()).includes('δύο ώρες'));
    const mine = a.locator('[data-remarks="Δ1"]');
    check('it is counted by rule', /^43 λέξεις, 2 παράγραφοι, 4 περίοδοι/.test(await mine.locator('[data-facts] summary').innerText()), await mine.locator('[data-facts] summary').innerText());
    await mine.locator('[data-ask-remarks]').click();
    await mine.locator('[data-remark]').first().waitFor();
    check('Lumina’s remarks that hold are shown, on the student’s words', (await mine.locator('[data-remark]').count()) === 3 && (await a.locator('[data-essay="Δ1"] mark').count()) === 3 && !/μονάδες|δεν υπάρχουν/.test(await mine.innerText()));
    check('and there is no mark in them', (await a.locator('[data-give="Δ1"]').inputValue()) === '');
    await a.locator('[data-item="Δ1"]').scrollIntoViewIfNeeded();
    await a.locator('[data-item="Δ1"]').screenshot({ path: path.join(OUT, '2-phone-remarks.png') });
    await a.reload();
    await a.locator('[data-continue]').click();
    check('they are still there after a reload', (await a.locator('[data-remarks="Δ1"] [data-remark]').count()) === 3 && (await a.locator('[data-remarks="Δ1"] [data-ask-remarks]').count()) === 0);
    check('the phone result doesn’t scroll sideways', await fits(a));

    /* Two texts to compare. */
    const b = await person({ viewport: { width: 375, height: 740 } });
    await b.goto(`${BASE}/?view=exam&id=C-2074&p=${encodeURIComponent('language/compare')}&n=3`);
    await b.locator('[data-start]').click();
    const q = b.locator('[data-question]').first();
    await q.waitFor();
    const heads = await q.locator('h3').allInnerTexts();
    check('two texts to compare, one after the other', (await q.locator('[data-reading]').count()) === 2 && heads.join() === 'Κείμενο 1,Κείμενο 2', heads.join());
    check('the phone page with two texts doesn’t scroll sideways', await fits(b));
    await shot(b, '1b-phone-compare');
    await handIn(b);
    await b.waitForSelector('[data-result]');
    check('where each idea is, with the words that show it', /Κείμενο 1: «[^»]+»/.test(await q.innerText()) && /Κείμενο 2: «[^»]+»/.test(await q.innerText()));
    await q.screenshot({ path: path.join(OUT, '1c-phone-compared.png') });

    /* A class. */
    const made = await (await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Γ2 Έκθεση', subject: 'Νεοελληνική Γλώσσα και Λογοτεχνία', background: 'white', language: 'el' }) })).json();
    const code = made.room.code;
    const t = await person();
    await t.addInitScript(([c, k]) => { try { sessionStorage.setItem(`luminaboard:teacher-token:${c}`, k); } catch { /* about:blank */ } }, [code, made.teacherToken]);
    await t.goto(`${BASE}/?role=teacher&room=${code}`);
    await t.waitForSelector('canvas');
    await t.waitForTimeout(500);
    await t.keyboard.press('Control+k');
    await t.keyboard.type('Διαγωνίσματα τάξης');
    await t.keyboard.press('Enter');
    const desk = t.locator('[data-class-exams]');
    await desk.locator('[data-new]').click();
    await desk.locator('[data-new-subject]').selectOption('C-2074');
    await desk.locator('[data-new-scope]').selectOption('Δ');
    await desk.locator('[data-create]').click();
    const link = (await desk.locator('[data-link="students"]').inputValue()).replace(/^https?:\/\/[^/]+/, BASE);
    const s = await person({ viewport: { width: 375, height: 740 } });
    await s.goto(link);
    await s.locator('[data-name]').fill('Άννα');
    await s.locator('[data-start]').click();
    await s.locator('textarea[data-answer="Δ1"]').fill(ESSAY);
    check('nothing is asked for on paper when it can be typed', !/αριθμό \d{3}, όχι/.test(await s.locator('main').innerText()));
    await handIn(s);
    await s.waitForSelector('[data-handed]');

    await desk.locator('[data-mark-sheets]').click();
    await desk.locator('[data-sheet]').first().waitFor({ timeout: 15000 });
    await desk.locator('[data-sheet]').first().click();
    const text = desk.locator('[data-essay="Δ1"]'), rs = desk.locator('[data-remarks="Δ1"]');
    // The teacher selects words with the mouse.
    const at = await text.evaluate((el) => {
      const node = el.firstChild, i = node.data.indexOf('πολύτιμος'), r = document.createRange();
      r.setStart(node, i); r.setEnd(node, i + 'πολύτιμος'.length);
      el.scrollIntoView({ block: 'center' });
      const b = r.getBoundingClientRect();
      return [b.left + b.width / 2, b.top + b.height / 2];
    });
    await t.mouse.dblclick(at[0], at[1]);
    await rs.locator('[data-own]').waitFor();
    check('selected words become the remark’s quote', /«πολύτιμος»/.test(await rs.locator('[data-own]').innerText()), await rs.locator('[data-own] p').first().innerText());
    await rs.locator('[data-own-note]').fill('Γιατί είναι πολύτιμος; Δώστε έναν λόγο.');
    await rs.locator('[data-own-add]').click();
    await rs.locator('[data-remark]').waitFor();
    await rs.locator('[data-ask-remarks]').click();
    await rs.locator('[data-offered] [data-keep]').first().waitFor();
    check('Lumina’s suggestions wait for the teacher', (await rs.locator('[data-offered] [data-keep]').count()) === 3 && (await rs.locator('[data-remark]').count()) === 1);
    await shot(t, '3-teacher');
    await rs.locator('[data-offered] [data-keep]').first().click();
    await rs.locator('[data-offered] [data-discard]').first().click();
    await rs.locator('[data-remark]').nth(1).waitFor();
    const note = rs.locator('[data-remark] [data-note]').nth(1);
    await note.fill('Καλή αρχή: η θέση σας φαίνεται αμέσως.');
    await note.blur();
    await desk.locator('[data-give="Δ1"]').selectOption('22');
    await desk.locator('[data-finish]').click();
    await desk.locator('[data-desk]').waitFor();
    check('no name went to the AI', /fake AI: essay/.test(server.log) && !/WITH A NAME/.test(server.log));
    await s.reload();
    await s.waitForSelector('[data-handed]');
    check('the student sees no remark before the marks are given', (await s.locator('[data-remark]').count()) === 0);
    await desk.locator('header button').first().click();
    await desk.locator('[data-release]').click();
    await s.waitForTimeout(500);
    await s.reload();
    await s.waitForSelector('[data-result]');
    const seen = await s.locator('[data-remarks="Δ1"]').innerText();
    check('then the student sees what the teacher kept, and only that', (await s.locator('[data-remark]').count()) === 2 && /Δώστε έναν λόγο/.test(seen) && /φαίνεται αμέσως/.test(seen) && !/Ποιο παράδειγμα/.test(seen), seen.slice(0, 300));
    check('the marks are the teacher’s: 22 of 30', (await s.locator('[data-total]').innerText()) === '14,67', await s.locator('[data-total]').innerText());
    check('the student cannot change them', (await s.locator('[data-note], [data-ask-remarks]').count()) === 0 && await fits(s));
    await shot(s, '4-phone-marks');
    check('no errors in the browser', errors.length === 0, errors.join(' | '));
  } finally {
    await browser.close();
    await server.stop();
  }
  console.log(failed ? `${failed} failed` : 'all passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log('FAIL ', e.message.slice(0, 900)); process.exit(1); });
