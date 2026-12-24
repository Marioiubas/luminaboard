// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'lumina-tools');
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
  const reg = await fetch(`${API}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify({ email: `p13-${rand}@example.com`, name: 'P13 Teacher', password: `Pw-${rand}-${Date.now()}`, role: 'teacher' }) });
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
    s.on('message', (d) => { const m = JSON.parse(d.toString()); if (m.type === 'class:announcement') announcements.push({ who: n, text: m.text }); });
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

  // 1. Highlight the formula.
  plan(/τόνισε|highlight/i, { steps: [{ kind: 'highlight_element', target: '#2', elementId: 'f1', color: 'green' }] });
  await say(EL ? 'τόνισε τον τύπο με πράσινο' : 'highlight the formula in green');
  let st = await until((s) => pageOf(s).elements.some((e) => e.id.startsWith('vhl-')));
  const hl = pageOf(st).elements.find((e) => e.id.startsWith('vhl-'));
  check(P('highlight_element: a marker on the formula'), !!hl && hl.kind === 'stroke' && hl.tool === 'highlighter', hl && `${hl.kind} ${hl.color}`);
  let tt = await untilToast(EL ? /Το τόνισα/ : /Highlighted it/);
  check(P('…with a card'), (EL ? /Το τόνισα/ : /Highlighted it/).test(tt));

  // 2. Connect the title to the formula with a labelled arrow.
  plan(/ένωσε|connect/i, { steps: [{ kind: 'connect_elements', target: '#1', elementId: 'title', toTarget: '#2', toElementId: 'f1', label: EL ? 'ορισμός' : 'definition', color: 'blue' }] });
  await say(EL ? 'ένωσε τον τίτλο με τον τύπο' : 'connect the title to the formula');
  // The arrow and its word arrive one after the other: wait for both.
  st = await until((s) => pageOf(s).elements.some((e) => e.kind === 'shape' && e.shapeType === 'arrow') && pageOf(s).elements.some((e) => e.text === (EL ? 'ορισμός' : 'definition')));
  const arrow = pageOf(st).elements.find((e) => e.kind === 'shape' && e.shapeType === 'arrow');
  const lbl = pageOf(st).elements.find((e) => e.text === (EL ? 'ορισμός' : 'definition'));
  check(P('connect_elements: arrow from title toward formula, with its word'), !!arrow && !!lbl && arrow.x2 < arrow.x1 && arrow.y2 > arrow.y1, arrow && `(${arrow.x1},${arrow.y1})→(${arrow.x2},${arrow.y2})`);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-1-highlight-arrow.png`) });

  // 3. Tidy the board, then undo.
  plan(/τακτοποίησε|tidy/i, { steps: [{ kind: 'tidy_board' }] });
  const texts = (s) => pageOf(s).elements.filter((e) => e.kind === 'text' || e.kind === 'math');
  const places = (s) => JSON.stringify(texts(s).map((e) => [e.id, e.x, e.y]));
  const beforeTidy = places(st);
  await say(EL ? 'τακτοποίησε τον πίνακα' : 'tidy up the board');
  st = await until((s) => texts(s).every((e) => e.x === 48)); // items move one by one
  const tidy = texts(st);
  const ys = tidy.map((e) => e.y).sort((a, b) => a - b);
  check(P('tidy_board: items stacked from the top left'), tidy.every((e) => e.x === 48) && ys[0] === 48, JSON.stringify(tidy.map((e) => [e.id.slice(0, 6), e.x, e.y])).slice(0, 160));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-2-tidy.png`) });
  await undo();
  st = await until((s) => places(s) === beforeTidy);
  check(P('…and undo puts them back'), places(st) === beforeTidy);

  // 4. Duplicate the slide.
  plan(/αντίγραφο|copy of/i, { steps: [{ kind: 'duplicate_slide' }] });
  const pages0 = st.pages.length;
  const items0 = pageOf(st).elements.length;
  await say(EL ? 'κάνε αντίγραφο της διαφάνειας' : 'make a copy of this slide');
  st = await until((s) => s.pages.length === pages0 + 1 && s.pages[s.pages.length - 1].elements.length === items0);
  const copy = st.pages[st.pages.length - 1];
  check(P('duplicate_slide: a copy with every item'), st.pages.length === pages0 + 1 && copy.elements.length === items0 && (EL ? /αντίγραφο/ : /copy/).test(copy.title), `${copy.title}: ${copy.elements.length}/${items0}`);
  await undo();
  st = await until((s) => s.pages.length === pages0);
  check(P('…undo removes the copy'), st.pages.length === pages0);
  if (st.currentPageId !== pageId) { tws.send(JSON.stringify({ type: 'board:page_switch', pageId })); await wait(400); }

  // 5. The teacher's pen.
  plan(/μαρκαδόρο|marker|γόμα|eraser/i, { steps: [{ kind: 'set_pen', pen: 'highlighter', color: 'red' }] });
  await say(EL ? 'δώσε μου κόκκινο μαρκαδόρο' : 'give me a red marker');
  tt = await untilToast(EL ? /Άλλαξα σε: Μαρκαδόρος/ : /Switched to: Highlighter/);
  check(P('set_pen: switches the teacher’s tool'), (EL ? /Άλλαξα σε: Μαρκαδόρος/ : /Switched to: Highlighter/).test(tt), one(tt));

  // 6. Pick a student (the server chose from the class list).
  plan(/διάλεξε|pick/i, { steps: [{ kind: 'pick_student', who: 'anyone', names: [names[1]] }] });
  await say(EL ? 'διάλεξε κάποιον τυχαία' : 'pick someone at random');
  st = await until((s) => pageOf(s).elements.some((e) => (e.text || '').includes(names[1])));
  const pick = pageOf(st).elements.find((e) => (e.text || '').includes(names[1]));
  check(P('pick_student: the name goes up big on the board'), !!pick && pick.boxColor === 'rose' && pick.text.startsWith('🎯'), pick && pick.text);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-3-pick.png`) });

  // 7. Groups on a new slide.
  plan(/ομάδες|groups/i, { steps: [{ kind: 'make_groups', count: 2, groups: [[names[0], names[2]], [names[1]]] }] });
  const pagesG = st.pages.length;
  await say(EL ? 'χώρισε την τάξη σε ομάδες των δύο' : 'split the class into groups of two');
  st = await until((s) => s.pages.length === pagesG + 1 && s.pages[s.pages.length - 1].elements.length === 2);
  const gp = st.pages[st.pages.length - 1];
  check(P('make_groups: a “Groups” slide with one card per group'), gp.title === (EL ? 'Ομάδες' : 'Groups') && gp.elements.length === 2 && gp.elements[0].text.includes(names[0]), gp && `${gp.title}: ${gp.elements.map((e) => e.text.replace(/\n/g, '/')).join(' | ')}`);
  await wait(500);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-4-groups.png`) });
  tws.send(JSON.stringify({ type: 'board:page_switch', pageId }));
  await wait(500);

  // 8. A message on students' screens: asks first, then shows on every student.
  const msg = EL ? 'Έχετε δύο λεπτά ακόμα' : 'You have two minutes left';
  plan(/πες στους μαθητές|tell the students/i, { steps: [{ kind: 'announce', text: msg }] });
  await say(EL ? 'πες στους μαθητές ότι έχουν δύο λεπτά ακόμα' : 'tell the students they have two minutes left');
  tt = await untilToast(EL ? /Να εμφανιστεί/ : /Show “/);
  check(P('announce: asks before reaching students'), (EL ? /Να εμφανιστεί «Έχετε δύο λεπτά/ : /Show “You have two minutes/).test(tt) && announcements.length === 0, one(tt));
  await teacher.getByRole('button', { name: EL ? 'Εμφάνισέ το' : 'Show it' }).click();
  for (let i = 0; i < 30 && announcements.length < 2; i++) await wait(100);
  check(P('…then every student gets it'), announcements.length === 2 && announcements.every((a) => a.text === msg), JSON.stringify(announcements));
  const banner = student.getByRole('status').filter({ hasText: msg });
  await banner.waitFor({ timeout: 4000 }).catch(() => {});
  check(P('…shown as a banner on the student’s screen'), await banner.isVisible().catch(() => false));
  await student.screenshot({ path: path.join(OUT, `${lang}-5-student-banner.png`) });

  // 9. Remember (saved to class memory, never a name) and undo.
  const memo = EL ? 'Η τάξη δυσκολεύεται με τα διανύσματα' : 'This class struggles with vectors';
  plan(/θυμήσου|remember/i, { steps: [{ kind: 'remember', text: memo }] });
  await say(EL ? 'θυμήσου ότι η τάξη δυσκολεύεται με τα διανύσματα' : 'remember that this class struggles with vectors');
  tt = await untilToast(EL ? /Θα το θυμάμαι/ : /I’ll remember that/);
  const mem = await (await fetch(`${API}/api/memory`, { headers: { cookie: `${cName}=${cValue}`, origin: BASE } })).json();
  const saved = (mem.items || []).find((i) => i.text === memo);
  check(P('remember: saved to class memory'), (EL ? /Θα το θυμάμαι/ : /I’ll remember that/).test(tt) && !!saved && saved.kind === 'misconception', saved ? saved.kind : one(tt));
  await undo();
  const mem2 = await (await fetch(`${API}/api/memory`, { headers: { cookie: `${cName}=${cValue}`, origin: BASE } })).json();
  check(P('…undo forgets it'), !(mem2.items || []).some((i) => i.text === memo));

  // 10. A point in the lesson notes.
  const note = EL ? 'Αυτό θα πέσει στις εξετάσεις' : 'This will be in the exam';
  plan(/σημείωσε|note that/i, { steps: [{ kind: 'add_note', text: note }] });
  await say(EL ? 'σημείωσε ότι αυτό θα πέσει στις εξετάσεις' : 'note that this will be in the exam');
  st = await until((s) => (s.liveNotes?.doc.sections || []).some((sec) => sec.points.includes(note)));
  check(P('add_note: added to the lesson notes'), (st.liveNotes?.doc.sections || []).some((sec) => sec.points.includes(note)));

  // 11. A look-up: the card says what Lumina looked at, and the answer.
  const ans = EL ? 'Λάθος στην ερώτηση 2 έκαναν η Μαρία και ο Νίκος.' : 'Maria and Nick got question 2 wrong.';
  plan(/λάθος|wrong/i, { looked: ['quiz_results'], steps: [{ kind: 'answer', reply: ans }] });
  await say(EL ? 'ποιοι έκαναν λάθος στην ερώτηση 2' : 'who got question 2 wrong');
  tt = await untilToast(EL ? /Κοίταξα/ : /Looked at/);
  check(P('Look-up: the card shows what Lumina looked at and the answer'), (EL ? /Κοίταξα: τα αποτελέσματα του τεστ/ : /Looked at: quiz results/).test(tt) && tt.includes(ans), one(tt));
  await teacher.screenshot({ path: path.join(OUT, `${lang}-6-lookup.png`) });

  // 12. A table of values arrives as a formula (computed on the server).
  plan(/πίνακα τιμών|table of values/i, { steps: [{ kind: 'write_formula', text: 'x^2', latex: '\\begin{array}{c|ccccc} x & -2 & -1 & 0 & 1 & 2 \\\\ \\hline f(x) & 4 & 1 & 0 & 1 & 4 \\end{array}', label: EL ? 'Πίνακας τιμών: f(x) = x^2' : 'Table of values: f(x) = x^2' }] });
  await say(EL ? 'φτιάξε πίνακα τιμών για το x στο τετράγωνο' : 'make a table of values for x squared');
  st = await until((s) => pageOf(s).elements.some((e) => e.kind === 'math' && /array/.test(e.latex)));
  check(P('Table of values lands on the board as a formula'), pageOf(st).elements.some((e) => e.kind === 'math' && /array/.test(e.latex)));
  await wait(600);
  await teacher.screenshot({ path: path.join(OUT, `${lang}-7-table.png`) });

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
