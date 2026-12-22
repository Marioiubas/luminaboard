# Phase 25: institutional readiness

What a school needs before rolling LuminaBoard out beyond one teacher: lessons that survive a bad
network, a school organization with roles, privacy controls, evidence the server holds a school's
load, and a way to move quizzes into the school's LMS.

## 1. Offline operation journal

`shared/opJournal.ts`, used by `client/src/hooks/useClassroomSocket.ts`.

- While the connection is down, every board change (strokes, elements, deletions, pages, background,
  snapshots, transcript lines, notes, widgets, mini-boards) is written to a journal in the
  browser's `localStorage`. It replaced the old outbox, which kept only 60 speech events in memory.
- The journal is keyed by **room + teacher** (or room + student name), not by browser tab, so a tab
  closed while offline hands its changes to the next tab that opens the lesson.
- When the server has the person back in the room (`room:state`), the journal is replayed in order
  and cleared. Board changes are idempotent on the server (same element id replaces itself), so a
  replay never duplicates.
- Limits: 2,000 entries, 2.5 MB, 7 days. Consecutive page switches collapse to the last one. Past
  the limits the oldest entries are dropped and counted.
- The browser's `offline` event closes the socket at once. A socket can look open for a while after
  Wi‑Fi drops, and without this check, changes made in that window would be lost.
- Not journaled: pointer traffic, half-drawn strokes, Lumina commands (they must not run late on a
  board that has moved on), and anything students receive as an event (polls, quizzes). Those are
  refused while offline, as before.
- The teacher's top bar shows an amber **"N αλλαγές σε αναμονή"** pill while changes wait.

## 2. School organizations

`shared/orgPermissions.ts` (roles and rules), `server/orgs.ts` (store), tables `orgs` and
`org_members` (in SQLite, so cloud sync copies them to Postgres like everything else).

| Role    | Can |
|---------|-----|
| owner   | everything; make or unmake owners; delete the school |
| admin   | invite, rotate the invite code, change roles (not owners), remove teachers, settings, overview |
| teacher | teach; shares the school's Lumina memory and AI allowance |

- Teachers join with a 10-character **invite code** (no look-alike characters). Admins can rotate it,
  and the old code stops working. A teacher belongs to one school.
- The last owner cannot step down or leave while others remain. When the last member leaves, the
  school is removed.
- Teachers see colleagues' names only. Admins and owners also see emails and the invite code.
- **Shared memory**: an organization's teachers share one Lumina memory and AI allowance
  (`school:org-<id>`). This takes precedence over email-domain schools, and admins can turn it off.
- **Overview** (admins): teachers, admins, classrooms, classrooms active in the last 30 days, and
  lesson recaps in the last 30 days. Counts only: no student names, answers or lesson content.

API: `GET /api/orgs/mine`, `POST /api/orgs`, `POST /api/orgs/join`,
`PATCH /api/orgs/:id` (name, settings), `PATCH|DELETE /api/orgs/:id/members/:userId`,
`POST /api/orgs/:id/invite/rotate`, `GET /api/orgs/:id/overview`.

UI: account menu → **Σχολείο & απόρρητο**.

## 3. Privacy

- **Download my data**: `GET /api/privacy/export` returns one JSON file with the account,
  classrooms (with their full state and quiz submissions), recaps, homework and submissions,
  courses, study spaces, question bank, preferences, memory notes the person wrote, and their
  school. Password hashes, session tokens, classroom teacher tokens and share tokens are left out.
- **Delete my account**: `DELETE /api/privacy/account` with `{ confirmEmail }`. It deletes the
  account and everything it owns: classrooms (in memory and on disk), recaps, homework and
  submissions, courses, study spaces, question bank items, preferences and sessions. Notes written
  into a shared school memory stay with the school but lose the author's name. The only owner of a
  school that still has members must hand over ownership first.
- **Retention** (`server/retention.ts`): after N days without activity, a classroom keeps the
  teacher's content (pages, slides, notes, quizzes, results) but clears the spoken transcript,
  timeline snapshots, screen frames, student mini-board copies, the waiting list and audio
  participants. Student names become «Μαθητής 1», «Μαθητής 2»… in the order the students joined.
  The renaming is consistent, so per-student results still add up. Homework answer sheets older
  than N days get the same replacement names, and so do the names on student questions. N comes from the school's
  setting (0, 30, 90, 180 or 365 days), else the `RETENTION_DAYS` env var (default 0 = keep
  everything). A sweep runs a minute after start and every 6 hours. A cleaned classroom is not
  cleaned again until a student comes back to it.

## 4. Load test

`npm run load-test -- --students 30 --rooms 1 --ops 60 --rate 5 [--url http://localhost:3001]`

One teacher and N students per classroom. The teacher adds board elements at a steady rate, and each
student measures send-to-receive latency. The run fails if delivery is below 99% or any join fails.
Leftover classrooms are deleted. Run it against your own server only.

Local results (dev server, one machine, 21 Dec 2026):

| Classrooms × students | Ops/s per class | Delivered | p50 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| 1 × 30   | 5  | 1,800/1,800   | 1.0 ms | 1.5 ms | 1.7 ms | 2.9 ms |
| 5 × 60   | 5  | 18,000/18,000 | 0.8 ms | 1.7 ms | 2.4 ms | 3.6 ms |
| 12 × 30  | 10 | 21,600/21,600 | 0.4 ms | 1.0 ms | 1.7 ms | 3.3 ms |

These numbers are the server's own fan-out cost. Network latency to Render comes on top, and the free
plan's shared CPU is slower than this machine.

**Finding fixed:** the server allowed only 60 concurrent websocket connections per IP address. A
school puts every student behind one public address (NAT), so the third class was refused (HTTP 429
on the upgrade). The default is now 400, configurable with `WS_MAX_PER_IP`.

## 5. LMS export

- **Moodle XML** (`server/lmsExport.ts`, `GET /api/rooms/:code/export-moodle`, teacher only):
  - quiz multiple choice → `multichoice`
  - true/false → `truefalse`
  - homework multiple choice → `multichoice`
  - short answer with an exact answer → `shortanswer`
  - open and explain-why questions → `essay`, with the model answer and rubric in the grader info
  - `$…$` becomes `\(…\)` so Moodle's MathJax filter renders formulas.
  - Each quiz and homework becomes its own category.
  - Other LMSs that import Moodle XML can read it too.
- **Gradebook CSV**: unchanged at `/api/rooms/:code/export-csv`.
- Both are in **Σύνοψη & εργασία** (the recap modal), next to the Anki export.

## 6. Durable persistence

Already in place, checked for this phase:

- Every SQLite write is logged by triggers and uploaded to Postgres every 2 s.
- On SIGTERM the server flushes pending room saves (`roomManager.flushAllSaves`) and the AI usage
  counters, then uploads all pending changes to Postgres (`cloudSync.flush`, up to 9 s) before
  exiting.
- A fresh container (Render free plan, no disk) rebuilds from Postgres before serving.
- The new `orgs` and `org_members` tables are created in the database constructor, before cloud sync
  installs its triggers, so they are synced from the first boot.
