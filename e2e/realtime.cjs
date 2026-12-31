// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'realtime');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
const END_EL = 'Τέλος ζωντανού μαθήματος';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

let PROBE_TOKEN = null;
function probeState(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => { ws.terminate(); reject(new Error('probe timeout')); }, 6000);
    ws.on('open', () =>
      ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: PROBE_TOKEN ? 'teacher' : 'student', teacherToken: PROBE_TOKEN || undefined, clientId: 'probe-' + Math.random().toString(36).slice(2), name: 'Probe' }))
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
  // Interim at an explicit result index, with optional alternatives; never marked final.
  window.__interimAt = (text, alts) => {
    const r = live(); if (!r) return false;
    const res = [...r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })), Object.assign([{ transcript: text }, ...(alts || []).map((a) => ({ transcript: a }))], { isFinal: false })];
    r.onresult({ resultIndex: r.finals.length, results: res });
    return true;
  };
  window.__finalAlts = (text, alts) => {
    const r = live(); if (!r) return false;
    r.finals.push(text);
    const res = r.finals.map((t, i) => Object.assign([{ transcript: t }, ...(i === r.finals.length - 1 ? alts : []).map((a) => ({ transcript: a }))], { isFinal: true }));
    r.onresult({ resultIndex: r.finals.length - 1, results: res });
    return true;
  };
  window.__end = () => { const r = live(); if (!r) return false; r.running = false; r.onend && r.onend(); return true; };
  window.__deny = () => { const r = live(); if (!r) return false; r.onerror && r.onerror({ error: 'not-allowed' }); r.running = false; r.onend && r.onend(); return true; };
};


// A stand-in for Gemini Live (e2e/run.cjs starts the server with GEMINI_LIVE_URL pointing here).
const { WebSocketServer } = require('ws');
const gem = { conns: [], got: [], closed: 0 };
const wss = new WebSocketServer({ port: Number(process.env.E2E_LIVE_PORT) });
wss.on('connection', (ws, req) => {
  gem.conns.push(ws);
  gem.url = req.url;
  ws.on('message', (d) => gem.got.push(JSON.parse(String(d))));
  ws.on('close', () => gem.closed++);
});
const say = (m) => gem.conns[gem.conns.length - 1].send(JSON.stringify(m));
async function until(pred, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const hit = gem.got.find(pred); if (hit) return hit; await wait(50); }
  return null;
}
const resp = (id) => gem.got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((r) => r.id === id);
async function response(id, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const r = resp(id); if (r) return r; await wait(50); }
  return null;
}
function sine(seconds) {
  const n = Math.floor(24000 * seconds); const b = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), i * 2);
  return b.toString('base64');
}

async function run(lang) {
  const EL = lang === 'el';
  gem.got.length = 0;
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'P18 realtime', subject: EL ? 'Φυσική' : 'Physics', background: 'white', language: lang }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  PROBE_TOKEN = teacherToken;
  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: EL ? 'el-GR' : 'en-US', permissions: ['microphone'] });
  await tctx.addInitScript(([c, tok, lg]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', lg);
  }, [code, teacherToken, lang]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  let tamper = null;
  const toServer = [];
  const segs = [];
  await teacher.routeWebSocket(/\/ws(\?|$)/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((raw) => ws.send(raw));
    ws.onMessage((raw) => {
      let m; try { m = JSON.parse(raw); } catch { return server.send(raw); }
      toServer.push(m.type);
      if (m.type === 'listener:transcript_add') segs.push(m.segment.text);
      if (m.ackId && tamper) {
        const how = tamper; tamper = null;
        if (how === 'refuse') ws.send(JSON.stringify({ type: 'action:ack', ackId: m.ackId, ok: false, applied: false, error: 'Only the teacher can do that.' }));
        return;
      }
      server.send(raw);
    });
  });
  teacher.on('pageerror', (e) => errors.push(e.message));
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector(EL ? '[aria-label="Εργαλεία πίνακα"]' : '[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(800);
  await teacher.getByRole('button', { name: EL ? /^ζωντανό μάθημα$/i : /^live lesson$/i }).click();
  await wait(800);

  // Starting the Live lesson starts Lumina's Gemini listening by itself (no extra click).
  const setup = await until((m) => m.setup);
  check(`[${lang}] Talk with Lumina opens a Gemini Live session with the board tools`, Boolean(setup && JSON.stringify(setup.setup.tools).includes('write_on_board') && /key=test-key/.test(gem.url || '')), setup ? setup.setup.model : 'no setup');
  check(`[${lang}] …the API key never reaches the browser`, !(await teacher.content()).includes('test-key'));
  say({ setupComplete: {} });
  await wait(600);
  const stateText = await teacher.textContent('[data-testid="realtime-state"]');
  check(`[${lang}] The strip says Lumina is listening`, /Μιλάτε με τη Λούμινα|Talking with Lumina/.test(stateText || ''), stateText);
  const board = await until((m) => m.clientContent);
  check(`[${lang}] Lumina gets the board as background (no reply asked)`, Boolean(board && board.clientContent.turnComplete === false && /Board update/.test(JSON.stringify(board))));
  await wait(1200);
  const audio = gem.got.filter((m) => m.realtimeInput && m.realtimeInput.audio);
  const bytes = audio.length ? Buffer.from(audio[0].realtimeInput.audio.data, 'base64').length : 0;
  check(`[${lang}] Microphone audio streams as 16 kHz PCM in ~100 ms chunks`, audio.length >= 5 && bytes === 3200 && audio[0].realtimeInput.audio.mimeType === 'audio/pcm;rate=16000', `${audio.length} chunks, ${bytes} bytes`);
  const recsRunning = await teacher.evaluate(() => window.__recs.filter((r) => r.running).length);
  check(`[${lang}] The browser's own speech recognition rests meanwhile`, recsRunning === 0, `running=${recsRunning}`);

  // Paused (the M key, here with the keyboard set to Greek): nothing of the room is sent any more.
  const press = () => teacher.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'μ', code: 'KeyM', bubbles: true })));
  const chunks = () => gem.got.filter((m) => m.realtimeInput && m.realtimeInput.audio).length;
  await press();
  await wait(500);
  const atPause = chunks();
  await wait(1200);
  const label = await teacher.textContent('[data-testid="realtime-state"]');
  check(`[${lang}] Pause switches the live microphone off, and says so`, chunks() === atPause && /Μικρόφωνο κλειστό|Microphone off/.test(label || ''), `${chunks() - atPause} chunks, ${label}`);
  await press();
  await wait(1200);
  check(`[${lang}] …and on again`, chunks() > atPause + 4, `${chunks() - atPause} chunks`);

  // Lumina hears and answers out loud.
  say({ serverContent: { inputTranscription: { text: EL ? 'Λούμινα, γράψε τον νόμο με κόκκινο' : 'Lumina, write the law in red' } } });
  say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: sine(0.4), mimeType: 'audio/pcm;rate=24000' } }] } } });
  say({ serverContent: { outputTranscription: { text: EL ? 'Το γράφω.' : 'Writing it.' } } });
  await wait(500);
  const lines = await teacher.textContent('[data-testid="realtime-lines"]').catch(() => '');
  check(`[${lang}] What the teacher said and Lumina's reply show in the strip`, /κόκκινο|red/.test(lines) && /Το γράφω|Writing it/.test(lines), lines);
  say({ serverContent: { interrupted: true } });

  // Lesson speech heard by Gemini goes into the notes, joined from its small pieces; the words
  // addressed to Lumina stay out of the notes.
  const lesson = EL ? ['Σήμερα θα δούμε ', 'τον δεύτερο νόμο ', 'του Νεύτωνα.'] : ['Today we look at ', 'Newton’s second ', 'law.'];
  for (const piece of lesson) { say({ serverContent: { inputTranscription: { text: piece } } }); await wait(150); }
  // Lumina comments on the lesson although nobody spoke to her: the class must not hear or see it.
  say({ serverContent: { modelTurn: { parts: [{ inlineData: { data: sine(0.4), mimeType: 'audio/pcm;rate=24000' } }] } } });
  say({ serverContent: { outputTranscription: { text: EL ? 'Σωστά, πολύ ωραία!' : 'Correct, well done!' } } });
  say({ serverContent: { turnComplete: true } });
  await wait(1800);
  const after = await teacher.textContent('[data-testid="realtime-lines"]').catch(() => '');
  check(`[${lang}] Her comment on lesson talk is kept from the class`, !/Σωστά, πολύ|well done/.test(after), after);
  const joined = lesson.join('').trim();
  for (let i = 0; i < 40 && !segs.includes(joined); i++) await wait(100);
  check(`[${lang}] Lesson speech heard by Gemini reaches the notes as one sentence`, segs.includes(joined), JSON.stringify(segs));
  check(`[${lang}] …the command to Lumina is not put in the notes`, !segs.some((t) => /κόκκινο|in red/.test(t)), JSON.stringify(segs));

  // 1. A tool call runs on the board and comes back "done" only after the server confirms it.
  const law = EL ? 'Νόμος του Νεύτωνα' : 'Newton’s law';
  say({ toolCall: { functionCalls: [{ id: 'w1', name: 'write_on_board', args: { text: law, color: 'red' } }] } });
  const r1 = await response('w1');
  let st = await probeState(code);
  const written = st.pages.find((p) => p.id === st.currentPageId).elements.find((e) => e.kind === 'text' && e.text === law);
  check(`[${lang}] write_on_board: on the board, reported done`, Boolean(r1 && r1.response.status === 'done' && written && /dc2626/i.test(written.color || '')), r1 && `${r1.response.status}: ${r1.response.summary}`);
  const upd = await until((m) => m.clientContent && JSON.stringify(m).includes(law), 6000);
  check(`[${lang}] …and Lumina's next board update shows it`, Boolean(upd));
  say({ serverContent: { turnComplete: true } });

  // 2. Reaching students asks first: needs_confirmation, then «ναι» → done.
  const msg = EL ? 'Έχετε δύο λεπτά' : 'Two minutes left';
  say({ toolCall: { functionCalls: [{ id: 'a1', name: 'announce', args: { text: msg } }] } });
  const r2 = await response('a1');
  check(`[${lang}] announce: Lumina is told it needs a yes (nothing sent yet)`, Boolean(r2 && r2.response.status === 'needs_confirmation'), r2 && r2.response.summary);
  say({ serverContent: { turnComplete: true } });
  say({ toolCall: { functionCalls: [{ id: 'y1', name: 'confirm' }] } });
  const r3 = await response('y1');
  check(`[${lang}] confirm: the announcement goes out, reported done`, Boolean(r3 && r3.response.status === 'done'), r3 && `${r3.response.status}: ${r3.response.summary}`);
  say({ serverContent: { turnComplete: true } });

  // 3. A change the server refuses is "failed", and the screen takes it back.
  tamper = 'refuse';
  const nope = EL ? 'Απορριφθέν' : 'Refused text';
  say({ toolCall: { functionCalls: [{ id: 'f1', name: 'write_on_board', args: { text: nope } }] } });
  const r4 = await response('f1');
  await wait(500);
  const onScreen = await teacher.evaluate((t) => document.body.innerText.includes(t) ? 'card' : '', nope);
  st = await probeState(code);
  const onServer = st.pages.find((p) => p.id === st.currentPageId).elements.some((e) => e.text === nope);
  check(`[${lang}] Refused change: reported failed, not on the server`, Boolean(r4 && r4.response.status === 'failed' && !onServer), r4 && r4.response.summary);
  say({ serverContent: { turnComplete: true } });

  // 4. Dependency: the first step's change is lost (no confirmation); the second never starts.
  tamper = 'drop';
  const second = EL ? 'Δεύτερο βήμα' : 'Second step';
  say({ toolCall: { functionCalls: [{ id: 'd1', name: 'write_on_board', args: { text: EL ? 'Πρώτο βήμα' : 'First step' } }, { id: 'd2', name: 'write_on_board', args: { text: second } }] } });
  const r5 = await response('d1', 15000);
  const r6 = await response('d2', 15000);
  st = await probeState(code);
  const ranSecond = st.pages.find((p) => p.id === st.currentPageId).elements.some((e) => e.text === second);
  check(`[${lang}] Lost change: step 1 failed (no confirmation), step 2 not started`, Boolean(r5 && r5.response.status === 'failed' && r6 && r6.response.status === 'not_started' && !ranSecond), `${r5 && r5.response.status} / ${r6 && r6.response.status}`);
  say({ serverContent: { turnComplete: true } });

  // 5. look_up is answered on the server.
  say({ toolCall: { functionCalls: [{ id: 'l1', name: 'look_up', args: { kind: 'read_board' } }] } });
  const r7 = await response('l1');
  check(`[${lang}] look_up: answered from the room`, Boolean(r7 && r7.response.status === 'done' && r7.response.summary.includes(law)), r7 && r7.response.summary.slice(0, 80));
  say({ serverContent: { turnComplete: true } });

  await teacher.screenshot({ path: path.join(OUT, `realtime-${lang}.png`) });
  // 6. Stop: the upstream session closes and the microphone is released.
  const closed0 = gem.closed;
  await teacher.click('[data-testid="realtime-toggle"]');
  await wait(800);
  check(`[${lang}] Stop talking closes the Gemini session`, gem.closed > closed0);
  const recsAfter = await teacher.evaluate(() => window.__recs.filter((r) => r.running).length);
  check(`[${lang}] …and the browser's speech recognition resumes`, recsAfter >= 1, `running=${recsAfter}`);

  // Turned off by the teacher: the next Live lesson keeps the browser listener.
  const conns1 = gem.conns.length;
  const liveBtn = teacher.getByRole('button', { name: EL ? /^ζωντανό μάθημα$/i : /^live lesson$/i });
  await teacher.click(`[aria-label="${EL ? END_EL : 'End live lesson'}"]`);
  await wait(800);
  if (await liveBtn.count()) { await liveBtn.first().click(); await wait(1500); }
  check(`[${lang}] After the teacher switched it off, a new Live lesson does not start Gemini`, gem.conns.length === conns1, `conns ${conns1} -> ${gem.conns.length}`);
  check(`[${lang}] No page errors`, errors.length === 0, errors.join(' | '));
  await browser.close();
}

(async () => {
  for (const lang of ['el', 'en']) {
    try { await run(lang); } catch (e) { console.error(e); check(`[${lang}] run`, false, e.message); }
  }
  wss.close();
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\nFAILED ${failed.length}/${results.length}` : `\nALL PASS (${results.length})`);
  process.exit(failed.length ? 1 : 0);
})();
