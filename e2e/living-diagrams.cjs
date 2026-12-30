// Phase 23: living diagrams. Plot a formula (linked graph), move its slider, edit the formula,
// and change/animate numbers by voice through the realtime tool path (stand-in for Gemini Live).
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.env.E2E_OUT, 'living-diagrams');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
let TOKEN = null;
function joinTeacher(code) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => { ws.terminate(); reject(new Error('join timeout')); }, 6000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role: 'teacher', teacherToken: TOKEN, clientId: 'probe-' + Math.random().toString(36).slice(2), name: 'Probe' })));
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { clearTimeout(t); resolve({ ws, room: m.room }); }
    });
    ws.on('error', reject);
  });
}
async function state(code) {
  const { ws, room } = await joinTeacher(code);
  ws.close();
  return room;
}
const page0 = (room) => room.pages.find((p) => p.id === room.currentPageId);

const { WebSocketServer } = require('ws');
const gem = { conns: [], got: [] };
const wss = new WebSocketServer({ port: Number(process.env.E2E_LIVE_PORT) });
wss.on('connection', (ws) => { gem.conns.push(ws); ws.on('message', (d) => gem.got.push(JSON.parse(String(d)))); });
const say = (m) => gem.conns[gem.conns.length - 1].send(JSON.stringify(m));
const resp = (id) => gem.got.filter((m) => m.toolResponse).flatMap((m) => m.toolResponse.functionResponses).find((r) => r.id === id);
async function response(id, ms = 12000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const r = resp(id); if (r) return r; await wait(50); }
  return null;
}
async function until(pred, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const hit = gem.got.find(pred); if (hit) return hit; await wait(50); }
  return null;
}

(async () => {
  const lang = 'el';
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'P23 living', subject: 'Μαθηματικά', background: 'white', language: lang }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;
  TOKEN = teacherToken;
  // A formula in the middle of the slide.
  const { ws: tws, room: r0 } = await joinTeacher(code);
  tws.send(JSON.stringify({ type: 'board:element_add', pageId: r0.currentPageId, element: { id: 'math-p23', kind: 'math', x: 700, y: 420, latex: 'y = a x^{2}', color: '#1e293b', fontSize: 40, createdAt: Date.now() } }));
  await wait(500);
  tws.close();

  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR', permissions: ['microphone'] });
  await ctx.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', 'el');
  }, [code, teacherToken]);
  const teacher = await ctx.newPage();
  teacher.on('pageerror', (e) => errors.push(e.message));
  await teacher.goto(`${BASE}/?role=teacher&room=${code}`);
  await teacher.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(800);

  // Select the formula and plot it.
  await teacher.keyboard.press('v');
  const canvas = teacher.locator('canvas').first();
  const box = await canvas.boundingBox();
  const sx = box.width / 1600;
  await teacher.mouse.click(box.x + (700 + 60) * sx, box.y + (420 + 20) * sx);
  await wait(400);
  const plot = teacher.locator('[data-testid="plot-math"]');
  check('a selected «y = …» formula offers Plot', (await plot.count()) === 1);
  if (await plot.count()) await plot.click();
  await wait(800);
  let st = await state(code);
  let els = page0(st).elements;
  const graph = els.find((e) => e.kind === 'diagram');
  const math = els.find((e) => e.id === 'math-p23');
  check('Plot draws a graph with a slider for a', Boolean(graph && graph.spec.params && graph.spec.params[0].name === 'a'), graph && JSON.stringify(graph.spec.params));
  check('…and links the formula to it', Boolean(math && graph && math.drives === graph.id));
  await teacher.screenshot({ path: path.join(OUT, 'plotted.png') });

  // Select the graph: sliders appear; moving one changes the shared graph.
  const gx = box.x + (graph.x + graph.width / 2) * sx;
  const gy = box.y + (graph.y + graph.height / 2) * sx;
  await teacher.mouse.click(gx, gy);
  await wait(400);
  const panel = teacher.locator('[data-testid="live-diagram-controls"]');
  check('a selected live graph shows its sliders', (await panel.count()) === 1);
  const slider = teacher.locator('[data-testid="live-diagram-controls"] input[data-param="a"]');
  if (await slider.count()) {
    await slider.evaluate((el) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, '3');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }
  await wait(700);
  st = await state(code);
  let g2 = page0(st).elements.find((e) => e.id === graph.id);
  check('moving the slider redraws the graph for everyone (a = 3)', g2 && g2.spec.params[0].value === 3, g2 && JSON.stringify(g2.spec.params));
  check('…in place, same position', g2 && g2.x === graph.x && g2.y === graph.y);
  await teacher.screenshot({ path: path.join(OUT, 'slider.png') });

  // Editing the formula redraws the linked graph (keeping a = 3).
  const { ws: tw2, room: r2 } = await joinTeacher(code);
  tw2.close();
  await teacher.keyboard.press('Escape');
  await teacher.mouse.dblclick(box.x + (700 + 60) * sx, box.y + (420 + 20) * sx);
  await wait(600);
  const input = teacher.locator('textarea, input[type="text"]').filter({ hasText: '' });
  const ed = teacher.locator('[role="dialog"] textarea').first();
  if (await ed.count()) {
    await ed.fill('y = a x^{2} + b');
    await teacher.locator('[role="dialog"] button').filter({ hasText: /Ενημέρωση|Αποθήκευση|Update|Save|Τοποθέτηση/ }).last().click();
    await wait(800);
    st = await state(code);
    g2 = page0(st).elements.find((e) => e.id === graph.id);
    check('editing the formula redraws its graph, keeping a = 3 and adding b', g2 && g2.spec.curves[0].expr.includes('b') && g2.spec.params.find((p) => p.name === 'a')?.value === 3 && g2.spec.params.some((p) => p.name === 'b'), g2 && JSON.stringify(g2.spec));
  } else check('the formula editor opens on double-click', false);

  // Voice through the realtime path: set and animate.
  await teacher.keyboard.press('Escape');
  await teacher.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click();
  const setup = await until((m) => m.setup);
  check('realtime session declares set_parameter and animate_parameter', Boolean(setup && JSON.stringify(setup.setup.tools).includes('set_parameter') && JSON.stringify(setup.setup.tools).includes('animate_parameter')));
  say({ setupComplete: {} });
  const upd = await until((m) => m.clientContent && /settable: a=3/.test(JSON.stringify(m)), 8000);
  check('Lumina’s board update lists the settable numbers', Boolean(upd));
  say({ toolCall: { functionCalls: [{ id: 's1', name: 'set_parameter', args: { param: 'a', value: -2 } }] } });
  const r1 = await response('s1');
  st = await state(code);
  g2 = page0(st).elements.find((e) => e.id === graph.id);
  check('set_parameter by voice: a = −2, reported done', r1 && r1.response.status === 'done' && g2.spec.params.find((p) => p.name === 'a').value === -2, r1 && `${r1.response.status}: ${r1.response.summary}`);
  say({ toolCall: { functionCalls: [{ id: 'a1', name: 'animate_parameter', args: { param: 'b', from: 0, to: 4, seconds: 1 } }] } });
  const r2b = await response('a1');
  await wait(1800);
  st = await state(code);
  g2 = page0(st).elements.find((e) => e.id === graph.id);
  check('animate_parameter sweeps b to 4', r2b && r2b.response.status === 'done' && Math.abs(g2.spec.params.find((p) => p.name === 'b').value - 4) < 1e-9, r2b && `${r2b.response.status}; b=${g2.spec.params.find((p) => p.name === 'b')?.value}`);
  say({ toolCall: { functionCalls: [{ id: 'n1', name: 'set_parameter', args: { param: 'z', value: 1 } }] } });
  const r3 = await response('n1');
  check('an unknown number is reported honestly (nothing changed)', r3 && /Δεν υπάρχει/.test(r3.response.summary), r3 && `${r3.response.status}: ${r3.response.summary}`);
  await teacher.screenshot({ path: path.join(OUT, 'voice.png') });

  // Drawings worked out by the app: an atom by voice, its slider makes another element, and it is changed by voice too.
  say({ toolCall: { functionCalls: [{ id: 'p1', name: 'new_slide', args: {} }] } });
  await response('p1');
  await wait(600);
  say({ toolCall: { functionCalls: [{ id: 'd1', name: 'draw_diagram', args: { text: 'το άτομο του νατρίου' } }] } });
  const rd = await response('d1');
  await wait(900);
  const drawn = async (type) => page0(await state(code)).elements.find((e) => e.kind === 'diagram' && e.spec.type === type);
  let atom = await drawn('atom');
  check('«το άτομο του νατρίου» is drawn exactly, without the AI', Boolean(rd && rd.response.status === 'done' && atom && atom.spec.atoms[0].z === 11 && atom.style === 'clean' && /Νάτριο ₁₁Na/.test(rd.response.summary)), rd && `${rd.response.status}: ${rd.response.summary}`);
  await teacher.screenshot({ path: path.join(OUT, 'atom.png') });
  if (atom) {
    await teacher.keyboard.press('v');
    await teacher.mouse.click(box.x + (atom.x + atom.width / 2) * sx, box.y + (atom.y + atom.height / 2) * sx);
    await wait(500);
    const z = teacher.locator('[data-testid="live-diagram-controls"] input[data-param="z"]');
    check('the selected atom shows a slider for its atomic number', (await z.count()) === 1);
    if (await z.count()) await z.evaluate((el) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '17');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await wait(800);
    atom = await drawn('atom');
    const names = JSON.stringify(atom.layout.prims);
    check('…moving it to 17 makes it chlorine, name and all', atom.spec.atoms[0].z === 17 && names.includes('Χλώριο') && !names.includes('Νάτριο') && names.includes('M(7)'));
    await teacher.screenshot({ path: path.join(OUT, 'atom-slider.png') });
    say({ toolCall: { functionCalls: [{ id: 's2', name: 'set_parameter', args: { param: 'ατομικός αριθμός', value: 20 } }] } });
    const rs = await response('s2');
    await wait(500);
    atom = await drawn('atom');
    check('…and by voice to calcium', rs && rs.response.status === 'done' && atom.spec.atoms[0].z === 20, rs && `${rs.response.status}: ${rs.response.summary}`);
    await teacher.keyboard.press('Escape');
  }
  say({ toolCall: { functionCalls: [{ id: 'd2', name: 'draw_diagram', args: { text: 'τη συνισταμένη δύο κάθετων δυνάμεων 3 και 4 νιούτον' } }, { id: 'd3', name: 'draw_diagram', args: { text: 'τον τριγωνομετρικό κύκλο στις 150 μοίρες' } }] } });
  await response('d2');
  await response('d3');
  await wait(900);
  const [forces, circle] = [await drawn('vectors'), await drawn('unitcircle')];
  check('two forces with their resultant, and the trigonometric circle, beside it', Boolean(forces && JSON.stringify(forces.layout.prims).includes('= 5') && circle && circle.spec.angle === 150));
  await teacher.screenshot({ path: path.join(OUT, 'exact.png') });

  // A conic, a lens and a tree of probabilities, each on a slide of its own, and the lens changed in words.
  const ask = async (id, name, args) => { say({ toolCall: { functionCalls: [{ id, name, args }] } }); const r = await response(id); await wait(700); return r; };
  await ask('e1', 'new_slide', {});
  await ask('e2', 'draw_diagram', { text: 'τον κύκλο με κέντρο (1,2) και ακτίνα 3' });
  const conic = await drawn('conic');
  check('the circle with its centre, and its equation under it', Boolean(conic && conic.spec.x === 1 && conic.spec.y === 2 && conic.spec.a === 3 && JSON.stringify(conic.layout.prims).includes('(x - 1)^2 + (y - 2)^2 = 9')));
  await teacher.screenshot({ path: path.join(OUT, 'conic.png') });
  await ask('e3', 'new_slide', {});
  await ask('e4', 'draw_diagram', { text: 'συγκλίνοντα φακό με εστιακή απόσταση 10 cm και αντικείμενο στα 30 cm' });
  const lens = await drawn('lens');
  check('the lens, with its image at 15 cm', Boolean(lens && lens.spec.p === 30 && JSON.stringify(lens.layout.prims).includes('q = 15')));
  await teacher.screenshot({ path: path.join(OUT, 'lens.png') });
  await ask('e5', 'new_slide', {});
  await ask('e6', 'draw_diagram', { text: 'το δέντρο πιθανοτήτων για κουτί με 3 κόκκινες και 2 μπλε μπάλες χωρίς επανατοποθέτηση' });
  const tree = await drawn('tree');
  check('the tree of two balls without replacement', Boolean(tree && !tree.spec.back && JSON.stringify(tree.layout.prims).includes('frac{3}{10}')));
  await teacher.screenshot({ path: path.join(OUT, 'tree.png') });
  // A triangle, and then more lines on the same one; a mirror; two bodies on a pulley.
  await ask('g1', 'new_slide', {});
  await ask('g2', 'draw_diagram', { text: 'τον εγγεγραμμένο κύκλο ενός τριγώνου με πλευρές 5, 6, 7' });
  await ask('g3', 'draw_diagram', { text: 'τις διαμέσους του τριγώνου' });
  const triangle = await drawn('triangle');
  check('a triangle with its circle, and the medians added to that one', Boolean(triangle && triangle.spec.a === 7 && triangle.spec.show.join() === 'incircle,medians'));
  await teacher.screenshot({ path: path.join(OUT, 'triangle.png') });
  await ask('g4', 'new_slide', {});
  await ask('g5', 'draw_diagram', { text: 'κοίλο κάτοπτρο με εστιακή απόσταση 10 και αντικείμενο στα 30' });
  const mirror = await drawn('mirror');
  check('the concave mirror, with its image at 15 cm', Boolean(mirror && JSON.stringify(mirror.layout.prims).includes('q = 15')));
  await teacher.screenshot({ path: path.join(OUT, 'mirror.png') });
  await ask('g6', 'new_slide', {});
  await ask('g7', 'draw_diagram', { text: 'μια τροχαλία με μάζες 3 και 5 κιλά' });
  const pulley = await drawn('pulley');
  check('two bodies on a pulley, with the acceleration', Boolean(pulley && pulley.spec.m2 === 5 && JSON.stringify(pulley.layout.prims).includes('2{,}5')));
  await teacher.screenshot({ path: path.join(OUT, 'pulley.png') });
  // Light into water, and then into glass; the field of two charges.
  await ask('h1', 'new_slide', {});
  await ask('h2', 'draw_diagram', { text: 'τη διάθλαση του φωτός από τον αέρα στο νερό' });
  const water = await drawn('refraction');
  await ask('h2b', 'set_parameter', { param: 'angle', change: 'double' });
  const steep = await drawn('refraction');
  check('«double it» without a number, held at the end of what the drawing can show', steep?.spec.angle === 85, JSON.stringify(steep?.spec));
  check('light refracted from air into water, at 32,1 degrees', Boolean(water && JSON.stringify(water.layout.prims).includes('32{,}1')));
  await teacher.screenshot({ path: path.join(OUT, 'refraction.png') });
  await ask('h3', 'new_slide', {});
  await ask('h4', 'draw_diagram', { text: 'τις δυναμικές γραμμές δύο αντίθετων φορτίων' });
  const lines = await drawn('field');
  check('the field lines of two opposite charges, with their arrows', Boolean(lines && lines.spec.q2 === -1 && lines.layout.prims.filter((p) => p.t === 'poly' && p.arrow).length > 8));
  await teacher.screenshot({ path: path.join(OUT, 'field.png') });

  // Figures of geometry; a number changed in words, without the AI.
  await ask('i1', 'new_slide', {});
  await ask('i2', 'draw_diagram', { text: 'έναν κύλινδρο με ακτίνα 3 και ύψος 5' });
  const solid = await drawn('figure');
  check('a cylinder with its volume, 45π', Boolean(solid && solid.spec.kind === 'cylinder' && JSON.stringify(solid.layout.prims).includes('45\\\\pi')), JSON.stringify(solid?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'cylinder.png') });
  await ask('i3', 'new_slide', {});
  await ask('i4', 'draw_diagram', { text: 'δύο κύκλους που τέμνονται' });
  const crossing = await drawn('figure');
  await teacher.screenshot({ path: path.join(OUT, 'circles.png') });
  check('its condition is typeset, not shown as code', Boolean(crossing && !crossing.layout.prims.some((p) => p.t === 'label' && / \$(?!.*\$)/.test(p.text))));
  await ask('i5', 'set_parameter', { param: 'διάκεντρος', value: 7 });
  const touching = await drawn('figure');
  check('two circles that cross, and then touch', Boolean(crossing?.spec.c === 4 && touching?.spec.c === 7 && JSON.stringify(touching.layout.prims).includes('Εφάπτονται εξωτερικά')), JSON.stringify([crossing?.spec, touching?.spec]));

  await ask('j1', 'new_slide', {});
  await ask('j2', 'draw_diagram', { text: 'όμοια τρίγωνα με λόγο 2' });
  const similar = await drawn('figure');
  check('similar triangles, with the ratio of their areas', Boolean(similar?.spec.k === 2 && JSON.stringify(similar.layout.prims).includes('^2 = 4')), JSON.stringify(similar?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'similar.png') });
  await ask('j3', 'new_slide', {});
  await ask('j4', 'draw_diagram', { text: 'τον προσθετικό νόμο των πιθανοτήτων' });
  await ask('j5', 'set_parameter', { param: 'P(A)', value: 0.6 });
  const sets = await drawn('figure');
  check('two events: P(A) is moved, and the union follows', Boolean(sets?.spec.a === 0.6 && JSON.stringify(sets.layout.prims).includes('0{,}8$')), JSON.stringify(sets?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'sets.png') });

  // The eye: brought near, its lens gets rounder; made too long, it is short-sighted.
  await ask('k1', 'new_slide', {});
  await ask('k2', 'draw_diagram', { text: 'το ανθρώπινο μάτι' });
  await ask('k3', 'set_parameter', { param: 'αντικείμενο', value: 25 });
  const eye = await drawn('model');
  check('the eye looks at something near, and still sees it sharply', Boolean(eye?.spec.a === 25 && JSON.stringify(eye.layout.prims).includes('62{,}8') && JSON.stringify(eye.layout.prims).includes('βλέπει καθαρά')), JSON.stringify(eye?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'eye.png') });
  await ask('k4', 'new_slide', {});
  await ask('k5', 'draw_diagram', { text: 'την αύξηση της ζήτησης' });
  const market = await drawn('model');
  check('demand rises: the new price and quantity, 25 and 70', Boolean(market?.spec.a === 120 && JSON.stringify(market.layout.prims).includes('P_E = 25') && JSON.stringify(market.layout.prims).includes('Q_E = 70')), JSON.stringify(market?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'market.png') });

  // Numbers that were said: a box plot, turned into a histogram; and the double helix.
  await ask('m1', 'new_slide', {});
  await ask('m2', 'draw_diagram', { text: 'θηκόγραμμα των 8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19' });
  const boxed = await drawn('stats');
  check('the box plot, with its quartiles', Boolean(boxed?.spec.kind === 'box' && JSON.stringify(boxed.layout.prims).includes('Q_1 = 11{,}5') && JSON.stringify(boxed.layout.prims).includes('Q_3 = 15{,}5')), JSON.stringify(boxed?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'box.png') });
  await ask('m3', 'new_slide', {});
  await ask('m4', 'draw_diagram', { text: 'ιστόγραμμα των 8, 10, 11, 12, 13, 14, 14, 15, 15, 16, 17, 19' });
  await ask('m5', 'set_parameter', { param: 'πλάτος', value: 4 });
  const histo = await drawn('stats');
  check('the histogram, its classes made wider', Boolean(histo?.spec.kind === 'histogram' && histo.spec.c === 4 && histo.layout.prims.filter((p) => p.t === 'rect').length === 3), JSON.stringify(histo?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'histogram.png') });
  await ask('m6', 'new_slide', {});
  await ask('m7', 'draw_diagram', { text: 'τη διπλή έλικα του DNA' });
  const helix = await drawn('model');
  check('the double helix, with 31 hydrogen bonds in 12 pairs', Boolean(helix?.spec.kind === 'dna' && JSON.stringify(helix.layout.prims).includes('31 δεσμοί')), JSON.stringify(helix?.spec));
  // What is said about it goes beside it, on the same slide: it makes room.
  const wasOn = page0(await state(code)).id;
  await ask('m8', 'write_on_board', { text: 'Το DNA αποτελείται από δύο πολυνουκλεοτιδικές αλυσίδες που σχηματίζουν δεξιόστροφη διπλή έλικα. Κάθε βάση ζευγαρώνει με τη συμπληρωματική της: η αδενίνη με τη θυμίνη και η γουανίνη με την κυτοσίνη. Οι δύο αλυσίδες είναι αντιπαράλληλες, γι’ αυτό το ένα άκρο λέγεται 5΄ και το άλλο 3΄.' });
  const after = page0(await state(code)), said = after.elements.find((e) => e.kind === 'text'), moved = after.elements.find((e) => e.kind === 'diagram');
  check('the words about a drawing stand beside it, on its slide', Boolean(after.id === wasOn && said && moved && said.x < 60 && moved.x >= 744 && moved.x + moved.width <= 1580), JSON.stringify([after.id === wasOn, said?.x, moved?.x, moved?.width]));
  await teacher.screenshot({ path: path.join(OUT, 'dna.png') });
  // An inclined plane, its friction taken away in words.
  await ask('m8a', 'new_slide', {});
  await ask('m8b', 'draw_diagram', { text: 'ένα κιβώτιο 5 κιλών σε κεκλιμένο επίπεδο 37 μοιρών με συντελεστή τριβής 0,2' });
  const plane = await drawn('model');
  check('a body on an inclined plane, with its acceleration', Boolean(plane?.spec.kind === 'slope' && plane.spec.a === 37 && plane.spec.b === 5 && plane.spec.c === 0.2 && JSON.stringify(plane.layout.prims).includes('4{,}42')), JSON.stringify(plane?.spec));
  await ask('m8c', 'set_parameter', { param: 'γωνία', value: 60 });
  const sixty = await drawn('model');
  check('its angle changed, still on the slide', Boolean(sixty?.spec.a === 60 && sixty.y + sixty.height <= 900), JSON.stringify([sixty?.spec, sixty?.y, sixty?.height]));
  await teacher.screenshot({ path: path.join(OUT, 'inclined-plane.png') });
  // The sky: the planets named, then their names hidden to ask the class.
  await ask('m8d', 'new_slide', {});
  await ask('m8e', 'draw_diagram', { text: 'το ηλιακό σύστημα' });
  const sky = await drawn('model');
  check('the solar system, every planet named', Boolean(sky?.spec.kind === 'solar' && ['Ερμής', 'Αφροδίτη', 'Γη', 'Άρης', 'Δίας', 'Κρόνος', 'Ουρανός', 'Ποσειδώνας'].every((n) => sky.layout.prims.some((p) => p.text === n))), JSON.stringify(sky?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'solar-system.png') });
  await ask('m8f', 'new_slide', {});
  await ask('m8g', 'draw_diagram', { text: 'μια τροφική αλυσίδα με πέντε οργανισμούς' });
  const food = await drawn('model');
  check('a food chain with as many organisms as were asked for', Boolean(food?.spec.kind === 'foodchain' && ['Γρασίδι', 'Ακρίδα', 'Βάτραχος', 'Φίδι', 'Αετός'].every((n) => food.layout.prims.some((p) => p.text === n))), JSON.stringify(food?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'food-chain.png') });
  await ask('m9', 'new_slide', {});
  await ask('m10', 'write_formula', { text: 'αξιοσημείωτες ταυτότητες' });
  check('the identities, from the app’s own list', Boolean(page0(await state(code)).elements.find((e) => e.kind === 'math' && e.latex.includes('aligned') && e.label === 'Αξιοσημείωτες ταυτότητες')));
  await teacher.screenshot({ path: path.join(OUT, 'identities.png') });

  // The cycles of nature, their bent arrows with a head; words in numbered steps, each on its own line and none cut.
  await ask('w1', 'new_slide', {});
  await ask('w2', 'draw_diagram', { text: 'τον κύκλο του νερού' });
  const cycle = await drawn('model');
  check('the water cycle, every stage named', Boolean(cycle?.spec.kind === 'water' && ['εξάτμιση', 'συμπύκνωση', 'διαπνοή', 'διήθηση', 'απορροή'].every((x) => JSON.stringify(cycle.layout.prims).includes(x))), JSON.stringify(cycle?.spec));
  const STAGES = '1) Εξάτμιση: ο ήλιος θερμαίνει τη θάλασσα και το νερό γίνεται υδρατμός. 2) Συμπύκνωση: οι υδρατμοί ψύχονται ψηλά και γίνονται σταγονίδια, τα σύννεφα. 3) Βροχή και χιόνι: οι σταγόνες μεγαλώνουν και πέφτουν στο έδαφος. 4) Απορροή: το νερό κυλά με τα ποτάμια πίσω στη θάλασσα. 5) Διήθηση: ένα μέρος του περνά στο έδαφος και γίνεται υπόγειο νερό. 6) Διαπνοή: τα φυτά δίνουν και αυτά υδρατμούς στην ατμόσφαιρα από τα φύλλα τους, όλο τον χρόνο.';
  await ask('w3', 'write_on_board', { text: STAGES });
  const staged = page0(await state(code)).elements.find((e) => e.kind === 'text'), wrote = staged?.text.split('\n') ?? [];
  check('its stages beside it: six numbered lines, whole to the last word', Boolean(staged && staged.x < 60 && wrote.filter((l) => /^\d\) /.test(l)).length === 6 && staged.text.endsWith('χρόνο.')), JSON.stringify([STAGES.length, staged?.x, wrote]));
  await teacher.screenshot({ path: path.join(OUT, 'water.png') });
  await ask('w4', 'new_slide', {});
  await ask('w5', 'draw_diagram', { text: 'κυκλικό δίσκο ακτίνας 4' });
  await ask('w6', 'set_parameter', { param: 'ακτίνα', value: 5 });
  const disc = await drawn('figure');
  check('the circle with its area, for the new radius', Boolean(disc?.spec.kind === 'disc' && JSON.stringify(disc.layout.prims).includes('25\\\\pi')), JSON.stringify(disc?.layout.prims.filter((p) => p.t === 'label').map((p) => p.text)));
  await teacher.screenshot({ path: path.join(OUT, 'disc.png') });

  // A system of the body, every part named; short remarks about it, said one by one, stay with it. A formula in a line keeps the line's letters.
  await ask('b1', 'new_slide', {});
  await ask('b2', 'draw_diagram', { text: 'το πεπτικό σύστημα του ανθρώπου με ονόματα' });
  const body = await drawn('model'), bodyOn = page0(await state(code)).id;
  check('the digestive system, every part named', Boolean(body?.spec.kind === 'digestive' && ['Στόμα', 'Οισοφάγος', 'Στομάχι', 'Συκώτι', 'Πάγκρεας', 'Λεπτό έντερο', 'Παχύ έντερο'].every((x) => JSON.stringify(body.layout.prims).includes(x))), JSON.stringify(body?.spec));
  await teacher.screenshot({ path: path.join(OUT, 'body.png') });
  await ask('b3', 'write_on_board', { text: 'Η πέψη ξεκινά στο στόμα με την αμυλάση.' });
  await ask('b4', 'write_on_board', { text: 'Στο στομάχι το οξύ έχει $pH = 2$ και η πεψίνη διασπά πρωτεΐνες.' });
  await ask('b5', 'write_on_board', { text: 'Στο λεπτό έντερο γίνεται η απορρόφηση.' });
  await wait(900);
  const told = page0(await state(code)), notes = told.elements.filter((e) => e.kind === 'text'), pic = told.elements.find((e) => e.kind === 'diagram');
  check('three short remarks stay on the slide of the drawing, none on it', Boolean(told.id === bodyOn && notes.length === 3 && pic && notes.every((n) => n.x + (n.width || 0) <= pic.x + 4 || n.y >= pic.y + pic.height - 4)), JSON.stringify([told.id === bodyOn, notes.map((n) => [n.x, n.y, n.width, n.fontSize, n.text]), pic && [pic.x, pic.y, pic.width, pic.height]]));
  await teacher.screenshot({ path: path.join(OUT, 'remarks.png') });

  // The names become numbers, for the class too; one is shown by its number, one by a tap, and an answer is checked.
  await ask('q1', 'new_slide', {});
  await ask('q2', 'draw_diagram', { text: 'το φυτικό κύτταρο' });
  const asker = await browser.newContext({ viewport: { width: 1200, height: 800 } }), pupil = await asker.newPage(), sent = [];
  pupil.on('websocket', (ws) => ws.on('framereceived', (f) => sent.push(String(f.payload))));
  await pupil.goto(`${BASE}/?role=student&room=${code}&name=Nikos`);
  await wait(2500);
  sent.length = 0;
  await ask('q3', 'name_parts', { naming: 'hide' });
  await wait(700);
  const quiz = await drawn('model'), heard = sent.join('\n');
  check('every name hidden behind a number', quiz?.names?.hidden.length >= 8, JSON.stringify(quiz?.names));
  check('the class is sent the numbers, not one hidden name', heard.includes('"t":"label"') && !quiz.names.hidden.some((n) => heard.includes(n)), quiz?.names?.hidden.filter((n) => heard.includes(n)).join(' | '));
  await teacher.screenshot({ path: path.join(OUT, 'names-hidden.png') });
  await pupil.screenshot({ path: path.join(OUT, 'names-hidden-student.png') });
  const [first, second] = quiz.names.hidden;
  await ask('q4', 'name_parts', { naming: 'check', text: '1', option: second });
  check('a wrong answer shows nothing', (await drawn('model')).names.hidden.length === quiz.names.hidden.length);
  await ask('q5', 'name_parts', { naming: 'check', text: '1', option: first });
  const right = await drawn('model');
  check('a right answer is shown, with a ring round the part', !right.names.hidden.includes(first) && right.names.lit === first && right.names.hidden.length === quiz.names.hidden.length - 1, JSON.stringify(right.names));
  await teacher.screenshot({ path: path.join(OUT, 'names-right.png') });
  // The panel of the drawing and a tap on a number on the board itself.
  const at = await teacher.evaluate(() => { const c = [...document.querySelectorAll('canvas')].map((x) => x.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height)[0]; return { x: c.x, y: c.y, s: c.width / 1600 }; });
  await teacher.keyboard.press('Escape');
  await teacher.keyboard.press('v');
  await teacher.mouse.click(at.x + (right.x + right.width / 2) * at.s, at.y + (right.y + 12) * at.s);
  await wait(500);
  await teacher.screenshot({ path: path.join(OUT, 'names-panel.png') });
  const namesPanel = teacher.locator('[data-testid="part-names"]');
  check('the panel has a button for every hidden number', (await namesPanel.locator('button.rounded-full').count()) === right.names.hidden.length, String(await namesPanel.count()));
  const covered = await teacher.evaluate(({ boxes, at }) => { const p = document.querySelector('[data-testid="live-diagram-controls"]').getBoundingClientRect(); return boxes.filter((b) => { const x = at.x + b.x * at.s, y = at.y + b.y * at.s; return x > p.left && x < p.right && y > p.top && y < p.bottom; }).length; }, {
    at,
    boxes: right.layout.prims.filter((p) => p.t === 'label' && right.names.hidden.includes(p.text)).map((p) => ({ x: right.x + (p.x * right.width) / right.layout.width, y: right.y + (p.y * right.width) / right.layout.width })),
  });
  check('the panel stands on none of the numbers', covered === 0, String(covered));
  await namesPanel.locator('button.rounded-full').first().click();
  await wait(500);
  const byHand = await drawn('model');
  check('the panel shows a name', byHand.names.hidden.length === right.names.hidden.length - 1, JSON.stringify(byHand.names));
  // The number of the vacuole, on the board itself: right of the cell, so its label starts at x.
  const target = right.layout.prims.find((p) => p.t === 'label' && /χυμοτόπιο/.test(p.text) && right.names.hidden.includes(p.text));
  await teacher.mouse.click(at.x + (right.x + ((target.x + 10) * right.width) / right.layout.width) * at.s, at.y + (right.y + (target.y * right.width) / right.layout.width) * at.s);
  await wait(500);
  const tapped = await drawn('model');
  check('a tap on a number of the board shows its name', !tapped.names.hidden.includes(target.text) && tapped.names.hidden.length === byHand.names.hidden.length - 1, JSON.stringify([target.text, tapped.names]));
  await teacher.screenshot({ path: path.join(OUT, 'names-tapped.png') });
  await ask('q6', 'name_parts', { naming: 'all' });
  check('and all of them come back', !((await drawn('model')).names?.hidden.length));
  await ask('q7', 'new_slide', {});
  await ask('q8', 'draw_diagram', { text: 'το αναπνευστικό σύστημα χωρίς ονόματα' });
  check('asked for without names, it comes with numbers', (await drawn('model'))?.names?.hidden.length >= 8, JSON.stringify((await drawn('model'))?.names));
  await asker.close();

  // A student sees the live graph.
  const sctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const student = await sctx.newPage();
  student.on('pageerror', (e) => errors.push('student ' + e.message));
  await student.goto(`${BASE}/?role=student&room=${code}&name=Maria`);
  await wait(3000);
  await student.screenshot({ path: path.join(OUT, 'student.png') });
  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  wss.close();
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\nFAILED ${failed.length}/${results.length}` : `\nALL PASS (${results.length})`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
