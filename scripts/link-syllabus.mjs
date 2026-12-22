/**
 * Ties each line of a syllabus decision to the section of the school book it is about, by its number
 * ("4.7 Στροφορμή" ↔ "4-7 ΣΤΡΟΦΟΡΜΗ") or, for books without numbers, by its title. Links set by hand
 * stay. Prints every line it could not place, so that somebody looks at it: the app shows those as
 * "check the decision", never as in or out.
 *
 * A link to "" is the chapter's opening, which has no section of its own.
 *
 *   node scripts/link-syllabus.mjs            rewrite shared/curriculum/syllabus.json
 *   node scripts/link-syllabus.mjs --check    only report
 */
import { readFileSync, writeFileSync } from 'node:fs';

const FILE = new URL('../shared/curriculum/syllabus.json', import.meta.url);
const syllabus = JSON.parse(readFileSync(FILE, 'utf8'));
const { books } = JSON.parse(readFileSync(new URL('../shared/books/lykeio.json', import.meta.url), 'utf8'));

const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ς/g, 'σ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** "Β1.2", "4-10", "4.10." → "1.2", "4.10". */
const number = (s) => s.trim().match(/^(?:§\s*|(?:Παρ|Κεφ)(?:άγραφος|άλαιο)?\.?\s*)?[A-ZΑ-Ω]?\s?(\d+(?:[.-]\d+)+)/)?.[1].replace(/-/g, '.') ?? null;
const bare = (s) => fold(s.replace(/^(?:§\s*|(?:Παρ|Κεφ)\.\s*)?[A-ZΑ-Ω]?\s?[\d.-]+[.:)]?\s*|^[A-ZΑ-Ω][.)]\s+/, '').replace(/[([].*$/s, ''));
/** The line leaves something out, or stops at some point. */
const LIMITS = /εκτ[όο]ς|χωρίς|(?:^|[\s(])έως|μέχρι|μόνο|δεν (?:περι|συμπερι)λαμβάν|εξαιρ/i;

let loose = 0, tied = 0;
for (const entry of syllabus.entries) {
  for (const book of entry.books) {
    for (const part of book.parts) {
      if (!part.chapter) continue;
      const chapter = books[book.id].chapters.find((c) => c[0] === part.chapter);
      const sections = chapter?.[2] ?? [];
      if (!sections.length || !part.lines.length) continue;
      const links = part.sections ?? [];
      part.lines.forEach((line, i) => {
        if (links.some((l) => l[1] === i)) return void tied++;
        const n = number(line);
        const name = bare(line);
        // The longest number that a section has: "8.2.1 …" belongs to section "8.2" when there is no 8.2.1.
        let found = n && sections.filter((s) => number(s[0]) === n);
        if (n && !found.length) found = sections.filter((s) => number(s[0]) && n.startsWith(`${number(s[0])}.`));
        if (!n) found = sections.filter((s) => bare(s[0]) === name && name.length > 5);
        // "3β. …" is a part of section "3. …".
        const inside = !n && line.match(/^(\d+)\s?[α-ω]{1,2}[.)]\s/)?.[1];
        const within = inside ? sections.filter((s) => s[0].match(/^(\d+)[.)]\s/)?.[1] === inside) : [];
        if (within.length === 1) {
          tied++;
          links.push([within[0][0], i, 1]);
          return;
        }
        // "5. Ο Κριμαϊκός Πόλεμος. Η υποενότητα: …" is about part of section "5. Ο Κριμαϊκός πόλεμος".
        const lead = line.match(/^(\d+)[.)]\s*(?=\p{L})/u)?.[1];
        const said = fold(line);
        const same = lead ? sections.filter((s) => s[0].match(/^(\d+)[.)]/)?.[1] === lead && said.split(' ').slice(1, 4).filter((w) => fold(s[0]).includes(w)).length >= 2) : [];
        // Before the first section, or a chapter that the catalogue has as one piece.
        const start = /^Εισαγωγ(?:ικό σημείωμα|ή(?:$| «))/.test(line) ? [['']] : [];
        const near = same.length === 1 ? same : start.length ? start : sections.length === 1 ? sections : [];
        if (!(found?.length === 1) && near.length === 1) {
          tied++;
          const whole = near === same && fold(near[0][0]) === said;
          links.push(whole ? [near[0][0], i] : [near[0][0], i, 1]);
          return;
        }
        if (found.length !== 1) {
          loose++;
          console.log(`? ${entry.name} · ${part.chapter} · ${line.slice(0, 90)}`);
          return;
        }
        tied++;
        const whole = !LIMITS.test(line) && (!n || number(found[0][0]) === n);
        links.push(whole ? [found[0][0], i] : [found[0][0], i, 1]);
      });
      if (links.length) part.sections = links.sort((a, b) => a[1] - b[1]);
    }
  }
}
console.log(`${tied} lines tied to their section, ${loose} not.`);
if (!process.argv.includes('--check')) {
  const row = (x) => JSON.stringify(x);
  const entry = (e) => `{"decision":${row(e.decision)},"name":${row(e.name)},"subjects":${row(e.subjects)}${e.notes?.length ? `,"notes":${row(e.notes)}` : ''},"books":[\n${e.books.map((b) => `{"id":${row(b.id)},"parts":[\n${b.parts.map((p) => `  ${row(p)}`).join(',\n')}\n]}`).join(',\n')}\n]}`;
  writeFileSync(FILE, `{"decisions":[\n${syllabus.decisions.map(row).join(',\n')}\n],"entries":[\n${syllabus.entries.map(entry).join(',\n')}\n]}\n`);
}
