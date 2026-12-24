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

An approval stands for more than the examples on the page. With it goes a print of 60 further examples, of what the marker says to
right and wrong answers, and of the titles of the section in this year's decision (`server/exam/print.ts`). When any of these
is no longer the same, the approval stops counting and the question is unread again. Approvals from before 24 December 2026 have no
print and still count.

## A question called wrong is not given
- From the moment a teacher writes a remark, the question is in no practice paper, class paper or group work, in any subject that shares
  it, until it is corrected (`server/exam/allowed.ts`). It is held back inside whole papers too (next section). A remark on a whole «Θέμα»
  holds back the parts of the example the teacher had in front of them.
- Papers already given or started do not change.
- The owner may read the remark and disagree: «Είναι σωστή, να δίνεται ξανά». The question is given again, but does not count as approved.
- Deleting a link deletes its remarks and gives the questions again. Closing it does not.
- When a part of a subject has nothing left to give, the app says why.

## Every part knows which question it came from
Whole papers and combined exercises are put together from the same questions as practice. Each part they make carries the permanent
ids of what it was made from (`Made.from`, `server/exam/kit.ts`), so a question called wrong is found by its id and never by how it looks.
- **Written questions have an id written by hand** (`proof-3`, `choice-14`). Do not give one to another question and do not renumber:
  a new question takes a new id, and one that is taken out leaves a gap.
- **Lines of tables are known by what they say** (dates, terms, pairs of words, statements): their id is made from their own words.
  Other words are another line, the same rule as for approvals.
- A form of a word that several questions ask for has one id in all of them. When one of those questions is called wrong, only what no other question has is held back (all of it, when it has nothing of its own).
- The ids stay on the server. `tests/allowed.test.ts` fails when an id is given twice in a subject, a part has none, or the
  same question has another id in a whole paper.

## Only approved questions
A class paper can be made «μόνο από ερωτήσεις που έχει διαβάσει και εγκρίνει καθηγητής». Every part of it must be approved: a whole
«Θέμα» with one unread part is not given. Today no subject has enough approvals, so the app will mostly say so.

A second box asks for questions **two** teachers have approved, each on their own.

## Two teachers, each on their own
- Before the first opinion a reader writes their specialty and states that they teach or have taught the subject, that they did not write
  the questions and that they do not ask another reader. Without this no opinion is taken.
- **They answer first.** Our answer is hidden until they answer or ask for it. The server compares the two with the same marker students
  get, and keeps with the opinion whether they were the same (`solved`). One box turns this off for whoever prefers to read.
- A question counts as approved twice when two different people approve it. Links with the same name, however it is typed, are one person.
  Nobody sees what another reader said, or that there is one.
- One who approves and one who calls it wrong: it is not approved, it is not given, and the owner sees how many such questions there are.
- The two directions of a subject sit the same examination, so an approval in one counts in the other.
- The owner's page shows for each subject how many are approved, how many twice, and has a message ready to send with each link.

What the app cannot do: check who the reader is, or that two readers did not talk. The owner does that when choosing them. No teacher
has read the questions yet.

## Stored
`review_invites` and `review_marks` (`server/exam/reviewStore.ts`), copied to the cloud like the rest. The teacher's name is only
what the owner typed; the teacher does not see it, and the public page does not have it.

Tests: `tests/review.test.ts`, `tests/allowed.test.ts`, `e2e/review.cjs`.
