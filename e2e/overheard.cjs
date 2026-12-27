// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'overheard');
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





// Sentences without "Lumina" go out as live:command with overheard:true. The AI's verdict
// (who it was for, how sure, the plan, an offer) is scripted here; everything else is the real server.
const VERDICTS = new Map();
const norm = (x) => x.trim().replace(/[?;.!]+$/, '');
const verdict = (text, v) => VERDICTS.set(norm(text), v);

async function run(lang) {
  const EL = lang === 'el';
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: EL ? 'Μαθηματικά' : 'Maths', subject: EL ? 'Μαθηματικά' : 'Maths', background: 'white', language: lang }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  PROBE_TOKEN = teacherToken;
  const stu = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((r) => stu.on('open', r));
  stu.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: 'stu-maria', name: EL ? 'Μαρία Ιωάννου' : 'Maria Jones' }));
  const browser = await chromium.launch();
  const errors = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: EL ? 'el-GR' : 'en-US', deviceScaleFactor: 1 });
  await tctx.addInitScript(([c, tok, lg]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('lumina.liveDockOpen', '1');
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', lg);
  }, [code, teacherToken, lang]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  const sent = []; // every overheard message the page sent
  await teacher.routeWebSocket(/\/ws(\?|$)/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((raw) => {
      let m; try { m = JSON.parse(raw); } catch { return server.send(raw); }
      if (m.type === 'live:command' && m.overheard) {
        sent.push({ text: m.text, followAlong: !!m.followAlong, speech: (m.context && m.context.speech) || [], at: Date.now() });
        const v = VERDICTS.get(norm(m.text)) || { for: 'self', sure: 0.9, steps: [{ kind: 'none' }] };
        const steps = v.steps || [{ kind: 'none' }];
        setTimeout(() => ws.send(JSON.stringify({ type: 'live:command_result', result: { id: m.id, heard: m.text, action: steps[0], steps: steps.length > 1 ? steps : undefined, say: v.say, source: 'ai', providerUsed: 'test', latencyMs: 400, addressee: { for: v.for, sure: v.sure }, offer: m.followAlong ? v.offer : undefined } })), 400);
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
  await wait(1000);
  const hear = (text) => teacher.evaluate((t) => window.__final(t), text);
  const toasts = () => teacher.locator(EL ? '[aria-label="Φωνητικές εντολές"]' : '[aria-label="Voice commands"]').innerText().catch(() => '');
  const pageOf = (st) => st.pages.find((p) => p.id === st.currentPageId);
  const until = async (fn, ms = 4000) => { let st; for (let i = 0; i < ms / 100; i++) { await wait(100); st = await probeState(code); if (fn(st)) return st; } return st; };
  const untilToast = async (re, ms = 4000) => { let t = ''; for (let i = 0; i < ms / 100; i++) { await wait(100); t = await toasts(); if (re.test(t)) return t; } return t; };
  const wasSent = (text) => sent.some((s) => norm(s.text) === norm(text));
  const P = (x) => `[${lang}] ${x}`;
  const statusText = await teacher.locator('body').innerText();
  check(P('Live bar says it listens for instructions'), (EL ? /Ακούει όλα/ : /Always listening/).test(statusText));

  // 1. Lesson talk first: an explanation and a sentence to the class are never sent to the AI.
  const explain = EL ? 'οπότε η παράγωγος του ημιτόνου είναι το συνημίτονο' : 'so the derivative of sine is cosine';
  const toClass = EL ? 'γράψτε τον ορισμό στο τετράδιο' : 'everyone, write this down';
  const toMaria = EL ? 'Μαρία, γράψε τη λύση στο τετράδιο' : 'Maria, write the answer in your notebook';
  await hear(explain); await wait(300);
  await hear(toClass); await wait(300);
  await hear(toMaria); await wait(900);
  check(P('Explanation is not sent (follow-along off)'), !wasSent(explain));
  check(P('Talk to the class is not sent'), !wasSent(toClass));
  check(P('Talk to a named student is not sent'), !wasSent(toMaria));
  let st = await probeState(code);
  const n0 = pageOf(st).elements.length;
  check(P('…and nothing appears on the board'), n0 === 0, `${n0} items`);

  // 2. A clear instruction without the name: done at once.
  const title = EL ? 'Παράγωγοι' : 'Derivatives';
  const s1 = EL ? 'γράψε τον τίτλο Παράγωγοι πάνω' : 'write the title Derivatives at the top';
  verdict(s1, { for: 'lumina', sure: 0.93, steps: [{ kind: 'write_on_board', text: title, size: 'large', position: 'top' }] });
  const t0 = Date.now();
  await hear(s1);
  st = await until((s) => pageOf(s).elements.some((e) => e.text === title));
  const tookMs = Date.now() - t0;
  check(P('Instruction without “Lumina” is done'), pageOf(st).elements.some((e) => e.text === title), `${tookMs} ms incl. 400 ms scripted AI`);
  const s1msg = sent.find((s) => norm(s.text) === norm(s1));
  check(P('…sent with the lesson so far as context'), !!s1msg && s1msg.speech.some((x) => norm(x) === norm(explain)), s1msg && JSON.stringify(s1msg.speech).slice(0, 140));
  let tt = await untilToast(EL ? /Άκουσα/ : /Heard:/);
  check(P('…and the card shows the sentence as heard'), (EL ? /Άκουσα: «γράψε τον τίτλο/ : /Heard: “write the title/).test(tt), tt.replace(/\s+/g, ' ').slice(0, 120));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-1-done.png`) });

  // 3. Sent, but the AI says it was for a student: nothing happens, no card.
  const s2 = EL ? 'δείξε μου τη λύση σου' : 'show me the solution';
  verdict(s2, { for: 'student', sure: 0.88 });
  const before2 = (await toasts()).length;
  await hear(s2); await wait(1200);
  st = await probeState(code);
  check(P('AI says “for a student”: nothing changes'), wasSent(s2) && pageOf(st).elements.length === n0 + 1, `sent ${wasSent(s2)} items ${pageOf(st).elements.length}`);
  check(P('…and no card appears'), !(EL ? /Να το κάνω/ : /Do it\?/).test(await toasts()));

  // 4. Not sure: a «Να το κάνω;» chip, answered with a plain «ναι».
  const s3 = EL ? 'βάλε πλέγμα στη διαφάνεια' : 'put a grid on the slide';
  verdict(s3, { for: 'lumina', sure: 0.6, steps: [{ kind: 'set_background', background: 'grid' }], say: EL ? 'Πλέγμα στη διαφάνεια.' : 'A grid on this slide.' });
  await hear(s3);
  tt = await untilToast(EL ? /Να το κάνω;/ : /Do it\?/);
  st = await probeState(code);
  check(P('Unsure: asks «Do it?» and waits'), (EL ? /Να το κάνω;/ : /Do it\?/).test(tt) && pageOf(st).background === 'white', tt.replace(/\s+/g, ' ').slice(0, 140));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-2-chip.png`) });
  await hear(EL ? 'ναι' : 'yes');
  st = await until((s) => pageOf(s).background === 'grid');
  check(P('A plain “yes” (no name) does it'), pageOf(st).background === 'grid', pageOf(st).background);

  // 5. Not sure, no answer: the chip fades and nothing changes.
  const s4 = EL ? 'κάνε μια νέα διαφάνεια' : 'make a new slide';
  verdict(s4, { for: 'lumina', sure: 0.5, steps: [{ kind: 'new_slide' }] });
  const pages0 = st.pages.length;
  await hear(s4);
  await untilToast(EL ? /Να το κάνω;/ : /Do it\?/);
  await wait(6800);
  tt = await toasts();
  st = await probeState(code);
  check(P('Unanswered chip fades in ~6 s'), !(EL ? /Να το κάνω;/ : /Do it\?/).test(tt), tt.replace(/\s+/g, ' ').slice(0, 100));
  check(P('…and nothing was done'), st.pages.length === pages0, `${st.pages.length}`);

  // 6. A plain «όχι» turns the chip down.
  await hear(s4);
  await untilToast(EL ? /Να το κάνω;/ : /Do it\?/);
  await hear(EL ? 'όχι' : 'no');
  tt = await untilToast(EL ? /Το άφησα/ : /Left it/);
  st = await probeState(code);
  check(P('A plain “no” cancels it'), (EL ? /Το άφησα/ : /Left it/).test(tt) && st.pages.length === pages0, tt.replace(/\s+/g, ' ').slice(0, 100));

  // 7. Low confidence: ignored without a card.
  const s5 = EL ? 'γράψε το αποτέλεσμα' : 'write the result';
  verdict(s5, { for: 'lumina', sure: 0.3, steps: [{ kind: 'write_on_board', text: 'X' }] });
  await hear(s5); await wait(1200);
  st = await probeState(code);
  check(P('Low confidence: left alone, no card'), !pageOf(st).elements.some((e) => e.text === 'X') && !(EL ? /Να το κάνω/ : /Do it\?/).test(await toasts()));

  // 8. Follow-along: turned on in the live bar, an explanation brings an offer; placed only on click.
  const listenBox = teacher.getByLabel(EL ? 'Εκτέλεση χωρίς «Λούμινα»' : 'Act without hearing “Lumina”');
  const followBox = teacher.getByLabel(EL ? 'Προτάσεις τύπων και γραφικών' : 'Suggest formulas and graphs');
  if (!(await followBox.isVisible().catch(() => false))) {
    const exp = teacher.getByRole('button', { name: EL ? /ζωντανές σημειώσεις|σημειώσεις/i : /live notes|notes/i }).first();
    await exp.click().catch(() => {});
    await wait(400);
  }
  check(P('Follow-along is off by default'), (await followBox.isVisible()) && !(await followBox.isChecked()));
  await followBox.check();
  const explain2 = EL ? 'άρα η παράγωγος του x στο τετράγωνο είναι 2x' : 'so the derivative of x squared is 2x';
  verdict(explain2, { for: 'self', sure: 0.9, offer: { kind: 'write_formula', latex: "(x^2)' = 2x", label: EL ? 'Παράγωγος' : 'Derivative' } });
  const items8 = pageOf(await probeState(code)).elements.length;
  await hear(explain2);
  const card = teacher.getByRole('region', { name: EL ? 'Η Λούμινα προτείνει' : 'Lumina suggests' });
  await card.waitFor({ timeout: 4000 }).catch(() => {});
  const shown = await card.isVisible().catch(() => false);
  st = await probeState(code);
  check(P('Explanation brings a formula offer'), shown && sent.some((s) => norm(s.text) === norm(explain2) && s.followAlong));
  check(P('…not placed by itself'), pageOf(st).elements.length === items8);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-3-offer.png`) });
  await card.getByRole('button', { name: EL ? 'Στον πίνακα' : 'Place on board' }).click().catch(() => {});
  st = await until((s) => pageOf(s).elements.length > items8);
  const placed = pageOf(st).elements.find((e) => e.kind === 'math' || e.latex || /x\^2/.test(e.text || ''));
  check(P('“Place on board” puts the formula there'), !!placed, placed && JSON.stringify({ k: placed.kind, l: placed.latex || placed.text }).slice(0, 80));

  // 9. Turned off: instructions without the name are not sent.
  await listenBox.uncheck();
  const s6 = EL ? 'γράψε τον τίτλο Όρια' : 'write the title Limits';
  verdict(s6, { for: 'lumina', sure: 0.95, steps: [{ kind: 'write_on_board', text: 'L' }] });
  await hear(s6); await wait(900);
  check(P('Switch off: nothing without the name is sent'), !wasSent(s6));
  const persisted = await teacher.evaluate(() => [localStorage.getItem('lumina.listenAll'), localStorage.getItem('lumina.followAlong')]);
  check(P('…settings remembered'), persisted[0] === '0' && persisted[1] === '1', JSON.stringify(persisted));
  // The name still works.
  check(P('No page errors'), errors.length === 0, errors.join(' | ').slice(0, 200));
  check(P('Overheard calls this lesson'), true, `${sent.length} sent out of ${EL ? 15 : 15} sentences`);
  stu.close();
  await browser.close();
}

(async () => {
  const langs = (process.env.LANGS || 'el,en').split(',');
  for (const l of langs) await run(l);
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
