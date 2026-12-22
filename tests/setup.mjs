/**
 * Loaded before every test file (see "test" in package.json). Each file runs in its own process and
 * gets its own empty data folder: sharing the project's made them race to create the database.
 * The runner loads this too; it must not choose a folder, or every test file would inherit the same one.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (process.env.NODE_TEST_CONTEXT && !process.env.DATA_DIR) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumina-test-'));
  process.env.DATA_DIR = dir;
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
}
