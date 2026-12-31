// The audit of 31 December, on the screens: the timer's undo and pause, raised hands from a phone to
// the teacher's queue, the list of commands by voice, slides back by number, and a network that has
// no free place. No AI: every command is instant.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const { OUT, check: tell, run, onExit, startServer, sleep, WebSocket } = require('./lib.cjs');

const check = (name, ok, detail = '') => tell(Boolean(ok), name + (detail !== '' && !ok ? `  (${detail})` : ''));
const SPEECH = () => {
  const recs = [];
  class FakeRec {
    constructor() { this.running = false; this.finals = []; recs.push(this); }
    start() { this.running = true; setTimeout(() => this.onstart && this.onstart(), 10); }
    stop() { this.running = false; setTimeout(() => this.onend && this.onend(), 10); }
    abort() { this.stop(); }
  }
  window.webkitSpeechRecognition = FakeRec; window.SpeechRecognition = FakeRec;
  window.__listening = () => recs.some((x) => x.running);
  window.__final = (text) => {
    const r = recs.filter((x) => x.running).slice(-1)[0];
    r.finals.push(text);
    r.onresult({ resultIndex: r.finals.length - 1, results: r.finals.map((t) => Object.assign([{ transcript: t }], { isFinal: true })) });
  };
};

run(async () => {
  const out = process.env.E2E_OUT || path.join(OUT, 'timer-hands');
  fs.mkdirSync(out, { recursive: true });
  const server = await startServer(4192, { WS_MAX_PER_IP: '10' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Μάθημα', subject: 'Μαθηματικά', background: 'white', language: 'el' }) })).json();
  const until = async (find, ms = 8000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(60)) { const hit = await find(); if (hit) return hit; }
    return null;
  };
  /** Someone in the class without a screen. The teacher's probe also holds the present state. */
  const people = [];
  const join = (role, name) => new Promise((resolve, reject) => {
    const ws = new WebSocket(`${server.url.replace(/^http/, 'ws')}/ws`);
    const p = { ws, room: null, say: (m) => ws.send(JSON.stringify(m)) };
    people.push(p);
    ws.on('open', () => p.say({ type: 'room:join', roomCode: room.code, role, clientId: `probe-${name}`, name, teacherToken: role === 'teacher' ? teacherToken : undefined }));
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'room:state') { p.room = m.room; resolve(p); }
      if (m.type === 'timer:updated') p.room.classTimer = m.classTimer;
      if (m.type === 'presence:update') p.room.students = m.students;
      if (m.currentPageId && p.room) p.room.currentPageId = m.currentPageId;
      if (m.pages && p.room) p.room.pages = m.pages;
    });
    ws.on('error', reject);
  });
  onExit(() => people.forEach((p) => p.ws.terminate()));
  const probe = await join('teacher', 'Probe');
  const timer = () => probe.room.classTimer;

  const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  onExit(() => browser.close());
  const errors = [];
  const open = async (url, teacher, size) => {
    const context = await browser.newContext({ viewport: size, locale: 'el-GR', permissions: ['microphone'] });
    await context.addInitScript(([c, tok]) => {
      if (tok) sessionStorage.setItem(`luminaboard:teacher-token:${c}`, tok);
      for (const [k, v] of [['luminaboard:teacher-checklist-dismissed', '1'], ['luminaboard:tour-seen:live-walkthrough-v1', '1'], ['lumina.lang', 'el'], ['lumina.speechLang', 'el-GR'], ['lumina.realtimeAuto', '0']]) localStorage.setItem(k, v);
    }, [room.code, teacher ? teacherToken : '']);
    await context.addInitScript(SPEECH);
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(server.url + url);
    return page;
  };
  const page = await open(`/?role=teacher&room=${room.code}`, true, { width: 1440, height: 900 });
  const phone = await open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Άννα')}`, false, { width: 390, height: 780 });
  await page.getByRole('button', { name: /^ζωντανό μάθημα$/i }).click({ timeout: 20_000 });
  await until(() => page.evaluate(() => window.__listening()));
  const toasts = page.locator('[aria-label="Φωνητικές εντολές"] > div');
  const say = async (words) => {
    await page.evaluate((t) => window.__final(`Λούμινα, ${t}`), words);
    const card = await until(async () => { const t = (await toasts.last().innerText({ timeout: 400 }).catch(() => '')).replace(/\s+/g, ' '); return t.includes(words) && t.length > words.length + 14 && !/…$/.test(t) ? t : null; });
    await sleep(200);
    return card || '';
  };
  const undo = async () => { await toasts.last().getByRole('button', { name: /^αναίρεση$/i }).click(); await sleep(250); };

  // ---------- the timer
  let said = await say('βάλε χρονόμετρο για ενάμισι λεπτό');
  check('one and a half minutes are 90 seconds, said as such', timer()?.durationSeconds === 90 && /1 λεπτό 30 δευτ/i.test(said), said);
  const deadline = timer().endsAt;
  await sleep(2500);
  said = await say('δύο λεπτά ακόμα');
  check('two more minutes move the deadline by exactly that', timer().endsAt === deadline + 120_000, timer().endsAt - deadline);
  await undo();
  check('undo puts the deadline back where it was', timer().endsAt === deadline, timer().endsAt - deadline);
  await say('βάλε χρονόμετρο για πέντε λεπτά');
  await undo();
  check('undo of another timer brings the first one back, deadline included', timer().endsAt === deadline, timer().endsAt - deadline);
  await say('κάνε παύση στο χρονόμετρο');
  const left = timer().remainingSeconds;
  said = await say('πρόσθεσε ένα λεπτό');
  check('a minute added to a paused timer leaves it paused', !timer().running && timer().remainingSeconds === left + 60 && /παύση/.test(said), JSON.stringify(timer()) + said);
  await page.getByRole('button', { name: /\+\s?1/ }).first().click();
  await sleep(250);
  check('and so does the +1 button', !timer().running && timer().remainingSeconds === left + 120, JSON.stringify(timer()));
  await say('συνέχισε το χρονόμετρο');
  check('it goes on when asked', timer().running);

  // ---------- hands
  said = await say('διάλεξε το επόμενο σηκωμένο χέρι');
  check('with no hand up she says so', /Κανείς δεν έχει σηκώσει χέρι/.test(said), said);
  await phone.getByRole('button', { name: /^σηκώστε χέρι$/i }).click();
  await until(() => probe.room.students.some((s) => s.handAt));
  const nikos = await join('student', 'Νίκος');
  nikos.say({ type: 'hand:raise', up: true });
  await until(() => probe.room.students.filter((s) => s.handAt).length === 2);
  await sleep(300);
  const over = await phone.evaluate(() => {
    const boxes = [...document.querySelectorAll('button')].map((b) => ({ b, r: b.getBoundingClientRect() })).filter(({ r }) => r.width && r.height && r.top < 130);
    const hit = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((c) => Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left) > 1 && Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top) > 1).map((c) => `${a.b.title || a.b.innerText}/${c.b.title || c.b.innerText}`));
    return hit.join('; ');
  });
  check('no button at the top of a phone lies over another', !over, over);
  await phone.screenshot({ path: path.join(out, 'phone-hand.png') });
  await page.getByRole('button', { name: /2 σηκωμένα χέρια/ }).click();
  const queue = (await page.getByRole('list', { name: /2 σηκωμένα χέρια/ }).innerText()).replace(/\s+/g, ' ');
  check('the teacher sees the queue, first come first', queue.indexOf('Άννα') >= 0 && queue.indexOf('Άννα') < queue.indexOf('Νίκος'), queue);
  await page.screenshot({ path: path.join(out, 'teacher-hands.png') });
  said = await say('ποιοι έχουν σηκώσει χέρι');
  check('Lumina reads the queue', /Άννα, Νίκος/.test(said), said);
  said = await say('διάλεξε το επόμενο σηκωμένο χέρι');
  check('the first one gets the floor, the next is named', /Τον λόγο έχει: Άννα/.test(said) && /Νίκος/.test(said), said);
  check('and is told on the phone', await until(async () => /Έχετε τον λόγο/.test(await phone.locator('body').innerText())));
  await phone.screenshot({ path: path.join(out, 'phone-turn.png') });
  await undo();
  const order = () => probe.room.students.filter((s) => s.handAt).sort((a, b) => a.handAt - b.handAt).map((s) => s.name).join(',');
  check('undo puts the hand back in its place', order() === 'Άννα,Νίκος', order());
  await say('κατέβασε όλα τα χέρια');
  check('all hands down', order() === '', order());

  // ---------- slides back by number, and the list of commands
  await say('νέα διαφάνεια');
  await say('νέα διαφάνεια');
  const shown = () => probe.room.pages.findIndex((p) => p.id === probe.room.currentPageId);
  const from = shown();
  said = await say('πήγαινε δύο διαφάνειες πίσω');
  check('two slides back', from >= 2 && await until(() => shown() === from - 2), `${from}: ${said}`);
  await say('πήγαινε πέντε διαφάνειες πίσω');
  check('never before the first', await until(() => shown() === 0));
  await say('τι μπορώ να πω');
  check('the list of commands opens', await until(async () => /διάλεξε το επόμενο σηκωμένο χέρι/.test(await page.locator('[role="dialog"]').last().innerText({ timeout: 400 }).catch(() => ''))));
  await page.screenshot({ path: path.join(out, 'commands.png') });

  // ---------- no free place on this network
  while (people.length < 8) await join('student', `Μ${people.length}`);
  const late = await open(`/?role=student&room=${room.code}&name=${encodeURIComponent('Αργοπορημένος')}`, false, { width: 390, height: 780 });
  const told = await until(async () => /Δεν υπάρχει ελεύθερη θέση/.test(await late.locator('body').innerText()));
  check('a student who finds no place is told why', told, (await late.locator('body').innerText()).slice(0, 200));
  await late.screenshot({ path: path.join(out, 'network-full.png') });
  nikos.ws.close();
  await sleep(300);
  await late.getByRole('button', { name: /^δοκιμή τώρα$/i }).click();
  check('and comes in when a place is free', await until(() => probe.room.students.some((s) => s.name === 'Αργοπορημένος' && s.online)));
  check('no page errors', !errors.length, errors.join(' | '));
});
