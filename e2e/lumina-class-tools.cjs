// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'lumina-class-tools');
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






// "Lumina, …" commands go out as live:command. The AI's plan is scripted here (as the server would
// finish it: names, groups, looked-up results); everything else is the real app and server.
const PLANS = [];
const plan = (re, result) => PLANS.push({ re, result });

async function run(lang) {
  const EL = lang === 'el';
  const W = EL ? 'Λούμινα, ' : 'Lumina, ';
  // A signed-in teacher, so "remember" can save to class memory.
  const rand = Math.random().toString(36).slice(2, 8);
  const reg = await fetch(`${API}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ email: `p14-${rand}@example.com`, name: 'P13 Teacher', password: `Pw-${rand}-${Date.now()}`, role: 'teacher' }) });
  const setCookie = reg.headers.get('set-cookie') || '';
  const [cName, cValue] = setCookie.split(';')[0].split('=');
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json', origin: BASE, cookie: `${cName}=${cValue}` }, body: JSON.stringify({ title: EL ? 'Μαθηματικά' : 'Maths', subject: EL ? 'Μαθηματικά' : 'Maths', background: 'white', language: lang }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  PROBE_TOKEN = teacherToken;
  // Two students on sockets, plus one in a real browser to see the banner.
  const names = EL ? ['Μαρία Ιωάννου', 'Νίκος Παππάς', 'Ελένη Δήμου'] : ['Maria Jones', 'Nick Brown', 'Helen Smith'];
  const announcements = [];
  const socks = [];
  for (const [i, n] of names.slice(0, 2).entries()) {
    const s = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    await new Promise((r) => s.on('open', r));
    s.on('message', (d) => { const m = JSON.parse(d.toString()); if (m.type === 'class:announcement') announcements.push({ who: n, text: m.text, private: !!m.private }); });
    s.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'student', clientId: `stu-${i}`, name: n }));
    socks.push(s);
  }
  // Board content, added as the teacher.
  const tws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
  await new Promise((r) => tws.on('open', r));
  let pageId = null;
  tws.on('message', (d) => { const m = JSON.parse(d.toString()); if (m.type === 'room:state') pageId = m.room.currentPageId; });
  tws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', teacherToken, clientId: 'seed', name: 'Seed' }));
  await wait(700);
  const now = Date.now();
  const seed = [
    { id: 'title', kind: 'text', x: 900, y: 420, text: EL ? 'Παράγωγοι' : 'Derivatives', color: '#0f172a', fontSize: 40, fontWeight: 'bold', createdAt: now },
    { id: 'f1', kind: 'math', x: 300, y: 600, latex: "f'(x) = 2x", label: EL ? 'Παράγωγος' : 'Derivative', color: '#0f172a', fontSize: 36, createdAt: now + 1 },
    { id: 'eq', kind: 'text', x: 1100, y: 120, text: 'x^2 - 5x + 6 = 0', color: '#0f172a', fontSize: 28, fontWeight: 'normal', createdAt: now + 2 },
  ];
  seed.forEach((element) => tws.send(JSON.stringify({ type: 'board:element_add', pageId, element })));
  await wait(500);

  const browser = await chromium.launch();
  const errors = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: EL ? 'el-GR' : 'en-US', deviceScaleFactor: 1 });
  await tctx.addCookies([{ name: cName, value: cValue, url: BASE }]);
  await tctx.addInitScript(([c, tok, lg]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', lg);
  }, [code, teacherToken, lang]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  const sentTexts = [];
  await teacher.routeWebSocket(/\/ws(\?|$)/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((raw) => {
      let m; try { m = JSON.parse(raw); } catch { return server.send(raw); }
      if (m.type === 'live:command' && !m.overheard) {
        sentTexts.push(m.text);
        const p = PLANS.find((x) => x.re.test(m.text));
        if (p) {
          const r = typeof p.result === 'function' ? p.result() : p.result;
          const steps = r.steps;
          setTimeout(() => ws.send(JSON.stringify({ type: 'live:command_result', result: { id: m.id, heard: m.text, action: steps[0], steps: steps.length > 1 ? steps : undefined, say: r.say, looked: r.looked, source: 'ai', providerUsed: 'test', latencyMs: 300 } })), 300);
          return;
        }
      }
      server.send(raw);
    });
  });
  teacher.on('pageerror', (e) => errors.push(e.message));
  teacher.on('console', (m) => { if (m.type() === 'error' && !/Permissions policy|favicon|401|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector(EL ? '[aria-label="Εργαλεία πίνακα"]' : '[aria-label="Whiteboard tools"]', { timeout: 15000 });
  await wait(800);
  await teacher.getByRole('button', { name: EL ? /^ζωντανό μάθημα$/i : /^live lesson$/i }).click();
  await wait(1000);

  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: EL ? 'el-GR' : 'en-US', deviceScaleFactor: 1 });
  await sctx.addInitScript((lg) => localStorage.setItem('lumina.lang', lg), lang);
  const student = await sctx.newPage();
  student.on('pageerror', (e) => errors.push('student ' + e.message));
  await student.goto(`${BASE}/?role=student&room=${code}&name=${encodeURIComponent(names[2])}`);
  await wait(2500);

  const say = (text) => teacher.evaluate((t) => window.__final(t), W + text);
  const toasts = () => teacher.locator(EL ? '[aria-label="Φωνητικές εντολές"]' : '[aria-label="Voice commands"]').innerText().catch(() => '');
  const pageOf = (st) => st.pages.find((p) => p.id === st.currentPageId);
  const until = async (fn, ms = 5000) => { let st; for (let i = 0; i < ms / 100; i++) { await wait(100); st = await probeState(code); if (fn(st)) return st; } return st; };
  const untilToast = async (re, ms = 5000) => { let t = ''; for (let i = 0; i < ms / 100; i++) { await wait(100); t = await toasts(); if (re.test(t)) return t; } return t; };
  const undo = async () => { await say(EL ? 'αναίρεση' : 'undo'); await wait(900); };
  const P = (x) => `[${lang}] ${x}`;
  const one = (s) => s.replace(/\s+/g, ' ').slice(0, 140);


  const zoomLabel = () => teacher.locator('button, span, div').filter({ hasText: /^\d+%$/ }).first().innerText().catch(() => '');

  // 1. A tick next to the equation, then undo.
  plan(/τικ|tick/i, { steps: [{ kind: 'mark_element', target: '#3', elementId: 'eq', mark: 'tick' }] });
  await say(EL ? 'βάλε ένα τικ δίπλα στην εξίσωση' : 'put a tick next to the equation');
  let st = await until((s) => pageOf(s).elements.some((e) => e.id.startsWith('vmark-')));
  const mark = pageOf(st).elements.find((e) => e.id.startsWith('vmark-'));
  const eqEl = pageOf(st).elements.find((e) => e.id === 'eq');
  check(P('mark_element: a green tick right of the item'), !!mark && mark.text === '✓' && mark.color === '#16a34a' && mark.x > eqEl.x && Math.abs(mark.y - eqEl.y) < 60, mark && `${mark.text} at ${mark.x},${mark.y}`);
  let tt = await untilToast(EL ? /Σημειώθηκε με ένα τικ/ : /Marked it with a tick/);
  check(P('…with a card'), (EL ? /Σημειώθηκε με ένα τικ/ : /Marked it with a tick/).test(tt), one(tt));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-1-mark.png`) });
  await undo();
  st = await probeState(code);
  check(P('…undo removes it'), !pageOf(st).elements.some((e) => e.id.startsWith('vmark-')));

  // 2. Zoom on the formula, then show the whole slide.
  const z0 = await zoomLabel();
  plan(/μεγέθυνε|zoom in on/i, { steps: [{ kind: 'zoom_view', zoom: 'focus', target: '#2', elementId: 'f1' }] });
  await say(EL ? 'μεγέθυνε τον τύπο' : 'zoom in on the formula');
  tt = await untilToast(EL ? /Μεγεθύνθηκε/ : /Zoomed in on it/);
  await wait(300);
  const z1 = await zoomLabel();
  check(P('zoom_view focus: the view zooms onto the item'), z0 === '100%' && parseInt(z1, 10) > 150, `${z0} → ${z1}`);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-2-zoom.png`) });
  plan(/όλη τη διαφάνεια|whole slide/i, { steps: [{ kind: 'zoom_view', zoom: 'fit' }] });
  await say(EL ? 'δείξε όλη τη διαφάνεια' : 'show the whole slide');
  tt = await untilToast(EL ? /Φαίνεται όλη η διαφάνεια/ : /Showing the whole slide/);
  await wait(300);
  check(P('zoom_view fit: back to 100%'), (await zoomLabel()) === '100%', await zoomLabel());

  // 3. A similar exercise: on the board, the answer only on the teacher's card.
  const exAns = EL ? 'x = 3 ή x = 4' : 'x = 3 or x = 4';
  plan(/παρόμοια|similar/i, { steps: [{ kind: 'write_formula', text: 'x^2 - 5x + 6 = 0', latex: (EL ? '\\text{Λύστε: }' : '\\text{Solve: }') + 'x^2-7x+12=0', label: EL ? 'Άσκηση' : 'Exercise', teacherNote: exAns }] });
  await say(EL ? 'δώσε τους μια παρόμοια άσκηση' : 'give them a similar exercise');
  st = await until((s) => pageOf(s).elements.some((e) => e.kind === 'math' && /7x\+12/.test(e.latex)));
  const ex = pageOf(st).elements.find((e) => e.kind === 'math' && /7x\+12/.test(e.latex));
  tt = await untilToast(EL ? /Απάντηση \(τη βλέπετε μόνο εσείς\)/ : /Answer \(only you see this\)/);
  check(P('similar_exercise: exercise on the board, answer only on the card'), !!ex && ex.label === (EL ? 'Άσκηση' : 'Exercise') && tt.includes(exAns) && !JSON.stringify(pageOf(st)).includes(exAns), one(tt));
  await wait(500);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-3-exercise.png`) });

  // 4. A calculation answered on the card.
  plan(/πόσο κάνει|how much is/i, { steps: [{ kind: 'answer', reply: EL ? '9,81 · 2,5^2 = 61,3125' : '9.81 · 2.5^2 = 61.3125' }] });
  await say(EL ? 'πόσο κάνει 9,81 επί 2,5 στο τετράγωνο' : 'how much is 9.81 times 2.5 squared');
  tt = await untilToast(/61[.,]3125/);
  check(P('calculate: the exact result on the card'), /61[.,]3125/.test(tt), one(tt));

  // 5. A private message to one student (the one in the browser): asks first, only they get it.
  const st0 = await probeState(code);
  const target = st0.students.find((s) => s.name === names[2]);
  const pm = EL ? 'Ανέβασε τη λύση σου' : 'Upload your solution';
  plan(/πες στην? Ελένη|tell Helen/i, { steps: [{ kind: 'message_student', studentName: names[2], studentClientId: target && target.clientId, text: pm }] });
  const before = announcements.length;
  await say(EL ? 'πες στην Ελένη να ανεβάσει τη λύση της' : 'tell Helen to upload her solution');
  tt = await untilToast(EL ? /μόνο στον\/στην/ : /only\?/);
  check(P('message_student: asks before sending'), (EL ? /Να εμφανιστεί το «Ανέβασε τη λύση σου» μόνο στον\/στην Ελένη Δήμου/ : /Show “Upload your solution” to Helen Smith only\?/).test(tt), one(tt));
  await teacher.getByRole('button', { name: EL ? 'Αποστολή' : 'Send it' }).click();
  const pbanner = student.getByRole('status').filter({ hasText: pm });
  await pbanner.waitFor({ timeout: 4000 }).catch(() => {});
  const ptext = await pbanner.innerText().catch(() => '');
  check(P('…only that student sees it, marked as just for them'), (EL ? /μ[οό]νο για εσ[αά]σ/i : /just for you/i).test(ptext) && announcements.length === before, `${one(ptext)} | others got ${announcements.length - before}`);
  await student.screenshot({ path: path.join(OUT, `${lang}-4-private.png`) });

  // 6. Clear the "lost" signals.
  socks[0].send(JSON.stringify({ type: 'pulse:update', pulse: 'lost' }));
  socks[1].send(JSON.stringify({ type: 'pulse:update', pulse: 'slow_down' }));
  await until((s) => s.students.filter((x) => x.pulse !== 'following').length === 2);
  plan(/μηδένισε|clear the signals/i, { steps: [{ kind: 'clear_signals' }] });
  await say(EL ? 'μηδένισε τα σήματα' : 'clear the signals');
  st = await until((s) => s.students.every((x) => x.pulse === 'following'));
  tt = await untilToast(EL ? /Μηδενίστηκαν 2 σήματα/ : /Cleared 2 signals/);
  check(P('clear_signals: everyone back to following'), st.students.every((x) => x.pulse === 'following') && (EL ? /Μηδενίστηκαν 2 σήματα/ : /Cleared 2 signals/).test(tt), one(tt));

  // 7. Look-up chips for the new look-ups.
  plan(/ψήφισαν|vote/i, { looked: ['poll_results', 'lesson_clock'], steps: [{ kind: 'answer', reply: EL ? 'Οι 2 από τους 3 ψήφισαν Α.' : '2 of 3 voted A.' }] });
  await say(EL ? 'τι ψήφισαν' : 'what did they vote');
  tt = await untilToast(EL ? /Κοίταξα/ : /Looked at/);
  check(P('Look-up chips name the new look-ups'), (EL ? /τα αποτελέσματα της ψηφοφορίας.*τον χρόνο του μαθήματος/ : /the poll results.*the lesson clock/).test(tt.replace(/\n/g, ' ')), one(tt));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-5-lookup.png`) });

  // 8. Not scripted: the server's own rules answer these at once, with no AI.
  socks[0].send(JSON.stringify({ type: 'qa:ask', text: EL ? 'Γιατί βγαίνει 2x;' : 'Why is it 2x?', anonymous: false }));
  await until((s) => (s.questions || []).length > 0);
  await say(EL ? 'απάντησα στη Μαρία' : 'I answered Maria');
  st = await until((s) => (s.questions || []).some((x) => x.answered));
  check(P('“I answered Maria” marks her question as answered'), (st.questions || []).length === 1 && st.questions[0].answered, JSON.stringify(st.questions || []).slice(0, 120));
  await say(EL ? 'σχεδίασε ένα τρίγωνο με πλευρές τρία τέσσερα πέντε' : 'draw a triangle with sides three four five');
  st = await until((s) => pageOf(s).elements.some((e) => e.kind === 'diagram'));
  const tri = pageOf(st).elements.find((e) => e.kind === 'diagram');
  const legs = ((tri && tri.layout && tri.layout.prims) || []).filter((p) => p.t === 'line').map((p) => Math.hypot(p.x2 - p.x1, p.y2 - p.y1)).sort((x, y) => x - y);
  check(P('a 3-4-5 triangle has those proportions'), legs.length === 3 && Math.abs(legs[0] / legs[2] - 0.6) < 0.01 && Math.abs(legs[1] / legs[2] - 0.8) < 0.01, legs.map(Math.round).join(' ') || JSON.stringify(tri || null).slice(0, 160));
  await wait(700);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-6-triangle.png`) });

  // 9. "Make it red" is what Lumina just wrote, not the title or the diagram. Once something newer
  // is on the slide, "it" is not certain and the AI is asked (here: no AI, so nothing changes).
  const known = new Set(pageOf(st).elements.map((e) => e.id));
  await say(EL ? 'γράψε η ενέργεια διατηρείται' : 'write energy is conserved');
  st = await until((s) => pageOf(s).elements.some((e) => !known.has(e.id)));
  const wrote = pageOf(st).elements.find((e) => !known.has(e.id)) || {};
  const item = (s) => pageOf(s).elements.find((e) => e.id === wrote.id) || {};
  const reds = (s) => pageOf(s).elements.filter((e) => e.color === '#dc2626').map((e) => e.id);
  const redBefore = reds(st);
  await wait(400);
  await say(EL ? 'κάνε το κόκκινο' : 'make it red');
  st = await until((s) => item(s).color === '#dc2626');
  check(P('“make it red” colours what Lumina just wrote, and only that'), Boolean(wrote.id) && reds(st).filter((x) => !redBefore.includes(x)).join() === wrote.id, `${wrote.id} | red now: ${reds(st)}`);
  await wait(400);
  await say(EL ? 'κάνε το πιο μεγάλο' : 'make it bigger');
  st = await until((s) => item(s).fontSize > wrote.fontSize);
  check(P('…and “bigger” right after is the same item, still red'), item(st).fontSize > wrote.fontSize && item(st).color === '#dc2626', `${wrote.fontSize} -> ${item(st).fontSize}`);
  tws.send(JSON.stringify({ type: 'board:element_add', pageId: st.currentPageId, element: { id: 'by-hand', kind: 'text', x: 700, y: 800, text: 'x', color: '#0f172a', fontSize: 28, fontWeight: 'normal', createdAt: Date.now() } }));
  await until((s) => pageOf(s).elements.some((e) => e.id === 'by-hand'));
  await wait(400);
  await say(EL ? 'κάνε το πράσινο' : 'make it green');
  await wait(1500);
  st = await probeState(code);
  check(P('Something newer on the slide: no guessing'), item(st).color === '#dc2626' && pageOf(st).elements.find((e) => e.id === 'by-hand').color === '#0f172a');

  check(P('No page errors'), errors.length === 0, errors.join(' | ').slice(0, 300));
  socks.forEach((s) => s.close());
  tws.close();
  await browser.close();
}

(async () => {
  const langs = (process.env.LANGS || 'el,en').split(',');
  for (const l of langs) { PLANS.length = 0; await run(l); }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
