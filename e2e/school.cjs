// Phase 25: institutional readiness. Offline drawing journal (survives closing the tab), school
// organizations and roles, privacy export / account deletion, Moodle XML export, School & privacy UI.
const { chromium } = require('playwright');
const WebSocket = require('ws');
const path = require('path');
const fs = require('fs');
const OUT = path.join(process.env.E2E_OUT, 'school');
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
async function probe(code, token) {
  const { ws, room } = await join(code, 'teacher', { teacherToken: token, clientId: 'probe-' + Math.random(), name: 'Probe' });
  ws.close();
  return room;
}
const send = (ws, m) => ws.send(JSON.stringify(m));
const stamp = Date.now().toString(36);

class Account {
  constructor(name) {
    this.name = name;
    this.email = `${name.toLowerCase()}-${stamp}@school-${stamp}.gr`;
    this.cookie = '';
  }
  async req(url, init = {}) {
    const res = await fetch(API + url, {
      ...init,
      headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { cookie: this.cookie } : {}), 'x-lumina-lang': 'el', ...(init.headers || {}) },
    });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return res;
  }
  async register() {
    const res = await this.req('/api/auth/register', { method: 'POST', body: JSON.stringify({ email: this.email, name: this.name, password: 'correct horse 1', role: 'teacher' }) });
    const data = await res.json();
    this.id = data.user && data.user.id;
    return res.status;
  }
  json(url, init) {
    return this.req(url, init).then(async (r) => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  }
}

(async () => {
  // ------------------------------------------------------------------ schools & roles (API)
  const maria = new Account('Maria');
  const nikos = new Account('Nikos');
  const eleni = new Account('Eleni');
  for (const a of [maria, nikos, eleni]) await a.register();
  check('three teacher accounts registered', Boolean(maria.id && nikos.id && eleni.id));

  const created = await maria.json('/api/orgs', { method: 'POST', body: JSON.stringify({ name: '1ο ΓΕΛ Δοκιμών' }) });
  const org = created.body.org;
  check('owner creates a school and gets an invite code', created.status === 201 && org && org.role === 'owner' && /^[A-Z2-9]{10}$/.test(org.inviteCode || ''), JSON.stringify(created.body).slice(0, 120));
  const bad = await nikos.json('/api/orgs/join', { method: 'POST', body: JSON.stringify({ inviteCode: 'NOPE' }) });
  check('a wrong invite code is refused, in Greek', bad.status === 404 && /δεν είναι έγκυρος/.test(bad.body.error || ''), bad.body.error);
  const j1 = await nikos.json('/api/orgs/join', { method: 'POST', body: JSON.stringify({ inviteCode: org.inviteCode }) });
  await eleni.json('/api/orgs/join', { method: 'POST', body: JSON.stringify({ inviteCode: org.inviteCode.toLowerCase() }) });
  check('colleagues join as teachers and see no invite code or emails', j1.status === 200 && j1.body.org.role === 'teacher' && !j1.body.org.inviteCode && j1.body.org.members.every((m) => !m.email));
  const ovT = await nikos.json(`/api/orgs/${org.id}/overview`);
  check('a teacher cannot see the overview', ovT.status === 403);
  const promote = await maria.json(`/api/orgs/${org.id}/members/${nikos.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  check('owner makes Nikos an admin', promote.status === 200 && promote.body.org.members.find((m) => m.userId === nikos.id).role === 'admin');
  const demote = await nikos.json(`/api/orgs/${org.id}/members/${maria.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'teacher' }) });
  check('an admin cannot demote the owner', demote.status === 403);
  const lastOwner = await maria.json(`/api/orgs/${org.id}/members/${maria.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'admin' }) });
  check('the last owner cannot step down', lastOwner.status === 409);
  const rot = await nikos.json(`/api/orgs/${org.id}/invite/rotate`, { method: 'POST' });
  check('admin rotates the invite code', rot.status === 200 && rot.body.org.inviteCode !== org.inviteCode);
  const set = await nikos.json(`/api/orgs/${org.id}`, { method: 'PATCH', body: JSON.stringify({ settings: { retentionDays: 90 } }) });
  check('admin sets 90-day retention', set.status === 200 && set.body.org.settings.retentionDays === 90);

  // Shared memory: the school's teachers now share one memory regardless of their email domain.
  const mem = await nikos.json('/api/memory');
  check('school memory is shared under the school name', mem.status === 200 && mem.body.shared === true && mem.body.schoolLabel === '1ο ΓΕΛ Δοκιμών', JSON.stringify({ s: mem.body.shared, l: mem.body.schoolLabel }));

  // A room owned by Maria, used by the overview and the export.
  const mr = await maria.json('/api/rooms', { method: 'POST', body: JSON.stringify({ title: 'Κινηματική', subject: 'Φυσική', language: 'el' }) });
  const mariaRoom = mr.body.room.code;
  const ov = await nikos.json(`/api/orgs/${org.id}/overview`);
  check('admin overview has counts only', ov.status === 200 && ov.body.overview.teachers === 3 && ov.body.overview.classrooms >= 1 && !JSON.stringify(ov.body).includes('Maria'), JSON.stringify(ov.body));

  // ------------------------------------------------------------------ privacy
  const ex = await maria.req('/api/privacy/export');
  const exText = await ex.text();
  let exData = {};
  try { exData = JSON.parse(exText); } catch {}
  check('export downloads my account, classrooms and school', ex.status === 200 && /attachment/.test(ex.headers.get('content-disposition') || '') && exData.account && exData.account.email === maria.email && (exData.rooms || []).some((r) => r.code === mariaRoom) && exData.school && exData.school.name === '1ο ΓΕΛ Δοκιμών');
  check('export holds no secrets', !/password|teacherToken|teacher_token|shareToken|lumina_session/i.test(exText));
  const anonEx = await fetch(API + '/api/privacy/export');
  check('export needs sign-in', anonEx.status === 401);
  const wrong = await eleni.json('/api/privacy/account', { method: 'DELETE', body: JSON.stringify({ confirmEmail: 'someone@else.gr' }) });
  check('deletion needs the right email', wrong.status === 400);
  const sole = await maria.json('/api/privacy/account', { method: 'DELETE', body: JSON.stringify({ confirmEmail: maria.email }) });
  check('the only owner of a school with members cannot delete their account', sole.status === 409 && /μόνος κάτοχος/.test(sole.body.error || ''), sole.body.error);
  const er = await eleni.json('/api/rooms', { method: 'POST', body: JSON.stringify({ title: 'Παράγωγοι', subject: 'Μαθηματικά', language: 'el' }) });
  const eleniRoom = er.body.room.code;
  const del = await eleni.json('/api/privacy/account', { method: 'DELETE', body: JSON.stringify({ confirmEmail: eleni.email.toUpperCase() }) });
  const me = await eleni.json('/api/auth/me');
  const gone = await fetch(`${API}/api/rooms/${eleniRoom}`);
  const left = await maria.json('/api/orgs/mine');
  check('account deletion removes the account, its classrooms and its school membership', del.status === 200 && !me.body.user && gone.status === 404 && left.body.org.members.length === 2, JSON.stringify({ d: del.status, me: Boolean(me.body.user), room: gone.status, m: left.body.org && left.body.org.members.length }));

  // ------------------------------------------------------------------ Moodle export
  const mres = await fetch(`${API}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Φυσική Β΄ — Ορμή', subject: 'Φυσική', language: 'el' }) });
  const { room, teacherToken } = await mres.json();
  const code = room.code;
  const empty = await fetch(`${API}/api/rooms/${code}/export-moodle`, { headers: { 'x-teacher-token': teacherToken, 'x-lumina-lang': 'el' } });
  check('Moodle export says when there is nothing to export', empty.status === 404);
  const { ws: tws } = await join(code, 'teacher', { teacherToken, clientId: 'teacher-probe', name: 'Teacher' });
  send(tws, { type: 'ai:publish_artifact', artifact: {
    id: 'quiz-p25', kind: 'quiz', title: 'Ορμή', createdAt: Date.now(), providerUsed: 'test', liveOnStudents: false, sourceSummary: '', revealed: false,
    questions: [
      { id: 'q1', prompt: 'Η ορμή είναι $p = m\\upsilon$. Είναι διάνυσμα;', type: 'tf', options: ['Σωστό', 'Λάθος'], correctIndex: 0, explanation: '' },
      { id: 'q2', prompt: 'Μονάδα ορμής;', type: 'mcq', options: ['kg·m/s', 'N', 'J'], correctIndex: 0, explanation: 'p = m υ' },
    ],
  } });
  await wait(500);
  tws.close();
  const anonM = await fetch(`${API}/api/rooms/${code}/export-moodle`);
  check('Moodle export is teacher-only', anonM.status === 403);
  const mx = await fetch(`${API}/api/rooms/${code}/export-moodle`, { headers: { 'x-teacher-token': teacherToken } });
  const xml = await mx.text();
  check('Moodle export: XML with a true/false and a multiple-choice question', mx.status === 200 && mx.headers.get('x-question-count') === '2' && /<question type="truefalse">/.test(xml) && /<question type="multichoice">/.test(xml) && /\\\(p = m\\upsilon\\\)/.test(xml), mx.headers.get('x-question-count'));

  // ------------------------------------------------------------------ offline journal (browser)
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'el-GR' });
  await ctx.addInitScript(([c, tok]) => {
    sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
    localStorage.setItem('luminaboard:teacher-checklist-dismissed', '1');
    localStorage.setItem('luminaboard:tour-seen:live-walkthrough-v1', '1');
    localStorage.setItem('lumina.lang', 'el');
  }, [code, teacherToken]);
  let page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/?role=teacher&room=${code}`);
  await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(800);
  const before = await probe(code, teacherToken);
  const countEls = (st) => st.pages.find((p) => p.id === st.currentPageId).elements.length;
  const base = countEls(before);

  const draw = async (pg, x0, y0) => {
    const canvas = pg.locator('canvas').first();
    const box = await canvas.boundingBox();
    await pg.keyboard.press('p');
    await pg.mouse.move(box.x + x0, box.y + y0);
    await pg.mouse.down();
    for (let i = 1; i <= 12; i++) { await pg.mouse.move(box.x + x0 + i * 14, box.y + y0 + Math.sin(i) * 12); await wait(8); }
    await pg.mouse.up();
    await wait(200);
  };

  await ctx.setOffline(true);
  // The browser notices the dropped connection.
  let reconnecting = false;
  for (let i = 0; i < 40 && !reconnecting; i++) {
    reconnecting = /Επανασύνδεση|Reconnecting/.test(await page.locator('header').innerText().catch(() => ''));
    if (!reconnecting) await wait(250);
  }
  check('offline: the bar shows it is reconnecting', reconnecting);
  await draw(page, 300, 300);
  await draw(page, 300, 420);
  const pill = await page.locator('[data-testid="offline-changes"]').innerText().catch(() => '');
  check('offline: two strokes are kept on the device and counted', /2 αλλαγές σε αναμονή/.test(pill), pill);
  await page.screenshot({ path: path.join(OUT, 'offline-pill.png') });
  const stored = await page.evaluate((c) => Object.keys(localStorage).filter((k) => k.startsWith(`luminaboard:op-journal:${c}:teacher`)).map((k) => JSON.parse(localStorage.getItem(k)).entries.length), code);
  check('offline: the journal is in local storage', stored.length === 1 && stored[0] === 2, JSON.stringify(stored));
  const mid = await probe(code, teacherToken);
  check('offline: the server has not seen the strokes yet', countEls(mid) === base);

  // Close the tab while offline (a closed laptop lid), come back online, open the lesson again.
  await page.close();
  await ctx.setOffline(false);
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/?role=teacher&room=${code}`);
  await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(1500);
  const after = await probe(code, teacherToken);
  check('back online: the strokes drawn offline reach the server after reopening', countEls(after) === base + 2, `${countEls(after)} vs ${base + 2}`);
  const left2 = await page.evaluate((c) => Object.keys(localStorage).filter((k) => k.startsWith(`luminaboard:op-journal:${c}:teacher`)).length, code);
  check('back online: the journal is cleared and the pill is gone', left2 === 0 && (await page.locator('[data-testid="offline-changes"]').count()) === 0);
  // Replaying is safe: reloading again does not duplicate anything.
  await page.reload();
  await page.waitForSelector('[aria-label="Εργαλεία πίνακα"]', { timeout: 15000 });
  await wait(1000);
  check('no duplicates after another reload', countEls(await probe(code, teacherToken)) === base + 2);

  // Short drop without closing the tab.
  await ctx.setOffline(true);
  for (let i = 0; i < 40; i++) {
    if (/Επανασύνδεση|Reconnecting/.test(await page.locator('header').innerText().catch(() => ''))) break;
    await wait(250);
  }
  await draw(page, 600, 300);
  await ctx.setOffline(false);
  let synced = false;
  for (let i = 0; i < 40 && !synced; i++) {
    synced = countEls(await probe(code, teacherToken)) === base + 3;
    if (!synced) await wait(500);
  }
  check('a short drop: the stroke is sent when the connection returns', synced);

  // ------------------------------------------------------------------ School & privacy UI
  const uctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'el-GR' });
  const [cname, cval] = maria.cookie.split('=');
  await uctx.addCookies([{ name: cname, value: cval, domain: 'localhost', path: '/' }]);
  await uctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const lp = await uctx.newPage();
  lp.on('pageerror', (e) => errors.push(e.message));
  await lp.goto(BASE + '/');
  await lp.waitForSelector('header', { timeout: 15000 });
  await wait(1200);
  await lp.locator('header button', { hasText: 'Maria' }).first().click();
  await lp.locator('[data-testid="open-school-privacy"]').click();
  await lp.waitForSelector('[data-testid="org-view"]', { timeout: 8000 }).catch(() => {});
  const title = await lp.locator('[data-testid="org-title"]').innerText().catch(() => '');
  const code2 = await lp.locator('[data-testid="org-invite-code"]').innerText().catch(() => '');
  const membersN = await lp.locator('[data-testid="org-member"]').count();
  const ovText = await lp.locator('[data-testid="org-overview"]').innerText().catch(() => '');
  check('School tab: name, invite code, members and counts, in Greek', title === '1ο ΓΕΛ Δοκιμών' && code2.length === 10 && membersN === 2 && /καθηγητές/.test(ovText), `${title} ${code2} ${membersN} ${ovText.replace(/\n/g, ' ')}`);
  await lp.screenshot({ path: path.join(OUT, 'school.png') });
  await lp.locator('[data-testid="tab-privacy"]').click();
  const delDisabled = await lp.locator('[data-testid="privacy-delete"]').isDisabled();
  await lp.locator('[data-testid="privacy-confirm-email"]').fill(maria.email);
  const delEnabled = !(await lp.locator('[data-testid="privacy-delete"]').isDisabled());
  check('Privacy tab: download link, delete stays locked until the email is typed', (await lp.locator('[data-testid="privacy-export"]').count()) === 1 && delDisabled && delEnabled);
  await lp.screenshot({ path: path.join(OUT, 'privacy.png') });

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
