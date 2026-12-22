# The personal tutor

`/?view=tutor`, «Η μελέτη μου», opened from the books page. No account, no AI.

## The first wrong step

`shared/math/steps.ts` reads a solution, one step on each line, and compares each line with the one before by exact algebra.

- It covers equations, inequalities, simplifying, derivatives, indefinite integrals and solving a formula for a letter.
- Each line gets one of: right, careful, mistake, follows from the line before (after a mistake), not checked, note.
- **What cannot be proved is "not checked", never "wrong".** Today that is: general solutions in trigonometry, systems in x and y, absolute values, equations with parameters.
- A slip is named only when making exactly that slip gives exactly the student's line.
- The help comes in three steps, each on request: which line, what went wrong, what should hold.

`tests/steps.test.ts` holds 300 right solutions, none of which may be called wrong, and more than 350 planted mistakes, each of which must be found on its own line. An independent numeric solver checks the answers.

The same checker is:
- an experiment, `/?view=lab&id=solution-check`, with ready mistakes for the class to discuss
- the judge of handwritten steps in the study area (`server/ai/stepProof.ts`). The AI reads the handwriting; whether a line holds is proved. Without AI, lines that were not checked are said to be unchecked. Before this, the app said "Your algebra looks solid" without looking.

## What to go back to

`shared/exam/advice.ts` looks at the student's last papers.

- Only the last four papers that asked about a section count, and a section written well since is dropped.
- Most marks lost comes first.
- Every suggestion shows its papers: marks and dates. Fewer than 6 marks in total is said to be little to go by.

## Slips that come back

The same slip in two different exercises or more is listed with the exercises.

## Privacy

Papers and slips stay in the student's browser (`lumina-exam-log`, `lumina-slips`). A solution typed on this page is checked in the browser and is not sent anywhere.


The tutor inside a lesson can also answer from [the teacher's own files](teacher-files.md), with the page.
