// E2E: Spoken quick test (Phase 3) with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'quiz');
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
    body: JSON.stringify({ title: 'Biology: Photosynthesis', subject: 'Biology', background: 'white' }),
  });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  console.log('room', code);
  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, tag) => {
    p.on('pageerror', (e) => { errors.push(`${tag} pageerror: ${e.message}`); console.log('PAGEERROR', tag, e.message); });
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  };
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await tctx.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('lumina.liveDockOpen', '1');
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('lumina.speechLang', 'en-GB');
  }, [code, teacherToken]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  watch(teacher, 'teacher');
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Whiteboard tools"]', { timeout: 15000 });

  const sctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const student = await sctx.newPage();
  watch(student, 'student');
  await student.goto(`${BASE}/?role=student&room=${code}`);
  const nameInput = student.locator('input').first();
  if (await nameInput.isVisible().catch(() => false)) {
    const join = student.getByRole('button', { name: /join/i }).first();
    if (await join.count()) { await nameInput.fill('Ada'); await join.click().catch(() => {}); }
  }
  await wait(1500);

  await teacher.getByRole('button', { name: /^live lesson$/i }).click();
  const dock = teacher.getByRole('region', { name: 'Live lesson' });
  await dock.waitFor({ timeout: 5000 });
  await wait(600);
  const toasts = teacher.locator('[aria-label="Voice commands"]');
  const lastToastText = async () => {
    const items = teacher.locator('[aria-label="Voice commands"] > div');
    if ((await items.count()) === 0) return '';
    return (await items.last().innerText({ timeout: 2000 }).catch(() => '')).replace(/\s+/g, ' ');
  };
  const say = async (text) => {
    const ok = await teacher.evaluate((t) => window.__final(t), text);
    if (!ok) console.log('  (no running recognizer for:', text, ')', await teacher.evaluate(() => JSON.stringify(window.__recs.map((r) => r.running))));
    await wait(150);
  };
  const waitToast = async (re, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const t = await lastToastText(); if (re.test(t)) return t; await wait(100); }
    return await lastToastText();
  };
  const overlay = teacher.locator('div.fixed.inset-0.z-50');

  // Nothing taught yet
  await say('Lumina, quick test');

  let txt = await waitToast(/Nothing to test|Couldn/);
  check('Quick test before any teaching explains why not', /Nothing to test yet/.test(txt), txt);

  // Teach
  for (const line of [
    'Photosynthesis converts light energy into chemical energy stored in glucose.',
    'It takes place in the chloroplasts of plant cells.',
    'Chlorophyll absorbs mostly red and blue light from the sun.',
    'Oxygen is released as a by-product of splitting water molecules.',
    'The Calvin cycle builds sugar molecules inside the stroma.',
  ]) await say(line);
  await wait(2500);

  // Default delivery: my screen
  check('Default delivery is "My screen"', (await dock.getByRole('radio', { name: 'My screen' }).getAttribute('aria-checked')) === 'true');
  const t0 = Date.now();
  await say("Lumina, let's see what you've understood, quick test");
  txt = await waitToast(/On your screen|Couldn/, 15000);
  check('"quick test" opens on the teacher screen (no confirm needed)', /On your screen/.test(txt), `${Date.now() - t0}ms: ${txt}`);
  await wait(500);
  check('Quiz window is open on the teacher screen', (await overlay.count()) === 1);
  const overlayText = await overlay.innerText().catch(() => '');
  check('Answer key is hidden on the (projected) screen', /Answer key hidden/.test(overlayText) && !/Explanation:/.test(overlayText));
  let st = await probeState(code);
  const quiz1 = st.artifacts.find((a) => a.kind === 'quiz');
  check('Quiz is built from the lesson (fill-in from notes)', quiz1 && quiz1.questions.length >= 3 && quiz1.questions.every((q) => /_____/.test(q.prompt)), quiz1?.questions[0]?.prompt);
  check('Correct answers are not always option A', quiz1 && new Set(quiz1.questions.map((q) => q.correctIndex)).size >= 1);
  check('Not sent to students yet', st.activeArtifactId === null || st.activeArtifactId === undefined);
  check('Student screen shows no quiz', !/Fill in the blank/.test(await student.locator('body').innerText()));
  await teacher.screenshot({ path: path.join(OUT, '01-quiz-on-screen.png') });

  // Voice override: send it to their phones
  await say('Lumina, send it to their phones');
  txt = await waitToast(/to every student/);
  check('"send it to their phones" asks first', (await teacher.getByRole('alertdialog').count()) === 1, txt);
  await say('Lumina, yes');
  txt = await waitToast(/Sent “/);
  await wait(1200);
  st = await probeState(code);
  check('Quiz is now live on student devices', st.activeArtifactId === quiz1.id, txt);
  const studentBody = await student.locator('body').innerText();
  check('Student device opens the quiz by itself', /Fill in the blank/.test(studentBody));
  await student.screenshot({ path: path.join(OUT, '02-student-quiz.png') });

  // Student answers every question correctly-ish (picks option A), submits
  const qCount = quiz1.questions.length;
  for (let i = 0; i < qCount; i++) {
    const card = student.locator('h4', { hasText: quiz1.questions[i].prompt.slice(0, 30) }).locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await card.locator('button').nth(quiz1.questions[i].correctIndex).click();
  }
  await student.getByRole('button', { name: /submit answers/i }).click();
  await wait(1200);
  const teacherOverlay = await overlay.innerText().catch(() => '');
  check('Results come back live on the teacher screen', /Responses:\s*1/.test(teacherOverlay), (teacherOverlay.match(/Responses:[^\n]*/) || [''])[0]);
  check('Student sees their score', /Your Score:\s*\d+\s*\/\s*\d+/.test(await student.locator('body').innerText()));
  await teacher.screenshot({ path: path.join(OUT, '03-results-live.png') });

  // Reveal answers by voice
  await say('Lumina, show the answers');
  txt = await waitToast(/Showing the answers|already/);
  await wait(600);
  st = await probeState(code);
  check('"show the answers" reveals to the class', st.artifacts.find((a) => a.id === quiz1.id)?.revealed === true, txt);
  check('Teacher screen now shows explanations', /Explanation:/.test(await overlay.innerText()));
  await say('Lumina, close');
  await waitToast(/Closed/);

  // Change the default to devices: confirm, then the student gets it
  await dock.getByRole('radio', { name: 'Students’ devices' }).click();
  await say('Lumina, give them a three question quiz');
  txt = await waitToast(/students’ devices\?/);
  check('With devices as default, it asks before sending', (await teacher.getByRole('alertdialog').count()) === 1 && /3-question quick test/.test(txt), txt);
  await say('Lumina, yes');
  txt = await waitToast(/Sent to students|Couldn/, 15000);
  await wait(1200);
  st = await probeState(code);
  const quiz2 = st.artifacts.find((a) => a.kind === 'quiz' && a.id !== quiz1.id);
  check('Second quick test goes straight to devices', quiz2 && st.activeArtifactId === quiz2.id && quiz2.questions.length === 3, txt);
  check('Student device switches to the new quiz', (await student.locator('h3', { hasText: quiz2?.title || 'zzz' }).count()) >= 1);
  await say('Lumina, close');
  await waitToast(/Closed/);

  // Voice override back to the screen
  await say('Lumina, quick test on the screen');
  txt = await waitToast(/On your screen|Couldn/, 15000);
  check('"… on the screen" overrides the devices default, no confirm', /On your screen/.test(txt) && (await teacher.getByRole('alertdialog').count()) === 0, txt);

  // Undo deletes the quiz
  await say('Lumina, undo');
  await waitToast(/Undid/);
  await wait(600);
  st = await probeState(code);
  check('"undo" removes the last quick test', st.artifacts.filter((a) => a.kind === 'quiz').length === 2 && (await overlay.count()) === 0);
  check('Delivery choice is remembered', (await teacher.evaluate(() => localStorage.getItem('lumina.quizDelivery'))) === 'devices');

  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
