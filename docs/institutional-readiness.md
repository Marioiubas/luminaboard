# Phase 25: institutional readiness

What a school needs before rolling LuminaBoard out beyond one teacher: lessons that survive a bad
network, a school organization with roles, privacy controls, evidence the server holds a school's
load, and a way to move quizzes into the school's LMS.

## 1. Offline operation journal

`shared/opJournal.ts`, used by `client/src/hooks/useClassroomSocket.ts`.

- While the connection is down, every board change (strokes, elements, deletions, pages, background,
  snapshots, transcript lines, notes, widgets, mini-boards) is written to a journal in the
  browser's `localStorage`. It replaced the old outbox, which kept only 60 speech events in memory.
- The journal is keyed by **room + person** (teacher, or the student's profile on this device), not
  by browser tab, so a tab closed while offline hands its changes to the next tab that opens the
  lesson, and two students with the same name on one computer never get each other's.
- **An entry stays until the server confirms it is stored for good.** Every entry carries
  `{journalId, n}`. The server remembers the last `n` it took from each journal (`rooms.op_marks_json`,
  saved in the same write as the board), so anything sent twice is applied once. After the write
  *and* its cloud copy it answers `op:saved {journalId, upTo}`, and only then does the device let
  go of the entries. A connection lost in the middle of a replay, or a server that restarts before
  saving, costs nothing: what was not confirmed is sent again.
- A change the server cannot take (no permission any more, the page was deleted) comes back as
  *refused* with a reason, and the person is told; it is never dropped in silence.
- Limits: 2,000 entries, 2.5 MB, 7 days. Consecutive page switches collapse to the last one. Past
  the limits the oldest entries are dropped and counted.
- The browser's `offline` event closes the socket at once. A socket can look open for a while after
  Wi‑Fi drops, and without this check, changes made in that window would be lost.
- Not journaled: pointer traffic, half-drawn strokes, Lumina commands (they must not run late on a
  board that has moved on), and anything students receive as an event (polls, quizzes). Those are
  refused while offline, as before.
- The teacher's top bar shows an amber **"N αλλαγές σε αναμονή"** pill while changes wait.

### What a receipt means

`server/actionAck.ts`, `roomManager.whenSaved`, `cloudSync.whenUploaded`.

- A Lumina action's receipt waits until the change is **written to the database**, not merely sent to
  the class. If the write fails the receipt says `not_saved`, and Lumina does not claim it was done.
- The confirmation that empties the offline journal waits for more: the database write and the copy
  in the cloud, because the free server's own disk does not survive a restart.
- Between the two there is a gap of about two seconds: a Lumina change made in that moment, on a
  server that dies without warning, can still be lost. A normal restart copies everything first.
- A failed write is tried again with growing pauses. Changes are written at most a second after
  they are made, also while someone draws without stopping.

## 1b. Who a student is

`shared/studentCode.ts`, `server/students.ts`, `client/src/utils/studentProfiles.ts`,
`client/src/components/StudentIdentity.tsx`.

- Students still need no account. The first time someone joins under a name, their device makes a
  random 12-character **code** and keeps it. The server works a pseudonymous id out of the code
  (SHA-256) and stores only the id: quiz answers, homework and confusion pins carry it.
- On a shared computer the join form says "This device knows Μαρία", with **I am someone else** for
  another student with that name. **My code** and **I have a code** let a student continue on
  another device. Whoever has the code is that student, so it is not to be shared. A lost code is
  a new entry, which the teacher can join to the old one.
- Taking part makes someone a **member** of the course, or of the single lesson when it belongs to
  none (table `course_members`). Another course does not know them.
- In *Class learning*, homework answers and the gradebook, namesakes are told apart: «Μαρία»,
  «Μαρία (2)». The teacher can say that two entries are the **same student**, and take it back;
  nothing is rewritten, only the link between them.
- Records from before (a name and nothing else) go to the one member with that name. When several
  have it, nobody can tell whose they are, so they are listed apart as "earlier, unclear which".
- Classmates never receive these ids. They are part of the data export, and go with the account.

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
  The renaming is consistent, so per-student results still add up, and two students with one name
  get two numbers. Student ids are removed, and so are members not seen since. «Μαθητής 1» of one
  cleaned lesson is never counted together with «Μαθητής 1» of another. Homework answer sheets older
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

**Audit of 31 December 2026.** Four teachers and 400 students behind one address:

- Nobody is refused in silence any more. A browser is not told why a connection was refused, so the
  server takes it and closes it with the number 4429; the page then says that the network has no free
  place, keeps trying, and has a "Try again now" button.
- Teachers have places of their own past the limit (5, or 5 % if that is more), so a full school never
  locks its own teachers out. Measured: all 4 teachers and 396 students in, 4 students told.
- **Which address is counted.** On Render, `X-Forwarded-For` ends with a machine of Render's own, so
  until this change the limit counted every visitor of the site together, not each school. Cloudflare,
  in front of Render, writes the visitor's address in `CF-Connecting-IP`; the server uses it only when
  it runs on Render (`RENDER` is set there). Behind any other proxy, check what the server sees before
  you change the limit.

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
- Class papers, sheets and marks do not wait for that: they are written straight to Postgres (`docs/exam-studio.md`).
- On SIGTERM the server flushes pending room saves (`roomManager.flushAllSaves`) and the AI usage
  counters, then uploads all pending changes to Postgres (`cloudSync.flush`, up to 9 s) before
  exiting.
- A fresh container (Render free plan, no disk) rebuilds from Postgres before serving.
- The new `orgs` and `org_members` tables are created in the database constructor, before cloud sync
  installs its triggers, so they are synced from the first boot.

## 7. Several servers

Off unless it is turned on. With one server nothing changes.

**How it works**

- Each classroom belongs to one server at a time (`server/together.ts`, table `lumina.owners`). It says so again every
  few seconds. When it stops saying it for 10 s, another server takes the classroom.
- Any server can receive any request. If the classroom is another server's, the request or the live connection is
  passed on to it once, signed (`server/gateway.ts`). Accounts, courses and settings are changed by one of them, "home".
- Before a server answers for a classroom that it has just taken, it reads what the last one saved. Every server
  follows what the others save (`server/cloudSync.ts`).
- A server that was cut off and comes back cannot save over the new one: its upload is refused in the same transaction,
  and nobody is told that it was saved.

**Turning it on**

1. A plan that allows several instances. On Render the free plan runs only one, and cannot receive requests from other
   services ([scaling](https://render.com/docs/scaling), [private network](https://render.com/docs/private-network)).
2. The same `DATABASE_URL` and the same `SESSION_SECRET` for all.
3. `SEVERAL_SERVERS=1`.
4. Room for the connections: each server opens up to 6 to Postgres.
5. An empty data folder at each start (no disk). A server with saved data of its own refuses to join.
6. `SERVER_ADDRESS` (`host:port`) only if the others cannot reach the server at its own network address.

Go from one server to several at a quiet hour: a server without `SEVERAL_SERVERS` does not know about the others.
`/api/health` shows, under `together`, whether a server has joined and how many classrooms it has.

**What was tried** (`node e2e/several-servers.cjs`, three servers on one machine): a class whose teacher and students
come through different servers; an ordered replacement (the class was back in under a second); a server that dies and one that freezes (the
class was back in about 10 s, with everything that had been confirmed); an account deleted together with its classes.
`npm run e2e -- --servers 3` runs the other browser checks on three servers.

**Not tried:** the real hosting with several servers, and a real network between them.

**Limits**

- Requests per minute, and each person's AI requests a day, are counted once for all servers (`server/sharedCounts.ts`, one statement in
  Postgres). Whoever they belong to is kept only as a keyed hash. When the database does not answer within 0.4 s, each server counts on
  its own for five seconds: the limit is wider then, never gone. Attempts to sign in all come to one server anyway.
- Course and progress pages read other servers' classrooms as last saved, a few seconds old.
- What a classroom keeps only in memory starts again when another server takes it, as after a restart.
