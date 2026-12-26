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

### The way students type

`shared/answerReading.ts` and `shared/answerWords.ts` read a short answer as it is typed on a phone: «20 μετρα/δευτ», «50 νιουτον»,
«χ=2 , ψ=-1», «ριζα3/2», «x>=3» for `[3, +∞)`, «25/3/1821», «h2so4», «K=2 L=8 M=1», «0x2f», «S<-S+i»,
«μεγαλώνει» for «αυξάνεται», «ευθ. ομαλή», missing accents, Greek letters for Latin ones.

- An exact number (√3/2, π/6, 1/4) is compared exactly, or as exactly as the decimals typed. The 2 % is only for measurements.
- A year, a ratio, a binary or hexadecimal number, a surname, a chemical formula, an interval and its ends, a point and its order: right or wrong,
  never «close enough». Before December 2026, «1822» got full marks for «1821».
- A Latin ending or another word beside the right one («RNA πολυμεράση» for «DNA πολυμεράση») does not get full marks.
- Where a person could disagree, the teacher decides.
- Answers longer than 200 characters are read as a solution (conclusion and words), and marked in under a fifth of a second.

Measured on two sets of 300 answers, each written by an AI that had not seen the code, **before** anything was fixed for that set:

| | as a teacher would | right answer that lost marks | wrong answer with full marks | sent to the teacher |
|---|---|---|---|---|
| First set, old marker | 159 | 60 | 5 | 63 |
| First set, new marker | 241 | 17 | 1 | 41 |
| Second set, old marker | 124 | 74 | 4 | 79 |
| Second set, new marker | 233 | 21 | 3 | 36 |

(The rest got part of the marks where they should have had none, or the reverse.) What was found was then fixed: on these same two sets nothing right loses marks now and nothing wrong gains
full marks. **On new answers expect the figures in the table**: 6 to 10 in 100 marked differently from a teacher, 12 to 14 in 100 left for the teacher. The answers are not from real students.

### The same for exam papers

The timed papers have their own, stricter marker (`server/exam/paper.ts`, `shared/exam/answers.ts`). `shared/exam/typed.ts` brings what was typed
to the plain form those readers know: a sentence, a calculation that ends in the answer, another unit of the same kind (5000 mA for 5 A), «ριζα3/2»,
«x>=3», «χ2-3χ», «(-οο,1]», numbers in words. It never judges: whatever it is not sure of stays as typed, gets no mark by itself and waits for a person.

- «πάνω από 5», «όχι 5», «5, απορρίπτεται», «5 ή 6», «στο x = 5» where the value is asked, a wrong unit, the name of another quantity: a person looks.
- A student who practises alone has no such person: an answer that cannot be read gets nothing, and the screen says so while they type.

Measured on answers written by an AI that had not seen the code, to questions of our own papers, **before** anything was fixed for that set:

| | as a teacher would | right answer that lost marks | wrong answer with full marks | could not be read |
|---|---|---|---|---|
| Third set (400), old marker | 225 | 1 | 0 | 172 |
| Third set, new marker | 337 | 3 | 4 | 54 |
| Fourth set (419), old marker | 198 | 4 | 0 | 216 |
| Fourth set, new marker | 364 | 4 | 4 | 46 |

(The rest got part of the marks, or the reverse.) The old marker paid nothing wrong because it read so little. What was found was then fixed, except one
rounded relative mass (12,8 g for 12,72 g, inside the tolerance of the question). **On new answers expect the figures in the table**: about 1 in 100 wrongly
paid, 1 in 100 wrongly refused, 11 in 100 left unread. Half of these answers are wrong on purpose, and none is from a real student.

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

`tests/typedAnswers.test.ts` with `tests/fixtures/typed-answers.json`: about 1,040 typed answers and the mark each should get.

`tests/answers.test.ts`: 142 cases of equivalent, different and undecidable expressions, final answers,
contradictions and rejected values in Greek and English, and the teacher's own marks.

`tests/phase22.test.ts`: quantities (Greek decimal comma, powers of ten, conversions, wrong
units), symbolic equivalence (expressions, scaled and rearranged equations, LaTeX, Greek trig
identities), rubric grading with Greek inflections, `markAnswer` priority, and the answer key being
hidden from students.
