# What we cover, and what is missing

`/?view=coverage` is public. For every subject of the two exam decisions (national, and inside the school) it lists every
line of the decision, word for word, with the number of question kinds we have on it. The home page's books tab links to it.
`GET /api/coverage` gives the same as data.

## Where it comes from
- `server/exam/coverage.ts` counts the questions themselves; no number is written by hand. `placeLine` in
  `shared/exam/places.ts` gives the line each section rests on.
- A line that the decision names twice shows its questions at both places and counts them once.
- Νεοελληνική Γλώσσα has no chapters in the decision. Its lines are what a student is asked to do, in the decision's words
  (`LANGUAGE_LINES`).
- **Questions** are kinds: an exercise with new numbers each time is one. Fewer than three (`FEW`) is marked as few.
- "Marked only by a person" are the questions where the app marks nothing.

A line with a question is not a line fully taught: the number tells how thin it is, not how good.

## Who checked
- What our tests vouch for is said per subject (`checkedByUs` in `CoveragePage.tsx`). Change it when the tests change.
- **A teacher's check** goes in `TEACHER_CHECKS` (`shared/exam/coverage.ts`): the subject, the sections read, the date, what was
  read. Add it only after the teacher has read the questions and what they found is corrected. No name: the page is public.
  Until then the page says that no teacher has read them. Today that is true for every subject.

## The rule for new content
Look here first. A new subject, or more questions where there are already many, comes after the gaps: today Ιστορία (none), the taught texts of
Αρχαία and Λατινικά, comparing two texts in Γλώσσα, and all exams inside the school. Μαθηματικά, Φυσική, Χημεία, Βιολογία, Οικονομία and
Πληροφορική have questions on every examined section; `tests/coverage.test.ts` fails if one is lost.

A question goes on a line only if it asks what that section teaches. An introduction gets questions on what the introduction says.

Tests: `tests/coverage.test.ts` (every line is there, every question is counted, a paper can be made for every section),
`tests/examTruth.test.ts` (exercises solved again another way), `tests/informaticsBank.test.ts` (programs with an error, stacks, queues, boundary values),
`e2e/coverage.cjs`.
