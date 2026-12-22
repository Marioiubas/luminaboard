/**
 * Rebuilds shared/books/lykeio.json: which official books each Λύκειο subject uses this school year,
 * and the chapters of the ones that have a web edition, with their addresses on ebooks.edu.gr.
 *
 * Only titles and addresses are stored. The Ministry offers the books solely through its own site,
 * so LuminaBoard links to them and never copies their text.
 *
 *   node scripts/build-lykeio-books.mjs            (about 30 s, three requests at a time)
 */
import { writeFileSync } from 'node:fs';

const SITE = 'https://ebooks.edu.gr/ebooks';
const GRADES = { K10: 'A', K11: 'B', K12: 'C' };
const TRACKS = { 1: 'general', 3: 'humanities', 4: 'science', 5: 'economics', 6: 'health' };
const SUBJECTS = [
  [/ΦΥΣΙΚΗ ΑΓΩΓΗ|ΠΑΙΔΑΓΩΓΙΚΕΣ/, null],
  [/^ΦΥΣΙΚΗ/, 'physics'], [/^ΧΗΜΕΙΑ/, 'chemistry'], [/^ΒΙΟΛΟΓΙΑ/, 'biology'],
  [/^(ΑΛΓΕΒΡΑ|ΓΕΩΜΕΤΡΙΑ|ΜΑΘΗΜΑΤΙΚΑ)/, 'maths'], [/ΠΛΗΡΟΦΟΡΙΚΗ|Η\/Υ/, 'informatics'],
  [/^ΑΡΧΑΙΑ/, 'ancient-greek'], [/^ΝΕ(Α|Ο) ?ΕΛΛΗΝΙΚΗ/, 'modern-greek'], [/^ΛΑΤΙΝΙΚΑ/, 'latin'], [/^ΙΣΤΟΡΙΑ/, 'history'],
  [/^ΦΙΛΟΣΟΦΙΑ/, 'philosophy'], [/^ΘΡΗΣΚΕΥΤΙΚΑ/, 'religion'], [/^ΟΙΚΟΝΟΜΙΑ/, 'economics'], [/^ΠΟΛΙΤΙΚΗ/, 'civics'],
  [/^(ΑΓΓΛΙΚΑ|ΓΑΛΛΙΚΑ|ΓΕΡΜΑΝΙΚΑ)/, 'languages'],
];

async function get(url, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`${res.status} ${url}`);
      return await res.text();
    } catch (err) {
      if (i >= tries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}

const ENTITIES = { amp: '&', nbsp: '\u00a0', quot: '"', lt: '<', gt: '>', prime: '′', laquo: '«', raquo: '»', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', middot: '·', hellip: '…' };
const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(\w+);/g, (m, n) => ENTITIES[n] ?? m);
const tidy = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim();
const same = (a, b) => a.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase() === b.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/** Chapters whose heading is missing from the book's menu (it is on the book's contents page). */
const HEADINGS = { 2433: 'Α΄ ΜΕΡΟΣ (ΑΛΓΕΒΡΑ) ΚΕΦΑΛΑΙΟ 1: Πίνακες – Γραμμικά Συστήματα' };

/** Lists at the back of a book, not chapters. */
const BACK = /^(\d+\.? )?(βιβλιογραφ|αλφαβητικο ευρετηριο|ευρετηριο|λεξικο ορων|λεξιλογιο ορων|παραρτημα|πινακεσ σταθερων|annexe|wortliste)/;
const FRONT = /^(περιεχ|εξωφυλλο|προλογ|προλεγομενα|στοιχεια εκδοσης|εισαγωγη ?[-–] ?περιεχ|inhaltsverzeichnis)/;
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ');

/** The book's own menu, as chapters with their sections: [title, page, [[title, page], …]]. */
function chaptersOf(html, heading) {
  const menu = html.match(/<select[\s\S]*?<\/select>/)?.[0] ?? '';
  const rows = [];
  for (const m of menu.matchAll(/<option\s+value="([^"]*)"[^>]*>([\s\S]*?)(?=<\/option>|<option|<\/select>)/g)) {
    const raw = decode(m[2].replace(/<[^>]+>/g, ''));
    const title = tidy(raw);
    if (title) rows.push({ sub: /^[\s\u00a0]/.test(raw), title, page: m[1] });
  }
  // The first page is the cover; the menu's first line is the book's name.
  const body = rows.slice(1).filter((r) => r.page !== 'index.html' && !FRONT.test(fold(r.title)));
  const nested = body.some((r) => !r.sub);
  // A few books list chapters and sections at one level: "2 ΚΥΜΑΤΑ", then "2-1 …", "2-2 …".
  const flatParts = !nested && body.some((r) => /^\d+[-.]\d+/.test(r.title)) && body.some((r) => /^\d+\.? \D/.test(r.title));
  const chapters = [];
  for (const r of body) {
    const starts = nested ? !r.sub : flatParts ? /^\d+\.? \D/.test(r.title) : true;
    const last = chapters.at(-1);
    if (!starts && !last && heading) chapters.push([heading, r.page, [[r.title, r.page]]]);
    else if (starts || !last) chapters.push([r.title, r.page, []]);
    else if (!same(last[0], r.title)) last[2].push([r.title, r.page]);
  }
  return chapters.filter(([t]) => !BACK.test(fold(t))).map(([t, p, s]) => (s.length ? [t, p, s] : [t, p]));
}

const kindOf = (title) =>
  /ΛΥΣΕΙΣ/.test(title) ? 'solutions' : /ΕΡΓΑΣΤΗΡΙΑΚΟΣ/.test(title) ? 'lab' : /ΤΕΤΡΑΔΙΟ|ΟΔΗΓΙΕΣ ΜΕΛΕΤΗΣ/.test(title) ? 'workbook' : /ΚΑΘΗΓΗΤΗ/.test(title) ? 'teacher' : 'main';
const KIND_ORDER = ['main', 'workbook', 'lab', 'solutions', 'teacher'];

const books = {};
const subjects = [];
let year = '';

const feed = (grade) => `${SITE}/rest/get-items-info-2?query_field[]=course.lom.classification-grade&query_field[]=manifestation.lom.lifecycle-status&query_op[]=equals&query_op[]=equals&query_val[]=${grade}&query_val[]=1&limit=-1&offset=0&expand=all%2Cmetadata&filters=none&selected_columns=m1.*&selected_elements=%27title%27,%27technical-location%27,%27classification-grade%27,%27identifier%27,%27classification-digitalExpression%27,%27classification-orientation%27&selected_collections=%27course%27,%27work%27,%27expression%27,%27manifestation%27&get_cl_grade_stored_val=true`;
const [yearPage, ...feeds] = await Promise.all([get(`${SITE}/v2/allcoursespdf.jsp`), ...Object.keys(GRADES).map((g) => get(feed(g)))]);
year = yearPage.match(/ΣΧΟΛΙΚΗ ΧΡΟΝΙΑ (\d{4}-\d{4})/)?.[1] ?? '';

Object.keys(GRADES).forEach((code, i) => {
  const byCourse = new Map();
  for (const item of JSON.parse(feeds[i])) {
    const meta = Object.fromEntries(item.metadata.map((m) => [m.key, m.value]));
    const id = meta['work.dc.identifier.uri'].split('/')[1];
    const title = tidy(meta['work.dc.title'].replace(/\[[^\]]*\]/g, ''));
    const format = meta['expression.lom.classification-digitalExpression'];
    const book = (books[id] ??= { title, kind: kindOf(title) });
    if (format === 'εμπλουτισμένη html' || (format === 'html' && !book.web)) book.web = item.manifestation_view_url;
    if (format === 'pdf για web') book.pdf = item.manifestation_view_url;
    for (const course of item.Courses) {
      const c = Object.fromEntries(course.metadataCourse.map((m) => [m.key, m.value]));
      if (c['course.lom.classification-grade'] !== code) continue;
      const name = tidy(c['course.dc.title']);
      const area = SUBJECTS.find(([re]) => re.test(name))?.[1];
      if (!area) continue;
      const uri = c['course.dc.identifier.uri'];
      const entry = byCourse.get(uri) ?? { id: `${GRADES[code]}-${uri.split('/')[1]}`, grade: GRADES[code], area, name, track: TRACKS[c['course.lom.classification-orientation']] ?? 'general', books: [] };
      if (!entry.books.includes(id)) entry.books.push(id);
      byCourse.set(uri, entry);
    }
  }
  subjects.push(...byCourse.values());
});

const used = new Set(subjects.flatMap((s) => s.books));
for (const id of Object.keys(books)) if (!used.has(id)) delete books[id];
await pool(Object.entries(books).filter(([, b]) => b.web), 3, async ([id, b]) => {
  const chapters = chaptersOf(await get(SITE + b.web), HEADINGS[id]);
  if (chapters.length) b.chapters = chapters;
});

const size = (id) => (books[id].chapters?.length ? 0 : 1);
for (const s of subjects) s.books.sort((a, b) => KIND_ORDER.indexOf(books[a].kind) - KIND_ORDER.indexOf(books[b].kind) || size(a) - size(b) || books[a].title.localeCompare(books[b].title, 'el'));
const areas = SUBJECTS.map(([, a]) => a);
subjects.sort((a, b) => a.grade.localeCompare(b.grade) || areas.indexOf(a.area) - areas.indexOf(b.area) || a.name.localeCompare(b.name, 'el') || a.track.localeCompare(b.track));

const out = `{"year":${JSON.stringify(year)},"subjects":[\n${subjects.map((s) => JSON.stringify(s)).join(',\n')}\n],"books":{\n${Object.entries(books).map(([id, b]) => `"${id}":${JSON.stringify(b)}`).join(',\n')}\n}}\n`;
writeFileSync(new URL('../shared/books/lykeio.json', import.meta.url), out);
const count = Object.values(books).reduce((n, b) => n + (b.chapters?.reduce((k, c) => k + 1 + (c[2]?.length ?? 0), 0) ?? 0), 0);
console.log(`${year}: ${subjects.length} subjects, ${Object.keys(books).length} books, ${count} chapters and sections, ${(out.length / 1024).toFixed(0)} KB`);
