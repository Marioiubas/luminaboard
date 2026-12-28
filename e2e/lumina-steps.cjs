// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'lumina-steps');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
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

// Scripted planner answers (no AI key in dev). delay: when the answer comes; never: no answer.
const PLANS = new Map();
const norm = (x) => x.trim().replace(/[?;.!]+$/, '');
const plan = (text, steps, opts = {}) => PLANS.set(norm(text), { steps, ...opts });

async function run(lang) {
  const EL = lang === 'el';
  const L = EL ? 'Λούμινα' : 'Lumina';
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'P18', subject: EL ? 'Φυσική' : 'Physics', background: 'white', language: lang }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  PROBE_TOKEN = teacherToken;
  const browser = await chromium.launch();
  const errors = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: EL ? 'el-GR' : 'en-US' });
  await tctx.addInitScript(([c, tok, lg]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', lg);
  }, [code, teacherToken, lang]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  const cancels = [];
  const acks = { sent: 0, answered: 0, applied: 0 };
  let tamper = null; // 'refuse' | 'drop': what happens to the next change Lumina sends
  await teacher.routeWebSocket(/\/ws(\?|$)/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((raw) => {
      try { const m = JSON.parse(raw); if (m.type === 'action:ack') { acks.answered++; if (m.applied) acks.applied++; } } catch {}
      ws.send(raw);
    });
    ws.onMessage((raw) => {
      let m; try { m = JSON.parse(raw); } catch { return server.send(raw); }
      if (m.ackId) acks.sent++;
      if (m.ackId && tamper) {
        const how = tamper; tamper = null;
        if (how === 'refuse') ws.send(JSON.stringify({ type: 'action:ack', ackId: m.ackId, ok: false, applied: false, error: 'Only the teacher can do that.' }));
        return; // refused or lost: never reaches the server
      }
      if (m.type === 'live:command_cancel') cancels.push(m.id);
      if (m.type === 'live:command' && PLANS.has(norm(m.text))) {
        const p = PLANS.get(norm(m.text));
        if (p.never) return;
        const steps = typeof p.steps === 'function' ? p.steps() : p.steps;
        setTimeout(() => ws.send(JSON.stringify({ type: 'live:command_result', result: { id: m.id, heard: m.text, action: steps[0], steps: steps.length > 1 ? steps : undefined, source: 'ai', providerUsed: 'test', latencyMs: 300, ...(p.extra || {}) } })), p.delay || 300);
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
  const say = (text) => teacher.evaluate((t) => window.__final(t), `${L} ${text}`);
  const toastBox = () => teacher.locator(EL ? '[aria-label="Φωνητικές εντολές"]' : '[aria-label="Voice commands"]');
  const toasts = () => toastBox().innerText().catch(() => '');
  const pageOf = (st) => st.pages.find((p) => p.id === st.currentPageId);
  const until = async (fn, ms = 4000) => { let st; for (let i = 0; i < ms / 100; i++) { await wait(100); st = await probeState(code); if (fn(st)) return st; } return st; };
  const untilToast = async (re, ms = 4000) => { let t = ''; for (let i = 0; i < ms / 100; i++) { await wait(100); t = await toasts(); if (re.test(t)) return t; } return t; };
  const P = (x) => `[${lang}] ${x}`;
  const flat = (x) => x.replace(/\s+/g, ' ').slice(0, 200);


  // 1. A normal plan: every change is confirmed by the server before it counts.
  const s1 = EL ? 'γράψε Ορμή και βάλε σημείωμα' : 'write Momentum and add a note';
  plan(s1, [
    { kind: 'write_on_board', text: EL ? 'Ορμή' : 'Momentum' },
    { kind: 'add_sticky', text: EL ? 'Θυμήσου' : 'Remember', stickyColor: 'amber' },
  ]);
  const a0 = { ...acks };
  await say(s1);
  let tt = await untilToast(EL ? /Έγινε: 2 βήματα/ : /Done: 2 steps/, 6000);
  check(P('Confirmed plan: Done: 2 steps'), (EL ? /Έγινε: 2 βήματα/ : /Done: 2 steps/).test(tt), flat(tt));
  check(P('…each change carried an ack id and the server answered it'), acks.sent - a0.sent >= 2 && acks.applied - a0.applied >= 2, JSON.stringify({ sent: acks.sent - a0.sent, applied: acks.applied - a0.applied }));
  let st = await probeState(code);
  check(P('…and both are on the board'), pageOf(st).elements.some((e) => e.text === (EL ? 'Ορμή' : 'Momentum')) && pageOf(st).elements.some((e) => e.boxColor));

  // 1b. Three lines for one side of the slide: one column, in the order they were said.
  await wait(800);
  const stages = EL
    ? ['Εξάτμιση: το νερό θερμαίνεται από τον ήλιο και μετατρέπεται σε υδρατμούς.', 'Συμπύκνωση: οι υδρατμοί ψύχονται και σχηματίζουν σύννεφα.', 'Βροχόπτωση: το νερό πέφτει ξανά στη γη ως βροχή ή χιόνι.', 'Και ξανά από την αρχή.']
    : ['Evaporation: the sun warms the water and it turns into vapour in the air.', 'Condensation: the vapour cools and forms clouds.', 'Precipitation: the water falls back to the earth as rain or snow.', 'And round again.'];
  const s1b = EL ? 'γράψε δεξιά τα τρία στάδια' : 'write the three stages on the right';
  plan(s1b, stages.slice(0, 3).map((text) => ({ kind: 'write_on_board', text, position: 'right' })));
  await say(s1b);
  await untilToast(EL ? /Έγινε: 3 βήματα/ : /Done: 3 steps/, 8000);
  // One more, in a sentence of its own: under them.
  const s1c = EL ? 'γράψε δεξιά και το τέλος' : 'write the end on the right too';
  plan(s1c, [{ kind: 'write_on_board', text: stages[3], position: 'right' }]);
  await say(s1c);
  const starts = stages.map((x) => x.split(' ')[0] + ' ' + x.split(' ')[1]);
  const wrote = (s) => starts.map((w) => pageOf(s).elements.find((e) => e.kind === 'text' && e.text.startsWith(w)));
  const col = wrote(await until((s) => wrote(s).every(Boolean), 6000));
  const place = col.map((e) => (e ? [e.x, e.y] : null));
  check(P('Lines for one side stand in one column, in order'), col.every(Boolean) && col.every((e) => e.x === col[0].x && e.x > 600) && col.every((e, i) => !i || (e.y > col[i - 1].y + 40 && e.y < col[i - 1].y + 160)), JSON.stringify(place));

  // 2. The server refuses step 1: the screen does not call it done, and step 2 does not run on it.
  await wait(800);
  const n0 = pageOf(st).elements.length;
  const s2 = EL ? 'γράψε Απαγορευμένο και μετά Μετά' : 'write Forbidden and then After';
  plan(s2, [{ kind: 'write_on_board', text: 'Forbidden' }, { kind: 'write_on_board', text: 'After' }]);
  tamper = 'refuse';
  await say(s2);
  tt = await untilToast(EL ? /δεν επιβεβαιώθηκε/ : /not confirmed/, 7000);
  check(P('Refused change: marked not confirmed'), (EL ? /δεν επιβεβαιώθηκε/ : /not confirmed/).test(tt), flat(tt));
  const card2 = tt.slice(tt.indexOf(EL ? 'Απαγορευμένο και' : 'Forbidden and'));
  check(P('…never Done, and not "Stopped" (it failed)'), !(EL ? /Έγινε: 2/ : /Done: 2/).test(card2) && (EL ? /Δεν έγινε τίποτα/ : /Nothing was done/).test(card2) && !(EL ? /Σταμάτησα/ : /Stopped/).test(card2), flat(card2));
  await wait(1500);
  st = await probeState(code);
  check(P('…and the next step was not run'), !pageOf(st).elements.some((e) => e.text === 'After') && !pageOf(st).elements.some((e) => e.text === 'Forbidden'), String(pageOf(st).elements.length - n0));

  // 3. A change lost on the way (no answer at all): not confirmed after a few seconds.
  await wait(7500);
  const s3 = EL ? 'γράψε Χαμένο' : 'write Lost';
  plan(s3, [{ kind: 'write_on_board', text: 'Lost' }, { kind: 'write_on_board', text: 'AfterLost' }]);
  tamper = 'drop';
  await say(s3);
  tt = await untilToast(EL ? /καμία επιβεβαίωση/ : /no confirmation/, 9000);
  check(P('Lost change: "no confirmation", not done'), (EL ? /καμία επιβεβαίωση/ : /no confirmation/).test(tt) && !(EL ? /Έγινε: 2/ : /Done: 2/).test(tt), flat(tt));
  st = await probeState(code);
  check(P('…and nothing after it ran'), !pageOf(st).elements.some((e) => e.text === 'AfterLost'));

  // 4. A step still running past its deadline: later steps wait, they are not started.
  await wait(7500);
  await teacher.evaluate(() => { window.__luminaStepLimitMs = 1500; });
  const s4 = EL ? 'ανακοίνωσε Διάλειμμα και γράψε Μετά το διάλειμμα' : 'announce Break and write After the break';
  plan(s4, [{ kind: 'announce', text: EL ? 'Διάλειμμα' : 'Break' }, { kind: 'write_on_board', text: 'AfterBreak' }]);
  await say(s4);
  tt = await untilToast(EL ? /Δεν ξεκίνησε: το βήμα 1 τρέχει ακόμα/ : /Not started: step 1 is still running/, 6000);
  check(P('Overrunning step: the next is not started'), (EL ? /Δεν ξεκίνησε: το βήμα 1 τρέχει ακόμα/ : /Not started: step 1 is still running/).test(tt), flat(tt));
  await wait(800);
  st = await probeState(code);
  check(P('…and it was not written'), !pageOf(st).elements.some((e) => e.text === 'AfterBreak'));
  await teacher.evaluate(() => { window.__luminaStepLimitMs = 0; });


  await teacher.screenshot({ path: path.join(OUT, `p16-${lang}.png`) });
  check(P('No page errors'), errors.length === 0, errors.join(' | '));
  await browser.close();
}

(async () => {
  for (const lang of (process.env.LANGS || 'el,en').split(',')) {
    PLANS.clear();
    await run(lang);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} FAILED` : `ALL PASS (${results.length})`);
  process.exit(failed ? 1 : 0);
})();
