/**
 * Runs the end-to-end checks on the built app (run `npm run build` first), several at a time.
 *
 *   npm run e2e                     everything
 *   npm run e2e -- quiz voice-el    only these
 *   npm run e2e -- --shard 1/3      one part of three (what the pull request checks do)
 *   npm run e2e -- --jobs 2         how many at a time (default: 3)
 *   npm run e2e -- --servers 3      each check on three servers at once, behind one address (needs
 *                                   Postgres; not for the checks that start their own servers)
 *
 * Needs Playwright with Chromium: npm install --no-save playwright && npx playwright install chromium
 * Each script gets its own server, port and temporary data folder. No AI key is used: the AI's
 * part is played by the instant rules or a stand-in. Screenshots go to e2e/out/<name>/.
 */
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, OUT, startServer, startSeveral, postgres, cleanUp } = require('./lib.cjs');

/** seconds: how long it takes here, to share the work evenly. own: starts its own servers. */
const SCRIPTS = {
  'class-rehearsal': { seconds: 27, own: true },
  'exam-rush': { seconds: 45, own: true },
  handover: { seconds: 31, own: true },
  'several-servers': { seconds: 32, own: true },
  restart: { seconds: 12, own: true },
  screens: { seconds: 15 },
  lab: { seconds: 10 },
  'lab-tools': { seconds: 15 },
  exercises: { seconds: 20 },
  'lab-voice': { seconds: 10 },
  studio: { seconds: 10 },
  'maths-studio': { seconds: 10 },
  glossa: { seconds: 10 },
  latin: { seconds: 15 },
  greek: { seconds: 15 },
  history: { seconds: 10 },
  exam: { seconds: 25 },
  'class-exam': { seconds: 55 },
  'before-after': { seconds: 40 },
  essay: { seconds: 20 },
  coverage: { seconds: 8 },
  review: { seconds: 25, own: true },
  pilot: { seconds: 20, own: true },
  chemistry: { seconds: 12 },
  biology: { seconds: 12 },
  tutor: { seconds: 12 },
  study: { seconds: 12 },
  library: { seconds: 24 },
  photos: { seconds: 30 },
  'plan-groups': { seconds: 25 },
  'ready-lesson': { seconds: 25 },
  'ready-subjects': { seconds: 90 },
  'board-tools': { seconds: 30 },
  'classroom-board': { seconds: 25, own: true },
  quiz: { seconds: 19 },
  'question-bank': { seconds: 6 },
  'busy-server': { seconds: 12 },
  'live-notes': { seconds: 19 },
  'voice-en': { seconds: 12 },
  'voice-el': { seconds: 21 },
  overheard: { seconds: 37 },
  'lumina-steps': { seconds: 56 },
  'lumina-tools': { seconds: 36 },
  'lumina-class-tools': { seconds: 26 },
  realtime: { seconds: 31 },
  'board-voice': { seconds: 40, own: true },
  'board-layouts': { seconds: 40, own: true },
  'board-instruments': { seconds: 40, own: true },
  'slides-score': { seconds: 40, own: true },
  'phone-formulas': { seconds: 8, own: true },
  'lab-exercises': { seconds: 45, own: true },
  'beside-item': { seconds: 25, own: true },
  placing: { seconds: 20, own: true },
  'next-to': { seconds: 20, own: true },
  'by-words': { seconds: 20, own: true },
  moving: { seconds: 20, own: true },
  'by-name': { seconds: 20, own: true },
  'two-sides': { seconds: 20, own: true },
  'pen-and-list': { seconds: 10, own: true },
  programs: { seconds: 25, own: true },
  arrays: { seconds: 25, own: true },
  spoken: { seconds: 30, own: true },
  'timer-hands': { seconds: 30, own: true },
  cards: { seconds: 40, own: true },
  'text-lines': { seconds: 20, own: true },
  'line-moves': { seconds: 25, own: true },
  'small-screens': { seconds: 40, own: true },
  'book-board': { seconds: 45, own: true },
  'lab-board': { seconds: 25, own: true },
  'lab-arrange': { seconds: 30, own: true },
  'living-diagrams': { seconds: 20 },
  diagrams: { seconds: 20 },
  sketch: { seconds: 70 },
  learning: { seconds: 10 },
  school: { seconds: 11 },
  security: { seconds: 2 },
  'class-privacy': { seconds: 6, own: true },
  phone: { seconds: 45, own: true },
  toolkits: { seconds: 30, own: true },
  'bad-input': { seconds: 15, own: true },
  accounts: { seconds: 15, own: true },
  'step-grades': { seconds: 15, own: true },
  'formula-words': { seconds: 15, own: true },
  identity: { seconds: 20 },
};
const LIMIT_MS = 180_000;

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const jobs = Number(option('jobs') || 3);
const servers = Number(option('servers') || 1);
let pg;
const [part, parts] = (option('shard') || '1/1').split('/').map(Number);
const unknown = args.filter((n) => !SCRIPTS[n]);
if (unknown.length) {
  console.error(`No such check: ${unknown.join(', ')}. There are: ${Object.keys(SCRIPTS).join(', ')}`);
  process.exit(2);
}
if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
  console.error('Build the app first: npm run build');
  process.exit(2);
}
// The checks run the same one file as the real site, made now from the present sources.
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-server.mjs')], { stdio: 'inherit' });
process.env.E2E_BUNDLE = '1';

// Longest first, each to the part with the least work so far.
const loads = Array.from({ length: parts }, () => ({ total: 0, names: [] }));
for (const name of (args.length ? args : Object.keys(SCRIPTS)).filter((n) => servers === 1 || !SCRIPTS[n].own).sort((a, b) => SCRIPTS[b].seconds - SCRIPTS[a].seconds)) {
  const least = loads.reduce((a, b) => (b.total < a.total ? b : a));
  least.names.push(name);
  least.total += SCRIPTS[name].seconds;
}
const queue = loads[part - 1].names;

async function one(name, i) {
  const out = path.join(OUT, name);
  fs.mkdirSync(out, { recursive: true });
  const started = Date.now();
  let server;
  let log = '';
  let code;
  try {
    // Parts use different ports, so two can also run on one machine.
    const port = 4200 + part * 30 + i;
    const live = port + 300;
    if (!SCRIPTS[name].own) server = await (servers > 1 ? (p, env) => startSeveral(p, servers, pg, env) : startServer)(port, { GEMINI_LIVE_URL: `ws://localhost:${live}`, GEMINI_LIVE_KEY: 'test-key', API_RATE_LIMIT_PER_MIN: '2000' });
    const child = spawn(process.execPath, [path.join(__dirname, `${name}.cjs`)], {
      cwd: ROOT,
      env: { ...process.env, E2E_OUT: out, ...(server ? { E2E_URL: server.url, E2E_LIVE_PORT: String(live) } : {}) },
    });
    child.stdout.on('data', (d) => (log += d));
    child.stderr.on('data', (d) => (log += d));
    const limit = setTimeout(() => {
      log += `\nFAIL took longer than ${LIMIT_MS / 1000} s\n`;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 5000).unref();
    }, LIMIT_MS);
    code = await new Promise((r) => child.on('exit', (c) => r(c ?? 1)));
    clearTimeout(limit);
  } catch (err) {
    log += `\nFAIL ${err.message}`;
    code = 1;
  }
  if (server) await server.stop();
  // The server refuses live messages it can't read; one of the app's own must never be among them.
  const refused = server && [...new Set(server.log.match(/^\[ws\] refused .*$/gm) || [])];
  if (refused?.length) log += `\nFAIL the server refused the app's own messages: ${refused.slice(0, 5).join(' | ')}`;
  const passed = (log.match(/^\s*(PASS|✓|✅)/gm) || []).length;
  const bad = /^\s*(FAIL|✗|❌)/m.test(log);
  const ok = code === 0 && !bad;
  console.log(`${ok ? 'ok    ' : 'FAILED'} ${name} (${passed} checks, ${Math.round((Date.now() - started) / 1000)} s)`);
  if (!ok) {
    console.log(log.split('\n').slice(-60).map((l) => `    ${l}`).join('\n'));
    if (server) console.log(`    --- server ---\n${server.log.split('\n').slice(-15).map((l) => `    ${l}`).join('\n')}`);
  }
  return { name, ok };
}

(async () => {
  const results = [];
  let next = 0;
  if (servers > 1 && !(pg = await postgres(5548))) throw new Error('Several servers need Postgres.');
  await Promise.all(
    Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      while (next < queue.length) {
        const i = next++;
        results.push(await one(queue[i], i));
      }
    })
  );
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length ? `\n${failed.length} of ${results.length} failed: ${failed.map((r) => r.name).join(', ')}` : `\nAll ${results.length} passed.`);
  await cleanUp();
  process.exit(failed.length ? 1 : 0);
})();
