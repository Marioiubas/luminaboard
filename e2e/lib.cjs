/**
 * Shared pieces for the end-to-end checks. Each script starts its own server (the built app, on
 * its own port, with a temporary data folder), so several can run at the same time and none
 * touches the project's data/.
 */
const { spawn, execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const WebSocket = require('ws');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.E2E_OUT || path.join(ROOT, 'e2e', 'out');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `lumina-${name}-`));

let failed = 0;
const cleanups = [];
function check(ok, what) {
  // The two the wrong way round would pass every time.
  if (typeof what !== 'string') throw new TypeError(`check(ok, what): what is checked must be said in words, got ${typeof what} for “${ok}”`);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`);
  if (!ok) failed += 1;
  return Boolean(ok);
}

/** Runs the script, cleans up whatever happens, and exits with 1 if any check failed. */
function run(main) {
  // Told to stop (a time limit): its servers and its Postgres must not stay behind.
  const stopped = new Promise((_, no) => process.once('SIGTERM', () => no(new Error('This check was stopped before its end.'))));
  (async () => {
    try {
      await Promise.race([main(), stopped]);
    } catch (err) {
      check(false, err && err.stack ? err.stack : String(err));
    }
    await cleanUp();
    console.log(failed ? `${failed} failed` : 'all passed');
    process.exit(failed ? 1 : 0);
  })();
}
const onExit = (fn) => cleanups.push(fn);
/** Stops what was started here and removes its folders, last first. For whoever uses this file without run(): thousands of them once filled the disk. */
async function cleanUp() {
  for (const fn of cleanups.splice(0).reverse()) {
    try {
      await fn();
    } catch {
      // A server or browser that is already gone.
    }
  }
}

/** The settings the live server has: sign-in required, and an address list naming only the other site. */
const liveSettings = () => ({
  NODE_ENV: 'production',
  REQUIRE_AUTH: 'true',
  SESSION_SECRET: crypto.randomBytes(24).toString('hex'),
  ALLOWED_ORIGINS: 'https://luminaboard-two.vercel.app',
});

/** Starts the server and waits until it answers. No AI keys unless given: nothing here may cost money. */
async function startServer(port, env = {}) {
  const dataDir = env.DATA_DIR || tmp('data');
  if (!env.DATA_DIR) onExit(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  // run.cjs builds the one file the real site runs; a check started alone uses the sources.
  const proc = spawn(process.execPath, process.env.E2E_BUNDLE ? ['server-dist/index.mjs'] : ['--import', 'tsx', 'server/index.ts'], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: 'test', DATABASE_URL: '', ANTHROPIC_API_KEY: '', GEMINI_API_KEY: '', GEMINI_LIVE_KEY: '', ALLOWED_ORIGINS: '', ...env, DATA_DIR: dataDir, PORT: String(port) },
  });
  const server = { port, url: `http://localhost:${port}`, proc, log: '', dataDir };
  proc.stdout.on('data', (d) => (server.log += d));
  proc.stderr.on('data', (d) => (server.log += d));
  server.exited = new Promise((r) => proc.on('exit', (code) => r(code)));
  server.stop = async () => {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill('SIGTERM');
    return server.exited;
  };
  // A process that has ended has neither memory nor CPU time. Say how it ended, or the cause is lost.
  const ended = () => new Error(`The server has ended (code ${proc.exitCode}, signal ${proc.signalCode}). Its last lines:\n${server.log.split('\n').slice(-15).join('\n')}`);
  const stats = (file) => {
    try {
      return fs.readFileSync(`/proc/${proc.pid}/${file}`, 'utf8');
    } catch {
      throw ended();
    }
  };
  server.memoryMb = () => {
    const kb = /VmRSS:\s+(\d+)/.exec(stats('status'));
    if (!kb) throw ended();
    return Math.round(Number(kb[1]) / 1024);
  };
  server.cpuSeconds = () => {
    const f = stats('stat').split(') ')[1].split(' ');
    return (Number(f[11]) + Number(f[12])) / 100;
  };
  onExit(() => proc.kill('SIGKILL'));
  for (let i = 0; i < 300; i++) {
    if (proc.exitCode !== null) break;
    try {
      server.health = await (await fetch(`${server.url}/api/health`)).json();
      return server;
    } catch {
      await sleep(100);
    }
  }
  throw new Error(`The server on ${port} did not start:\n${server.log.slice(-1500)}`);
}

/** Runs a process for only `share` of the time, as a small hosting plan does. Returns "stop doing that". */
function slowDown(proc, share, periodMs = 100) {
  let on = true;
  (async () => {
    while (on && proc.exitCode === null) {
      proc.kill('SIGSTOP');
      await sleep(periodMs * (1 - share));
      proc.kill('SIGCONT');
      await sleep(periodMs * share);
    }
  })();
  return () => {
    on = false;
    proc.kill('SIGCONT');
  };
}

/**
 * One address that sends each new connection to the current server, as the hosting does on a deploy.
 * With a list of servers: to each in turn.
 */
async function router(port, target) {
  let to = target, turn = 0;
  const server = net.createServer((a) => {
    const b = net.connect(Array.isArray(to) ? to[turn++ % to.length] : to, '127.0.0.1');
    a.pipe(b).pipe(a);
    a.on('error', () => b.destroy());
    b.on('error', () => a.destroy());
    a.on('close', () => b.destroy());
    b.on('close', () => a.destroy());
  });
  await new Promise((r) => server.listen(port, r));
  onExit(() => server.close());
  return { url: `http://localhost:${port}`, switchTo: (p) => (to = p) };
}

/** A Postgres to use as the cloud copy: E2E_DATABASE_URL when given (CI), else a local one of our own. */
async function postgres(port = 5544) {
  const given = process.env.E2E_DATABASE_URL;
  if (given) return { url: given, stop: null, start: null };
  const versions = fs.existsSync('/usr/lib/postgresql') ? fs.readdirSync('/usr/lib/postgresql') : [];
  if (!versions.length) return null;
  const bin = `/usr/lib/postgresql/${versions.sort((a, b) => b - a)[0]}/bin`;
  const dir = tmp('pg');
  const root = process.getuid() === 0;
  if (root) execFileSync('chown', ['postgres', dir]);
  const pg = (tool, ...args) =>
    root
      ? execFileSync('runuser', ['-u', 'postgres', '--', `${bin}/${tool}`, ...args], { stdio: 'pipe' })
      : execFileSync(`${bin}/${tool}`, args, { stdio: 'pipe' });
  pg('initdb', '-D', `${dir}/d`, '-A', 'trust', '-U', 'postgres');
  const start = () => pg('pg_ctl', '-D', `${dir}/d`, '-o', `-p ${port} -c listen_addresses=127.0.0.1 -k ${dir}`, '-l', `${dir}/log`, '-w', 'start');
  const stop = () => pg('pg_ctl', '-D', `${dir}/d`, '-m', 'fast', '-w', 'stop');
  start();
  onExit(() => {
    try {
      stop();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  return { url: `postgres://postgres@127.0.0.1:${port}/postgres`, start, stop };
}

/** Several servers behind one address, with a database of their own in the given Postgres. Used like one server. */
async function startSeveral(port, n, pg, env = {}) {
  const name = `several_${port}`;
  const { Client } = require('pg');
  const c = new Client({ connectionString: pg.url });
  await c.connect();
  await c.query(`CREATE DATABASE ${name}`);
  await c.end();
  const url = new URL(pg.url);
  url.pathname = `/${name}`;
  const ports = Array.from({ length: n }, (_, i) => port + 1000 * (i + 1));
  const shared = { ...env, DATABASE_URL: url.toString(), SEVERAL_SERVERS: '1', SESSION_SECRET: env.SESSION_SECRET || crypto.randomBytes(24).toString('hex') };
  const all = await Promise.all(ports.map((p) => startServer(p, { ...shared, SERVER_ADDRESS: `127.0.0.1:${p}` })));
  for (const s of all) for (let i = 0; !(await (await fetch(`${s.url}/api/health`)).json()).together?.ready; i++) {
    if (i > 100) throw new Error(`The server on ${s.port} did not join the others:\n${s.log.slice(-1500)}`);
    await sleep(100);
  }
  const { url: address } = await router(port, ports);
  return { port, url: address, all, get log() { return all.map((s) => s.log).join('\n'); }, stop: () => Promise.all(all.map((s) => s.stop())) };
}

const percentile = (list, p) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))]) : NaN;
};

module.exports = { ROOT, OUT, WebSocket, check, run, onExit, cleanUp, sleep, tmp, startServer, liveSettings, slowDown, router, postgres, startSeveral, percentile };
