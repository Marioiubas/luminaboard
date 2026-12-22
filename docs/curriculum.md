# What is examined

`shared/curriculum/` holds the official decisions, one layer per exam and year. Nothing in it comes
from the AI, and every mark in the app opens the decision's own words, number and address.

- `syllabus.json`: the decisions and, per subject and book, the lines of the decision with the
  chapter and section of our book catalogue each belongs to. Exclusions («εκτός από…», «έως και…»)
  stay inside the line.
- `exams.json`: the national exams: fields, days, how each paper is made up, how it is marked.
- `index.ts`: `syllabusAt(place)` answers *in / part / out / unknown* for a chapter or section.

For the exams of 2027 we have:

| Decision | Covers |
|---|---|
| Υ.Α. 90176/Δ2/06-07-2026, ΦΕΚ Β΄ 4210 | the ten subjects of the national exams |
| Υ.Α. 102749/Δ2/29-07-2026, ΦΕΚ Β΄ 4857 | the written school exams of the three classes |

## Rules

- **Silence is not "no".** A book that a decision does not name (solutions, grammars) is *unknown*.
- **No decision, no mark.** Subjects with teaching instructions only (Α΄ Βιολογία, Β΄ Φυσική γενικής,
  Β΄ Χημεία, Πληροφορική Α΄ and Β΄, Φιλοσοφία, Θρησκευτικά, Πολιτική Παιδεία, Αρχαία Β΄ γενικής) show nothing:
  what is taught is not the same as what is examined.
- Where the evening schools have a list of their own, ours is the day schools'.
- Lumina gets the same lines in her instructions and through the `syllabus` look-up. Where there is no
  decision she is told not to say what is examined.

## Every summer

1. Find the new decisions on diavgeia.gov.gr (usually July). Check later for amendments.
2. Add them to `decisions`, copy the lines word for word into `entries`, and remove last year's once its exams are over.
3. `node scripts/link-syllabus.mjs` ties each line to a section by number or title and prints those it
   cannot place. Set these by hand in `sections` (`[section, line, 1 if only a part]`).
4. Update `exams.json` (days, form), then `node --import tsx --import ./tests/setup.mjs --test tests/curriculum.test.ts`.

Known limits: the 2027 decision prints «98b12-28» for the Metaphysics passage (probably 982b); we keep
its wording. The catalogue has two sections of book 2399 with the same title, so both carry the same mark.
