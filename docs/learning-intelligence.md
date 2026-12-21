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
