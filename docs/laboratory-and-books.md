# Laboratory and school books

Built for the Γενικό Λύκειο: experiments for the five science subjects, and the contents of the
official books, so that a lesson starts from a chapter instead of an empty board.

## Laboratory

- 54 experiments. The list, their school years, matching chapters and the words that open them by
  voice are in `shared/lab/catalog.ts`; the physics, maths, chemistry and biology behind them in
  `shared/lab/models.ts` and `models2.ts` (no drawing, unit-tested); the ΓΛΩΣΣΑ interpreter in `shared/lab/glossa.ts`.
- One file per subject draws them: `client/src/components/lab/*.tsx`, on the shared kit `kit.tsx`.
  Letters inside a picture use `ft(size)`, which makes them larger when the picture is shown small.
- Two are open-ended: `circuit-builder` (any circuit on a grid, solved by node voltages) and `custom`
  (the teacher's own formula; every free letter becomes a slider, `shared/lab/custom.ts`).
- Every experiment gets the same tool bar from `bench.tsx`, without knowing about it:
  ready set-ups with a question (`shared/lab/setups.ts`), own set-ups (kept in that browser),
  Record (reads the settings and results off the screen into a table with a graph, a best line and a
  CSV file, `shared/lab/measure.ts`), Hide results, a question for the class, speed, a picture, and
  a link that carries the settings (`&s=`). Its own values start with `_` in the shared state.
- A result written inside a drawing goes in `<Ans>` (or `useAnswer()`), so that Hide covers it too.
- Three places: the Laboratory tab at home (`?view=lab&id=<id>` links to one), on a slide as a
  pinned card (`lab:<id>`), and in a student's own study board.
- On a slide the teacher's settings are shared: `ai:sync_state` is accepted from the teacher only,
  checked by `sanitizeSyncState`, saved with the room, and students see the controls locked.
- Lumina opens one by name («άνοιξε το πείραμα με τις κρούσεις»): tool `open_lab`.

To add one: an entry in the catalogue, its calculations in `models.ts` with a test, a component, its
line in `index.tsx`, and set-ups in `setups.ts`. `node e2e/run.cjs lab` then opens it on a desktop and a phone by itself;
`lab-tools` checks the tool bar.

## School books

- `shared/books/lykeio.json` holds titles, chapter names and addresses only, read from
  ebooks.edu.gr by `node scripts/build-lykeio-books.mjs`. The books' text is not copied: the
  licence makes them available from the official site only, so every chapter links there.
- A lesson or study board can carry a chapter (`lesson`). The server accepts only chapters that are
  in the catalogue (`sanitizeLessonChapter`).
- The AI is told the class, subject and chapter (`server/ai/lessonPrompt.ts`), must not quote the
  book, and must not say what is in the exam material: that changes every year.
- Run the script again each September; a changed chapter address only affects links.
