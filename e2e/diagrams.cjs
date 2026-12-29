// E2E: Voice commands ("Lumina, ...") with a simulated microphone.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');

const OUT = path.join(process.env.E2E_OUT, 'diagrams');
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
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Δυνάμεις', subject: 'Φυσική', background: 'white', language: 'el' }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  const diagrams = async () => { const st = await probeState(code); return st.pages.find((p) => p.id === st.currentPageId).elements.filter((e) => e.kind === 'diagram'); };

  // API: layout endpoint validates
  const bad = await fetch(`${API}/api/diagram/layout`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lumina-Lang': 'el' }, body: JSON.stringify({ spec: { type: 'nope' } }) });
  const badJson = await bad.json();
  check('layout rejects an invalid spec (Greek message)', bad.status === 400 && /έγκυρη/.test(badJson.error), badJson.error);
  const good = await (await fetch(`${API}/api/diagram/layout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spec: { type: 'circuit', parts: [{ kind: 'resistor', label: 'R' }] } }) })).json();
  check('layout lays out a valid spec', good.layout && good.layout.prims.length > 5);
  const ai = await (await fetch(`${API}/api/ai/diagram`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lumina-Lang': 'el' }, body: JSON.stringify({ request: 'γραφική παράσταση της y = x^2 - 1' }) })).json();
  check('formula plot without AI', ai.source === 'preset' && ai.spec?.type === 'graph', ai.source);
  const noai = await (await fetch(`${API}/api/ai/diagram`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Lumina-Lang': 'el' }, body: JSON.stringify({ request: 'τροχαλία με τριβή και δύο μάζες' }) })).json();
  check('no-AI request gets a Greek note', !noai.spec && /κλειδί AI/.test(noai.reply || ''), noai.reply);

  const browser = await chromium.launch();
  const errors = [];
  const tctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, locale: 'el-GR' });
  await tctx.addInitScript(([c, tok]) => { sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok); localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1'); localStorage.setItem('lumina.lang', 'el'); localStorage.setItem('lumina.speechLang', 'el-GR'); }, [code, teacherToken]);
  await tctx.addInitScript(FAKE_SPEECH);
  const teacher = await tctx.newPage();
  teacher.on('pageerror', (e) => errors.push(e.message));
  teacher.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(1000);

  // Insert → Διάγραμμα
  await teacher.getByRole('button', { name: 'Εισαγωγή', exact: true }).click();
  await teacher.getByRole('button', { name: 'Διάγραμμα', exact: true }).click();
  const dlg = teacher.getByRole('dialog', { name: 'Διάγραμμα' });
  check('Diagram window opens from Insert', await dlg.isVisible());
  await dlg.getByRole('button', { name: 'Σώμα σε κεκλιμένο επίπεδο' }).click();
  await wait(1200);
  check('preset shows a preview', (await dlg.getByTestId('diagram-preview').count()) === 1);
  await teacher.screenshot({ path: path.join(OUT, '01-modal-incline.png') });
  await dlg.getByRole('radio', { name: 'Καθαρό' }).click();
  await wait(600);
  await teacher.screenshot({ path: path.join(OUT, '02-modal-clean.png') });
  await dlg.getByRole('radio', { name: 'Σαν με το χέρι' }).click();
  await dlg.getByRole('button', { name: 'Προσθήκη στον πίνακα' }).click();
  await wait(800);
  check('modal closes', !(await dlg.isVisible()));
  let ds = await diagrams();
  check('diagram element on the board', ds.length === 1 && ds[0].style === 'sketch' && ds[0].spec.type === 'forces', JSON.stringify(ds.map((d) => d.spec.type)));
  await wait(800);
  await teacher.screenshot({ path: path.join(OUT, '03-board-incline.png') });

  // Double-click with Select opens "Change diagram"
  await teacher.keyboard.press('v');
  await wait(300);
  const canvas = teacher.locator('canvas').first();
  const box = await canvas.boundingBox();
  await teacher.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await wait(600);
  const edit = teacher.getByRole('dialog', { name: 'Διάγραμμα' });
  const opened = await edit.isVisible();
  check('double-click opens the diagram for changes', opened && /Αλλαγή διαγράμματος/.test(await edit.innerText()));
  if (opened) {
    await edit.getByRole('radio', { name: 'Καθαρό' }).click();
    await edit.getByRole('radio', { name: 'L' }).click();
    await edit.getByRole('button', { name: 'Ενημέρωση διαγράμματος' }).click();
    await wait(800);
    ds = await diagrams();
    check('update keeps the same element, new style and size', ds.length === 1 && ds[0].style === 'clean' && ds[0].width > 600, `${ds[0]?.style} ${ds[0]?.width}`);
  }

  // Voice
  await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  await teacher.getByRole('region', { name: 'Ζωντανό μάθημα' }).waitFor({ timeout: 5000 });
  await wait(600);
  const toasts = teacher.locator('[aria-label="Φωνητικές εντολές"]');
  const lastToastText = async () => (await toasts.locator(':scope > div').last().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const waitToast = async (re, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const t = await lastToastText(); if (re.test(t)) return t; await wait(100); } return await lastToastText(); };
  const say = (text) => teacher.evaluate((t) => window.__final(t), text);

  await say('Λούμινα, σχεδίασε ένα κύκλωμα με δύο αντιστάτες παράλληλα');
  let txt = await waitToast(/Σχεδιάστηκε/);
  check('voice: «σχεδίασε ένα κύκλωμα … παράλληλα» draws it', /Σχεδιάστηκε: Αντιστάτες παράλληλα/.test(txt), txt);
  await wait(800);
  ds = await diagrams();
  const circuit = ds.find((d) => d.spec.type === 'circuit');
  check('circuit diagram added', !!circuit && ds.length === 2);
  if (circuit) {
    const inc = ds.find((d) => d.spec.type === 'forces');
    const overlap = !(circuit.x > inc.x + inc.width || circuit.x + circuit.width < inc.x || circuit.y > inc.y + inc.height || circuit.y + circuit.height < inc.y);
    check('voice diagram placed in free space', !overlap, JSON.stringify({ c: [circuit.x, circuit.y, circuit.width, circuit.height], i: [inc.x, inc.y, inc.width, inc.height] }));
  }
  await teacher.screenshot({ path: path.join(OUT, '04-voice-circuit.png') });
  await toasts.getByRole('button', { name: 'Αναίρεση' }).last().click();
  await wait(700);
  ds = await diagrams();
  check('Undo removes the voice diagram', ds.length === 1);

  await say('Λούμινα, κάνε τη γραφική παράσταση της y = x² - 4');
  txt = await waitToast(/Σχεδίασα: y/);
  check('voice: «κάνε τη γραφική παράσταση της y = x² - 4», beside the drawing that is there', /Σχεδίασα: y/.test(txt) && !/δεν είχε χώρο/.test(txt), txt);
  await wait(1200);
  await teacher.screenshot({ path: path.join(OUT, '05-voice-graph.png') });
  await say('Λούμινα, σχεδίασε μια τροχαλία με τριβή και δύο μάζες');
  txt = await waitToast(/κλειδί AI/);
  check('voice without AI: friendly Greek note', /κλειδί AI/.test(txt), txt);

  // Student sees the diagrams
  const sctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'el-GR' });
  await sctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const student = await sctx.newPage();
  student.on('pageerror', (e) => errors.push('student ' + e.message));
  await student.goto(`${BASE}/?role=student&room=${code}&name=Μαρία`);
  await wait(3500);
  await student.screenshot({ path: path.join(OUT, '06-student.png') });

  check('no page errors', errors.length === 0, JSON.stringify(errors.slice(0, 5)));
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} FAILED` : `ALL PASS (${results.length})`);
  process.exit(failed ? 1 : 0);
})();
