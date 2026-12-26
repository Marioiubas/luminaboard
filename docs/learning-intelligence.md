# Learning intelligence (Phase 24)

LuminaBoard now keeps track of what each student has mastered, suggests what to teach next, builds
personal study plans, and replays lessons. It all runs on evidence the app already stores, with plain
arithmetic: no AI call, no cost, instant, and the same answer every time.

## Concept map

`shared/learning/concepts.ts` maps the Greek Λύκειο physics and maths syllabus (34 concepts) with the
words teachers use for each, in Greek and English, and what each builds on (e.g. Κρούσεις → Ορμή and
Διατήρηση ενέργειας). Matching ignores accents and case, and the longest match wins («δυναμική
ενέργεια» is energy, not forces). A topic that is not on the map becomes its own concept, so nothing
is lost.

## Evidence

`server/learningEvidence.ts` turns stored data into small records: *this student, this topic, this well*.

| Source | Score | Weight |
|---|---|---|
| Quiz answer (each question now carries a `topic`) | right 1 / wrong 0 | 1 |
| Homework answer (Phase 22 marks) | points ÷ max | 1.5 |
| Confusion pin (slide title as topic) | open 0.2 / resolved 0.55 | 0.5 |
| Study Lab practice answer | right 1 / wrong 0 | 1 |
| Study gap | open 0.25 / mastered 0.9 | 0.6 |
| Flashcard review | again 0.15 … easy 0.95 | 0.3 |

## Mastery

`shared/learning/mastery.ts`: per concept, a Beta estimate that starts at "no idea" (one right, one
wrong) and adds each piece of evidence at its weight. Evidence loses half its weight every 30 days,
so improvement shows. Levels: *not enough evidence* (under ~1 answer's worth), *struggling* (< 50%),
*getting there* (< 75%), *secure*. Two right answers out of two is 75%, which is promising but not yet proof.

## Teaching moves

From the class picture, ranked:
- **Fix the foundation**: a concept many find hard whose prerequisite is also shaky → revisit the prerequisite first.
- **Re-teach**: a third or more of the class is struggling.
- **Small group**: a few students struggle while the rest have it (names listed).
- **Practice**: the class is getting there.
- **Move on**: the strongest secure concept's next step on the map.

Each move (except *Move on*) has **Quick check on this**, which runs Lumina's usual quick-test flow
on that topic (with the usual "send to devices?" confirmation).

## Before and after

Everything above says where a student stands. It does not say whether they learned: lessons, quizzes and homework
differ in difficulty, so a higher score may only mean an easier question. For that there is a test before the teaching
and one after («Πριν και μετά», in the class's progress and in its papers).

- **Two versions.** `makePair` in `server/exam/paper.ts` makes two tests on a chapter or a section, as alike as it can:
  exercises come in both with other numbers, sentences to judge and short questions are shared out, and no sentence is in
  both. The app marks all of it. Questions held back or waiting for approval stay out, as in every paper. About 25 to 30 minutes.
- **They change over.** Half the class starts with each version and writes the other one after. If one is harder, half the
  class seems to rise and half to fall by the same amount, and it cancels. There is one link for each time and the server
  chooses the version, evenly even when everybody opens it at once. The test after can be given from a later lesson of the course.
- **Same student.** Matched by the student's device or, when nothing contradicts it, by their name. Two students with one
  name on unknown devices are left out and listed, never guessed. Later replacing the names keeps the pairs.
- **Results wait.** Students see nothing until the test after has been given: each will write what a classmate wrote first.
- **What is said** (`checkChange` in `shared/learning/check.ts`). Only students who wrote both times count. The change comes
  with the range it most likely lies in (95%). Better or worse is said only when all of that range is on one side of zero;
  otherwise «no clear change». With fewer than three students in either half nothing is said.

In a simulation (3,000 classes for each line; about 7 answers a test), with and without one version being much harder:

| Class | No real change: says better / worse | True rise of about 10 points: noticed | About 19 points: noticed |
|---|---|---|---|
| 6 students | 2% / 2% | 6–7% | 16–18% |
| 12 | 2–3% / 3% | 21% | 60–63% |
| 20 | 3% / 3–4% | 35–37% | 85–87% |
| 28 | 3% / 4% | 47–49% | 96% |

So in an ordinary class only a large change is certain to be noticed, and «no clear change» does not mean that nothing was
learned. The test shows whether the class changed, not why. For one student a few questions say little. There is enough
to ask for 140 of the 167 chapters the app has questions on, and for 217 of 943 single sections; the rest are not
offered. No real class has used it yet.

## Where to find it

- **Teacher → Τάξη menu → Πρόοδος τάξης (Class learning)**: moves, concept bars, per-student view.
  `GET /api/rooms/:code/learning` (teacher only). Covers every lesson of the same course and owner.
- **Lumina**: new look-up `class_mastery` («ποιοι δυσκολεύονται ακόμη στην ορμή;»), in both the
  spoken-command and realtime paths.
- **Study Lab → Πλάνο (Plan)**: the student's mastery and a 3/7/14-day plan for 15–60 minutes a day.
  Each weak concept is learnt, practised the next day and checked three days later; a shaky
  prerequisite comes first; due flashcards come first each day. `GET /api/study-spaces/:id/plan`.
- **Teacher → Τάξη menu → Επανάληψη μαθήματος (Lesson replay)**: board snapshots and what was said on one
  clock, played at 10–120×, with a chapter per slide and captions (`shared/learning/replay.ts`).

## Tests

`tests/phase24.test.ts` (8): concept matching, mastery and ageing, class moves (prerequisite first,
stretch), study plan ordering and budget, evidence from rooms and study spaces, look-up, replay.
Browser: `p24-learning` (16): real quiz answers from three students → API and panel, quick check,
replay chapters/captions/playback, Study Lab plan and budget change.

`tests/checks.test.ts` (9): the two versions, what the numbers allow, the simulation in short, sharing out and pairing on both
stores. `e2e/before-after.cjs`: a class of eight from the first test to the result.
