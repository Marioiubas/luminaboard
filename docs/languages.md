# Latin in the laboratory and the exam studio

Phase 35a of [the roadmap](roadmap-lykeio.md). Every form comes from a rule engine, not from a language model and not from a copied table.

## What there is

| Where | What |
|---|---|
| Laboratory, "Ancient languages" | nouns, adjectives and pronouns (with degrees and adverbs) · verbs (all tenses and moods, infinitives, participles, gerund, supine) · what a written form can be · turning sentences |
| Exam studio, Λατινικά Γ΄ | parts Γ (grammar) and Δ (syntax), 30 marks each, and exercises for each point of the decision |

Tables can be read or filled in. The laboratory screens are ordinary experiments: they go on the board, the class can follow, links and ready set-ups work, and the pickers can be set by voice.

**What is missing, and said on screen:** parts Α (translation) and Β (comprehension). They ask about the taught texts, and we have not written questions on them.

## Where things are

- `shared/lang/latin.ts`: declensions, degrees, conjugations. `[]` means the form does not exist.
- `shared/lang/latinWords.ts`: the words, with our own short meanings. Most are also in the school book's list; texts and notes of the book are not copied.
- `shared/lang/latinIndex.ts`: every form, looked up by how it is written.
- `shared/lang/latinTurns.ts`: sentences built from parts, so that question, answer and steps come from the same rule.
- `server/exam/latin.ts`: the questions. Each is tied to a line of the 2026–27 decision through `LATIN_POINTS` in `shared/exam/places.ts`.

## How answers are marked

- Capitals, long marks, `j`/`i` and `v`/`u` don't matter. All accepted forms count (`amaveris`/`amaris`, `-ere` for `-erunt`).
- In a turned sentence the words may stand in any order, but `a`/`ab` must be right before its noun.
- A sentence that isn't right gets a share of the marks for the words that had to change and are right, never the full marks. The teacher can change any mark.
- Only the forms the sentence was built to give are accepted. A different correct wording needs the teacher.

## How it was checked

- `tests/latin.test.ts` has forms written out by hand from the grammar, the marking rules and the size of the papers.
- During the build the forms were compared with those of an outside Latin word tool, kept outside the repository because of its licence. The differences were read one by one: either ours was corrected or the other tool lacked the form.
- `e2e/latin.cjs` goes through all of it in the browser, in Greek.
- **Not done:** a teacher of Latin has not yet read the statements, the syntactic roles and the sentences.
