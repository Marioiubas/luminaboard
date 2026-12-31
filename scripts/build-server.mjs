/**
 * The server as one file, server-dist/index.mjs. Started from its sources it reads and translates
 * hundreds of files each time; on a small hosting plan, which stops when nobody is there, that was
 * most of the wait of the first visitor. With --warm it is also started once, so that Node keeps
 * what it compiled (NODE_COMPILE_CACHE=server-dist/.cache). Measured: 2.7 s and 310 MB from the
 * sources, 0.6 s and 180 MB as one file, 0.4 s and 143 MB warm.
 */
import { build } from 'esbuild';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// One folder below the root, like server/: the code finds dist/ and data/ from where it lies.
const out = path.join(root, 'server-dist', 'index.mjs');

await build({
  absWorkingDir: root,
  entryPoints: ['server/index.ts'],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  packages: 'external',
  // Names stay, so an error in the log still says where it was.
  minify: false,
  logLevel: 'warning',
});

if (process.argv.includes('--warm')) {
  const cache = path.join(root, 'server-dist', '.cache'), data = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-warm-')), port = '3999';
  fs.rmSync(cache, { recursive: true, force: true });
  const server = spawn(process.execPath, [out], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', DATABASE_URL: '', DATA_DIR: data, PORT: port, NODE_COMPILE_CACHE: cache } });
  const until = Date.now() + 60_000;
  for (;;) {
    if (server.exitCode !== null || Date.now() > until) throw new Error('The server did not start.');
    const ok = await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.ok, () => false);
    if (ok) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  server.kill('SIGTERM');
  await new Promise((r) => server.on('exit', r));
  fs.rmSync(data, { recursive: true, force: true });
  if (!fs.existsSync(cache)) throw new Error('Node kept nothing.');
}
