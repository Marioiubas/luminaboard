// The order of the slides (by voice and by hand), one word marked where it really is, and the
// scoreboard of the teams, which a student sees without its buttons. No AI: every command is instant.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail && !ok ? `  (${detail})` : ''));
const SPEECH = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
  };
};

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'slides-score');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4179, {});
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Μαθηματικά', background: 'white', language: 'el' }) })).json();
  const state = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: `probe-${Math.random().toString(36).slice(2)}`, name: 'Probe' })));
    ws.on('message', (d) => { const m = JSON.parse(String(d)); if (m.type === 'room:state') { ws.close(); resolve(m.room); } });
    ws.on('error', reject);
  });
  const until = async (find, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const hit = await find(); if (hit) return hit; }
    return null;
  };
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  onExit(() => browser.close());
  const errors = [];
  const open = async (url, teacher, size) => {
    const context = await browser.newContext({ viewport: size, locale: 'el-GR', permissions: ['microphone'] });
    await context.addInitScript(([c, tok]) => {
      if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      for (const [k, v] of [['luminaboard:teacher-checklist-dismissed', '1'], ['luminaboard:tour-seen:live-walkthrough-v1', '1'], ['lumina.lang', 'el'], ['lumina.speechLang', 'el-GR'], ['lumina.realtimeAuto', '0']]) localStorage.setItem(k, v);
    }, [room.code, teacher ? teacherToken : '']);
    await context.addInitScript(SPEECH);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(server.url + url);
    return page;
  };
  const page = await open(`/?role=teacher&room=${room.code}`, true, { width: 1440, height: 900 });
  const pupil = await open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Άννα')}`, false, { width: 390, height: 780 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  const say = async (words) => {
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const titles = async () => (await state()).pages.map((p) => p.title);
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  // ---------- the order of the slides
  await say('μετονόμασε τη διαφάνεια σε Όρια');
  await say('νέα διαφάνεια με τίτλο Παράγωγοι');
  const first = await titles();
  const [a, b] = [first.indexOf('Όρια'), first.indexOf('Παράγωγοι')];
  check('a slide is renamed and one is added', a === 0 && b > 0, first.join('|'));
  let card = await say('βάλε αυτή τη διαφάνεια πρώτη');
  check('«βάλε αυτή τη διαφάνεια πρώτη» moves it first', (await titles())[0] === 'Παράγωγοι' && /διαφάνεια 1/.test(card), card);
  check('the slide that was open stays open', (await slide()).title === 'Παράγωγοι');
  await toasts.last().getByRole('button', { name: /αναίρεση/i }).click();
  check('undo puts it back', await until(async () => (await titles()).join() === first.join()), (await titles()).join('|'));
  card = await say(`πήγαινε τη διαφάνεια 1 μετά την ${first.length}`);
  check('«… μετά την …» counts the slides as they are numbered now', (await titles()).at(-1) === 'Όρια' && (await titles()).length === first.length, (await titles()).join('|'));
  card = await say('πήγαινε τη διαφάνεια 2 μετά την 40');
  check('a slide that is not there is said so', /40/.test(card) && (await titles()).at(-1) === 'Όρια', card);
  await page.getByRole('button', { name: /^\d+\/\d+/ }).click();
  await page.getByRole('button', { name: `Μετακίνηση της διαφάνειας ${first.length} πιο μπροστά` }).click();
  check('the arrows of the slide list move a slide too', await until(async () => (await titles()).at(-2) === 'Όρια'), (await titles()).join('|'));
  await page.screenshot({ path: path.join(out, '01-list.png') });
  await page.keyboard.press('Escape');
  await page.mouse.click(700, 500);
  const row = await titles();
  await say(`αντάλλαξε τις διαφάνειες 1 και ${row.length}`);
  check('two slides change places, the ones between stay', (await titles()).join() === [row.at(-1), ...row.slice(1, -1), row[0]].join(), (await titles()).join('|'));
  await toasts.last().getByRole('button', { name: /αναίρεση/i }).click();
  check('and back', await until(async () => (await titles()).join() === row.join()), (await titles()).join('|'));
  check('«πόσες διαφάνειες έχουμε;» is answered', (await say('πόσες διαφάνειες έχουμε')).includes(`${first.length} διαφάνειες`));

  // ---------- one word
  await say('νέα διαφάνεια με τίτλο Λέξεις');
  await say('γράψε Όρια και συνέχεια');
  const text = (await slide()).elements.find((el) => el.kind === 'text');
  await say('υπογράμμισε τη λέξη συνέχεια με μπλε');
  let marks = (await slide()).elements.filter((el) => el.kind === 'shape');
  // Where the word is, measured here in the page's own letters.
  const real = await page.evaluate(([words, px, bold]) => { const c = document.createElement('canvas').getContext('2d'); c.font = `${bold ? 700 : 500} ${px}px "Plus Jakarta Sans", "Manrope", system-ui, sans-serif`; return [c.measureText(words.slice(0, words.indexOf('συνέχεια'))).width, c.measureText(words).width]; }, [text.text, text.fontSize, text.fontWeight === 'bold']);
  check('only that word is underlined, from its first letter to its last', marks.length === 1 && Math.abs(marks[0].x1 - text.x - real[0]) < 4 && Math.abs(marks[0].x2 - text.x - real[1]) < 4, JSON.stringify([marks, text.x, real]));
  check('in the colour that was said', marks[0]?.color !== '#dc2626');
  await say('κύκλωσε τη λέξη όρια');
  marks = (await slide()).elements.filter((el) => el.shapeType === 'ellipse');
  check('the ring goes round the other word and stops before the next', marks.length === 1 && marks[0].x2 < text.x + real[0] && marks[0].y1 < text.y, JSON.stringify(marks));
  const before = (await slide()).elements.length;
  await say('υπογράμμισε τη λέξη ολοκλήρωμα');
  check('a word that is not on the slide marks nothing', (await slide()).elements.length === before);
  await page.screenshot({ path: path.join(out, '02-words.png') });
  // The line moves: what is under its word moves with it. A changed word takes its own mark away.
  const at = async () => { const els = (await slide()).elements; return { t: els.find((el) => el.kind === 'text'), ring: els.find((el) => el.shapeType === 'ellipse'), line: els.find((el) => el.markOf?.style === 'underline') }; };
  const was = await at();
  const probe = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
  await new Promise((r) => probe.on('open', r));
  probe.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: 'mover', name: 'Mover' }));
  probe.send(JSON.stringify({ type: 'board:element_add', pageId: (await slide()).id, element: { ...was.t, x: was.t.x + 60, y: was.t.y + 200 } }));
  const went = await until(async () => { const n = await at(); return n.ring && n.line && Math.abs(n.ring.x1 - was.ring.x1 - 60) <= 1 && Math.abs(n.line.y1 - was.line.y1 - 200) <= 1 ? n : null; });
  check('the ring and the line go where their words went', went, JSON.stringify([was, await at()]));
  await sleep(400);
  await page.keyboard.press('Control+z');
  check('one undo brings back the text and both marks', await until(async () => { const n = await at(); return n.t.y === was.t.y && n.ring?.y1 === was.ring.y1 && n.line?.y1 === was.line.y1; }), JSON.stringify([was, await at()]));
  await say(`σβήσε τον κύκλο`);
  check('«σβήσε τον κύκλο» takes off the ring only', await until(async () => { const n = await at(); return !n.ring && n.line && n.t; }), JSON.stringify(await at()));
  await say(`άλλαξε τη λέξη ${was.line.markOf.word} σε ολοκλήρωμα`);
  check('the word is changed and its line is gone', await until(async () => { const n = (await slide()).elements; return n.some((el) => el.kind === 'text' && /ολοκλήρωμα/i.test(el.text)) && !n.some((el) => el.markOf); }), JSON.stringify((await slide()).elements));
  await page.screenshot({ path: path.join(out, '02b-followed.png') });

  // ---------- lists written out; several steps back
  await say('νέα διαφάνεια με τίτλο Λίστες');
  await say('γράψε το αλφάβητο');
  check('the alphabet itself is written', await until(async () => (await slide()).elements.some((el) => el.kind === 'text' && /Α α · Β β/.test(el.text) && /Ω ω/.test(el.text))), JSON.stringify((await slide()).elements));
  await sleep(400);
  await say('γράψε τους αριθμούς από το 1 μέχρι το 5');
  await sleep(400);
  await say('γράψε τις μέρες της εβδομάδας');
  await until(async () => (await slide()).elements.length === 3);
  await page.screenshot({ path: path.join(out, '02c-lists.png') });
  await sleep(400);
  await say('αναίρεσε τα δύο τελευταία');
  check('the last two are taken back, the first stays', await until(async () => { const n = (await slide()).elements; return n.length === 1 && /Α α/.test(n[0].text ?? ''); }), JSON.stringify((await slide()).elements.map((el) => el.text)));

  // ---------- a formula in the words is as wide as it looks: the drawing still fits beside them
  await say('νέα διαφάνεια με τίτλο Φακοί');
  const lensOn = (await slide()).id;
  const formula = '$\\frac{1}{p} + \\frac{1}{q} = \\frac{1}{f} \\Rightarrow q = \\frac{p\\cdot f}{p - f} = \\frac{30\\cdot 10}{30 - 10} = 15\\ \\text{cm}$';
  probe.send(JSON.stringify({ type: 'board:element_add', pageId: lensOn, element: { id: 'words-1', kind: 'text', x: 40, y: 110, text: ['Ο φακός συγκεντρώνει τις ακτίνες.', formula, 'Το είδωλο είναι πραγματικό,', 'ανεστραμμένο και μικρότερο.', '', 'Μεγέθυνση:', '$m = -\\frac{q}{p} = -0{,}5$', '', 'Αν το αντικείμενο πλησιάσει,', 'το είδωλο απομακρύνεται.'].join('\n'), color: '#1e293b', fontSize: 28, fontWeight: 'normal', createdAt: Date.now() } }));
  await until(async () => (await slide()).elements.length === 1);
  await sleep(400);
  await say('σχεδίασε συγκλίνοντα φακό με εστιακή απόσταση 10 cm και αντικείμενο στα 30 cm');
  const lens = await until(async () => (await slide()).elements.find((el) => el.kind === 'diagram'));
  check('the drawing stands beside the words, on the same slide', Boolean(lens) && (await slide()).id === lensOn && lens.x > 560, JSON.stringify([lens?.x, lens?.y, lens?.width]));
  await page.screenshot({ path: path.join(out, '02d-beside.png') });
  probe.close();

  // ---------- the scoreboard
  await say('βάλε βαθμολογία για τους Αετούς και τους Λέοντες');
  const board = page.getByTestId('scoreboard');
  const seen = pupil.getByTestId('scoreboard');
  check('the student sees the teams', await until(async () => (await seen.count()) && /Αετοί[\s\S]*Λέοντες/.test(await seen.innerText())));
  check('without any button', (await seen.getByRole('button').count()) === 0 && (await seen.getByRole('textbox').count()) === 0);
  await say('δώσε 2 πόντους στους Λέοντες');
  await board.getByRole('button', { name: 'Ένας πόντος περισσότερος: Λέοντες' }).click();
  check('points by voice and by hand add up, for the student too', await until(async () => (await pupil.getByTestId('score-1').innerText()) === '3'), await pupil.getByTestId('score-1').innerText());
  check('«ποιος κερδίζει;» names the team', /Λέοντες 3/.test(await say('ποιος κερδίζει')));
  await say('δώσε 2 πόντους στους Αετούς και έναν στους Λέοντες');
  check('two teams in one breath both get their points', await until(async () => (await pupil.getByTestId('score-0').innerText()) === '2' && (await pupil.getByTestId('score-1').innerText()) === '4'), await seen.innerText());
  await say('πρόσθεσε ομάδα Δελφίνια');
  check('one more team', await until(async () => /Δελφίνια/.test(await seen.innerText())));
  await say('βγάλε τα Δελφίνια από τη βαθμολογία');
  check('and off again, the points of the others kept', await until(async () => !/Δελφίνια/.test(await seen.innerText())) && (await pupil.getByTestId('score-1').innerText()) === '4');
  await say('πάρε έναν πόντο από τους Λέοντες');
  await board.getByRole('textbox').first().fill('Αστέρια');
  await board.getByRole('textbox').first().press('Enter');
  check('a team is renamed by typing', await until(async () => /Αστέρια/.test(await seen.innerText())));
  const phone = await seen.boundingBox();
  check('on a phone it stays inside the screen', phone.x >= 0 && phone.x + phone.width <= 390, JSON.stringify(phone));
  await pupil.screenshot({ path: path.join(out, '03-student.png') });
  await page.screenshot({ path: path.join(out, '04-teacher.png') });
  await page.reload();
  check('it is still there after a reload', await until(async () => (await page.getByTestId('score-1').count()) && (await page.getByTestId('score-1').innerText()) === '3', 15_000));
  await page.getByRole('button', { name: 'Κλείσιμο βαθμολογίας' }).click();
  check('closed for everyone', await until(async () => (await seen.count()) === 0));
  check('no page errors', errors.length === 0, errors.join(' | '));
});
