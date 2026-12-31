# Laboratory and school books

Built for the Γενικό Λύκειο: experiments for the five science subjects, and the contents of the
official books, so that a lesson starts from a chapter instead of an empty board.

## Laboratory

- 71 experiments. The list, their school years, matching chapters and the words that open them by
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
- How a teacher arranges one is in [On the board](#on-the-board).

To add one: an entry in the catalogue, its calculations in `models.ts` with a test, a component, its
line in `index.tsx`, and set-ups in `setups.ts`. `node e2e/run.cjs lab` then opens it on a desktop and a phone by itself;
`lab-tools` checks the tool bar.

### Chemistry and heredity

- `shared/lab/chem.ts` (balancing, gas equilibrium, pH) and `shared/lab/genes.ts` (crosses, family trees) serve both the
  experiments and the exam papers, so the two can never disagree.
- `acid-table` works out the pH with the school's approximations and again from the balance of charges; when the two
  drift apart it says that the approximation is not allowed.
- `pedigree` tries every genotype of every person. A way of inheritance is ruled out only with the family that shows it,
  and a probability is given only when the tree settles the parents' genotypes.

### Maths studio

`maths-studio` answers five questions about a formula of x: full study, equation or inequality, tangent, area, limit.

- Nothing here comes from an AI. `shared/math/exact.ts` keeps expressions as fractions of polynomials in x, e^u, ln u,
  roots, sin and cos with whole-number coefficients; `solve.ts` finds zeros, signs and limits; `integrate.ts` finds an
  antiderivative and proves it by differentiating; `study.ts` writes the steps in Greek or English.
- An exercise has 4 seconds. What was ready by then stays and the rest says that the time was over; nothing worked out
  after that is trusted (`fresh` and `late` in `exact.ts`). Before this, a slow device could be told that $x^2\ln x$ has
  no antiderivative, and a right line of a student's solution could be called wrong. An equation in one unknown that the
  exact algebra cannot solve is checked by plain numbers: a lost root is a mistake, a gained one a reminder to check.
- Every statement is also compared with plain numbers of the formula as typed. When no rule reaches an answer, that
  part is marked and says why. Absolute values, cube roots and branches are refused by name.
- Trigonometric functions are studied on [0, 2π] unless ends are given.
- `tests/fixtures/mathsStudio.json` holds 46 studies and 20 areas worked out separately with SymPy.
- By voice: tool `study_function`. «Κάνε μελέτη της χι επί λογάριθμο χι» needs no AI (`server/ai/spokenFormula.ts`); a
  sentence that can be read in two ways («χι συν ένα δια χι») goes to the planner.
- A formula may hold up to three letters (x² − 2κx + 5). Each gets a slider and the study is worked out again for the
  value it stands at (`shared/math/letters.ts`). It does not solve for every κ: that is the step checker's work.
- **Exercises** (`shared/lab/studyBank.ts`): 39 for the three classes, and «Κάντε την άσκηση» for any function the study solves. Only the
  settings are kept; the words are written from them, with the function as typed (`shared/math/asTyped.ts`), and the solution is the study.
- **Method.** Each step opens what the school book asks for there: why, how, what to write, the usual mistake
  (`shared/math/method.ts`, fixed text, no AI). A question to Lumina about the step goes to `POST /api/lab/method`. The
  server works the step out again and gives the AI those lines to explain. While somebody is still answering the step it
  gets no lines, and a reply that holds the answer is asked for once more and then not shown (`server/ai/methodTalk.ts`).
- **You first.** Each step asks before it shows: `shared/math/tries.ts` marks the answer by its value, so 1/3, 0,33 and
  x > 0 or (0, +∞) all count. It says when only an end is wrong or something is missing, never what it is. On a live
  board everyone answers on their own screen and the class goes on when the teacher does.
- On a board the teacher writes a step on the slide with one press; it starts at the top, clear of the experiment and of
  what is there. A point on the curve with its tangent is dragged for the whole class. Check: `node e2e/run.cjs lab-board`.

### ΓΛΩΣΣΑ workbench

`glossa` runs programs in the teaching language of Πληροφορική Γ΄ and goes through them one command at a time.

- `shared/lab/glossa.ts` keeps an event for every command: its line, what it changed, what its condition came to. Steps,
  stops (press a line's number) and the variables of whatever is running are read from those events.
- The value table can be filled in by hand and checked, as on the exam paper.
- `shared/lab/glossaLint.ts` finds mistakes by reading: undeclared names, a loop nothing ends, `/` into an ΑΚΕΡΑΙΑ, input
  or output inside a function.
- 18 exercises (`shared/lab/glossaTasks.ts`), written by us. `POST /api/lab/glossa/check` runs the program on the
  example, on corner cases and on fresh random values, next to our own solution (`server/lab/glossaJudge.ts`). No AI. Words
  written in front of a value do not matter; values and asked-for messages do. A failed hidden test says what kind of
  values it had, not the values. The solutions never reach the browser, but this repository is public.
- `tests/glossaWorkbench.test.ts` compares every solution with answers worked out separately in JavaScript.

### Simulations written as data

The economics experiments and everything in the Simulation studio are not screens but descriptions (`SimSpec`,
`shared/sim/spec.ts`): sliders, constants, rates of change, results, drawings, and the laws that must hold. The same
description is what Lumina writes when a teacher says «φτιάξε μια προσομοίωση με μια μπάλα που πέφτει σε λάδι».

- Nothing in a description is ever run as code. Formulas are read by `shared/sim/expr.ts`, which knows numbers, names
  and about twenty functions.
- `buildSim` (`shared/sim/model.ts`) refuses a description whose units do not agree, that gives something other than a
  number at the ends of its sliders, that moves too fast for the solver, or whose own law does not hold
  (e.g. energy + heat = starting energy), or that turns units by hand (`f/100` with f in %: units and laws still fit, but
  the number is a hundred times off; the first live check found this in 4 of 9 answers). The browser checks again what the server sends.
- From the AI (`server/ai/simulationEngine.ts`, `POST /api/ai/simulation`): a refused description goes back once with
  the list of mistakes. If the second is wrong too, the teacher is told so and nothing opens.
- **What the checks cannot see:** a formula with the right units and the wrong idea. That is why the formulas are listed
  under the picture, and why one from Lumina says to read them before class.
- A short request that names a ready experiment opens that one («φτιάξε μια προσομοίωση με κρούσεις»).
- In a lesson the description travels with the experiment's settings, so students see the same one, locked.
- Economics (`shared/sim/economics.ts`): eight experiments on the chapters of the Γ΄ book. The numbers of worked
  exercises are in `tests/sim.test.ts`. The production and cost curves are smooth, while the book's tables use
  differences (ΔTP/ΔL); the screen says so.
- To add one of these: a description, an entry in the catalogue, set-ups, and one line in `economics.tsx`.
- Checks: `tests/sim.test.ts`, `tests/simulation.test.ts` and `node e2e/run.cjs studio` (the AI is played by the script).

### Exercises

«Άσκηση» above an experiment gives an exercise with numbers of its own. 115 kinds over 56 experiments
(`shared/lab/exerciseBank.ts`), and any simulation Lumina builds gets some from its own formulas.

- The answer is never written down anywhere: the experiment's own functions (`models.ts`, `chem.ts` …) work it
  out from the settings. An exercise is a kind and a number (`motion-stop:3`), so a link or a second screen
  gives exactly the same one. Changing a kind's `make` changes what old links show.
- Two sorts. In one a number is asked and the results are hidden; the graphs stay, and reading one is fair. In the
  other the experiment has to be set so that something happens, and every setting that does it counts.
- Marking (`shared/lab/exercises.ts`) takes any way of writing the number and any unit of the same quantity,
  within 2 % unless the kind says otherwise. A usual mistake, a wrong sign or a lost power of ten is named.
- In a lesson the class gets the exercise as it is on the board. A student who follows types an answer, or works on
  their own copy of the experiment when it has to be set. The server marks each answer again
  (`server/exerciseResults.ts`) and the teacher sees how many answered, how many were right and the usual
  mistakes: no names, no grade, nothing kept after the lesson.
- **The teacher's own numbers** (`shared/lab/ownNumbers.ts`): the numbers in the text of an exercise are buttons that open for
  typing (234 numbers in 98 of the 106 kinds). «Αριθμοί από το πείραμα» takes what the sliders have now. The answer and the
  solution follow, and a number that would make a wrong or impossible exercise is refused with the reason (`fit` and `inside`
  in the bank, `shared/lab/ranges.ts` for the sliders). They travel in the exercise's key: `motion-stop:3~v0=20,a=-5`.
- **From the book**: «Όλες οι ασκήσεις» lists them all, links the chapter's own exercise pages and the official solutions
  (`shared/lab/bookLinks.ts`; linked, never copied), and has a box for pasting an exercise. `POST /api/lab/read-exercise`
  (`server/ai/readExercise.ts`) asks the AI only which of ours it is and which numbers it has. The app writes it again in its
  own words, points out numbers the pasted text does not have, and starts it when the teacher agrees. The solution is the app's.
  An exercise that asks for something the experiment does not work out is refused. How often the real AI matches rightly has not been measured yet.
- **On the board**: the text, or the text with its solution, is written beside the experiment.
- To add one: a `find` or a `goal` in the bank, and its experiment (for a goal, its name too) in `exerciseLabs.ts`.
- Nobody but us has checked the wording yet. The texts are our own, not from the books.
- Checks: `tests/exercises.test.ts`, `tests/ownNumbers.test.ts`, `tests/studyBank.test.ts`, `tests/exerciseResults.test.ts` and `node e2e/run.cjs exercises`.

### On the board

A teacher makes an experiment theirs without leaving the slide. It all travels in the shared settings
(`shared/lab/look.ts`, keys that start with `_`), so the class sees the same and it is there after a reload.

- **Dragged in the picture.** The launch arrow and the height of a throw, the top of a slope, the velocity
  arrows of a collision, the body on a spring, the car and the moment on its graph, M and N of a tangent, α and β of an
  integral, a transformed graph, the ends, the focus and M of a conic, the vertex of a parabola, the two lines of a
  system, the volume of a titration, the point of an enzyme's curve. A graph gets one with `dots={[{ …, drag }]}`, any other
  drawing with `<Drag><Grip/></Drag>`; `snap` keeps the slider's steps and limits, and the arrow keys work too.
  A picture that fits itself to its numbers holds its size while something in it is held (`useHeld`).
- **Customise** (`ArrangePanel.tsx`): its own title, which settings and results show, only the picture. A control that is left
  out stays registered, so Lumina can still set it. A result that is left out is not told to Lumina.
- **Each student on their own**: every student works on a copy with the teacher's settings to start from, and one press
  brings the teacher's settings back. What they do stays on their screen: the teacher does not see it.
- **One more beside it**: up to four copies on a slide, placed so that they do not cover each other, with names that tell them
  apart, and one button that starts them all together.
- **Write the results on the board**: settings and results as text, without the results while they are hidden. When the slide
  is full they go on a new one.
- Checks: `tests/labLook.test.ts` and `node e2e/run.cjs lab-arrange`.

### By voice

While an experiment is open on the slide, Lumina works it: «βάλε τη γωνία στις 30 μοίρες», «στη Σελήνη»,
«ξεκίνα το πείραμα», «κατάγραψε τη μέτρηση», «κρύψε τα αποτελέσματα», «βάλε ένα ακόμη δίπλα», «ξεκίνα τα μαζί»,
«άσε τους μαθητές να το δοκιμάσουν», «κλείσε το πείραμα». Every change can be undone,
and the class sees it as if the teacher had moved the slider.

- There is no list per experiment. `Slider`, `Choice`, `Check`, `TextField` and `PlayBar` (`lab/kit.tsx`) sign
  themselves up with the bench, so a new experiment built from them works by voice at once. Give every setting
  a name of its own: that is what the teacher says.
- The teacher's screen sends a short description of the open experiment (`LabVoice`, `shared/lab/voice.ts`) with
  each command. Results are left out while they are hidden, so Lumina cannot give them away.
- `server/ai/labRules.ts` answers the plain commands without the AI, only when a name fits exactly one setting.
  Anything else goes to the AI with the same description, as `set_parameter`, `animate_parameter` or `run_experiment`.
- `lab/remote.ts` carries it out and reads the value back, so what is said is what the board shows.
- Checks: `tests/labVoice.test.ts` and `node e2e/run.cjs lab-voice`.

### It measures by itself, and targets

- **Series** (tool bar, or «πώς εξαρτάται το βεληνεκές από τη γωνία;», «μέτρησε το βεληνεκές για γωνίες από 10 έως 80»): one
  setting takes several values, each a row of the table, with the graph of the result asked for. The setting goes back to
  where it was. With no setting named, the first one that some result depends on (`seriesOnLab` in `lab/remote.ts`).
- **"Of the experiment"** (`server/ai/labWords.ts`): «φτιάξε έναν πίνακα τιμών για το πείραμα» shows the table and graph of the
  experiment, measuring first when nothing was recorded; «γράψε τις μετρήσεις στον πίνακα» writes that table beside it;
  «γράψε μια λυμένη άσκηση για το πείραμα» (also without «λυμένη», «τρεις ασκήσεις», and then «γράψε τη λύση») writes one of
  the experiment's own exercises, whose answer the app works out (`server/ai/labExercise.ts`); a solved one has the numbers the
  experiment stands at whenever they make an exercise. Other wishes («με τριβή», «πιο δύσκολη») go to the AI, which says that
  it wrote the exercise; a solution whose sums do not add up (`wrongLines` in `server/ai/boardWriter.ts`) is asked for once more
  and then not written at all. Numbers are checked, not the physics: the teacher still reads it.
  «βάλε μια εικόνα του πειράματος» (or «σχεδίασε το πείραμα») keeps a picture with its settings, to compare after a change. A quiz, a drawing or a slide
  title "of the experiment" gets the experiment's own name.
- A wish about the experiment goes straight to that AI call (`exerciseWished`), not through the planner, which refused it at times.
  The AI thinks before it writes an exercise; when that takes too long, it is asked once more without.
- «Πτώση με αντίσταση αέρα», «φόρτιση πυκνωτή» and the other ready simulations open the studio on that one (`exampleNamed` in
  `shared/sim/examples.ts`).
- **Target** («βάλε μας μια πρόκληση», «βάλε στόχο βεληνεκές 40 μέτρα»): a result the class reaches with the sliders; the
  bar says what to do (grow, get smaller, very close, reached). A random one is a value the experiment itself showed on the
  way, so it can always be reached; never a setting repeated, next to nothing, or reached already (`shared/lab/explore.ts`).
- Both travel with the experiment's state (`_rows`, `_axes`, `_goal`), so students see them. The buttons show only on
  experiments with sliders and results.

### Cards on the slide

An experiment, a page of the book, a quiz or a tool on the slide is an item like the rest: cleaning or deleting the slide
takes it too, and undo brings it back with its settings. `server/ai/cardRule.ts` (remove, keep only, size, place) and
`server/ai/placeRule.ts` (side by side, another slide, look closer, tidy) need no AI. «… και βάλε δίπλα το πείραμα με τις κρούσεις» and "notes next
to the experiment" share the slide out (`client/src/utils/sideBySide.ts`). "Throw away the experiment" where there is none
says so, and which slide has one; nothing else is removed in its place (`notOnSlide`). A drawing, a formula, a title or a
sticky note is named the same way («σβήσε το γράφημα», "make the triangle bigger", «κάνε το αυτοκόλλητο Μάζα πιο μεγάλο»):
at once when only one can be meant (`server/ai/itemRule.ts`), else the AI decides. What undo brings back goes where it lay,
under what was over it (`shared/layers.ts`). An item or a card that is moved, copied or made larger stays clear of the
others and of the live panel at the bottom left: it grows as much as there is room for (`clearOf`, `resized` and `sideBySide`
in `client/src/utils/boardTools.ts`, `cardGrown` in `boardComposer.ts`), and a copy with no room goes to a new slide.
One plain shape («βάλε έναν κόκκινο κύκλο κάτω δεξιά», "an arrow pointing up") is drawn at once (`server/ai/shapeRule.ts`). Several of a kind, or two things with one verb («τρία αυτοκόλλητα που λένε …», "a circle and an arrow pointing down"), are a step each, also without the AI. How and where something is written («στον πίνακα», «με κόκκινα γράμματα πάνω δεξιά», "in capital letters", "please") is read apart from what is written (`server/ai/howWritten.ts`), and what is said around a command («Ωραία, τώρα …», "OK, … please") changes nothing (`bareCommand`). A note or a shape can be asked for next to a named item or the open experiment, which makes room for it (`besideThat`); "the formula of the period" with an experiment open is that experiment's own (`formulaFor` in `shared/lab/formulas.ts`). "Undo" while Lumina waits for a yes takes back her question. A line, a formula, a table or a drawing asked for "next to the experiment" (or the book)
stands beside it: the card gives way when it fills the slide (`roomBeside`), and those words are never part of what is
written (`server/ai/besideCard.ts`). Notes with no topic, or "about the experiment", are about the open one and use the
numbers it shows (`server/ai/notesHere.ts`). «Γράψε τους τύπους του πειράματος» writes the experiment's own formulas, from
`shared/lab/formulas.ts` (a new experiment with formulas needs a line there, a ready simulation of the studio one in
`STUDIO_FORMULAS`; «το πείραμα» there is the simulation that runs, see `server/ai/cardTitle.ts`); what is written *about* it stands beside it too,
in one column (`underColumn`, and `roomBeside` when the column or the card has to move). Its conclusion is two or three
sentences in one text, not notes. Checks: `tests/cards.test.ts`,
`tests/labExplore.test.ts` and `node e2e/run.cjs cards`.

The same for any item of the slide (`server/ai/besideItem.ts`): «γράψε Κορυφή δίπλα στο γράφημα», «γράψε Σχήμα 1 κάτω από την εικόνα», "write r next to the circle". The place is stripped from the words, `near` and `side` go with the action, and the page finds a free spot at that side (`nearSpot` in `voiceBoard.ts`). A sentence that may have been dictated with its place («το σώμα μένει δίπλα στον κύκλο») is for the AI. A longer text gets lines as long as the room at that side (`sideWays`). With no room under or over the item it goes to a free side of it before a new slide is made. What is asked for after the place («… δίπλα στο σχήμα και εξήγησέ τον», "… with an example") is for the AI, and all of it goes to that place. An explanation stands under its formula, at the same side (`underItsFormula`; the formula is placed high enough for both, `withItsWords`), even when it was planned as a page of notes (`length: aside`, a few lines about that very drawing), and a line never ends between a number and its unit or inside a short sum. What is asked about the graph itself («γράψε την κορυφή», «γράψε πού τέμνει τον άξονα x», "write the domain") is worked out by the exact study of its function (`server/ai/graphFacts.ts`): curves without parameters, not periodic ones, each with its own answer when there are two or three; the rest is for the AI.

## School books

- `shared/books/lykeio.json` holds titles, chapter names and addresses only, read from
  ebooks.edu.gr by `node scripts/build-lykeio-books.mjs`. The books' text is not copied: the
  licence makes them available from the official site only, so every chapter links there.
- A lesson or study board can carry a chapter (`lesson`). The server accepts only chapters that are
  in the catalogue (`sanitizeLessonChapter`).
- The AI is told the class, subject and chapter (`server/ai/lessonPrompt.ts`), must not quote the
  book, and says what is examined only from the official decision (see `curriculum.md`).
- Run the script again each September; a changed chapter address only affects links.

### A unit on the board

«Λούμινα, φέρε από το βιβλίο τις βασικές έννοιες των συναρτήσεων της Α λυκείου» puts the page of the book on the
board and writes notes beside it. Tool `open_book`; the common ways to say it need no AI (`server/ai/bookRule.ts`).

- **Finding the unit** (`shared/books/find.ts`): only among the units of our own catalogue, by its words, a class
  («της Γ», "first year of high school"), a lesson or a number («παράγραφος 2.3»). What was not said comes from the
  lesson that is set. Taught in several classes, it asks: a card with the places, answered by a tap or by «της Β».
- **The page** (`client/src/components/books/BookPage.tsx`): a card of kind `book:<key>`. The key is a place in the
  catalogue, never an address, so nobody can make the board open another site. The frame is closed
  (`sandbox` without `allow-same-origin`) and the server's policy lets only ebooks.edu.gr in it. Students see it too.
- **The notes** (`server/ai/bookUnit.ts`, `boardWriter.ts`): Lumina's own words on the headings of the unit, at the
  level of the class. The text of the book is not read or copied (see `content-rights.md`). The page comes at once;
  the notes follow, also when the teacher has moved to another slide.
  When one thing inside the unit was named («το θεώρημα Rolle»), the notes are about that. «Γράψε σημειώσεις για τη
  φωτοσύνθεση», without the book, writes notes at once (`notesRule`) and leaves the lesson out when it is another subject's.
- Next and previous unit, its exercises, notes and a quick check: buttons on the card, or by voice.
- The unit becomes the lesson of the class (the chip at the top), which has the same two buttons.

**Experiments of the unit** (`shared/books/labs.ts`): when a page or its notes come up, a card offers the first
experiment that belongs to it and is not on the board. «Ναι» or a tap brings it, on a slide of its own when the page is
on this one. «Φέρε ένα πείραμα για αυτή την ενότητα» asks for it. In the live voice the tool's answer tells Lumina
about it, so that she can offer it aloud.
A unit of physics, chemistry, biology or economics with nothing ready in the laboratory gets a simulation made for it.
In one sentence with a new unit («… σημειώσεις από το βιβλίο και ένα πείραμα») the experiment belongs to that unit, not to
the one before.

**An experiment with its details**: «φέρε το κεκλιμένο επίπεδο με γωνία 30 μοίρες και μάζα 2 κιλά» opens it and sets
it. The details wait until the experiment has told its settings, then go through the same rules as when it is run by
voice (or the AI, when no rule fits). What the experiment cannot do is said, not guessed. A setting may be said without its
name when only one can be meant («35 μοίρες», «χωρίς τριβή»); with two masses, «4 κιλά» is not guessed. Settings said
plainly but left out by the AI are added (`withPlainSettings`), and one that was right already counts as set.

Checks: `tests/bookBoard.test.ts` and `node e2e/run.cjs book-board` (the books' site is played by the check).

## The board's small tools

The calculators, unit converter, molar mass, Punnett square, periodic table, timeline and argument builder are in `client/src/components/toolkits/`. They take what a Greek class types: `2,5`, `ημ(30)`, `Η2Ο` or `Αα` in Greek letters, `480 π.Χ.`; numbers are shown with `decimal()` from `client/src/i18n`. The periodic table has all 118 elements; places, families and electrons are worked out in `client/src/utils/periodicTable.ts`. `e2e/toolkits.cjs` uses the tools in Greek (all but the JavaScript runner) and fails when an English word is left on one.
