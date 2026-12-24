/**
 * How well pages of handwriting are read. A folder with a.jpg and a.txt (what is really written, a
 * line for each line): node e2e/measure-reading.cjs <folder> --site https://… [--most 10]
 * Each page is one AI call. Use only pages whose writer has agreed, and keep them out of the repository.
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
require('tsx/cjs');
const { PHOTO_LIMITS, readingScore } = require('../shared/photos.ts');

const args = process.argv.slice(2);
const value = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or);
const folder = args[0], site = value('--site'), most = Number(value('--most', 10));
if (!folder || !site) { console.error('node e2e/measure-reading.cjs <folder> --site <address> [--most 10]'); process.exit(2); }

(async () => {
  const names = fs.readdirSync(folder).filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && fs.existsSync(path.join(folder, f.replace(/\.\w+$/, '.txt')))).sort().slice(0, most);
  if (!names.length) throw new Error('No photo with a .txt of the same name.');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const sum = { letters: 0, lines: 0, of: 0, silent: 0, pages: 0 };
  for (const f of names) {
    const data = fs.readFileSync(path.join(folder, f)).toString('base64');
    // Made small the way the app does it.
    const image = await page.evaluate(async ([b64, side]) => {
      const p = await createImageBitmap(await (await fetch(`data:image/*;base64,${b64}`)).blob());
      const k = Math.min(1, side / Math.max(p.width, p.height));
      const c = document.createElement('canvas');
      c.width = Math.round(p.width * k); c.height = Math.round(p.height * k);
      c.getContext('2d').drawImage(p, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.8);
    }, [data, PHOTO_LIMITS.side]);
    const started = Date.now();
    const r = await fetch(`${site}/api/read-work`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) { console.log(`${f}: ${r.status} ${body.error ?? ''}`); continue; }
    const truth = fs.readFileSync(path.join(folder, f.replace(/\.\w+$/, '.txt')), 'utf8').split('\n');
    const s = readingScore(body.lines, truth);
    console.log(`${f}: ${s.letters}% of the letters wrong, ${s.lines} of ${s.of} lines whole, ${s.silent} wrong without a warning (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    if (args.includes('--show')) console.log(body.lines.map((l) => `    ${l.unsure ? '?' : ' '} ${l.text}`).join('\n'));
    for (const k of ['letters', 'lines', 'of', 'silent']) sum[k] += s[k];
    sum.pages++;
  }
  await browser.close();
  if (sum.pages) console.log(`\n${sum.pages} pages: ${(sum.letters / sum.pages).toFixed(1)}% of the letters wrong, ${sum.lines} of ${sum.of} lines whole, ${sum.silent} wrong without a warning.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
