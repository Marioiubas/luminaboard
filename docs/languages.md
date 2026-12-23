# Latin and Ancient Greek in the laboratory and the exam studio

Phases 35a and 35b of [the roadmap](roadmap-lykeio.md). Every form comes from a rule engine, not from a language model and not from a copied table.

# Latin

## What there is

| Where | What |
|---|---|
| Laboratory, "Ancient languages" | nouns, adjectives and pronouns (with degrees and adverbs) · verbs (all tenses and moods, infinitives, participles, gerund, supine) · what a written form can be · turning sentences |
| Exam studio, Λατινικά Γ΄ | a whole paper: Α (translation, 20), Β (introduction 10, etymology 10), Γ (grammar) and Δ (syntax), 30 marks each; exercises for each point of the decision, the introduction and lessons XVI–L |

Tables can be read or filled in. The laboratory screens are ordinary experiments: they go on the board, the class can follow, links and ready set-ups work, and the pickers can be set by voice.

**The lessons are not shown.** Their Latin and their translations belong to the school book, so part Α names a lesson and the student opens the book; a person marks the translation. Questions on lessons are in our own words (`server/exam/latinTexts.ts`).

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

# Ancient Greek

## What there is

| Where | What |
|---|---|
| Laboratory, "Ancient languages" | nouns, adjectives, pronouns and numerals (with degrees and adverbs) · verbs (barytone, contracted, liquid, -μι, irregular: all tenses, moods, voices, infinitives, participles) · what a written form can be |
| Exam studio, Αρχαία Ελληνικά Γ΄ | a whole paper: Α (10) and Β (40) on one of the 19 taught texts, Γ (unseen text, 50) on ten passages; exercises for each taught text, each heading of the Gymnasium's material, each of the 21 units and each introduction |

**Taught texts.** The Greek is ancient, so it is shown (`greekTaughtTexts.ts`: Perseus, with the readings of the school edition). The questions are ours: agrees with the text or not, what a word refers to, open questions with what a full answer says, a parallel passage (another taught text), author and work, kindred words, meanings (`greekTaughtA.ts`, `greekTaughtB.ts`, `greekTaught.ts`). The official paper has no part Δ, so a whole paper has three. A test checks that every quoted word is in its text. The translations in the school's file are copyrighted: do not copy them.

Everything is written with accents and breathings. Where a student types, six buttons put them on the letter before the cursor, because phones have no key for most of them.

## Where things are

- `shared/lang/greekAccent.ts`: accents, breathings, augment, contraction, comparing answers, the mark buttons. A word is stored with its long α, ι, υ marked, since the accent depends on them; the marks are not shown.
- `shared/lang/greek.ts`: declensions, degrees, conjugations. `[]` means the form does not exist.
- `shared/lang/greekWords.ts`: the words, with our own short meanings.
- `shared/lang/greekIndex.ts`: every form, looked up by how it is written. Building the list takes a moment, so the page does it in a worker.
- `server/exam/greekTexts.ts`: the passages (ancient authors, public domain) with our own translation, questions and syntax notes.
- `server/exam/greek.ts`: the questions, each tied to the decision through `shared/exam/places.ts`.

## How answers are marked

- Capitals and the movable ν don't matter. All accepted forms count (`βελτίονα`/`βελτίω`).
- **Right letters with a wrong or missing accent or breathing get half the marks**, and the page says why. This is our choice, not an official rule. The teacher can change any mark.
- Translation and comprehension are marked by a person, with our translation and marks beside each phrase.

## How it was checked

- `tests/ancientGreek.test.ts` has forms written out by hand, and goes through every form for exactly one accent on a letter that can carry it and one breathing.
- During the build the forms were compared with the tables of an outside dictionary, for the part of the words whose tables could be read. The differences were read one by one. Nothing from it is stored here.
- `e2e/greek.cjs` goes through all of it in the browser, in Greek.
- **Not done:** a teacher of Ancient Greek has not yet read the translations, the syntax notes and the statements.
