# A trial in a few φροντιστήρια (phase 44)

The app can hold the plan, the goals and the results. It cannot find the schools, get the consent of parents, or teach: those need people.

## How it goes

1. **The owner** opens `/?view=pilot` (needs `OWNER_ACCOUNT`, as in `question-review.md`), writes a school, the weeks and six goals, and gets a private link for the school.
2. **The school** opens the link, reads the goals, prints the sheet for students and parents, and agrees with a name. The goals never change after the link is made. Before the school agrees, no lesson can be reported.
3. **The teacher** opens the same link once on the computer of the classroom. From then on the menu «Τάξη» has «Αναφορά για αυτό το μάθημα»: three questions and a remark. The app adds what the classroom already knows.
4. Both see the results against the goals. The owner also sees all schools together.

## The six goals

| Goal | Proposed | Where it comes from |
|---|---|---|
| Lessons taught with the app | at least 8 | reports |
| Lessons not stopped by a technical problem | at least 90% | the teacher |
| Minutes lost to technical problems, median | at most 3 | the teacher |
| Lessons the teacher would teach the same way again | at least 75% | the teacher; «yes, with changes» does not count |
| Connected students who answered something | at least 80% | the classroom |
| Right answers after the teaching, more than before | at least 15 points | ready lessons, for students who answered both times |

The proposed numbers are ours, not from a study: change them with the school before it agrees. Percentages and medians need three lessons before the page says «reached» or «not reached».

**With a class that does not use the app.** The school can write the means of two classes in the same two tests. The page shows how much more one went up than the other and says that two classes are a sign, not proof.

## What is kept

- Tables `pilot_sites` and `pilot_reports`: counts of a whole class, never a student's name or answers. The code of the classroom is not kept.
- How many answered is kept only when at least 5 students were there, and right answers before and after only for ideas that at least 5 students answered both times.
- A lesson counts what happened in the last 3 hours. Reported again, it takes the place of the first report.
- Remarks are free text: the form asks teachers not to write names of students.
- Deleting a school deletes its reports.

## The sheet for parents

`client/src/components/pilot/Sheet.tsx`. It is a **draft that a lawyer or data protection officer must read**. It says which companies handle the data and where the servers are (Render and Supabase in Frankfurt, the pages through Vercel, AI through Anthropic and Google). **When a company or a region changes, change the sheet.** It asks for a parent's signature under 15, the age of Law 4624/2019, article 21.

## Before the first school

- Two teachers of each subject have read its questions (`question-review.md`).
- A lawyer has read the sheet, and the school has decided when the data is deleted (`institutional-readiness.md`, Retention).
- One lesson has been tried in the real room, with its network and its devices.
