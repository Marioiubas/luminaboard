# Exam studio

`/?view=exam` gives practice papers in the form of the official exam: the ten national subjects, and those inside the school as they are written. It began with Μαθηματικά, Φυσική, Χημεία, Βιολογία,
Οικονομία and Πληροφορική. No account is needed. The home page's books tab and each examined subject link to it.

## Where a paper comes from

- `server/exam/{maths,physics,chemistry,biology,economics,informatics}.ts` make the questions. A maker picks numbers, works out the answer
  and returns both. A question whose answer the app cannot work out (a proof, an explanation) is marked by a person, with
  criteria and marks for each. No AI writes or marks anything here.
- Every item names the section of the book it asks about (`at`). `shared/exam/places.ts` looks it up in the ministry's
  decision for the exam year; a test fails if the decision does not name it. What the decision leaves out is not asked.
- `server/exam/paper.ts` puts a paper together from a number (1 to 999999): the same number gives everyone the same paper.
  A paper can be the whole exam, one part (Α to Δ) or practice on one section. The time is 180 minutes or its share.
- The page gets the questions only. `POST /api/exam/mark` makes the paper again, checks that its `rev` is still the one the
  student saw, and marks it. When the questions have changed since, it opens the sealed copy instead: `/api/exam/paper`
  also sends the paper with its answers, encrypted (`server/exam/sealed.ts`, AES-256-GCM, key from `SESSION_SECRET`). The
  page keeps it and cannot read it. Without the copy, or with one the server cannot open, the paper is refused, not marked wrongly.

**Latin** has a whole paper: Α 20, Β 20, Γ 30, Δ 30. Part Α does not show the lesson: the student opens the book. See [languages.md](languages.md).

**History** (Ιστορία Προσανατολισμού) has a whole paper, 4 × 25. Α: three terms (15) and a closed question the app marks, on statements, dates or
matching (10). Β: two questions of knowledge (15, 10), never on the chapters Γ and Δ of the same paper ask about. Γ and Δ: a source each, in two halves (13, 12).
The decision only sets two groups of 50; the split follows the papers of 2025 and 2026.
- Questions: `server/exam/historyA.ts` to `historyD.ts`, one `Topic` for each of the 19 lines. Sources: `historySources.ts`. What builds them: `history.ts`.
- A source is a genuine text (a state act, a treaty, a speech, an author dead for over seventy years) with its citation, or a table of figures. Never write one yourself, and don't add
  modern authors or translations. `tests/history.test.ts` checks the shape; comparing with the book is done by hand, because the book's text must not be in this repository.
- The questions, criteria and explanations are in our own words. The book is linked, not copied.

**Ancient Greek** has a whole paper of three parts, like the official one: Α 10 and Β 40 on one taught text (folded the second time), Γ 50 on an unseen text (translation 20, comprehension 10, forms 10, syntax 10).

**Νεοελληνική Γλώσσα και Λογοτεχνία** has a whole paper; all but 5 to 8 marks are for a person: [essays.md](essays.md).

## Exams inside the school

`shared/curriculum/schoolExams.json` holds the form of each paper of Α΄, Β΄ and Γ΄ Λυκείου that is not national: ΥΑ 102474/Δ2/2021 as
changed by 104182/Δ2/2022, two hours, four Θέματα of 25; the language papers have forms of their own, and Νεοελληνική lasts three hours. Two of them (`bank`) are drawn from the ministry's question bank; the
teachers of the class set the rest. `examFormOf(id)` gives the form of any subject, national or not.

| Subject | Questions |
|---|---|
| Άλγεβρα Α΄, Άλγεβρα Β΄ | `server/exam/school/algebraA.ts`, `algebraB.ts`: every line of the decision, at least five each |
| Μαθηματικά Προσανατολισμού Β΄ | `server/exam/school/orientationB.ts`: every line, at least five each |
| Μαθηματικά Ανθρωπιστικών Σπουδών Γ΄ | `server/exam/school/statisticsC.ts`: every line, at least five each. Θέμα 1 asks for theory (definitions, or one proof of the book) |
| Γεωμετρία Α΄, Γεωμετρία Β΄ | `server/exam/school/geometryA.ts`, `geometryB.ts`: every line, at least five each. The proofs that the decision leaves out are not asked. Themes 2 to 4 have proofs too, marked by criteria. `tests/schoolGeometryTruth.test.ts` builds each figure from the numbers of the question and measures the answers on it |
| Φυσική Α΄, Φυσική Προσανατολισμού Β΄ | `server/exam/school/physicsA.ts`, `physicsB.ts`, on the shared form of the science papers (`science.ts`): every line, at least five each. What the decision leaves out (the r.m.s. speed, the work of an isothermal change, Cp and Cv) is not asked. `tests/schoolPhysicsTruth.test.ts` plays each event again from the forces, step by step, walks each gas along its path, and works out every option of the questions with a reason |
| Χημεία Α΄ | `server/exam/school/chemistryA.ts`, with formulas, names and masses worked out by rules in `chemistryNames.ts`: every line, at least five each. Electrolytes, reaction speed and stoichiometry are not in the decision and are not asked. A formula or a name is typed and read by `shared/exam/chemWords.ts` (subscripts, Greek capitals, accents, endings and articles do not count; capital and small letters do). `tests/schoolChemistryTruth.test.ts` counts atoms, balances by trying whole numbers, checks every name against its ions and works out every option |
| Βιολογία Β΄ | `server/exam/school/biologyB.ts` (questions in `biologyBFacts.ts`, `biologyBTrue.ts`): every line, at least five each. Θέμα 3 always has a graph or a table, and Θέματα 3 and 4 are halves of 12 and 13 marks from different chapters. Graphs are drawn by `LineChart.tsx` in one ink, so they read the same in print; the numbers of the experiments are invented. `tests/schoolBiologyTruth.test.ts` reads each graph and table again and works the answers out from it |
| Ιστορία Α΄ | `server/exam/school/historyA.ts` (topics in `historyAGreece.ts` and `historyARome.ts`, sources in `historyASources.ts`), made by `server/exam/historyKit.ts`, which the history of the national exams uses too: all 19 lines. Themes 2 and 4 stay off the sections of the terms and of theme 3, as the official form asks. The ancient texts are genuine and the modern Greek is our own rendering from the original, never the school book's. The facts were compared with the school book. `tests/schoolHistory.test.ts` |
| Ιστορία Β΄ | `server/exam/school/historyB.ts` (topics in `historyBMiddle.ts` and `historyBModern.ts`, sources in `historyBSources.ts`), on the same kit: all 35 lines. The documents are genuine, in our own modern Greek from the original (Greek, Latin, Italian, French, English); three of them (Fulbert, Villehardouin, Rousseau) from an old English translation, and the source line says so. Sections with no document we could use have a table of facts from the lesson, marked as made for the app. `tests/schoolHistory.test.ts` |
| Ιστορία Γενικής Γ΄ | `server/exam/school/historyC.ts` (topics in `historyCWar.ts` and `historyCModern.ts`, sources in `historyCSources.ts`), on the same kit: all 32 lines, and only the parts of a section the decision names. The documents are genuine, in our own modern Greek from the original (Greek, English, French); the decree on peace of 1917 is from an English translation, and the source line says so. The other sections have a table of facts from the lesson, or of election results. Two chapters have a line called «Εισαγωγικό σημείωμα»; `placeWithin` keeps them apart in the coverage table. `tests/schoolHistory.test.ts` |
| Λατινικά Β΄ | `server/exam/school/latinB.ts` (lessons I–XV in `latinBLessons.ts`, the 49 set phrases in `latinPhrases.ts`), on the rules of the Γ΄ subject: all 55 lines. The decision names the fifteen lessons in one line; each lesson has its own section here. The numbering of the paper, 1 to 4, is ours: the decision lists the questions without numbers. The texts of the lessons are not shown. `tests/latinB.test.ts` |
| Αρχαία Α΄ | `server/exam/school/greekA.ts` (eleven excerpts of the eight passages read in the original, in `greekATexts.ts`; the six read in translation, and the two historians, in `greekAClaims.ts`): all 42 lines. The four parts of a paper are on one passage. The passages read in translation are shown only as a few lines in our own words. `tests/greekA.test.ts` |
| Αρχαία Προσανατολισμού Β΄ | `server/exam/school/greekB.ts` (For Mantitheus in eight excerpts, each with a parallel text, in `greekBTexts.ts`; the introduction in `greekBClaims.ts`): all 12 lines. A paper has two parts of 50, as in the decision. The unseen passages are nine of those of Γ΄, with more text where they were short, and only the grammar and syntax of Α΄. `tests/greekB.test.ts` |
| Νεοελληνική Β΄ | `server/exam/school/languageB.ts`, on the form that Α΄ and Β΄ share (`languageSchool.ts`): all eight themes. Each theme has a text of our own (`languageBTexts.ts`) and a literary text by a writer who died more than seventy years ago (`languageBLiterary.ts`). Parts 1 and 2 of a paper are on one text, 3 and 4 on another, so there are 64 papers. All but 10 marks are for a person; Lumina may write remarks, as in Γ΄. `tests/languageB.test.ts` |
| Νεοελληνική Α΄ | `server/exam/school/languageA.ts`, on the same form: all nine themes, each with a text of our own (`languageATexts.ts`), and the two units of literature with ten texts (`languageALiterary.ts`: four for «Τα φύλα», six for «Παράδοση και μοντερνισμός»). 1.1 is five statements in one paper and a summary in the next. Every one of the 90 pairs of texts comes up. `tests/languageA.test.ts` |

- `theme1.ts` makes Θέμα 1: five true or false (10) and the proof of one proposition of the book (15), never a statement from the section of the proof.
- The questions are our own. Those of the ministry's bank may not be used commercially without permission: don't copy them.
- `tests/schoolAlgebraTruth.test.ts` reads each exercise as a student does and solves it again another way (scans for roots,
  tries numbers in inequalities, adds up progressions). A new exercise without a second solution fails it.
- To add a subject: a bank in `server/exam/school/`, its id in `BANKS` (`paper.ts`) and `EXAM_SUBJECTS` (`shared/exam/types.ts`), a truth test, and its line in `CoveragePage.tsx`.

## Marking

- `shared/exam/answers.ts` reads what students type: `3/2`, `0,75`, `√3/2`, `2π`, `(-∞, 1] ∪ [3, +∞)`, `x > 2`, also with the χ of a Greek keyboard. A formula is
  compared as mathematics. What cannot be read is never wrong by default: it goes to a person. When two formulas could only
  be compared at sample values and not proved equal, the mark says so.
- It also reads what a class writes by hand: `½`, `1 1/2`, `ημ30°`, `40%`, `ρίζα 3`, `x ≠ 1`, `ℝ*`, `x > 1 και x < 3`. A right answer
  written in a way the school does not accept keeps its marks and gets a `tip` («Στο άπειρο η αγκύλη είναι πάντα ανοιχτή»).
- **A wrong answer names the likely mistake** (`slip`, `shared/exam/slips.ts`). First the mistakes the question itself names:
  `slips: [[what it leads to, what to say], …]` in `num`, `formula` and `set`, one text for each wrong option in `choice`, the likeliest
  first. Then what the two answers show by themselves: opposite sign, wrong power of ten, Celsius for kelvin, wrong brackets, a
  missing piece. When neither fits, nothing is said. A named mistake that gives the right answer with today's numbers is
  left out, and a number that is exactly a named mistake is never excused as rounding.
- To write one: compute the value from the same variables with the wrong step in it, and say what went wrong and what to do
  instead, in one or two sentences, without the right number. `tests/examMistakes.test.ts` types every one of them in and fails when it is marked
  right, hears another sentence, or can be seen before handing in.
- `shared/exam/mistakes.ts` finds the mistakes at least two students of a class made alike; the teacher sees them as soon as the sheets are in.
- A program runs on hidden values (`judgeGlossa`). It gets its share of the marks from half of them right and up.
- `shared/exam/scores.ts` adds the marks for each section, the weakest first, with links to the official book, an
  experiment, and practice on that section. It uses the mark that counts: a person's when there is one, otherwise the app's.
  An item over several sections shares its mark among them, and the shares always add up to it (`tests/examScores.test.ts`).

The paper being written and the results stay in the browser (`lumina-exam`, `lumina-exam-log`). The clock is a fixed end
time, so closing the page does not stop it. At zero the paper hands itself in; without a network it waits for the button.

## Class papers

A teacher gives a paper from the classroom (Class menu, «Διαγωνίσματα τάξης»). `server/exam/classStore.ts` keeps the whole
paper with its answers, so later changes to the questions do not touch it.

- **Students** open a link, write their name and get a sheet with a number. The server saves the answers every half
  minute, the browser at once. The clock runs from their own start. A late sheet is taken and marked as late. They never
  see the paper's seed: it would lead to the answers on the practice page.
- **Two devices.** A page sends only the answers written since its last save, each with how long ago. The server keeps the
  newest for each question, so an old tab cannot put back old answers. For the same question on both, the newest wins and
  the other text is not kept. After the time and the grace period no more answers are saved.
- **Written on paper.** The page is photographed under its question and shown to whoever marks
  ([handwriting and scans](handwriting-and-scans.md)).
- **Markers.** The teacher is the first. The app fills in what it worked out; any mark can be changed. With two markers, a
  colleague gets a link that shows numbers, not names, and none of the first marker's marks.
- **The rule** (`finalMark` in `shared/exam/marking.ts`) is the national one: the mean of the two, and when they are more
  than 12 of 100 apart a third marks and the two highest count. On one part of a paper the limit is in proportion.
- **Marks** reach students only when the teacher gives them, and only for finished sheets. The teacher also sees the class's
  marks by section. A mark with «≈» is an estimate: the teacher gave one mark to a question on several sections.
- **Privacy.** Retention replaces names here as in homework. The papers are in the data export, and are deleted with the
  classroom or the account.

- **Before and after.** A short test before the teaching and one after, in two versions that change over, to see whether
  the class learned: see [learning intelligence](learning-intelligence.md#before-and-after).

## A whole school at once

- **Class papers, sheets and marks live in Postgres**, in tables of their own (`lumina.exam_papers`, `lumina.exam_sheets`), not in
  the server's file with a copy made later (`server/exam/classTables.ts`). «Saved» and «handed in» mean that they are written there.
  Without a cloud database they are in the server's own file, as before. Papers found in that file move to Postgres at the first
  start with one.
- **Nothing is locked.** Each row has a version. A change is worked out from the row as it is and written only if the version is still
  the same, otherwise worked out again. So two devices, two markers or two servers cannot write over each other.
- **When the database is away** the server tries for 4 seconds and then answers 503. The page keeps the answers and sends them again.
- **The page keeps trying.** With no connection, a busy server or a restart, opening, starting and handing in are repeated,
  with waits that grow and differ from phone to phone. This includes the hand-in when the time ends.
- **One school, one address.** Opening, writing and handing in papers and homework have an allowance of their own, 15 times
  `API_RATE_LIMIT_PER_MIN`. Successful sign-ins do not use up the limit on guessing passwords.
- **Help from the AI is counted by class.** A student without an account who asks from a lesson, or photographs an answer for
  shared homework, counts for the class: four times `AI_RATE_LIMIT_PER_MIN` and `AI_DAILY_QUOTA_PER_IP`, inside the daily allowance
  of the teacher's school. The teacher must have an account. Anybody else is counted by address, so students who practise on their
  own at school still share one allowance. A request is counted when the site's key is really used, also after a key of somebody's
  own has failed (`server/security.ts`, `tests/aiAllowance.test.ts`).
- **A lost sheet.** If the server no longer has it, the answers stay on the device and go into the new sheet when the same
  name starts again.
- **Homework and the approvals of questions are still copied**, and say whether their copy is there (`server/receipts.ts`). A late
  answer carries a receipt, and the page asks with it until the copy is made (`GET /api/saved/<receipt>`). The teacher sees nothing when
  all is well, «Κρατήστε τη σελίδα ανοιχτή» when it is late, and a request to look again when the server stopped before it could tell.
  A student's homework goes again by itself, and is kept once. A server that stops in order leaves word for the next one, so a deploy
  alarms nobody.
- Several servers can give and mark the same paper at the same time. The classroom itself (board, live lesson) still belongs to one
  server, see `docs/roadmap-lykeio.md`.
- **Going back to a version from before this** (December 2026): that version does not look in the new tables, so it shows no class
  papers. They are not lost, and are there again with the newer version.

`e2e/exam-rush.cjs` rehearses this with 120 students, one address, a deploy and three crashes, on a private server with a
quarter of a processor (`--students`, `--cpu`). It is a simulation: the live server has not been loaded.

## Tests

- `tests/heavyUse.test.ts` and `e2e/exam-rush.cjs`: limits per address, confirmations, crashes.
- `tests/classExams.test.ts` and `e2e/class-exam.cjs`: sheets, lost connections, three markers, who sees what, privacy.

- `tests/examTruth.test.ts` reads each question as a student would and solves it again another way (scans, small steps in
  time, sums), sharing nothing with the makers. It covers every numeric question of Β, Γ and Δ in maths and of Γ and Δ in
  physics and economics. Informatics answers come from running the program.
- `tests/examChemTruth.test.ts` and `tests/examBioTruth.test.ts` do the same for chemistry (counting atoms, charge
  balance) and biology (cutting strings, reading all four directions of a gene, trying every genotype of a family).
- `tests/informaticsBank.test.ts` runs what the statements say about ΓΛΩΣΣΑ in our interpreter.
- `tests/latin.test.ts` looks up every form in the later Latin sentences, compares it with the case, tense and mood its
  answer names, and checks that every examined line has at least five questions.
- `tests/examDepth.test.ts`: every examined line of maths, physics, chemistry, biology, economics, computer science and
  Ancient Greek has at least five questions, and no statement is there twice.
- `tests/examSealed.test.ts`: a sealed paper is marked after the questions change; a changed or foreign one is refused.
- `tests/examPaper.test.ts`: form, sections, what is hidden, right, wrong and unreadable answers.
- `e2e/exam.cjs`: a paper from start to marks in the browser.

True or false statements, multiple choice and the criteria for proofs were written by us. No program can check those:
**a teacher of each subject should read them** (`*_TF`, `*_CHOICES`, `MATHS_THEORY`, `PHYSICS_REASONS`,
`CHEMISTRY_REASONS`, `BIOLOGY_WRITTEN`, `ESSAYS`).
