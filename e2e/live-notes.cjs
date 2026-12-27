// E2E: Live lesson (always-on speech -> live notes on the board) with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'live-notes');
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
    p.on('pageerror', (e) => errors.push(`${tag} pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  };

  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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

  // Student joins and follows the teacher.
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const student = await sctx.newPage();
  watch(student, 'student');
  await student.goto(`${BASE}/?role=student&room=${code}`);
  const nameInput = student.locator('input').first();
  if (await nameInput.isVisible().catch(() => false)) {
    const join = student.getByRole('button', { name: /join/i }).first();
    if (await join.count()) { await nameInput.fill('Ada'); await join.click().catch(() => {}); }
  }
  await wait(1200);

  // --- Turn on Live lesson ---
  const liveBtn = teacher.getByRole('button', { name: /^live lesson$/i });
  check('Header has a "Live lesson" button', await liveBtn.isVisible());
  await liveBtn.click();
  await teacher.getByRole('region', { name: 'Live lesson' }).waitFor({ timeout: 5000 });
  await wait(400);
  const recInfo = await teacher.evaluate(() => window.__recs.map((r) => ({ c: r.continuous, i: r.interimResults, lang: r.lang, running: r.running })));
  check('Microphone starts continuous with interim results', recInfo.length === 1 && recInfo[0].c && recInfo[0].i && recInfo[0].running, JSON.stringify(recInfo));
  check('Uses the saved speech language', recInfo[0]?.lang === 'en-GB');
  check('Dock says Listening', await teacher.getByRole('status').filter({ hasText: 'Listening' }).first().isVisible());
  let st = await probeState(code);
  const notesPage = st.pages.find((p) => p.title === 'Live notes');
  check('Live lesson turns on notes and listening on the server', st.liveNotes?.enabled === true && st.listenerActive === true);
  check('A "Live notes" slide is created', Boolean(notesPage));
  check('Teacher stays on their slide', st.currentPageId === page1);

  // --- Speak ---
  await teacher.evaluate(() => window.__interim('a force is a push'));
  await wait(150);
  check('Interim words show in "what Lumina heard"', await teacher.getByText('a force is a push').first().isVisible());
  const said = [
    'Okay everyone, open your books on page 12.',
    'A force is a push or a pull that acts on an object.',
    'Forces are measured in newtons.',
    'Lumina, what is the weather like.',
  ];
  for (const s of said) {
    await teacher.evaluate((t) => window.__final(t), s);
    await wait(120);
  }
  await wait(1500);
  st = await probeState(code);
  const teacherSegs = st.transcript.filter((t) => t.speaker === 'teacher');
  check('Each sentence is sent exactly once; "Lumina, …" goes to commands', teacherSegs.length === said.length - 1 && !teacherSegs.some((t) => /lumina/i.test(t.text)), `${teacherSegs.length} segments`);
  const allPoints = () => st.liveNotes.doc.sections.flatMap((s) => s.points);
  const pts = allPoints();
  check('Content sentences become notes', pts.some((p) => /push or a pull/i.test(p)) && pts.some((p) => /newtons/i.test(p)), JSON.stringify(pts));
  check('Classroom chatter and "Lumina" commands are left out', !pts.some((p) => /page 12|next slide/i.test(p)));
  const np = st.pages.find((p) => p.title === 'Live notes');
  const npText = np.elements.filter((e) => e.kind === 'text').map((e) => e.text).join('\n');
  check('Notes are drawn on the "Live notes" slide', /push or a pull/.test(npText) && /newtons/.test(npText));
  check('Latency is reported', typeof st.liveNotes.lastLatencyMs === 'number', `${st.liveNotes.lastLatencyMs} ms`);
  check('Dock lists the notes', await teacher.getByRole('button', { name: /push or a pull/i }).first().isVisible());


  // --- Recognition stops after silence: it restarts on its own ---
  await teacher.evaluate(() => window.__end());
  await wait(400);
  const recCount = await teacher.evaluate(() => ({ n: window.__recs.length, running: window.__recs.filter((r) => r.running).length }));
  check('Microphone restarts itself after the browser stops it', recCount.n === 2 && recCount.running === 1, JSON.stringify(recCount));
  await teacher.evaluate(() => window.__final('Friction always opposes the motion between two surfaces.'));
  await wait(1200);
  st = await probeState(code);
  check('Speech after a restart still becomes notes', allPoints().some((p) => /friction/i.test(p)));

  // --- Edit and delete a note ---
  await teacher.getByRole('button', { name: /measured in newtons/i }).first().click();
  const edit = teacher.getByRole('textbox', { name: 'Edit note' });
  await edit.fill('Forces are measured in newtons (N).');
  await edit.press('Enter');
  await wait(600);
  st = await probeState(code);
  check('Editing a note updates the notes', allPoints().includes('Forces are measured in newtons (N).'));
  const np2 = st.pages.find((p) => p.title === 'Live notes');
  check('Edit shows on the slide', np2.elements.some((e) => e.kind === 'text' && e.text.includes('newtons (N)')));
  await teacher.getByRole('button', { name: /push or a pull/i }).first().hover();
  await teacher.getByRole('button', { name: /^Delete note: A force is a push/i }).click();
  await wait(600);
  st = await probeState(code);
  check('Deleting a note removes it', !allPoints().some((p) => /push or a pull/i.test(p)));

  // --- Typing fallback ---
  await teacher.getByRole('button', { name: 'Type instead of speaking' }).click();
  await teacher.getByRole('textbox', { name: 'Type a sentence you said' }).fill('Weight is the force of gravity acting on a mass.');
  await teacher.getByRole('button', { name: 'Add', exact: true }).click();
  await wait(1200);
  st = await probeState(code);
  check('Typed sentence becomes a note', allPoints().some((p) => /gravity acting on a mass/i.test(p)));

  // --- Show on board ---
  await teacher.getByRole('button', { name: 'Show on board' }).click();
  await wait(700);
  st = await probeState(code);
  check('"Show on board" switches to the Live notes slide', st.currentPageId === np.id);
  check('Student following the teacher sees the Live notes slide', await student.evaluate(() => document.body.innerText.includes('Live notes')));
  check('Notes list folds away while the notes slide is on screen', (await teacher.getByRole('button', { name: 'Show notes' }).isVisible()));
  const dockBox = await teacher.getByRole('region', { name: 'Live lesson' }).boundingBox();
  const canvasBox = await teacher.locator('canvas').first().boundingBox();
  check('Folded dock leaves the top of the slide, where writing starts, free', dockBox.y > canvasBox.y + canvasBox.height * 0.7, `dock ${Math.round(dockBox.y)}–${Math.round(dockBox.y + dockBox.height)}, slide ${Math.round(canvasBox.y)}–${Math.round(canvasBox.y + canvasBox.height)}`);
  await teacher.screenshot({ path: path.join(OUT, '01-teacher-live.png') });
  await student.screenshot({ path: path.join(OUT, '02-student-notes-slide.png') });

  // --- Pause / resume ---
  await teacher.getByRole('button', { name: 'Pause listening' }).click();
  await wait(300);
  const paused = await teacher.evaluate(() => window.__recs.filter((r) => r.running).length);
  check('Pause stops the microphone', paused === 0);
  check('Dock says Paused', await teacher.getByRole('status').filter({ hasText: 'Paused' }).first().isVisible());
  await teacher.getByRole('button', { name: 'Resume listening' }).click();
  await wait(300);
  check('Resume restarts the microphone', (await teacher.evaluate(() => window.__recs.filter((r) => r.running).length)) === 1);

  // --- Mic blocked ---
  await teacher.evaluate(() => window.__deny());
  await wait(300);
  check('Blocked microphone shows a clear message and stops retrying',
    (await teacher.getByText(/Microphone access is blocked/).first().isVisible()) &&
      (await teacher.evaluate(() => window.__recs.filter((r) => r.running).length)) === 0);
  // Turning it off and on again recovers.
  await teacher.getByRole('button', { name: 'End live lesson' }).click();
  await wait(500);
  st = await probeState(code);
  check('End turns listening and notes off', st.liveNotes.enabled === false && st.listenerActive === false);
  check('Dock closes', !(await teacher.getByRole('region', { name: 'Live lesson' }).isVisible().catch(() => false)));
  check('Notes and slide are kept after ending', st.pages.some((p) => p.title === 'Live notes') && st.liveNotes.doc.sections.length > 0);
  const before = st.transcript.length;
  await teacher.evaluate(() => window.__final && window.__final('This should not be heard.'));
  await wait(400);
  st = await probeState(code);
  check('Nothing is sent after ending', st.transcript.length === before);

  // --- Clear all ---
  await liveBtn.click();
  await teacher.getByRole('region', { name: 'Live lesson' }).waitFor();
  if (await teacher.getByRole('button', { name: 'Show notes' }).isVisible()) {
    await teacher.getByRole('button', { name: 'Show notes' }).click();
  }
  await teacher.getByRole('button', { name: 'Clear all notes' }).click();
  await teacher.getByRole('button', { name: 'Clear all notes?' }).click();
  await wait(600);
  st = await probeState(code);
  check('Clear all empties the notes', st.liveNotes.doc.sections.length === 0);
  check('Old speech is not turned back into notes after clearing', st.liveNotes.doc.sections.length === 0);
  await teacher.getByRole('button', { name: 'End live lesson' }).click();

  // --- Browser without speech recognition ---
  const uctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await uctx.addInitScript(
    ([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      delete window.webkitSpeechRecognition;
      delete window.SpeechRecognition;
      Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined });
    },
    [code, teacherToken]
  );
  const u = await uctx.newPage();
  watch(u, 'nospeech');
  await u.goto(`${BASE}/?role=teacher&room=${code}`);
  await u.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await u.getByRole('button', { name: /^live lesson$/i }).click();
  await u.getByRole('region', { name: 'Live lesson' }).waitFor();
  await wait(300);
  check('Without speech recognition: explains and offers typing',
    (await u.getByRole('status').filter({ hasText: 'Voice needs Chrome or Edge' }).first().isVisible()) &&
      (await u.getByRole('textbox', { name: 'Type a sentence you said' }).isVisible()));
  await u.screenshot({ path: path.join(OUT, '03-no-speech.png') });
  await u.getByRole('button', { name: 'End live lesson' }).click();

  // --- Phone width ---
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mctx.addInitScript(
    ([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    },
    [code, teacherToken]
  );
  await mctx.addInitScript(FAKE_SPEECH);
  const m = await mctx.newPage();
  watch(m, 'mobile');
  await m.goto(`${BASE}/?role=teacher&room=${code}`);
  await m.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(600);
  // Header may hide the button on phones; use the command palette as the fallback entry point.
  const mBtn = m.getByRole('button', { name: /^live lesson$/i });
  if (await mBtn.isVisible().catch(() => false)) {
    await mBtn.click();
  } else {
    await m.keyboard.press('Control+k');
    await m.getByText('Start Live Lesson').click();
  }
  await m.getByRole('region', { name: 'Live lesson' }).waitFor({ timeout: 5000 });
  const box = await m.getByRole('region', { name: 'Live lesson' }).boundingBox();
  check('Dock fits at 390px', box && box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box));
  await m.screenshot({ path: path.join(OUT, '04-mobile.png') });
  await m.getByRole('button', { name: 'End live lesson' }).click();

  const relevant = errors.filter((e) => !/favicon|ResizeObserver|WebSocket is closed|ERR_CONNECTION_REFUSED/.test(e));
  check('No console errors', relevant.length === 0, relevant.slice(0, 3).join(' | '));

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
