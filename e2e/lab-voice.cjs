// An experiment run by voice: spoken Greek commands (the instant rules) and tool calls from the
// live voice session (a stand-in for Gemini), with a student who sees the same thing.
const { chromium } = require('playwright');
const { WebSocketServer } = require('ws');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.env.E2E_OUT, 'lab-voice');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
const until = async (test, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await test();
    if (v || Date.now() > end) return v;
    await wait(80);
  }
};

const gem = { conns: [], got: [] };
const wss = new WebSocketServer({ port: Number(process.env.E2E_LIVE_PORT) });
wss.on('connection', (ws) => {
  gem.conns.push(ws);
  ws.on('message', (d) => gem.got.push(JSON.parse(String(d))));
});
let calls = 0;
const call = async (name, args) => {
  const id = `c${++calls}`;
  gem.conns[gem.conns.length - 1].send(JSON.stringify({ toolCall: { functionCalls: [{ id, name, args }] } }));
  const r = await until(() => gem.got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((x) => x.id === id), 12000);
  return r ? r.response : { status: 'no answer', summary: '' };
};
const boards = () => gem.got.filter((m) => m.clientContent).map((m) => JSON.stringify(m)).filter((t) => /Open experiment/.test(t));

const FAKE_SPEECH = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    if (!r) return false;
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
    return true;
  };
};

(async () => {
  const res = await fetch(`${BASE}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Βολές', subject: 'Φυσική', background: 'white', language: 'el' }) });
  const { room, teacherToken } = await res.json();
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const open = async (url, speech) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR', permissions: ['microphone'] });
    await ctx.addInitScript(([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('lumina.speechLang', 'el-GR');
    }, [room.code, teacherToken]);
    if (speech) await ctx.addInitScript(FAKE_SPEECH);
    ctx.setDefaultTimeout(3000); // a missing part fails quickly
    ctx.setDefaultNavigationTimeout(20000);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`${BASE}/?${url}`);
    return p;
  };
  const teacher = await open(`role=teacher&room=${room.code}`, true);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  const student = await open(`role=student&room=${room.code}&name=Maria`);
  await student.waitForSelector('canvas', { timeout: 15000 });
  await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await until(() => gem.got.some((m) => m.setup));
  gem.conns[0].send(JSON.stringify({ setupComplete: {} }));
  await wait(500);

  const slider = (name, p = teacher) => p.locator('[data-lab-bench]').last().locator(`[data-setting="${name}"]`);
  const value = (name, p) => slider(name, p).getAttribute('data-value').catch(() => null);
  const reading = (name, p = teacher) => p.locator(`[data-reading="${name}"] dd`).last().innerText().catch(() => null);
  const is = (name, want, p) => until(async () => (await value(name, p)) === want, 4000);

  // ---- Tool calls from the live voice session.
  const tools = JSON.stringify(gem.got.find((m) => m.setup).setup.tools);
  check('the live session can run experiments', tools.includes('run_experiment') && tools.includes('hide_results'));
  let r = await call('run_experiment', { act: 'record' });
  check('with none open it says so', r.status !== 'done' || /Δεν υπάρχει ανοιχτό πείραμα/.test(r.summary), `${r.status}: ${r.summary}`);
  r = await call('open_lab', { lab: 'projectile' });
  const [first] = await Promise.all([call('set_parameter', { param: 'γωνία', value: 60 })]);
  check('a change asked for at once waits for the experiment to load', first.status === 'done' && /Γωνία: 60°/.test(first.summary), `${first.status}: ${first.summary}`);
  check('the slider moved', await is('Γωνία', '60'), await value('Γωνία'));
  check('Lumina is told the settings and their limits', await until(() => boards().some((t) => /Γωνία\\*" = 60 ° \(0 to 85\)/.test(t))), boards().slice(-1)[0]?.slice(0, 300));
  check('…and the results', boards().some((t) => /Βεληνεκές = /.test(t)));
  check('the student sees it too', await is('Γωνία', '60', student), await value('Γωνία', student));
  r = await call('set_parameter', { param: 'Γωνία', value: 300 });
  check('past the end it stops there and says it', /85°/.test(r.summary) && /Πάει από 0 έως 85/.test(r.summary), r.summary);
  r = await call('set_parameter', { option: 'Σελήνη' });
  check('a choice without a name, by the choice', r.status === 'done' && /Σελήνη/.test(r.summary), r.summary);
  r = await call('set_parameter', { param: 'Εμφάνιση ταχυτήτων', enabled: false });
  check('an on/off setting answers honestly', /(ναι|όχι)/.test(r.summary), r.summary);
  r = await call('set_parameter', { param: 'θερμοκρασία', value: 20 });
  check('an unknown setting is refused with what there is', /δεν έχει ρύθμιση/.test(r.summary), `${r.status}: ${r.summary}`);
  r = await call('run_experiment', { act: 'setup', option: 'δεν υπάρχει' });
  check('an unknown set-up lists the real ones', /Ποιο από αυτά/.test(r.summary), r.summary);
  r = await call('animate_parameter', { param: 'Γωνία', from: 10, to: 40, seconds: 1 });
  check('a sweep starts', r.status === 'done', r.summary);
  check('…and ends where it was asked to', await is('Γωνία', '40'), await value('Γωνία'));
  // The live voice points at the card itself («#1»): once Lumina said "Got it" and nothing moved.
  r = await call('set_parameter', { target: '#1', param: 'Γωνία', value: 35 });
  check('a setting of the experiment pointed at by its number', r.status === 'done' && (await is('Γωνία', '35')), `${r.status}: ${r.summary}`);
  // Changed and copied in one breath: the copy has the new setting.
  await Promise.all([call('set_parameter', { param: 'Γωνία', value: 50 }), call('run_experiment', { act: 'copy_beside' })]);
  await until(async () => (await teacher.locator('[data-lab-bench]').count()) === 2);
  r = await call('set_parameter', { target: '#1', param: 'Γωνία', value: 25 });
  const both = () => teacher.locator('[data-lab-bench] [data-setting="Γωνία"]').evaluateAll((x) => x.map((e) => e.getAttribute('data-value')).sort().join());
  check('of two copies, the one pointed at', Boolean(await until(async () => (await both()) === '25,50')), `${r.summary} | ${await both()}`);
  await call('delete_element', { target: '#2' });
  check('and only its copy goes', Boolean(await until(async () => (await both()) === '25')), await both());
  r = await call('run_experiment', { act: 'question', option: 'Πόσο μακριά θα πάει;' });
  check('a question shows above it, for the class too', await until(async () => /Πόσο μακριά θα πάει;/.test(await student.locator('[data-lab-ask]').innerText().catch(() => ''))));
  await teacher.screenshot({ path: path.join(OUT, 'tools.png') });

  // ---- The same by the instant rules, as the browser hears it.
  // Without Gemini the browser's own speech recognition takes over.
  for (const c of wss.clients) c.terminate();
  await new Promise((r) => wss.close(r));
  await teacher.reload();
  await teacher.waitForSelector('[data-lab-bench] [data-setting]', { timeout: 15000 });
  const listening = () => teacher.evaluate(() => window.__listening());
  if (!(await until(listening, 1500))) await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click().catch(() => {});
  if (!(await until(listening, 9000))) {
    await teacher.screenshot({ path: path.join(OUT, 'not-listening.png') });
    throw new Error('the browser is not listening');
  }
  const toasts = teacher.locator('[aria-label="Φωνητικές εντολές"] > div');
  const tell = async (text, want) => {
    const at = Date.now();
    await teacher.evaluate((t) => window.__final(`Λούμινα, ${t}`), text);
    const ok = await until(async () => want.test((await toasts.last().innerText().catch(() => '')).replace(/\s+/g, ' ')), 5000);
    check(`«${text}»`, ok, `${Date.now() - at} ms: ${(await toasts.last().innerText().catch(() => '—')).replace(/\s+/g, ' ').slice(0, 120)}`);
  };
  await tell('βάλε τη γωνία στις 30 μοίρες', /Γωνία: 30°/);
  check('the slider and the student agree', (await is('Γωνία', '30')) && (await is('Γωνία', '30', student)));
  await tell('κρύψε τα αποτελέσματα', /κρύφτηκαν/);
  check('the results are hidden for everyone', (await reading('Βεληνεκές')) === '?' && (await until(async () => (await reading('Βεληνεκές', student)) === '?')));
  await tell('κατάγραψε τη μέτρηση', /Εμφανίστε πρώτα|πρώτα/);
  await tell('δείξε τα αποτελέσματα', /φαίνονται/);
  await tell('κατάγραψε τη μέτρηση', /Μέτρηση 1|μέτρηση 1/i);
  check('the measurement is in the table', await until(async () => (await teacher.locator('[data-lab-bench] table tbody tr').count()) >= 1));
  await tell('αναίρεση', /ναίρεσ|πήρα πίσω/i);
  check('undo takes the row away', await until(async () => (await teacher.locator('[data-lab-bench] table tbody tr').count()) === 0));
  await tell('αύξησε τη γωνία κατά 10', /Γωνία: 40°/);
  await tell('αναίρεση', /ναίρεσ|πήρα πίσω/i);
  check('undo puts the slider back', await is('Γωνία', '30'), await value('Γωνία'));
  await tell('ξεκίνα το πείραμα', /τρέχει/);
  await wait(300);
  await tell('σταμάτα', /παύση/);
  check('it has stopped on the way', Number((await value('t')).replace(',', '.')) > 0, await value('t'));
  await tell('βάλε το πείραμα σε πλήρη οθόνη', /πλήρη προβολή/);
  check('it fills the screen', (await teacher.locator('[role=dialog] [data-lab-bench]').count()) === 1);
  await tell('βάλε τη γωνία στις 50 μοίρες', /Γωνία: 50°/);
  const onTop = () => toasts.last().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  check('what Lumina did can be seen over the full view', await until(onTop, 1500));
  await teacher.screenshot({ path: path.join(OUT, 'full.png') });
  await tell('κλείσε το πείραμα', /Έκλεισε: Βολές/);
  check('it is gone, for the class too', await until(async () => (await student.locator('[data-lab-bench]').count()) === 0 && (await teacher.locator('[data-lab-bench]').count()) === 0));
  await tell('αναίρεση', /ναίρεσ|πήρα πίσω/i);
  await teacher.waitForSelector('[data-lab-bench]', { timeout: 8000 }).catch(() => {});
  check('undo brings it back as it was', await is('Γωνία', '50'), await value('Γωνία'));
  // Two cases side by side.
  const cards = (p = teacher) => p.locator('[data-lab-bench]').count();
  await tell('κάθε μαθητής στο δικό του', /δικό του αντίγραφο/);
  check('the student has a copy of their own', await until(async () => (await student.locator('[data-lab-own]').count()) === 1));
  await tell('οι μαθητές να ακολουθούν εμένα', /ακολουθούν ξανά/);
  await tell('βάλε ένα ακόμη δίπλα', /Δίπλα του: .+ Β/);
  check('one more beside it, for the class too', await until(async () => (await cards()) === 2 && (await cards(student)) === 2));
  await tell('βάλε τη γωνία στις 70 μοίρες', /Γωνία: 70°/);
  const angles = (p) => p.locator('[data-lab-bench] [data-setting="Γωνία"]').evaluateAll((l) => l.map((e) => e.getAttribute('data-value')).join(' '));
  check('the new one is the one that changes', await until(async () => (await angles(student)) === '50 70'), await angles(student));
  await tell('ξεκίνα τα μαζί', /από την αρχή/);
  await tell('δείξε μόνο την εικόνα', /μόνο η εικόνα/);
  await tell('δείξε ξανά τις ρυθμίσεις', /φαίνονται ξανά/);
  await teacher.screenshot({ path: path.join(OUT, 'beside.png') });
  await tell('κλείσε το πείραμα', /Έκλεισε: Βολές/);
  check('the first one stays', await until(async () => (await cards()) === 1 && (await angles(teacher)) === '50'), await angles(teacher));
  // The maths studio, from a formula said in words; a second question goes to the same card.
  const answered = (q, re) => until(async () => re.test((await q.locator('[data-solver-f] annotation, [data-reading] annotation').allTextContents().catch(() => [])).join(' ').replace(/\s/g, '')));
  await tell('κάνε μελέτη της χι επί λογάριθμο χι', /μελέτη συνάρτησης: x·ln\(x\)/i);
  check('the study is on the board, for the class too', (await answered(teacher, /x\\lnx/)) && (await answered(student, /x\\lnx/)));
  await tell('βρες το εμβαδόν ανάμεσα στην χι συν δύο και την χι τετράγωνο', /μελέτη συνάρτησης: x\+2/i);
  check('the next question goes to the same card, with its exact answer', (await answered(student, /E=\\frac\{9\}\{2\}/)) && (await teacher.locator('[data-solver-f]').count()) === 1);
  await tell('αναίρεση', /ναίρεσ|πήρα πίσω/i);
  check('undo brings the first one back', await answered(student, /x\\lnx/));
  await teacher.screenshot({ path: path.join(OUT, 'maths.png') });
  check('no page errors', !errors.length, errors.join(' | '));
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
