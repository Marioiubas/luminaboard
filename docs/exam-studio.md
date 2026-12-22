# Exam studio

`/?view=exam` gives practice papers in the form of the Πανελλαδικές for Μαθηματικά, Φυσική, Οικονομία and
Πληροφορική. No account is needed. The home page's books tab and each examined subject link to it.

## Where a paper comes from

- `server/exam/{maths,physics,economics,informatics}.ts` make the questions. A maker picks numbers, works out the answer
  and returns both. A question whose answer the app cannot work out (a proof, an explanation) is marked by a person, with
  criteria and marks for each. No AI writes or marks anything here.
- Every item names the section of the book it asks about (`at`). `shared/exam/places.ts` looks it up in the ministry's
  decision for the exam year; a test fails if the decision does not name it. What the decision leaves out is not asked.
- `server/exam/paper.ts` puts a paper together from a number (1 to 999999): the same number gives everyone the same paper.
  A paper can be the whole exam, one part (Α to Δ) or practice on one section. The time is 180 minutes or its share.
- The page gets the questions only. `POST /api/exam/mark` makes the paper again, checks that its `rev` is still the one the
  student saw, and marks it. After a new version of the questions an old paper is refused, not marked wrongly.

## Marking

- `shared/exam/answers.ts` reads what students type: `3/2`, `0,75`, `√3/2`, `2π`, `(-∞, 1] ∪ [3, +∞)`, `x > 2`. A formula is
  compared as mathematics. What cannot be read is never wrong by default: it goes to a person.
- A program runs on hidden values (`judgeGlossa`). It gets its share of the marks from half of them right and up.
- `shared/exam/scores.ts` adds the marks for each section, the weakest first, with links to the official book, an
  experiment, and practice on that section.

The paper being written and the results stay in the browser (`lumina-exam`, `lumina-exam-log`). The clock is a fixed end
time, so closing the page does not stop it. At zero the paper hands itself in; without a network it waits for the button.

## Tests

- `tests/examTruth.test.ts` reads each question as a student would and solves it again another way (scans, small steps in
  time, sums), sharing nothing with the makers. It covers every numeric question of Β, Γ and Δ in maths and of Γ and Δ in
  physics and economics. Informatics answers come from running the program.
- `tests/examPaper.test.ts`: form, sections, what is hidden, right, wrong and unreadable answers.
- `e2e/exam.cjs`: a paper from start to marks in the browser.

True or false statements, multiple choice and the criteria for proofs were written by us. No program can check those:
**a teacher of each subject should read them** (`*_TF`, `*_CHOICES`, `MATHS_THEORY`, `PHYSICS_REASONS`, `ESSAYS`).
