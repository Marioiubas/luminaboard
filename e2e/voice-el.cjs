// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'voice-el');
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
  /** One sentence with everything the recogniser thought it could be, likeliest first. */
  window.__guesses = (texts) => {
    const r = live(); if (!r) return false;
    r.finals.push(texts[0]);
    const res = r.finals.map((t, i) => Object.assign((i === r.finals.length - 1 ? texts : [t]).map((g) => ({ transcript: g })), { isFinal: true }));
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
    body: JSON.stringify({ title: 'Φυσική: Δυνάμεις', subject: 'Φυσική', background: 'white', language: 'el' }),
  });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  console.log('room', code, 'language', room.language);
  check('Room is created in Greek', room.language === 'el');

  const browser = await chromium.launch();
  const errors = [];
  const watch = (p, tag) => {
    p.on('pageerror', (e) => { errors.push(`${tag} pageerror: ${e.message}`); console.log('PAGEERROR', e.message); });
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag} console: ${m.text()}`); });
  };
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'el-GR' });
  await tctx.addInitScript(
    ([c, tok]) => {
      sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
      localStorage.setItem('lumina.lang', 'el');
      localStorage.setItem('lumina.speechLang', 'el-GR');
    },
    [code, teacherToken]
  );
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  watch(teacher, 'teacher');
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(800);

  await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  const dock = teacher.getByRole('region', { name: 'Ζωντανό μάθημα' });
  await dock.waitFor({ timeout: 5000 });
  await wait(600);
  const lang = await teacher.evaluate(() => window.__recs.filter((r) => r.running).map((r) => r.lang));
  check('Microphone listens in Greek (el-GR)', lang.length === 1 && lang[0] === 'el-GR', JSON.stringify(lang));

  const toasts = teacher.locator('[aria-label="Φωνητικές εντολές"]');
  const lastToastText = async () => (await toasts.locator(':scope > div').last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const say = async (text) => { await teacher.evaluate((t) => window.__final(t), text); };
  const waitToast = async (re, ms = 6000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { const t = await lastToastText(); if (re.test(t)) return t; await wait(100); }
    return await lastToastText();
  };

  await teacher.evaluate(() => window.__interim('Λούμινα, νέα διαφ'));
  await wait(200);
  check('Interim "Λούμινα, …" shows as a command', /Εντολή:\s*νέα διαφ/.test(await dock.innerText()));

  const st0 = await probeState(code);
  const before = st0.pages.length;
  const hereId = st0.currentPageId;
  const t0 = Date.now();
  await say('Λούμινα, νέα διαφάνεια με τίτλο Ορμή');
  let txt = await waitToast(/Προστέθηκε/);
  check('"νέα διαφάνεια με τίτλο Ορμή" adds the slide, Greek reply', /Προστέθηκε η διαφάνεια «Ορμή»/.test(txt), `${Date.now() - t0}ms: ${txt}`);
  await wait(400);
  let st = await probeState(code);
  check('Slide "Ορμή" added and shown', st.pages.length === before + 1 && st.pages.find((p) => p.id === st.currentPageId)?.title === 'Ορμή');
  check('Command words are not in the transcript', !st.transcript.some((s) => /λούμινα|ορμή/i.test(s.text)));
  await teacher.screenshot({ path: path.join(OUT, '01-new-slide-toast.png') });
  await toasts.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await wait(700);
  st = await probeState(code);
  check('"Αναίρεση" button removes the slide', st.pages.length === before && st.currentPageId === hereId);
  check('Undo toast is Greek', /Αναιρέθηκε/.test(await lastToastText()), await lastToastText());

  await say('Λούμινα, βάλε χρονόμετρο δύο λεπτά');
  txt = await waitToast(/Ξεκίνησε|Δεν/);
  await wait(400);
  st = await probeState(code);
  check('"βάλε χρονόμετρο δύο λεπτά" starts a 120 s timer', st.classTimer?.durationSeconds === 120 && /Ξεκίνησε χρονόμετρο 2 λεπτά/.test(txt), txt);
  await say('Λούμινα, σταμάτα το χρονόμετρο');
  txt = await waitToast(/σταμάτησε/);
  await wait(400);
  st = await probeState(code);
  check('"σταμάτα το χρονόμετρο" clears it', !st.classTimer, txt);

  await say('Η τριβή αντιστέκεται πάντα στην κίνηση. Λούμινα, γράψε στον πίνακα: F = μ·N');
  txt = await waitToast(/Γράφτηκε/);
  await wait(500);
  st = await probeState(code);
  const page = st.pages.find((p) => p.id === st.currentPageId);
  check('"γράψε στον πίνακα: F = μ·N" writes it as a formula', page.elements.some((e) => e.kind === 'math' && e.latex === 'F = μ·N'), txt);
  check('Greek words before "Λούμινα" reach the transcript', st.transcript.some((s) => /τριβή αντιστέκεται/.test(s.text) && !/λούμινα/i.test(s.text)));
  await say('Λούμινα, γράψε στον πίνακα ότι η τριβή εξαρτάται από τα υλικά');
  txt = await waitToast(/Γράφτηκε στον πίνακα/);
  await wait(500);
  st = await probeState(code);
  check('prose is written as text', st.pages.find((p) => p.id === st.currentPageId).elements.some((e) => e.kind === 'text' && /τριβή εξαρτάται/.test(e.text)), txt);
  await say('Λούμινα, γράψε τον τύπο της κινητικής ενέργειας');
  txt = await waitToast(/Κινητική ενέργεια/);
  await wait(500);
  st = await probeState(code);
  const ke = st.pages.find((p) => p.id === st.currentPageId).elements.find((e) => e.kind === 'math' && e.label === 'Κινητική ενέργεια');
  check('"γράψε τον τύπο της κινητικής ενέργειας" typesets K = ½mυ²', ke && ke.latex === 'K = \\tfrac{1}{2} m υ^2', txt);
  await teacher.screenshot({ path: path.join(OUT, '02-write-on-board.png') });

  // "Delete it": one item, whichever "it" is, never the whole board and never an undo.
  const items = async () => { const r = await probeState(code); return r.pages.find((p) => p.id === r.currentPageId).elements; };
  const all = await items();
  await say('Λούμινα, σβήσε το');
  await waitToast(/Αφαιρέθηκε/);
  await wait(500);
  let left = await items();
  check('"σβήσε το" removes what Lumina wrote last, nothing else', left.length === all.length - 1 && !left.some((e) => e.id === ke.id), `${all.length} → ${left.length}: ${await lastToastText()}`);
  await say('Λούμινα, αναίρεση');
  await waitToast(/Αναιρέθηκε/);
  await wait(500);
  check('…and "αναίρεση" brings it back', (await items()).some((e) => e.id === ke.id));
  const friction = all.find((e) => e.kind === 'math' && e.latex === 'F = μ·N');
  const canvas = await teacher.locator('canvas').first().boundingBox();
  await teacher.keyboard.press('v');
  await teacher.mouse.click(canvas.x + ((friction.x + 20) / 1600) * canvas.width, canvas.y + ((friction.y + 14) / 900) * canvas.height);
  await wait(300);
  await teacher.screenshot({ path: path.join(OUT, '02b-selected.png') });
  await say('Λούμινα, σβήσ’ το');
  await waitToast(/Αφαιρέθηκε/);
  await wait(500);
  left = await items();
  check('With an item selected, "σβήσ’ το" removes that one', left.length === all.length - 1 && !left.some((e) => e.id === friction.id) && left.some((e) => e.id === ke.id), `${all.length} → ${left.length}: ${await lastToastText()}`);
  check('It never asks to clear the board', (await teacher.getByRole('alertdialog').count()) === 0);

  await say('Λούμινα, κάνε ένα κουίζ με τρεις ερωτήσεις για την τριβή στα κινητά τους');
  txt = await waitToast(/συσκευές των μαθητών;/);
  const dialog = teacher.getByRole('alertdialog');
  check('Quick test to devices asks first, in Greek', (await dialog.count()) === 1 && /3 ερωτήσεων/.test(txt) && /τριβή/.test(txt), txt);
  await teacher.screenshot({ path: path.join(OUT, '03-confirm-quiz.png') });
  await say('Λούμινα, άκυρο');
  await wait(600);
  check('"άκυρο" cancels it', (await dialog.count()) === 0 && /Ακυρώθηκε/.test(await toasts.innerText()));

  // The name and the command as recognisers write them.
  const pagesNow = async () => (await probeState(code)).pages.length;
  const had = await pagesNow();
  await say('Λόμι να φτιάξει καινούργια διαφάνεια.');
  await waitToast(/Προστέθηκε/);
  await wait(500);
  check('"Λόμι να φτιάξει καινούργια διαφάνεια" is heard as the command it was', (await pagesNow()) === had + 1, await lastToastText());
  await teacher.evaluate(() => window.__guesses(['Λούμινα, πρώτης τα φάνεια', 'Λούμινα, πρώτη διαφάνεια']));
  await wait(1500);
  st = await probeState(code);
  check('The second guess is used when the first makes no sense', st.currentPageId === st.pages[0].id, await lastToastText());
  await say('Τιμή να πάρει το χι στον πίνακα');
  await wait(600);
  check('Lesson talk that only sounds like her name goes to the notes', (await probeState(code)).transcript.some((x) => /Τιμή να πάρει/.test(x.text)));

  // A student with no saved language follows the room language.
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const sp = await sctx.newPage();
  watch(sp, 'student');
  await sp.goto(`${BASE}/?role=student&room=${code}&name=Νίκος`);
  await wait(4000);
  const sLang = await sp.evaluate(() => ({ html: document.documentElement.lang, saved: localStorage.getItem('lumina.lang') }));
  const sText = await sp.locator('body').innerText();
  check('Student without a saved language switches to Greek', sLang.html === 'el' && /[α-ω]{4,}/.test(sText), JSON.stringify(sLang));
  await sp.screenshot({ path: path.join(OUT, '04-student.png') });

  check('No page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
