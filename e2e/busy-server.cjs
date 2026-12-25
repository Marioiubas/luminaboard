// The server is starting, busy or out of reach: no screen says that something does not exist, that a password
// is wrong or that a list is empty when the server has not said so, and nobody reads the browser's English.
const { chromium } = require('playwright');
const BASE = process.env.E2E_URL;
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed++; };
const BUSY = 'Ο διακομιστής δεν μπορεί να απαντήσει αυτή τη στιγμή.', LOST = 'Δεν υπάρχει σύνδεση με τον διακομιστή.';

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ locale: 'el-GR', viewport: { width: 1360, height: 900 } });
  await ctx.addInitScript(() => localStorage.setItem('lumina.lang', 'el'));
  const p = await ctx.newPage(), errors = [];
  p.setDefaultTimeout(10_000);
  p.on('pageerror', (e) => errors.push(e.message));
  /** What the host answers in our place while the server starts. */
  let how = 'busy';
  const trouble = (route) => (how === 'busy' ? route.fulfill({ status: 502, contentType: 'text/html', body: '<html>Bad gateway</html>' }) : how === 'lost' ? route.abort() : route.continue());
  const says = async (text, what) => check(await p.getByText(text).first().waitFor().then(() => true, () => false), what);

  for (const [view, api, missing] of [['recap', '**/api/recaps/**', 'Η ανασκόπηση δεν βρέθηκε.'], ['study', '**/api/study-spaces/**', 'δεν βρέθηκε'], ['homework', '**/api/homework/**', 'δεν βρέθηκε']]) {
    await p.route(api, trouble);
    for (const [now, text] of [['busy', BUSY], ['lost', LOST], ['open', missing]]) {
      how = now;
      await p.goto(`${BASE}/?view=${view}&id=nope`);
      await says(text, `${view}: ${now}`);
    }
    await p.unroute(api);
  }

  await p.route(/\/api\/(rooms|courses)\/ZZZZZZ/, trouble);
  how = 'busy';
  await p.goto(`${BASE}/?room=ZZZZZZ`);
  const join = p.locator('form').filter({ has: p.locator('input[value="ZZZZZZ"]') }).last();
  await join.locator('button[type=submit]').click();
  await says(BUSY, 'joining a class: a busy server is not a wrong code');
  how = 'open';
  await join.locator('button[type=submit]').click();
  await says('«ZZZZZZ» δεν βρέθηκε', 'joining a class: a wrong code is called wrong');

  const made = await (await fetch(`${BASE}/api/study-spaces`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Πίνακας της δοκιμής', subject: 'Φυσική' }) })).json();
  check(Boolean(made.studySpace?.id), 'a study board to look for');
  await p.route('**/api/study-spaces', trouble);
  how = 'busy';
  await p.goto(`${BASE}/?tab=study`);
  await says(BUSY, 'study boards: not shown as an empty list');
  how = 'open';
  await p.getByTestId('hub-error').getByRole('button').click();
  const mine = p.getByText('Πίνακας της δοκιμής').first();
  await mine.waitFor();
  check(!(await p.getByTestId('hub-error').count()), 'study boards: there after another try');
  await p.route(`**/api/study-spaces/${made.studySpace.id}`, trouble);
  const card = p.locator('div').filter({ has: mine }).filter({ has: p.getByTitle('Διαγραφή πίνακα μελέτης') }).last();
  how = 'lost';
  await card.getByTitle('Διαγραφή πίνακα μελέτης').click();
  await p.getByRole('button', { name: 'Επιβεβαίωση', exact: true }).click();
  await says(LOST, 'study boards: a delete that did not arrive is said');
  check(await mine.isVisible(), 'study boards: and the board is still there');
  how = 'open';
  await p.getByRole('button', { name: 'Επιβεβαίωση', exact: true }).click();
  await mine.waitFor({ state: 'detached' });
  check(!(await p.getByTestId('hub-error').count()), 'study boards: deleted at the next try');

  // Bringing a lesson into a study board: a list that did not come is not an empty list.
  const other = await (await fetch(`${BASE}/api/study-spaces`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Δεύτερος πίνακας', subject: 'Φυσική' }) })).json();
  await p.goto(`${BASE}/?view=study&id=${other.studySpace.id}`);
  await p.route('**/api/rooms', trouble);
  how = 'busy';
  await p.getByRole('button', { name: 'Εισαγωγή σημειώσεων' }).first().click();
  await says(BUSY, 'bringing a lesson: a list that did not come is said');
  how = 'open';
  await p.getByRole('button', { name: 'Δοκιμάστε ξανά', exact: true }).last().click();
  check(await p.getByText(BUSY).first().waitFor({ state: 'detached' }).then(() => true, () => false), 'bringing a lesson: the list is there after another try');

  check(!errors.length, `no errors in the browser ${errors.join(' | ')}`);
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
