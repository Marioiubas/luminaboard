// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'voice-en');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

function probeState(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => { ws.terminate(); reject(new Error('probe timeout')); }, 6000);
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'probe-' + Math.random().toString(36).slice(2), name: 'Probe' }))
    );
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { clearTimeout(t); ws.close(); resolve(m.room); }
    });
    ws.on('error', reject);
  });
}

// Fake speech recognition: records instances; the test drives results and ends.
const FAKE_SPEECH = () => {
  window.__recs = [];
  class FakeRec {
    constructor() {
      this.continuous = false; this.interimResults = false; this.lang = ''; this.maxAlternatives = 1;
      this.onresult = null; this.onerror = null; this.onend = null; this.onstart = null;
      this.running = false; this.finals = [];
      window.__recs.push(this);
    }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.running = false; this.aborted = true; setTimeout(() => this.onend && this.onend(), 10); }
  }
  window.webkitSpeechRecognition = FakeRec;
  window.SpeechRecognition = FakeRec;
  const live = () => window.__recs.filter((r) => r.running).slice(-1)[0];
  // Chrome keeps earlier results in ev.results and points resultIndex at the first changed one.
  window.__interim = (text) => {
    const r = live(); if (!r) return false;
    const res = [...r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })), Object.assign([{ transcript: text }], { isFinal: false })];
    r.onresult({ resultIndex: r.finals.length, results: res });
    return true;
  };
  window.__final = (text) => {
    const r = live(); if (!r) return false;
    r.finals.push(text);
    const res = r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true }));
    r.onresult({ resultIndex: r.finals.length - 1, results: res });
    return true;
  };
  window.__end = () => { const r = live(); if (!r) return false; r.running = false; r.onend && r.onend(); return true; };
  window.__deny = () => { const r = live(); if (!r) return false; r.onerror && r.onerror({ error: 'not-allowed' }); r.running = false; r.onend && r.onend(); return true; };
};

(async () => {
  const res = await fetch(`${API}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Physics: Forces', subject: 'Physics', background: 'white' }),
  });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  const page1 = room.currentPageId;
  console.log('room', code);

  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, tag) => {
    p.on('pageerror', (e) => { errors.push(`${tag} pageerror: ${e.message}`); console.log('PAGEERROR', e.message); });
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  };
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await tctx.addInitScript(
    ([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('lumina.liveDockOpen', '1');
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('lumina.speechLang', 'en-GB');
    },
    [code, teacherToken]
  );
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  watch(teacher, 'teacher');
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(800);

  await teacher.getByRole('button', { name: /^live lesson$/i }).click();
  const dock = teacher.getByRole('region', { name: 'Live lesson' });
  await dock.waitFor({ timeout: 5000 });
  await wait(600);
  const toasts = teacher.locator('[aria-label="Voice commands"]');
  const lastToastText = async () => (await toasts.locator(':scope > div').last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const say = async (text) => { await teacher.evaluate((t) => window.__final(t), text); };
  const waitToast = async (re, ms = 6000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const t = await lastToastText(); if (re.test(t)) return t; await wait(100); }
    return await lastToastText();
  };

  // Interim words after the wake phrase show as a command, not as notes.
  await teacher.evaluate(() => window.__interim('Lumina, new sl'));
  await wait(200);
  const cmdStrip = await dock.innerText();
  check('Interim "Lumina, …" shows as a command in the dock', /Command:\s*new sl/.test(cmdStrip), cmdStrip.split('\n').find((l) => /Command/.test(l)) || '');

  // New slide (instant rule) + toast Undo
  const st0 = await probeState(code);
  const before = st0.pages.length;
  const hereId = st0.currentPageId;
  const t0 = Date.now();
  await say('Lumina, new slide called Momentum');
  let txt = await waitToast(/Added slide/);
  const ms = Date.now() - t0;
  check('"new slide called Momentum" adds the slide', /Added slide “Momentum”/.test(txt), `${ms}ms: ${txt}`);
  await wait(400);
  let st = await probeState(code);
  console.log('  pages', st.pages.map((p) => p.title), 'current', st.pages.find((p) => p.id === st.currentPageId)?.title);
  check('One slide added and shown: "Momentum"', st.pages.length === before + 1 && st.pages.find((p) => p.id === st.currentPageId)?.title === 'Momentum');
  check('Command words are not in the transcript', !st.transcript.some((s) => /lumina|momentum/i.test(s.text)));
  await teacher.screenshot({ path: path.join(OUT, '01-new-slide-toast.png') });
  await toasts.getByRole('button', { name: 'Undo' }).last().click();
  await wait(700);
  st = await probeState(code);
  check('Undo removes the new slide and returns to where you were', st.pages.length === before && st.currentPageId === hereId, `pages=${st.pages.length}`);
  check('Toast reports the undo', /Undone/.test(await lastToastText()));

  // At the last slide
  await say('Lumina, go to the last slide');
  await waitToast(/Slide \d|Already/);
  await say('Lumina next slide');
  txt = await waitToast(/This is the last slide/);
  check('"next slide" on the last slide explains instead of failing', /This is the last slide/.test(txt));

  // Wake word alone, then the command as the next sentence
  await say('Lumina.');
  await wait(200);
  check('"Lumina" alone arms command mode', /Command:/.test(await dock.innerText()));
  await say('start a two minute timer');
  txt = await waitToast(/Started|Couldn|isn/);
  await wait(400);
  st = await probeState(code);
  check('Next sentence runs as the command (2 min timer)', /Started a 2 min timer/.test(txt) && st.classTimer?.durationSeconds === 120, txt);
  await say('Lumina, stop the timer');
  await waitToast(/Stopped/);
  await wait(400);
  st = await probeState(code);
  check('"stop the timer" clears it', !st.classTimer);

  // Speech before the wake phrase still goes to the notes; write on the board
  await say('So remember friction always opposes motion between surfaces. Lumina, write on the board: Friction opposes motion');
  txt = await waitToast(/Wrote/);
  await wait(500);
  st = await probeState(code);
  const page = st.pages.find((p) => p.id === st.currentPageId);
  const written = page.elements.find((e) => e.kind === 'text' && /Friction opposes motion/.test(e.text));
  check('"write on the board: …" writes the text', Boolean(written), txt);
  check('Words before "Lumina" still reach the transcript', st.transcript.some((s) => /friction always opposes motion/i.test(s.text) && !/lumina/i.test(s.text)));
  await teacher.screenshot({ path: path.join(OUT, '02-write-on-board.png') });
  await say('Lumina, undo');
  txt = await waitToast(/Undid/);
  await wait(500);
  st = await probeState(code);
  check('"Lumina, undo" takes back the written text', !st.pages.find((p) => p.id === st.currentPageId).elements.some((e) => e.id === written?.id), txt);

  // Quick test to devices asks first; the full quiz flow lives in quiz-e2e.cjs
  await say("Lumina, let's do a quick three question quiz on friction on their phones");
  txt = await waitToast(/students’ devices\?/);
  const dialog = teacher.getByRole('alertdialog');
  check('Quick test to devices asks before sending', (await dialog.count()) === 1 && /3-question quick test/.test(txt) && /friction/.test(txt), txt);
  await teacher.screenshot({ path: path.join(OUT, '03-confirm-quiz.png') });
  await say('Lumina, cancel');
  await wait(600);
  check('"Lumina, cancel" cancels it', (await dialog.count()) === 0 && /Cancelled/.test(await teacher.locator('[aria-label="Voice commands"]').innerText()));
  await say('Lumina, quick test on their phones');
  await waitToast(/students’ devices\?/);
  await say('Lumina, yes');
  txt = await waitToast(/On your screen|Sent to students|Couldn/, 20000);
  check('"Lumina, yes" runs it (offline, thin notes: explains why it cannot)', /Couldn’t make the quick test/.test(txt) && /AI key, or more lesson notes/.test(txt), txt);
  check('Toast stays visible', await toasts.isVisible());
  await say('Lumina, close');
  txt = await waitToast(/Closed|Nothing is open/);
  check('"Lumina, close" with nothing open says so', /Nothing is open/.test(txt), txt);

  await say('Lumina, yes');
  txt = await waitToast(/Nothing is waiting/);
  check('"yes" with nothing pending says so', /Nothing is waiting/.test(txt));

  // Unknown command without an AI key
  await say('Lumina, what is the capital of France');
  txt = await waitToast(/Without an AI key|board command/);
  check('Unknown command without AI explains what works offline', /Without an AI key/.test(txt), txt);

  // Typed command from the typing box
  await dock.getByRole('button', { name: /type instead/i }).click();
  await dock.getByRole('textbox', { name: /type a sentence/i }).fill('Lumina, new slide');
  await dock.getByRole('button', { name: /^add$/i }).click();
  txt = await waitToast(/Added/);
  check('Typed "Lumina, new slide" runs as a command', /Added a new slide/.test(txt));

  // Help + setting
  const help = dock.getByRole('button', { name: /voice commands/i });
  await help.waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  if (await help.count()) {
    await help.click();
    // Phase 10: the list moved into the "What can I say?" cheat-sheet.
    check('"Voice commands" lists what you can say', (await teacher.getByTestId('voice-cheatsheet').getByRole('list', { name: 'Things you can say' }).count()) === 1);
    await teacher.screenshot({ path: path.join(OUT, '04-help.png') });
    await teacher.getByTestId('voice-cheatsheet-close').click();
    await dock.getByRole('checkbox', { name: /ask before sending/i }).uncheck();
    await say('Lumina, quick test on their phones');
    txt = await waitToast(/Writing|Sent to students|Couldn/, 20000);
    check('With "Ask before sending" off, the quick test runs straight away', (await teacher.getByRole('alertdialog').count()) === 0 && /Writing|Sent to students|Couldn/.test(txt), txt);
  } else {
    check('"Voice commands" help button visible (expand dock)', false);
  }

  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
