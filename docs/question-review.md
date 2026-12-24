# Teachers read our questions

`/?view=review&s=<link>` shows a teacher every question of one subject with the answer the app gives. For each one they say
«Είναι σωστό» or write what is wrong. No account is needed: the link is the key. `/?view=review` alone is the owner's page.

## The owner
- `OWNER_ACCOUNT` on the server holds the owner's account id (several with commas). While it is empty, the page shows the
  id of whoever is signed in and says where to write it. Only somebody who can change the server's variables becomes owner.
  It is an id, not an address, because anybody can register with an address they do not own.
- The owner makes a link for a subject and a teacher's name, closes it, opens it again, or deletes it with everything written.
  A closed link still shows what was written, and approvals stay.
- **What they approve is shown in public as approved by a teacher of the subject.** The app cannot check that: the owner does.
- Remarks are listed on the owner's page and can be copied together as text. The questions are in the code, so a correction is
  a change of the code.

## An approval belongs to exact words
- A question's id is a hash of its text, options, answer, explanation and named mistakes (`server/exam/reviewDesk.ts`). Change any of them and
  it is another question: unread for the teacher, not counted in public. The order of options does not matter.
- A question that changes each time is known by its first examples (24, or four for each question it holds). A change that
  shows in none of them would keep the approval: give a new variant its own question when it matters.
- A change to how all questions of a kind are made (`kit.ts`) makes them all unread. That is on purpose.
- The remark on a question that has since changed stays, apart from the others, with the old words.

## What is in the list
Every statement, every question and every exercise, once, under its section. Then what only whole papers have («Θέμα 1»…):
some questions never come up in practice on a section. For a program the teacher sees our solution and the values the students'
programs are tried on. For the usual mistakes the app names, they see the answer each leads to and what the student is told. `tests/review.test.ts` fails if a question is left out or has no answer to show.

## What counts in public
A question that somebody approved and nobody calls wrong, as it is today (`readByTeachers`). The page gives the number, out of how
many, and the last date. It never says a name.

A question with a remark is still given to students until it is corrected.

## Stored
`review_invites` and `review_marks` (`server/exam/reviewStore.ts`), copied to the cloud like the rest. The teacher's name is only
what the owner typed; the teacher does not see it, and the public page does not have it.

Tests: `tests/review.test.ts`, `e2e/review.cjs`.
