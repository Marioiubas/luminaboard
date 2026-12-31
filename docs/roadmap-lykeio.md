# Λύκειο roadmap: phases 26–36

Two outside proposals (an "AI-native educational operating system" and a "Greek Lyceum expansion")
were checked against the code, the official decisions and the tools that exist. This is what came of it.

## What the check found

| Claim or proposal | Finding | Decision |
|---|---|---|
| The catalogue omits a critical book (2415, Φυσική Γ΄ Τεύχος Α΄) | The Ministry's feed marks it as an old edition and the 2027 decision does not name it | Nothing to add |
| A yearly curriculum engine is needed | True. Two decisions published in July–August 2026 cover the exams | Phase 26 |
| Experiments are read from the page, not as data | True | Phase 27 |
| Lumina should build simulations from a description, without writing code | Right, and safer than any alternative | Phase 27 |
| No economics laboratory | True, and it is a subject of the fourth field | Phase 28 |
| AI answers are not held to a schema | True | Phase 27 for simulations, then wherever an answer drives something |
| Sources are cut at 6,200–7,500 characters | True | Phase 33 |
| Students have no lasting identity; unclear answers are marked wrong | Fixed before this plan | Done |
| 220 finished modules | A count is not a goal: one wrong experiment costs more trust than ten missing ones | Replaced by the coverage gate, phase 36 |
| Bulk import of textbooks, past papers and the Τράπεζα Θεμάτων | Not allowed, or unclear, without written permission (`content-rights.md`) | Link, and write our own exercises |
| Train our own model; university material | No evidence that either helps the pilot | Not now |

Two facts that change the plan. The Ministry runs a free Ψηφιακό Φροντιστήριο and has announced AI
exercises, so practice questions alone will not set us apart; the live lesson, the laboratory and marking
that can be checked will. And part Β of Οικονομία changes form in 2027 (ΦΕΚ Β΄ 6700/2026), so
old papers mislead there.

## The order, and why

Each phase uses what the one before leaves and leaves something the next needs. The mock exams come
after the laboratory work and not before it: a generated question is worth setting only when the app can work out its
answer by itself.

| Phase | Uses | Builds | Leaves for the next |
|---|---|---|---|
| **26 What is examined** ✓ | the book catalogue | decisions, exam days and papers, marks per section, Lumina's look-up | the scope every later phase works inside |
| **27 Open laboratory** ✓ | 26 for the scope | results and buttons as data; a simulation described in numbers and formulas, checked for units, limits and laws, run by our own solver; Lumina builds one from a request | one engine for any subject |
| **28 Economics** ✓ | 27's engine, 26's chapters | eight experiments for the examined chapters | proof that a new subject needs no new screens |
| **29 Maths studio** ✓ | 27's formulas | study of a function, sign tables, tangents and areas, with exact steps | checked worked answers for maths |
| **30 ΓΛΩΣΣΑ workbench** ✓ | the interpreter in the laboratory | breakpoints, trace tables, tasks marked on hidden inputs | checked answers for informatics |
| **31 Exam studio** ✓ | 26's papers and days, answers worked out by 27–30 | timed papers in the official form, two-marker rule, mistakes by section; official, teacher's and generated questions always told apart | a record of mistakes per section and student |
| **32 Chemistry and genetics** ✓ | 27, 31's question form | titration and equilibrium tables, crosses and pedigrees | checked answers for the third field |
| **33 Sources and personal tutor** ✓ ([the tutor](tutor.md), [the files](teacher-files.md)) | 31's mistakes, 26's sections | search in the teacher's own files with page references; a tutor that finds the first wrong step | the evidence behind each suggestion |
| **34 Lesson plans and groups** ✓ ([how it works](lesson-plans-and-groups.md)) | 31 and 33 per student | a 45-minute plan that keeps time, groups by difficulty, work for each | lessons that adjust to the class |
| **35 Ancient Greek, Latin, essays** (35a Latin ✓, 35b Ancient Greek ✓ [languages.md](languages.md), 35c essays ✓ [essays.md](essays.md)) | 31's rubric, 33's references | syntax and forms on the examined texts, essay remarks by criterion; the teacher gives the mark | the first field covered |
| **36 Coverage gate** ✓ [coverage.md](coverage.md) | all of it | for every examined section: what we have, who checked it, what is missing | what to build next |

All along: `TeacherView` gets smaller whenever a phase touches it, long work leaves the main thread, and
each phase is finished only with unit tests, a browser check in Greek, and a page in `docs/`.

## What each phase must show before the next begins

- **26** every line of the decisions has its section, checked word for word; nothing is marked without a decision.
- **27** a request in Greek gives a running experiment or a plain explanation of why not; a model with wrong units never opens.
- **28** worked exercises give the book's kind of answer to the last digit; «αύξησε τη ζήτηση κατά 20%» works by voice.
- **29–30** the app's answer is right on a fixed set of exercises, and says so when it cannot tell.
- **31** no generated question is set unless the app has worked out its answer; a full paper runs with the timer.
- **32–35** a teacher of the subject has read the content.
- **36** the coverage table is public and shows the gaps.

## The review of 23 December 2026, and phases 37–44

| Finding | Verdict | What happened |
|---|---|---|
| Marks by section ignored a changed mark | True, also for half credit on accents | Fixed, phase 37 |
| Saving sends whole snapshots; an old device can overwrite newer answers | True | Fixed: saved per question |
| A practice paper cannot be marked after an update | True | Fixed: sealed copy |
| Formulas checked only at sample values look proved | True | Fixed: the mark says so |
| (found while fixing the above) In class papers a right interval with an infinity, like [−1, +∞), got 0 | The stored paper lost the infinity | Fixed, also for papers already stored; sheets handed in before keep the mark they had |
| No teacher has approved the questions | True, 0 of 10 subjects | Needs a person, phase 42 |
| In-school exams of Α΄, Β΄ and Γ΄ have no questions | True, 18 subjects | Phase 38, subject by subject: Άλγεβρα Α΄ and Β΄, Γεωμετρία Α΄ and Β΄, Μαθηματικά Προσανατολισμού Β΄ and Ανθρωπιστικών Γ΄, Φυσική Α΄ and Προσανατολισμού Β΄, Χημεία Α΄, Βιολογία Β΄, Ιστορία Α΄, Β΄ and Γενικής Γ΄, Λατινικά Β΄, Αρχαία Α΄ and Προσ. Β΄, Νεοελληνική Α΄ and Β΄: all 18 done |
| Capacity on the live server is not measured | True; rehearsed on a private copy with 120 students in an exam and 110 in a lesson. The live server itself has not been loaded | Phase 43, then the pilot |
| Search in the teacher's files is by keyword; scans are not read | True | Scans are read since phase 41; the search is still by keyword |

| Phase | Builds | Needs first |
|---|---|---|
| **37 Marking** ✓ | the fixes above, at least five questions in every examined section | |
| **38 In-school exams** (Άλγεβρα Α΄, Β΄, Γεωμετρία Α΄, Β΄, Μαθηματικά Προσ. Β΄, Ανθρ. Γ΄, Φυσική Α΄, Προσ. Β΄, Χημεία Α΄, Βιολογία Β΄, Ιστορία Α΄, Β΄, Γενικής Γ΄, Λατινικά Β΄, Αρχαία Α΄, Προσ. Β΄, Νεοελληνική Α΄, Β΄: all 18 ✓) | the official form and scope for each class, then questions, a group at a time | the Ministry's current instructions, read before building |
| **39 From experiment to exercise** ✓ (`docs/laboratory-and-books.md`, Exercises) | exercises whose answer the simulation works out | 27's engine |
| **40 Greek conventions, common mistakes** ✓ (`docs/exam-studio.md`, Marking) | the notation the school uses; a wrong answer names the likely mistake | 38's questions |
| **41 Handwriting and scans** ✓ (`docs/handwriting-and-scans.md`) | reading photographed work and scanned pages, always confirmed by a person | how well it reads real students' writing is not measured: real samples, with permission |
| **42 Teachers read it** (the app's part ✓, `docs/question-review.md`) | every question of a subject by private link; the teacher answers before seeing our answer; approval belongs to the exact words; two teachers counted apart; papers from questions both approved | **two teachers per subject: nobody has read anything yet** |
| **43 Heavy use** ✓ (`docs/exam-studio.md`, A whole school at once) | reconnections, everyone handing in at once, restarts during an exam, with a pretend AI first | a test copy of the server |
| **44 Pilot** (the app's part ✓, [how it works](pilot.md)) | a few φροντιστήρια, with measures agreed in advance. The schools, the consent of parents and the lawyer's reading need people | 42 and 43 |

## The review of 24 December 2026

| Finding | Verdict | What happened |
|---|---|---|
| Starting a paper, homework, marks and approvals say «saved» before the cloud copy has them | True | Fixed: every one of them says whether the copy is there, and the page follows it |
| A question a teacher called wrong is still given | True | Fixed: held back at once, in every paper. It is found by a permanent id on every part, no longer by how the question looks |
| No way to give approved questions only | True | Fixed: an option for class papers |
| An approval covers only the examples the teacher saw | True | Fixed: it is also tied to 60 further examples, the marker and the decision's titles |
| A changed total is shared between sections by a rule, not by knowledge | True | Those marks are now shown as estimates |
| SQLite with a cloud copy is not a design for several servers | True | Fixed for class papers, sheets and marks: written straight to Postgres. Several servers can share the classrooms, each owned by one of them ([how](institutional-readiness.md)) |

| Phase | Builds | Needs first |
|---|---|---|
| **45 Whole lessons** (fifteen written ✓, `docs/lesson-plans-and-groups.md`, Ready lessons) | a lesson for one chapter that a teacher can open and teach: plan, board, experiment, questions, homework. Written: Κρούσεις (Φυσική Γ΄), Η έννοια της παραγώγου (Μαθηματικά Γ΄), Θέση χημικής ισορροπίας (Χημεία Γ΄), Ελαστικότητα ζήτησης (Οικονομία Γ΄), Διασταυρώσεις (Βιολογία Γ΄), ΟΣΟ και ΜΕΧΡΙΣ_ΟΤΟΥ (Πληροφορική Γ΄), Επαγωγή και Lenz (Φυσική Γ΄), Ολοκλήρωμα και εμβαδόν (Μαθηματικά Γ΄), Ογκομέτρηση (Χημεία Γ΄), Ισορροπία και επιβολή τιμών (Οικονομία Γ΄), Από το γονίδιο στο πεπτίδιο (Βιολογία Γ΄), Ταξινόμηση ευθείας ανταλλαγής (Πληροφορική Γ΄), Οριζόντια βολή (Φυσική Β΄), Πρόσημο τριωνύμου και ανισώσεις (Άλγεβρα Α΄), Από την ενεργητική στην παθητική σύνταξη (Λατινικά Γ΄) | for each, two teachers of the subject to read it and one to teach it; then the next chapters |
| **46 A tutor for each student** (software ✓, [the tutor](tutor.md)) | help between lessons, from the student’s own mistakes and the class’s material. The app’s part is built: what to study today, guided practice, a conversation that does not give the answer away | the conversation tried with real replies (the key), and what the pilot shows |
| **47 Several servers** (software ✓, `docs/exam-studio.md`, A whole school at once, and [several servers](institutional-readiness.md)) | class papers, sheets and marks written straight to Postgres, with a version on each; each classroom owned by one server, and taken over by another when that one stops. Off until it is turned on | a paid plan with several servers, and a trial on the real hosting |

## The review of 25 December 2026

It read the version before pull requests 119 to 121, and ran none of the measurements itself.

| Finding | Verdict | What happened |
|---|---|---|
| «Check my steps» of the study space can call a step right on the word of the AI alone | True, the most serious one | Fixed (`server/ai/stepProof.ts`): «Proven» and «Mistake» only for what exact algebra shows, «Probably right» for what the AI thinks, «Look again» for a doubt nobody proved, «Not checked» for the rest. The whole is never surer than its least sure step |
| The tutor's 15 seconds are no real limit | True: they only kept a new try from starting, and one reply could take over a minute | Fixed: everything together ends after 25 seconds, and stops when the student leaves |
| Two teachers' screens adding papers at once can pass a classroom's limit | True: 24 at once from two servers left 9 where 5 are allowed | Fixed: counted and added one at a time, inside the database |
| Each server counts requests on its own | True for the general limit and the AI's, only with several servers (off today). Signing in was already counted in one place | Fixed ([how](institutional-readiness.md)) |
| How well real students' handwriting is read is not measured | True | Needs their pages, with permission |
| Search in the teacher's files goes by words | True | Not yet |
| A student's progress stays in the browser | True, on purpose: nothing about a student is kept on the server | Only as a choice of the student, if at all |

| Phase | Builds | Needs first |
|---|---|---|
| **48 Measuring Lumina from outside** | a fixed set of tasks nobody tunes on: solutions, handwriting, voice, the tutor, requests with several parts, traps. Wrong alarms, missed mistakes and answers given away are counted apart | real solutions, pages and recordings: written by us, they would measure ourselves |
| **49 Reasoning about a solution** | what a line forgets, not only whether it follows: a lost restriction, a lost root, a forgotten absolute value, a theorem without its conditions, a missing case | the step checker, and 48's solutions to measure it |
| **50 More whole lessons** | from three to twenty and on | two teachers for each, before a class sees it |
| **51 Several servers for real** | the trial of 47 on the real hosting | a paid plan |

**49, first part (built).** The step checker was tried on the review's own examples. Most were caught already: a root lost by dividing by the unknown,
a root brought in by squaring, a logarithm's restriction. Fixed: $(x^2-1)/(x-1)=2$ then $x=1$ was called right, because the forbidden value cancels out of
sight; now every denominator is looked at before anything cancels, also in inequalities, and an answer that needs an «$x\ne2$» written higher up is asked
about, not called wrong. The checker also names what was forgotten ($\sqrt{a^2}=|a|$, both cases of $|x|=a$, both sides of $x^2>a$, $\ln a^2=2\ln|a|$), only when
that one slip gives exactly the line written (`shared/math/why.ts`), and asks about numerators made equal by chance.

**49, second part (built).** `shared/math/conditions.ts` reads what a solution claims beyond its algebra. For Bolzano, Θ.Ε.Τ., Rolle, Θ.Μ.Τ., Fermat and De L'Hospital: a condition that is
false is a mistake, one that was never written is a question. It also looks at false converses, one-sided limits, integrals across a point where the function is not defined, areas where the sign changes, and the
answer that separate cases end in. What it cannot read it leaves unjudged. «First mistake» is now the same line that is marked wrong. An older fault went with it: after a printed «−» a function with a
parameter was read only halfway, so the right derivative of $x^2-αx+1$ was called wrong.

Measured on three sets the code had not seen, each before anything was fixed for it (old checker → new):

| Set | Mistakes caught on their line | Right solutions called wrong |
|---|---|---|
| 1 | 5 → 27 of 40 | 8 → 8 of 60 |
| 2 | 13 → 27 of 40 | 11 → 9 of 80 |
| 3 | 5 → 10 of 20 | 4 → 1 of 60 |

What they showed was fixed, and all of them are now tests (`tests/fixtures/theorem-solutions.json`, 661 solutions), so they can no longer measure anything. They were written by an AI: real students' solutions are
still needed (48).

**49, third part (built).** `shared/math/params.ts` reads exercises with a parameter (α, λ, κ …). It works out what the question asks for (how many roots, for every x, a limit, a tangent, an extremum, continuity …) and
compares each line with that, for many values of the parameter and exactly where a condition changes. It finds a forgotten case (λ = 2 makes the coefficient of $x^2$ zero), a value that is lost or does not belong, a condition
that is not equivalent, and a wrong derivative or discriminant with a parameter in it.

It can say «wrong» about a sentence only when it knows every word in it and in the question. With an unknown word it says «look again» or nothing. Too much work also means nothing is said; the work is counted, so a busy computer
does not change the verdict.

Measured on five sets of solutions with a parameter, each before anything was fixed for it (old checker → new):

| Set | Mistakes caught on their line | Right solutions called wrong |
|---|---|---|
| 4 | 1 → 14 of 30 | 1 → 3 of 50 |
| 5 | 1 → 12 of 30 | 3 → 8 of 50 |
| 6 | 1 → 11 of 25 | 5 → 13 of 75 |
| 7 | 2 → 7 of 30 | 3 → 6 of 90 |
| 8 | 2 → 9 of 30 | 5 → 4 of 120 |

After sets 4 to 7 it was held back, because it called more right solutions wrong than the old one. The rule about unknown words came after set 7, and set 8 is the first where it did not. So on new exercises expect about one mistake in three
to be caught on its line, about one right solution in thirty to be called wrong, and more than half of the lines to stay unjudged (480 of 834 in set 8). All five sets are now tests (`tests/fixtures/parameter-solutions.json`, 530 solutions).

Not built: vector proofs, induction, unknown contact points, areas with a parameter.

**49, fourth part (built).** Students often type only a function and its derivative, with no exercise above them. `shared/math/derived.ts` works out the derivative itself: the function says which letter is the variable, and every other letter is a
fixed number. It then follows what is done with it: another form, a value, the roots, the sign, monotonicity on an interval, the discriminant, the tangent, functions in pieces, υ(t) and α(t) under x(t), and a function without a
formula, as in $g(x)=x^2f(x)$. One line such as $(x^2-3x+1)'=2x-3$ is now a whole answer.

Measured on two sets of pages written and checked by others, each before it was opened (old checker → new):

| Set | Mistakes caught on their line | Right pages called wrong | Lines not checked |
|---|---|---|---|
| 9 (160 pages) | 11 → 57 of 70 | 3 → 3 of 90 | 351 → 71 of 506 |
| 10 (150 pages) | 9 → 39 of 60 | 3 → 1 of 90 | 525 → 127 of 722 |

What each set showed was then fixed, so on these two sets the numbers are now better (121 of 130 caught, no right page called wrong); set 10 is the honest guide for new pages: about two mistakes in three. Both are tests
(`tests/fixtures/bare-derivatives.json`). Still not judged: integrals with letters.

Looked at again on 31 December with two new sets of short pages, each measured before anything was changed for it (`tests/fixtures/bare-derivatives-short.txt`, written by the AI that writes the checker, so easier than a student's page):

| Set | Mistakes caught on their line | Right pages called wrong |
|---|---|---|
| short 1 (106 pages) | 44 of 51 | 1 of 55 |
| short 2 (78 pages), after the first fixes | 32 of 34 | 1 of 44 |

Both right pages called wrong had $f^2(x)$ in them, read as another function. Now read: $f^2(x)$ and $f^3(x)$, $\frac{d}{dx}(…)$, the derivative of a number, $υ(t)=x'(t)=…$ with α(t) under it, a tangent written $y-2=2(x-1)$, and a relation for an unknown function with the formula found for it.

**49, fifth part (built).** Linked rates of change, as in the ladder: $x^2(t)+y^2(t)=25$, $x'(t_0)=2$, find $y'(t_0)$. `shared/math/rates.ts` treats every quantity and its rate as an unknown, works out the derivative of each relation on the
page itself, and finds random points that satisfy everything known so far. A line is right when it holds at all of them and «wrong» only when it holds at none. It reads x(t), plain x and x', and dx/dt. It names a forgotten $x'(t)$ and a value put
in before differentiating. Two things are asked about, not called wrong: a positive rate for something the exercise says is decreasing, and the volume or surface of the one solid the exercise names. A prime that means «after» (collisions,
gases, the complement of an event) is left alone.

Measured on three sets written and checked by others, each once before it was opened (old checker → new). After each set what it showed was fixed, so each row is a later version:

| Set | Mistakes caught on their line | Right solutions called wrong | Lines not checked |
|---|---|---|---|
| 11 (140 solutions) | 7 → 45 of 65 | 3 → 0 of 75 | 567 → 85 |
| 12 (80) | 8 → 23 of 32 | 2 → 3 of 48 | 347 → 70 |
| 13 (90, as varied as possible) | 5 → 17 of 24 | 4 → 4 of 66 | 375 → 104 |

So on new exercises expect about seven mistakes in ten to be caught on their line and about one right solution in twenty to be called wrong, as before. On these three sets the numbers are now 106 of 121 and none of 189, because they were used for
the fixes. All are tests (`tests/fixtures/linked-rates.json`, with 82 of our own). Not judged: rates told only in words for two quantities at once.

**49, sixth part (built).** A quantity with a formula of its own: values at a numbered moment (E'(3) = 14), position, velocity and acceleration in t, tangents and where they are parallel or perpendicular to a line, greatest and least values
with the ends of the domain (`shared/math/moments.ts`), and one unit turned into another (`shared/math/convert.ts`). It works the formula out itself and names the usual mistakes: the rate at the value instead of at the moment, «stops»
where the acceleration is zero, the distance taken as the change of position, the slope of a perpendicular, an end of the domain that was forgotten.

Measured on four sets written and checked by others, each once before it was opened (old checker → new). After each set what it showed was fixed, so each row is a later version:

| Set | Mistakes caught on their line | Wrong solutions with nothing marked | Right solutions called wrong | Right solutions followed to the end |
|---|---|---|---|---|
| 14 (120 solutions) | 17 → 24 of 48 | 2 → 10 | 6 → 6 of 72 | 16 → 43 |
| 15 (80) | 8 → 9 of 32 | 5 → 10 | 8 → 8 of 48 | 8 → 23 |
| 16 (60) | 15 → 18 of 20 | 0 → 0 | 9 → 7 of 40 | 1 → 6 |
| 17 (60, all right) | none planted | none planted | 10 → 3 of 60 | 5 → 25 |

So on new pages of this kind about half of the mistakes were caught on their line, and one right solution in nine was called wrong over the four sets (one in twenty on the last). Because the checker follows more, it also passed
more wrong solutions with nothing marked: 20 of 100, before 7. Since the fixes six still pass, and all six start from a wrong model (similar triangles the wrong way round, a fence that was forgotten, inflow and leak added); the steps
after it are right and the app cannot see the mistake, so under an exercise told in words it now asks the student to check that the formula fits them. After the fixes the same sets give 83 of 100 caught and none of 220 called wrong, which says nothing about new pages. All are tests (`tests/fixtures/moments.json`, with
91 of our own). Not judged: a model taken from the words, tangency with a parameter, common tangents, functions in pieces.

**49, seventh part (built).** Two things the reviews asked for: fewer right solutions called wrong, and a check of the formula taken from the words.

- *False alarms.* Three sets of 120 solutions from every chapter were written by a helper that had not seen the checker. The first was used for work. The other two were scored once before they were opened:

| 240 unseen solutions | Before | After |
|---|---|---|
| Right solutions called wrong (of 192) | 15 | 10 |
| Mistakes caught on their line (of 48) | 28 | 29 |

  The ten were then fixed. All 360 are in `tests/fixtures/whole-lykeio.json`, and none of the 288 right ones may be called wrong again. One cause was common: in «x² = 4, x > 0» the condition was read as a second case, so x = 2 was marked wrong. `\\frac12` without braces was misread too.
- *The formula and the words.* `POST /api/tutor/fit`, measured on 96 unseen exercises: 48 of 48 right formulas left alone, 43 of 48 wrong ones pointed at on their line (`docs/tutor.md`). A button in the solution check asks for it.

Still not found: a number of terms counted one short, a wrong determinant sign that shows only in the answer, and mistakes in sentences.

**49, eighth part (built).** Rules quoted wrongly: the mistake the checker missed most, because the lines that follow agree with each other.

Four sets were written by helpers that had not seen the checker, half or more of each right. Each was scored once with the old and the new code before it was opened, and used for work after that, so the last row says most:

| Unseen set | Mistakes caught on their line, before | After | Right solutions called wrong, before | After |
|---|---|---|---|---|
| 1 (50 right, 50 wrong) | 14 | 23 | 2 | 3 |
| 2 (50 right, 50 wrong) | 20 | 28 | 2 | 3 |
| 3 (60 right, 40 wrong) | 20 | 32 | 7 | 7 |
| 4 (50 right, 30 wrong) | 12 | 22 | 4 | 4 |

So more mistakes are found, and false alarms on work it has not seen are still about one in twelve. All eleven of sets 3 and 4 were then fixed. The solutions are in `tests/fixtures/rule-slips.json`: none of the 210 right ones may be called wrong again, and 167 of the 170 mistakes must be found on their line.

All of them were written by an AI. Real students' solutions are still needed to know how it does with them.

**49, ninth part (built).** Right solutions called wrong. Three more sets by helpers that had not seen the checker, 80 right and 20 with one mistake in each, scored before they were opened:

| Unseen set | Right solutions called wrong, before | After | Mistakes caught on their line, before | After |
|---|---|---|---|---|
| 1 | 3 of 80 | 3 | 18 of 20 | 18 |
| 2 | 10 of 80 | 10 | 9 of 20 | 9 |
| 3 | 7 of 80 | 6 | 14 of 20 | 15 |

**The honest reading: the gain on work it has not seen is small, and about one right solution in thirteen is still called wrong.** Each false alarm has its own cause, so fixing those of one set helps little with the next. After the third set all nineteen were fixed; none is left in the three, which is no longer an unseen measurement.

What did change much: the same right solution typed another way (bullets, no accents, no exercise above it, `^2`). 188 of these had been called wrong, now 23. The planted mistakes of all sets are found as before (899 of 1,088, before 896).

- *A wrong answer that had been accepted.* `x³ − 3x² + 4 ≤ 0` with the answer `x ≤ −1`: the curve also touches zero at 2, so 2 is a solution too. The checker now tries such points.
- *Habits* (`shared/math/habits.ts`): a number of terms counted one short, «φθίνουσα» on a union of intervals, an inflection point where the curvature does not change, the old bounds after a substitution, `ημ4x/x → 1`, the zero of a divisor with the wrong sign, 3/0 with a denominator that changes sign.

The solutions are in `tests/fixtures/three-rounds.json`, held by `tests/fairness.test.ts`. They too were written by an AI.

**49, tenth part (built).** Needless yellow cautions on right solutions. Three more unseen sets, 220 right solutions and 100 with one mistake, scored before they were opened:

| Three unseen sets together | Before | After |
|---|---|---|
| Right solutions with a needless caution | 16 of 220 | 10 |
| Right solutions called wrong | 14 of 220 | 14 |
| Mistakes caught on their line | 59 of 100 | 60 |

**The honest reading: fewer needless cautions, but no fewer right solutions called wrong (about one in sixteen) on work it has not seen.** After each set its false alarms were fixed. Today none of the 220 is called wrong, one keeps a caution on purpose, and 91 of the 100 mistakes are caught on their line; that is no longer an unseen measurement.

- `shared/math/hand.ts` turns ways of writing by hand (`D =` for the discriminant, `x1=2 x2=-3`, bounds of an integral in words, «να λυθεί» at the end) into what the checker reads, line for line.
- `shared/math/settled.ts` takes a caution back when a later line settles it.
- `shared/math/overlooked.ts` adds mistakes that had passed: `2x = 2κπ + c → x = 2κπ + c/2`, `ln x² = 2ln x`, a sum of terms counted from the wrong place, a missing zero in Horner, `|α+β|² = |α|² + |β|²`, a listed answer with a root missing.

*A fault found on the way, already in the live version.* On the server, where the study lab's steps are marked, what one solution left behind could change the verdict of the next: after one such text, 3 of 146 known mistakes were not seen any more until a restart. The step checker's page was not affected, since it starts a new worker for every check. Each check now starts clean (`apart` in `shared/math/exact.ts`), and a test holds it.

Kept on purpose: when a theorem (Rolle, Bolzano, Θ.Μ.Τ.) is used and its condition is not mentioned, the checker still asks for it. Two exercises in one text are still not checked against each other. A test holds the time: a repeated phrase could make an early version of this work stand still.

The solutions are in `tests/fixtures/cautions.json`, held by `tests/cautions.test.ts`. They too were written by an AI.

The other three are found too, but on a neighbouring line. Still weak: a condition left out of an otherwise right argument gets a remark only where a theorem asks for it.

**49, eleventh part (built).** Right solutions that still got a red mark. Three more unseen sets, 300 right solutions and 120 with one mistake, scored before they were opened:

| Three unseen sets together | Before | After |
|---|---|---|
| Right solutions called wrong | 28 of 300 | 15 |
| Right solutions with a needless caution | 2 of 300 | 15 |
| Mistakes caught on their line | 83 of 120 | 81 |

**The honest reading: a wrong red mark is about half as common on work it has not seen (from one right solution in eleven to one in twenty), but most of those it lost became a yellow question, not silence.** After the measurement the false alarms were fixed. Today two of the 300 are still called wrong and 15 get a caution; that is no longer an unseen measurement.

- `shared/math/doubt.ts` asks how sure a red mark is. «This does not follow» on a line that says several things, or that leads nowhere further down, becomes yellow: «look at this line again: it may be wrong». A sum that does not come out, a rule quoted wrongly or a line with one plain statement stays red.
- `shared/math/overlooked.ts`: the exercise asks for κ > 0 and the last line keeps κ = −5 too.
- `shared/math/hand.ts`, `fair.ts`: a function written case by case, `Df = R − {1}`, `6 : 2 = 3`, the product of two vectors, `y = ±x/2` turned into two lines.

*Five faults found on the way, already in the live version.*

- `\sqrt[3]{2}` was read as √3·2, `∛8` was not read, and `\log_28` was taken for a logarithm with base 28. This is the reader that also compares a student's answer with ours, so a right answer typed that way could be marked wrong (`shared/math/equivalence.ts`).
- An integral with a letter as a bound was worked out as if the letter were 0, so the right lines after it could be called wrong (`shared/math/whole.ts`).
- A student's answer such as `2√3`, typed as a formula, could get full marks where the right answer was `∛2`, because both hold the word «sqrt» (`shared/answerCheck.ts`).
- On a slow phone the checker could run out of time half way and then call a right line wrong. It now says that it ran out of time (`hurried` in `shared/math/doubt.ts`). A sum that does not come out is still marked.
- One half-finished line could stop the check of the whole solution with an error (`shared/math/steps.ts`).

Still open: when a line gives two equations and only the second is wrong, it can pass. The first two sets are in `tests/fixtures/doubt.json`, held by `tests/doubt.test.ts`. They too were written by an AI.

**Greek voice (built).** The review put it first. There was no recording of a teacher to use, so commands, lesson talk and maths read aloud were written by others, spoken by synthetic Greek voices with room noise, and
played to both ways she listens: Gemini on the live site, and a speech recogniser as in a browser (not Chrome's own).

*Talking with her (Gemini, 120 sentences, before any fix).* 30 of 34 commands with her name and 15 of 16 formulas were done as asked, half of them within about a second, and nothing was ever done to the board because of lesson talk. But
she **spoke** when nobody asked her: after 16 of 26 sentences of the lesson and 6 of 10 that only mentioned her («Σωστά, η ορμή διατηρείται»). Telling her not to was not enough, so the server now holds her voice until somebody spoke to
her, or she did something (`server/ai/speechGate.ts`). On the recorded replies this silences 20 of the 22, and none of the 101 that answered a real request.

*The browser's own recognition (240 sentences, before anything was fixed for them; old code → new).*

| | Old | New | After fixing what they showed |
|---|---|---|---|
| Commands where her name was not recognised, of 166 | 30 | 9 | 5 |
| Written on the board or done wrongly, of 166 | 9 | 16 | 4 |
| Woken by talk about her or by the lesson, of 44 | 4 | 2 | 0 |
| Commands without her name that reach her, of 30 | 21 | 21 | 25 |

The second row got worse at first: commands she used to miss now arrived, and a formula heard wrong («χείσων ύψεων μηδέν…») was copied on the board as it stood. Now anything that sounds like a formula goes to the AI,
which knows the usual mishearings and asks when it can't tell (`soundsLikeFormula` in `shared/heardGreek.ts`). The four left are formulas too, which the formula writer reads next. The last column is measured on the sentences it was
fixed with, so expect less on new ones. On the live site after the change (22 new sentences): all 8 commands with her name were
answered, and she stayed silent after all 10 sentences of the lesson and 3 of 4 that only mentioned her. The fourth was heard without its article («ότι LUMINA κάνει λάθη») and is now covered. A question asked without her name that needs no tool («πόσοι ψήφισαν ναι;») is not answered aloud. Still needed: real teachers, in a real classroom (48).

**Measuring learning (built).** The third thing the review asked for. A test before the teaching and one after, in two versions that the halves of the class exchange, with a range and not only a number, and «no clear change» when
chance could have done it. How it works and how much a class of 6 to 28 can show is in [learning intelligence](learning-intelligence.md#before-and-after). It gives the pilot (44) something better to count than use. Still needed: real classes.

**49, twelfth part (built).** A line with two equations is no longer ticked when only the first is right («f'(x) = 3x² − 3 και f''(x) = 6»). Exponential equations and exercises with a parameter are checked two to five times faster, so an old phone or a busy computer no longer runs out of time and misses a mistake. Short answers in homework and quizzes are read the way students type them: measurements in [educational-verification.md](educational-verification.md).

**49, thirteenth part (built).** The marker of the exam papers reads answers the way students type them (sentences, calculations, other units, phone spelling), and leaves to a person what it is not sure of: measurements in [educational-verification.md](educational-verification.md).

**49, fourteenth part (built).** The step checker holds what a solution says in words, and its final answer, against the exercise: domains, sets of solutions, how many roots, probabilities, triangles, samples, greatest and least. On the last two sets it had not seen it caught 85 of 110 mistakes on their line (before: 73) and called 6 of 240 right solutions wrong (before: 7): measurements in [tutor.md](tutor.md).

**49, fifteenth part (built).** The step checker knows the laws of physics and chemistry and what the numbers of a usual exercise fix. It looks once more at lines it had left unjudged, and no longer tells a finished solution that it is unfinished. On the last set it had not seen it caught 33 of 50 mistakes on their line (before: 20), in physics and chemistry 17 of 32 (before: 4), and called 5 of 100 right solutions wrong (before: 5): measurements in [tutor.md](tutor.md).

**49, sixteenth part (built).** Fewer right solutions are called wrong: numbered lines, dashes, full stops, lines the student takes back, solutions typed without the exercise, e^(−x), f⁻¹(x) in an equation. On a sealed set of 150 right solutions it called 7 wrong (before: 10), and still caught 41 of 50 mistakes on their line: measurements in [tutor.md](tutor.md).

**49, seventeenth part (built).** More of the mistakes that got through are found: numbers put wrongly into a right formula, common beliefs in physics and chemistry, steps in maths whose value the exercise fixes. New sets with more variety showed that physics and chemistry were weaker than thought (32 of 100 mistakes caught; maths 74 of 100), and that such rules hardly carry over: on a sealed mixed set 62 of 100 (before: 59), with none of 100 right solutions called wrong. So Lumina's second look, on request, now reads laws, conversions and sentences too, and not only the first formula: measurements in [tutor.md](tutor.md).

**49, eighteenth part (built).** Physics and chemistry again: the checker works out the values an exercise fixes (motion, forces, circuits, waves, rigid bodies, moles, equilibrium, pH) and holds every line against them, checks units and balancing, and knows more of the usual habits. On two sealed sets it finds 55 of 100 mistakes (before: 44 and 38). Right solutions called wrong stayed at 3 of 100 on both; those six were fixed afterwards. Measurements in [tutor.md](tutor.md).

**50, first part (built).** The function study takes a class's own function: letters with sliders, the method of each step with a question to Lumina about it, «you first» where each step asks before it shows, a point that moves on the curve, and steps written on the board. How it works is in [laboratory and books](laboratory-and-books.md#maths-studio).

**50, second part (built).** Every exercise of an experiment takes the teacher's own numbers, typed in its text or read from the sliders, and its answer and full solution follow. The function study has 39 exercises for the three classes and makes one from any function it can solve, with its questions and its whole solution. The book's own exercises and official solutions are linked beside each experiment, and an exercise pasted from the book is carried into the experiment once the teacher agrees with how it was understood. How it works is in [laboratory and books](laboratory-and-books.md#exercises).

**50, third part (built).** Experiments are changed on the board itself: thirteen of them are dragged in their picture, and every one can take the teacher's own title, leave settings or results out, show only its picture, stand beside a copy of itself to compare two cases that start together, be given to each student as their own copy, and write its results on the board. Lumina does the same by voice. How it works is in [laboratory and books](laboratory-and-books.md#on-the-board). Not seen yet: a teacher using it in a class.

## Needs a person

- Written permission from ΙΕΠ (Τράπεζα Θεμάτων), the Ministry and ΙΤΥΕ «Διόφαντος» before copying any of their content.
- A teacher per subject to read what phases 28–35 produce.
