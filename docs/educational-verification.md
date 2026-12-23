# Educational verification (Phase 22)

Homework and Study Lab answers used to be marked only by key words of the model answer. That
gave full marks for the right words around a wrong number and no marks for a right result written
differently. `shared/answerCheck.ts` now checks answers the way a teacher would.

## What gets checked, in order

`markAnswer(answer, question, max)` decides from what the question carries:

1. **Rubric** (`question.rubric`): criterion by criterion. Each criterion lists ways of saying it
   (`anyOf`); a phrase counts when most of its key words appear (Greek and English endings are
   stemmed, so «νόμος / νόμο / νόμου» match), and a formula counts when the answer contains an
   equivalent one. Points are the share of criteria met. Missed criteria are shown to the student.
2. **Exact answer** (`question.answer`):
   - **A quantity** («20 m/s», «9,81 m/s²», «3 × 10⁸ m/s»): first `shared/finalAnswer.ts` finds what
     the student *concludes* (see below), then that number is converted to SI and compared within
     2 %. «72 km/h» is right for «20 m/s». The right number without a unit, or with a unit of the
     wrong kind (metres for a speed), gets half marks with a reason; a wrong value gets none.
   - **A formula** («2(x+1)», «v = v0 + a t», LaTeX, Greek ημ/συν/εφ): `shared/math/equivalence.ts`
     answers *equivalent*, *different* or *inconclusive* (see below). «v = 2x + 2» is accepted for
     the expression «2(x+1)», and a rearranged equation (a = F/m) for F = ma.
3. **Model answer** (`question.sampleAnswer`): key words, as before (Phase 19 rules: no free
   marks when there is nothing to check against).

Anything that cannot be parsed falls through to the next step rather than being marked wrong.

### The conclusion, not any number

The right number somewhere in the text is not enough: «20 m/s … άρα υ = 25 m/s» is wrong.

- What follows «άρα», «τελικά», "therefore", "⇒"… is the conclusion; numbers inside a calculation are
  steps; values of another kind (kg when m/s is asked) are data; «δεν είναι 20» is a rejection.
- Two different answers and nothing that says which is meant: **the teacher decides**.

### Equivalence that can be trusted

1. **Exact**: both sides become one fraction of polynomials with exact whole-number coefficients.
   Without roots, logarithms or trigonometry this settles it either way.
2. **Counterexamples** on the whole real line: negative values, zero, points where denominators
   vanish, very small and very large values. So √(x²) is |x|, not x.
3. **Domains**: a missing point (x²/x at 0) and a missing region (ln x² against 2 ln x) are told apart.
   Physical quantities (v, m, F, t…) count as positive, so υ = √(υ²) is fine in a formula.

What none of these settles is *inconclusive*: no guess is made.

### The teacher decides the rest

A mark that could not be decided has `review: true`. It gives no points and takes none: the score
counts only decided answers, and the student sees that the teacher will look at it. The homework
panel lists these answers with **Σωστό / Μισό / Λάθος**, and the teacher can also change any other mark
(`POST /api/homework/:id/submissions/:submissionId/mark`). Undecided answers are not used as learning
evidence either.

## Where it is used

- `server/ai/recapEngine.ts` `gradeHomeworkSubmission`: each submission now stores `marks`
  (points, max, kind, reason, missed criteria) per question.
- `server/ai/studyLabEngine.ts` `gradeStudyAssessment`: short answers use `markAnswer`, and the
  feedback names the reason («Right number, but the unit is missing.»).
- The AI that writes homework and Study Lab questions is asked for an exact `answer` where there is
  one, and for a 2–3 criterion `rubric` on explain-why questions. Both are sanitised
  (`sanitizeRubric`) and both are removed from what students receive before they hand in
  (`server/access.ts` `questionForStudent`).
- `PublicHomeworkPage` shows each mark after submission, with the reason in Greek or English.

## Quizzes an AI wrote

`server/ai/quizItems.ts` reads every question with choices that an AI writes (quiz, quick test, homework, Study Lab,
imported page). A question without a right answer, with one that is not among the choices, or with two choices alike is
left out. Before, three of the five took the first choice as the right one, or made up "Option A" to "Option D".
If no question is left, the teacher gets the questions made from the notes, or a message.

## Tests

`tests/quizItems.test.ts`: missing, impossible, empty and extra choices.

`tests/answers.test.ts`: 142 cases of equivalent, different and undecidable expressions, final answers,
contradictions and rejected values in Greek and English, and the teacher's own marks.

`tests/phase22.test.ts`: quantities (Greek decimal comma, powers of ten, conversions, wrong
units), symbolic equivalence (expressions, scaled and rearranged equations, LaTeX, Greek trig
identities), rubric grading with Greek inflections, `markAnswer` priority, and the answer key being
hidden from students.
