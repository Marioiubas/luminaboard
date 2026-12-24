// Phase 24: learning intelligence. Real quiz answers from three students → Class learning panel
// (moves, concepts, per-student view, quick check), Lumina's class_mastery look-up, lesson replay,
// and a student's study plan.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.env.E2E_OUT, 'learning');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.E2E_URL;
const API = process.env.E2E_URL;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};
function join(code, role, extra) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${API.replace(/^http/, 'ws')}/ws?room=${code}`);
    const t = setTimeout(() => { ws.terminate(); reject(new Error('join timeout ' + role)); }, 8000);
    ws.on('open', () => ws.send(JSON.stringify({ type: 'room:join', roomCode: code, role, ...extra })));
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString());
      if (m.type === 'room:state') { clearTimeout(t); resolve({ ws, room: m.room }); }
    });
    ws.on('error', reject);
  });
}
const send = (ws, m) => ws.send(JSON.stringify(m));
// 1×1 PNG thumbnails, two colours, to tell frames apart.
const PNG_A = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_B = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

(async () => {
  const res = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Ορμή και κρούσεις', subject: 'Φυσική', background: 'white', language: 'el' }) });
  const { room, teacherToken } = await res.json();
  const code = room.code;

  // Unauthorised access is refused.
  const anon = await fetch(`${API}/api/rooms/${code}/learning`);
  check('class learning needs the teacher', anon.status === 403, String(anon.status));

  const { ws: tws, room: r0 } = await join(code, 'teacher', { teacherToken, clientId: 'teacher-probe', name: 'Teacher' });
  const t0 = Date.now() - 20 * 60 * 1000;
  send(tws, { type: 'listener:transcript_add', segment: { id: 's1', timestamp: t0 + 60_000, speaker: 'teacher', text: 'Σήμερα μιλάμε για την ορμή, p = m υ.', pageId: r0.currentPageId, tags: [] } });
  send(tws, { type: 'listener:transcript_add', segment: { id: 's2', timestamp: t0 + 588_000, speaker: 'teacher', text: 'Στις πλαστικές κρούσεις τα σώματα κινούνται μαζί.', pageId: r0.currentPageId, tags: [] } });
  send(tws, { type: 'snapshot:create', snapshot: { id: 'snap-a', pageId: r0.currentPageId, pageTitle: 'Ορμή', label: 'Ορμή', timestamp: t0 + 120_000, thumbnailDataUrl: PNG_A, background: 'white', elements: [] } });
  send(tws, { type: 'snapshot:create', snapshot: { id: 'snap-b', pageId: r0.currentPageId, pageTitle: 'Κρούσεις', label: 'Κρούσεις', timestamp: t0 + 590_000, thumbnailDataUrl: PNG_B, background: 'white', elements: [] } });
  const quiz = {
    id: 'quiz-p24', kind: 'quiz', title: 'Γρήγορο τεστ: Ορμή', createdAt: Date.now(), providerUsed: 'test', liveOnStudents: true, sourceSummary: '', revealed: false,
    questions: [
      { id: 'q1', prompt: 'Τι είναι η ορμή;', topic: 'Ορμή', type: 'mcq', options: ['m υ', 'm α', 'F t', 'm g'], correctIndex: 0, explanation: '' },
      { id: 'q2', prompt: 'Η ορμή είναι μέγεθος…', topic: 'Ορμή', type: 'mcq', options: ['διανυσματικό', 'μονόμετρο'], correctIndex: 0, explanation: '' },
      { id: 'q3', prompt: 'Σε πλαστική κρούση διατηρείται…', topic: 'Κρούσεις', type: 'mcq', options: ['η ορμή', 'η κινητική ενέργεια'], correctIndex: 0, explanation: '' },
      { id: 'q4', prompt: 'Μετά από πλαστική κρούση τα σώματα…', topic: 'Κρούσεις', type: 'mcq', options: ['κινούνται μαζί', 'ακινητούν'], correctIndex: 0, explanation: '' },
    ],
  };
  send(tws, { type: 'ai:publish_artifact', artifact: quiz });
  await wait(600);
  // Μαρία knows it all; Νίκος and Ελένη miss collisions; Νίκος also misses momentum.
  const answers = { 'Μαρία': [0, 0, 0, 0], 'Νίκος': [1, 1, 1, 1], 'Ελένη': [0, 0, 1, 1] };
  for (const [name, a] of Object.entries(answers)) {
    const { ws } = await join(code, 'student', { clientId: `st-${name}`, name });
    send(ws, { type: 'quiz:submit', artifactId: quiz.id, answers: a });
    await wait(300);
    ws.close();
  }
  await wait(500);
  tws.close();

  const api = await fetch(`${API}/api/rooms/${code}/learning`, { headers: { 'x-teacher-token': teacherToken } });
  const body = await api.json();
  const rep = body.report;
  const coll = rep && rep.concepts.find((c) => c.conceptId === 'p.collisions');
  check('report: collisions — Νίκος and Ελένη struggling, Μαρία not (2/2 is promising, not yet proof)', coll && coll.struggling.sort().join(',') === 'Ελένη,Νίκος' && [...coll.secure, ...coll.developing].join(',') === 'Μαρία', JSON.stringify(coll && { s: coll.struggling, ok: coll.secure }));
  check('report: suggests a move with a Greek reason', rep && rep.moves.length > 0 && /[α-ω]/.test(rep.moves[0].reason), rep && rep.moves.map((m) => m.kind).join(','));

  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR' });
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
  await wait(600);

  const openMenuItem = async (testid) => {
    if (!(await teacher.locator(`[data-testid="${testid}"]`).isVisible().catch(() => false))) {
      const trigger = teacher.locator('button', { has: teacher.locator('svg') }).filter({ hasText: /^(Τάξη|Class)\d*$/ }).first();
      await trigger.click();
      await wait(300);
    }
    await teacher.locator(`[data-testid="${testid}"]`).click();
  };
  try {
    await openMenuItem('open-class-learning');
  } catch (e) {
    check('menu opens Class learning', false, e.message.slice(0, 120));
  }
  await teacher.waitForSelector('[data-testid="class-learning"] [data-testid="concept-row"]', { timeout: 8000 }).catch(() => {});
  const rows = await teacher.locator('[data-testid="concept-row"]').count();
  const movesN = await teacher.locator('[data-testid="teaching-move"]').count();
  check('panel lists concepts and suggested moves', rows >= 2 && movesN >= 1, `${rows} concepts, ${movesN} moves`);
  const panelText = await teacher.locator('[data-testid="class-learning"]').innerText();
  check('panel is in Greek with concept names', /Κρούσεις/.test(panelText) && /Ορμή/.test(panelText) && /δυσκολεύονται/i.test(panelText), panelText.slice(0, 160).replace(/\n/g, ' | '));
  await teacher.locator('[data-testid="learning-student"]', { hasText: 'Νίκος' }).click();
  const sm = await teacher.locator('[data-testid="student-mastery"]').innerText().catch(() => '');
  check('per-student view shows Νίκος’ concepts', /Νίκος/.test(sm) && /Ορμή/.test(sm), sm.replace(/\n/g, ' | ').slice(0, 120));
  await teacher.screenshot({ path: path.join(OUT, 'class-learning.png') });
  const qc = teacher.locator('[data-testid="move-quick-check"]').first();
  if (await qc.count()) {
    await qc.click();
    await wait(1200);
    const toasts = await teacher.locator('body').innerText();
    check('quick check starts Lumina’s quiz flow on that topic', /γρήγορο τεστ|Γρήγορος έλεγχος|Στείλε|τεστ/i.test(toasts) && (await teacher.locator('[data-testid="class-learning"]').count()) === 0);
  } else check('quick check button', false);

  // Lesson replay
  await teacher.keyboard.press('Escape');
  await wait(300);
  try {
    await openMenuItem('open-lesson-replay');
  } catch (e) {
    check('menu opens Lesson replay', false, e.message.slice(0, 120));
  }
  await teacher.waitForSelector('[data-testid="lesson-replay"]', { timeout: 5000 }).catch(() => {});
  const chapters = await teacher.locator('[data-testid="replay-chapter"]').allInnerTexts();
  check('replay shows a chapter per slide', chapters.length === 2 && /Ορμή/.test(chapters[0]) && /Κρούσεις/.test(chapters[1]), chapters.join(' | '));
  await teacher.locator('[data-testid="replay-chapter"]').nth(1).click();
  await wait(300);
  const frame = await teacher.locator('[data-testid="replay-frame"]').getAttribute('data-snapshot');
  const caps = await teacher.locator('[data-testid="replay-captions"]').innerText().catch(() => '');
  check('jumping to «Κρούσεις» shows that board and what was said', frame === 'snap-b' && /πλαστικές κρούσεις/.test(caps), `${frame} / ${caps}`);
  const before = await teacher.locator('[data-testid="replay-clock"]').innerText();
  await teacher.locator('[data-testid="replay-chapter"]').nth(0).click();
  await teacher.locator('[data-testid="replay-play"]').click();
  await wait(1500);
  const after = await teacher.locator('[data-testid="replay-clock"]').innerText();
  check('play advances the lesson clock', before !== after && after.split(' / ')[0] !== '2:00', `${before} → ${after}`);
  await teacher.screenshot({ path: path.join(OUT, 'replay.png') });
  await teacher.keyboard.press('Escape');

  // Study plan
  const sp = await (await fetch(`${API}/api/study-spaces`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Φυσική Γ', subject: 'Φυσική', studentName: 'Μαρία' }) })).json();
  const space = sp.studySpace;
  const now = Date.now();
  const gap = (id, topic) => ({ id, topic, description: '', source: 'missed_question', status: 'open', attempts: 1, createdAt: now });
  const card = (id, topic, confidence) => ({ id, topic, front: topic, back: '', confidence, reviewCount: 1, lastReviewedAt: now, nextReviewAt: now - 1000 });
  const put = await fetch(`${API}/api/study-spaces/${space.id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    gaps: [gap('g1', 'Ορμή'), gap('g2', 'Ορμή'), gap('g3', 'Κρούσεις'), gap('g4', 'Κρούσεις')],
    flashcards: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => card(`c${i}`, 'Παράγωγοι', 'easy')),
  }) });
  check('study space updated', put.ok, String(put.status));
  const plan = await (await fetch(`${API}/api/study-spaces/${space.id}/plan?days=7&minutes=30&lang=el`)).json();
  check('plan API: momentum before collisions, derivatives left out', plan.plan.focus.map((f) => f.conceptId).join(',') === 'p.momentum,p.collisions', plan.plan.focus.map((f) => f.conceptId).join(','));
  const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR' });
  await sctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const student = await sctx.newPage();
  student.on('pageerror', (e) => errors.push('study ' + e.message));
  await student.goto(`${BASE}/?view=study&id=${space.id}`);
  await student.waitForSelector('[data-testid="lab-tab-plan"]', { timeout: 15000 });
  await student.locator('[data-testid="lab-tab-plan"]').click();
  await student.waitForSelector('[data-testid="plan-day"]', { timeout: 8000 }).catch(() => {});
  const days = await student.locator('[data-testid="plan-day"]').count();
  const firstDay = await student.locator('[data-testid="plan-day"]').first().innerText().catch(() => '');
  check('Plan tab: 7 days, today starts with flashcards and momentum', days === 7 && /Σήμερα/.test(firstDay) && /κάρτ/.test(firstDay) && /Ορμή/.test(firstDay), firstDay.replace(/\n/g, ' | '));
  const mastery = await student.locator('[data-testid="plan-mastery"]').allInnerTexts();
  check('Plan tab shows what she knows (derivatives secure)', mastery.some((m) => /Παράγωγοι/.test(m)) && (await student.locator('[data-testid="plan-mastery"][data-level="secure"]').count()) === 1, mastery.join(' | ').replace(/\n/g, ' '));
  await student.locator('[data-testid="plan-minutes"]').selectOption('15');
  await wait(800);
  const mins = await student.locator('[data-testid="plan-day"]').allInnerTexts();
  check('a smaller daily budget reshapes the plan', mins.every((d) => { const m = d.match(/(\d+) λεπ/); return !m || Number(m[1]) <= 15; }), mins.map((d) => (d.match(/(\d+) λεπ/) || [])[1]).join(','));
  await student.screenshot({ path: path.join(OUT, 'plan.png') });

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\nFAILED ${failed.length}/${results.length}` : `\nALL PASS (${results.length})`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
