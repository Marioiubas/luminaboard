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
   - **A quantity** («20 m/s», «9,81 m/s²», «3 × 10⁸ m/s»): the number is found even inside a
     sentence, converted to SI and compared within 2 %. «72 km/h» is right for «20 m/s».
     The right number without a unit gets half marks; a unit of the wrong kind
     (metres for a speed) gets half marks with a reason; a wrong value gets none.
   - **A formula** («2(x+1)», «v = v0 + a t», LaTeX `\frac`, `\sqrt`, Greek ημ/συν/εφ):
     both sides are evaluated at random points. Two expressions must agree; two equations must
     agree up to a constant factor (2y = 4x + 2 is y = 2x + 1) or, when rearranged (F = ma and
     a = F/m), every solution of one must solve the other. «v = 2x + 2» is accepted for the
     expression «2(x+1)».
3. **Model answer** (`question.sampleAnswer`): key words, as before (Phase 19 rules: no free
   marks when there is nothing to check against).

Anything that cannot be parsed falls through to the next step rather than being marked wrong.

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

## Tests

`tests/phase22.test.ts`: quantities (Greek decimal comma, powers of ten, conversions, wrong
units), symbolic equivalence (expressions, scaled and rearranged equations, LaTeX, Greek trig
identities), rubric grading with Greek inflections, `markAnswer` priority, and the answer key being
hidden from students.
