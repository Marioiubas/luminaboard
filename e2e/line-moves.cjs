// Lines of a list moved, swapped, put in two columns and made into sticky notes by voice; formulas with their
// words in even rows; the button on a thin cover. Only the formulas come from an AI, a pretend one.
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
  const out = process.env.E2E_OUT || path.join(OUT, 'line-moves');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4181, { ANTHROPIC_API_KEY: 'test-key', NODE_OPTIONS: `--import ${path.join(__dirname, 'fake-ai.mjs')}` });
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
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  const say = async (words) => {
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(250);
    return card || '';
  };
  const slide = async () => { const r = await state(); return r.pages.find((p) => p.id === r.currentPageId); };

  const probe = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws?room=${room.code}`);
  await new Promise((r) => probe.on('open', r));
  probe.send(JSON.stringify({ type: 'room:join', roomCode: room.code, role: 'teacher', teacherToken, clientId: 'mover', name: 'Mover' }));
  await say('νέα διαφάνεια με τίτλο Λίστα');
  const listOn = (await slide()).id, list = async () => (await slide()).elements.find((el) => el.id === 'list-1')?.text ?? '', items = async () => (await slide()).elements;
  probe.send(JSON.stringify({ type: 'board:element_add', pageId: listOn, element: { id: 'list-1', kind: 'text', x: 200, y: 100, text: 'Βήματα:\n1. ένα\n2. δύο\n3. τρία\n4. τέσσερα\n5. πέντε', color: '#0f172a', fontSize: 40, createdAt: Date.now() } }));
  await until(async () => (await items()).length === 1);
  await sleep(400);
  await say('βάλε την τελευταία γραμμή στην αρχή');
  check('the last line is first, and the numbers go on', await until(async () => (await list()) === 'Βήματα:\n1. πέντε\n2. ένα\n3. δύο\n4. τρία\n5. τέσσερα'), await list());
  await say('αντάλλαξε την πρώτη και την τρίτη γραμμή');
  check('two lines changed places', await until(async () => (await list()) === 'Βήματα:\n1. δύο\n2. ένα\n3. πέντε\n4. τρία\n5. τέσσερα'), await list());
  await say('βάλε τη λίστα σε δύο στήλες');
  const two = await until(async () => { const e = await items(); return e.length === 2 && e; }), second = two?.find((el) => el.id !== 'list-1');
  check('two columns, numbered through', second?.text === '4. τρία\n5. τέσσερα' && second.x > 380 && second.y > 140, JSON.stringify(two));
  await page.screenshot({ path: path.join(out, '01-columns.png') });
  await say('αναίρεση');
  check('one undo brings the list back', await until(async () => (await items()).length === 1 && (await list()).endsWith('5. τέσσερα')), JSON.stringify(await items()));
  await say('κάνε κάθε γραμμή αυτοκόλλητο');
  const notes = await until(async () => { const e = (await items()).filter((el) => el.boxColor); return e.length === 5 && e; });
  check('every point is a sticky note, without its number', Boolean(notes) && notes.map((n) => n.text).join() === 'δύο,ένα,πέντε,τρία,τέσσερα' && new Set(notes.map((n) => `${n.x},${n.y}`)).size === 5, JSON.stringify(notes));
  check('the heading stays', (await list()) === 'Βήματα:', await list());
  await page.screenshot({ path: path.join(out, '02-stickies.png') });
  await say('βάλε ένα κίτρινο αυτοκόλλητο που λέει Εργασία για αύριο');
  check('a sticky note with the words that were said', await until(async () => (await items()).some((el) => el.text === 'Εργασία για αύριο' && el.boxColor === 'amber')), JSON.stringify(await items()));
  // Formulas with their words, from the AI: rows, none on top of another and none under the live panel.
  await say('νέα διαφάνεια με τίτλο Τύποι και γράψε τρεις τύπους τριγωνομετρίας και εξήγησε τον καθένα');
  const rows = await until(async () => { const e = await items(); return e.length === 7 && e; }, 15000), math = (rows || []).filter((el) => el.kind === 'math'), told = (rows || []).filter((el) => el.kind === 'text').slice(1);
  check('three formulas stand one under the other', math.length === 3 && new Set(math.map((m) => m.x)).size === 1, JSON.stringify(math));
  check('each with its words beside it, all in letters of one size', told.length === 3 && new Set(told.map((m) => m.x)).size === 1 && new Set(told.map((m) => m.fontSize)).size === 1 && told.every((w, i) => w.x > math[i].x + 150 && Math.abs(w.y - math[i].y) < 80), JSON.stringify(told));
  await sleep(600);
  await page.screenshot({ path: path.join(out, '03-rows.png') });
  // The notes of a slide together, and one with a formula in it.
  await say('νέα διαφάνεια με τίτλο Χαρτάκια');
  for (const w of ['κεράσι', 'αχλάδι', 'μήλο']) await say(`βάλε ένα αυτοκόλλητο που λέει ${w}`);
  const words = async () => (await items()).filter((el) => el.boxColor).sort((a, b) => a.y - b.y || a.x - b.x).map((el) => el.text).join();
  await say('βάλε τα αυτοκόλλητα σε αλφαβητική σειρά');
  check('the notes stand in one row, in order', await until(async () => (await words()) === 'Αχλάδι,Κεράσι,Μήλο' && new Set((await items()).map((el) => el.y)).size === 1), JSON.stringify(await items()));
  await say('ανακάτεψε τα αυτοκόλλητα');
  check('mixed up', await until(async () => (await words()) !== 'Αχλάδι,Κεράσι,Μήλο'), await words());
  await say('κάνε τα αυτοκόλλητα πράσινα');
  check('all of them green', await until(async () => (await items()).every((el) => el.boxColor === 'emerald')));
  await say('κάλυψε τα αυτοκόλλητα');
  const lids = async () => (await items()).filter((el) => el.cover), over = async () => { const e = await items(), n = e.filter((el) => el.boxColor); return (await lids()).every((l) => n.some((m) => l.x1 <= m.x && l.y1 <= m.y && l.x2 > m.x && l.y2 > m.y)); };
  check('each note has its own cover', await until(async () => (await lids()).length === 3 && (await over())), JSON.stringify(await items()));
  const stood = JSON.stringify((await lids()).map((l) => [l.id, l.x1]));
  await say('ανακάτεψε τα αυτοκόλλητα');
  check('the covers go with the notes', await until(async () => JSON.stringify((await lids()).map((l) => [l.id, l.x1])) !== stood && (await lids()).length === 3 && (await over())), JSON.stringify(await items()));
  await page.screenshot({ path: path.join(out, '07-covered.png') });
  const count = await say('πόσα αυτοκόλλητα έχουμε');
  check('how many there are', /Υπάρχουν 3 αυτοκόλλητα/.test(count), count);
  await say('δείξε τα αυτοκόλλητα');
  check('all of them can be read again', await until(async () => (await lids()).length === 0 && (await items()).length === 3), JSON.stringify(await items()));
  await say('διάλεξε ένα αυτοκόλλητο στην τύχη');
  check('one is picked', await until(async () => (await items()).filter((el) => el.markOf).length === 1));
  await page.screenshot({ path: path.join(out, '05-notes.png') });
  const top = Math.min(...(await items()).filter((el) => el.boxColor).map((el) => el.y));
  await say('κάνε τα αυτοκόλλητα λίστα');
  check('one list instead of the notes', await until(async () => { const e = await items(); return e.length === 1 && !e[0].boxColor && e[0].text.split('\n').length === 3 && Math.abs(e[0].y - top) < 60; }), JSON.stringify(await items()));
  await say('αναίρεση');
  check('and the notes are back', await until(async () => (await items()).filter((el) => el.boxColor).length === 3), JSON.stringify(await items()));
  await say('βάλε ένα αυτοκόλλητο με το κείμενο Ορμή είναι το γινόμενο της μάζας ενός σώματος επί την ταχύτητά του και έχει μονάδα');
  check('long words are broken into lines', await until(async () => (await items()).some((el) => el.boxColor && el.text.split('\n').length >= 4)), JSON.stringify(await items()));
  // Only the drawing came from the AI: the explanation that was asked for is written all the same.
  await say('σχεδίασε την τροχαλία με τριβή και δύο μάζες που γυρίζει και εξήγησε τις δυνάμεις');
  const both = await until(async () => { const e = await items(); return e.some((el) => el.kind === 'diagram') && e.some((el) => el.kind === 'text' && !el.boxColor) && e; }, 15000);
  check('a drawing and its explanation, on a slide with room for them', Boolean(both) && !both.some((el) => el.boxColor), JSON.stringify(both ?? await items()).slice(0, 500));
  await sleep(500);
  await page.screenshot({ path: path.join(out, '06-explained.png') });
  // The explanation is read before its formulas.
  await say('νέα διαφάνεια με τίτλο Επίπεδο');
  await say('σχεδίασε κεκλιμένο επίπεδο 40 μοιρών με σώμα 5 κιλών και τριβή 0,3 και εξήγησε τις δυνάμεις');
  const plane = await until(async () => { const e = await items(); return e.some((el) => el.kind === 'diagram') && e.some((el) => el.kind === 'text') && e; }, 15000);
  await sleep(500);
  check('the drawing, and one text with its formulas after the words', (await items()).length === 2 && /^Δυνάμεις[\s\S]*Συνιστώσες[\s\S]*αντίδραση: ?\n?\$N[\s\S]*Τριβή/.test((await items()).find((el) => el.kind === 'text')?.text ?? ''), JSON.stringify(plane));
  await page.screenshot({ path: path.join(out, '08-plane.png') });
  // Thin lines: the button on a cover is no taller than the cover.
  await say('νέα διαφάνεια με τίτλο Μικρά');
  probe.send(JSON.stringify({ type: 'board:element_add', pageId: (await slide()).id, element: { id: 'small-1', kind: 'text', x: 200, y: 160, text: 'πρώτη γραμμή\nδεύτερη γραμμή\nτρίτη γραμμή', color: '#0f172a', fontSize: 26, createdAt: Date.now() } }));
  await until(async () => (await items()).length === 1);
  await sleep(400);
  await say('κάλυψε τις γραμμές μία μία');
  await until(async () => (await items()).length === 4);
  const sizes = await page.getByTestId('cover').evaluateAll((all) => all.map((c) => [c.getBoundingClientRect().height, c.querySelector('button')?.getBoundingClientRect().height ?? 0]));
  check('the button fits in a thin cover', sizes.length === 3 && sizes.every(([c, b]) => b > 10 && b <= c), JSON.stringify(sizes));
  await page.screenshot({ path: path.join(out, '04-thin.png') });
  probe.close();
  check('no page errors', errors.length === 0, errors.join(' | '));
});
