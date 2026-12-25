// The small tools of the board (calculators, converter, molar mass, Punnett square, timeline…) used by a Greek class:
// each gives the right answer, takes 2,5 and Greek letters, and has no English left on it.
const { chromium } = require('playwright');
const path = require('path');
const { check, run, onExit, startServer, OUT } = require('./lib.cjs');

run(async () => {
  const server = await startServer(4152, { NODE_ENV: 'test' });
  const { room, teacherToken } = await (await fetch(`${server.url}/api/rooms`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Εργαλεία', subject: 'Φυσική', language: 'el' }) })).json();
  const browser = await chromium.launch();
  onExit(() => browser.close());
  const c = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'el-GR' });
  await c.addInitScript(([code, token]) => {
    localStorage.setItem('lumina.lang', 'el');
    localStorage.setItem('lumina.walkthrough.seen', '1');
    sessionStorage.setItem(`luminaboard:teacher-token:${code}`, token);
  }, [room.code, teacherToken]);
  const p = await c.newPage(), errors = [];
  p.setDefaultTimeout(5000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${server.url}/?role=teacher&room=${room.code}`);
  await p.waitForSelector('canvas');

  /** Words of three letters or more in Latin script, in what is read and in what a screen reader says. */
  const latin = (w) => w.evaluate((e) => {
    const said = [e.innerText, ...[...e.querySelectorAll('[aria-label],[title],[placeholder],option')].flatMap((x) => [x.getAttribute('aria-label'), x.getAttribute('title'), x.getAttribute('placeholder'), x.tagName === 'OPTION' ? x.textContent : ''])].join('\n');
    return [...new Set(said.match(/(?<![\p{L}\d(])[A-Za-z]{3,}(?![\p{L}\d(])/gu) ?? [])];
  });
  const tool = async (title, fine, use) => {
    await p.getByRole('button', { name: 'Εισαγωγή', exact: true }).click();
    await p.locator('[aria-label] .awfx-prism button', { hasText: title }).first().click();
    const w = p.locator('[data-widget-id]').last();
    await w.waitFor();
    await p.waitForTimeout(250);
    const left = (await latin(w)).filter((x) => !fine.test(x));
    check(left.length === 0, `${title}: in Greek${left.length ? ` (left: ${left.join(', ')})` : ''}`);
    try { await use(w); } catch (e) { check(false, `${title}: ${e.message.split('\n')[0]}`); }
    await p.screenshot({ path: path.join(OUT, `toolkit-${title}.png`) });
    await w.getByRole('button', { name: /^(Ξεκαρφίτσωμα|Αφαίρεση|Κλείσιμο)/ }).first().click();
    await p.waitForFunction(() => !document.querySelector('[data-widget-id]'));
  };
  const text = async (w) => (await w.innerText()).replace(/\s+/g, ' ');
  const has = async (w, what, re) => { const t = await text(w); const ok = re.test(t); check(ok, ok ? what : `${what} (read: ${t.slice(0, 300)})`); };

  await tool('Επιστημονική', /^(sin|cos|tan|log|DEG|RAD|ANS|Enter|Escape|Esc)$/i, async (w) => {
    const field = w.locator('input').first();
    await field.fill('2,5*3');
    await field.press('Enter');
    await has(w, '2,5·3 = 7,5, with a comma', /7,5/);
    await field.fill('ημ(30)+συν(60)');
    await field.press('Enter');
    await has(w, 'ημ30 + συν60 = 1', /= ?1(?![\d,])/);
  });
  await tool('Μετατροπέας', /^(mmHg|atm|bar|mbar|psi|kPa|hPa|MPa|kcal|cal|kWh|eV|keV|MeV|BTU|erg|mph|nmi|mol|mmol)$/, async (w) => {
    await w.locator('select').first().selectOption('length');
    await w.locator('input').first().fill('12,5');
    await has(w, '12,5 km = 12 500 m, and no comma among the thousands', /12\s500/);
    await w.locator('input').first().fill('0,0025');
    await has(w, '0,0025 km = 2,5 m', /2,5/);
    await w.locator('select').first().selectOption('temperature');
    await w.locator('input').first().fill('25');
    await has(w, '25 °C = 298,15 K', /298,15/);
    await w.locator('input').first().fill('λάθος');
    await has(w, 'a word is refused in Greek', /Γράψτε έναν αριθμό/);
  });
  await tool('Μοριακής', /^(mol|NaCl)$/i, async (w) => {
    await w.getByRole('textbox').first().fill('Η2Ο'); // Greek Η and Ο
    await has(w, 'Η2Ο with Greek letters is water, 18,015 g/mol', /18,015/);
    const mass = w.getByRole('textbox').nth(1);
    await mass.fill('4,5');
    const mol = await w.getByRole('textbox').nth(2).inputValue();
    check(Math.abs(Number(mol.replace(',', '.')) - 4.5 / 18.015) < 1e-4 && mol.includes(','), `4,5 g of water are ${mol} mol`);
  });
  await tool('Punnett', /^(Punnett|AaBb)$/i, async (w) => {
    const field = w.getByRole('textbox').first();
    await field.fill('Αα'); // Greek letters
    await has(w, 'Αα × Aa: 3 to 1', /3 ?: ?1/);
    await field.fill('');
    await has(w, 'an empty parent is asked for in Greek', /Γονέας 1: γράψτε έναν γονότυπο/);
  });
  await tool('Χρονογραμμ', /^(revolutionibus|Astronomia|nova|Sidereus|Nuncius|Principia|Motu|Cordis|Friendship)$/, async (w) => {
    await w.locator('select').first().selectOption('2');
    await has(w, 'the ancient dates are written π.Χ.', /776 π\.Χ\./);
    const year = w.getByLabel(/^Έτος για/).first();
    for (const [typed, shown] of [['480 π.Χ.', '480 π.Χ.'], ['490 πΧ', '490 π.Χ.']]) {
      await year.fill(typed);
      await year.press('Enter');
      await has(w, `«${typed}» is understood`, new RegExp(`${shown.replace(/\./g, '\\.')}`));
    }
  });
  await tool('Επιχειρ', /^$/, async (w) => {
    const boxes = w.locator('textarea');
    await boxes.nth(0).fill('Το διάβασμα βοηθά');
    await w.getByRole('button', { name: /^Εισαγωγή «Αυτό δείχνει ότι»/ }).click();
    await p.keyboard.type('η τάξη προοδεύει');
    await boxes.last().fill('Οι μαθητές κουράζονται;');
    await has(w, 'the paragraph is Greek and says nothing twice', /Αυτό δείχνει ότι η τάξη προοδεύει\. Ωστόσο, οι μαθητές κουράζονται;/);
    const english = await latin(w);
    check(english.length === 0, `no English in the paragraph${english.length ? ` (left: ${english.join(', ')})` : ''}`);
  });
  await tool('Πιθαν', /^$/, async (w) => {
    await w.getByRole('button', { name: /1\.000 δοκιμ/ }).click();
    await p.waitForTimeout(1500);
    await has(w, 'a thousand throws are counted, with percentages such as 50,0%', /1\.000/);
    check(/\d,\d%/.test(await text(w)) && !/\d\.\d%/.test(await text(w)), 'percentages have a comma');
  });
  await tool('Γραφ', /^(exp|sin|cos|tan|sqrt|abs)$/, async (w) => {
    await w.getByRole('textbox').first().fill('0,5χ^2');
    await p.waitForTimeout(300);
    check((await w.locator('[aria-invalid=true]').count()) === 0, '0,5χ² is drawn, with a Greek χ and a comma');
  });
  await tool('Μοιρογνωμόνιο', /^(rad|sin|cos|tan)$/, async (w) => has(w, 'radians have a comma', /\d,\d+ rad/));
  await tool('Περιοδικός', /^$/, async (w) => {
    check((await w.locator('button[aria-pressed]').count()) === 118, 'the table has all 118 elements');
    const find = w.getByLabel('Βρείτε ένα στοιχείο');
    await find.fill('σιδηρος');
    await has(w, 'iron is found by its Greek name, without the accent', /Fe Σίδηρος Z = 26 περίοδος 4, ομάδα 8 .*55,845.*3d ?6 ?4s ?2/);
    await find.fill('Pb');
    await has(w, 'and lead by its symbol', /Pb Μόλυβδος Z = 82/);
    await find.fill('ξξξ');
    await has(w, 'what does not exist is said', /Κανένα στοιχείο δεν ταιριάζει/);
  });
  check(errors.length === 0, `no errors on the page${errors.length ? `: ${errors[0]}` : ''}`);
});
