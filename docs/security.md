# Classroom data security (Phase 19)

What each kind of visitor can see, and how it is enforced. Server code: `server/access.ts`,
`server/studentView.ts`, `server/safeFetch.ts`, `shared/textGrading.ts`. Tests:
`tests/phase19.test.ts`.

## Who is the teacher

A request comes from the teacher of a room when either:

- it carries the room's teacher token in the `x-teacher-token` header (the classroom page keeps
  the token in the browser tab and adds it with `teacherHeaders(roomCode)`), or
- the signed-in user owns the room.

Tokens are compared in constant time (`sameSecret`).

## Recaps, homework, submissions, exports

| Endpoint | Teacher | Anyone with a share link | Anyone else |
| --- | --- | --- | --- |
| `POST /api/rooms/:code/recap` | makes a recap | 403 | 403 |
| `GET /api/rooms/:code/digest` | yes | 403 | 403 |
| `GET /api/recaps?roomCode=` | that room's recaps | 403 | 403 |
| `GET /api/recaps` (no room) | recaps of rooms they own (signed in) | — | empty list |
| `GET /api/recaps/:id` | full recap | recap without the share token | 404 |
| `POST /api/recaps/:id/share` `{enabled}` | turns the link on (new token) or off | 404 | 404 |
| `GET /api/homework/:id` | homework + submissions | questions without the answer key | 404 |
| `POST /api/homework/:id/submit` | — | submits; gets the answer key back | 403/404 |
| `GET /api/homework/:id/submissions` | yes | 403 | 403 |
| `GET /api/rooms/:code/export-anki`, `export-csv` | yes | 403 | 403 |

- A new recap is **private**. The teacher turns sharing on in the recap window ("Make share
  link"); the links then carry `&s=<token>`. "Stop sharing" deletes the token from the recap and
  its homework, so every old link stops working. Sharing again makes a new token.
- Submissions are cleaned: only known question ids, text answers up to 4000 characters, the name
  up to 80.
- Homework hints never repeat a quiz's explanation (it usually states the answer).

## What students receive over the socket

Students are sent a version of each message without anything that gives answers away
(`studentSafeMessage`), on joining and on every broadcast:

- Quizzes that are not revealed arrive with `correctIndex: -1` and no explanation.
- The class's answer counts (`quiz:results`) reach students only after the reveal. Before it, a
  student only gets their own submission and score.
- Revealing a quiz sends students the questions with answers (`quiz:revealed.questions`) and the
  counts; hiding it again sends the questions without answers.
- The teacher's sketch is sent only while it is shared live (unchanged from Phase 9).

## Marking written answers

`gradeShortAnswer` (shared) marks by key words of the model answer, for study lab assessments and
homework:

- Works in Greek: letters of any script count; accents and case are ignored; Greek word endings
  match on the first five letters (μετατόπιση / μετατόπισης).
- Full marks need two key words (or the only one there is); one key word gives half; none gives 0.
- No model answer means no automatic mark (it used to be full marks for writing 8 characters).
  Homework questions with no model answer are `open`: they are left out of the automatic score
  and shown to the teacher as "To mark".

The same normalizer fixed live notes, which treated every all-Greek point as a duplicate and
dropped it.

## Importing a web page

`safeFetchText` replaces `fetch` in the URL importer:

- http/https only, no user name or password in the URL, no `localhost`, `.local`, `.internal` or
  single-word host names, no private, loopback, link-local (cloud metadata), carrier-grade NAT,
  multicast or reserved addresses, including IPv4 written inside IPv6 (`::ffff:7f00:1`) and NAT64.
- Redirects are followed by hand (at most 5) and each new URL is checked again.
- The address the connection really uses is checked in the DNS lookup of the connection itself,
  so a name cannot pass the check and then resolve to a private address.
- The body is cut at 2 MB while it streams; 10 second time limit.

## Data with the wrong shape

One element without an id, kept in a slide, used to break the class for everyone: the digest, the exports and the
learning report failed until somebody deleted it, also after a restart. Only the teacher, a student with the chalk or a
class that draws together could send one.

- `server/messageShape.ts`: what each live message must have before the server acts on it. It checks only what the code
  relies on, so an older or newer screen is not refused for a field more or less. A refused change is answered as failed.
- `server/requestErrors.ts` `refuseUnreadableFields`: a number or a list where text belongs is answered with 400, not 500.
- `e2e/bad-input.cjs` tries every address and every live message with wrong contents, then checks that the class still
  works. It finds the addresses and fields in the code, so a new one is not forgotten.
- `e2e/run.cjs` fails any browser check in which the server refused one of the app's own messages.

## Sealed practice papers

A practice paper goes to the browser together with its answers, encrypted (`server/exam/sealed.ts`, AES-256-GCM), so that it can
still be marked after the questions change. The browser cannot read or alter it. The key comes from `SESSION_SECRET`; a new
secret only makes older copies unusable. Class papers do not use this: their answers stay on the server.

## Not covered yet

- WebSocket messages other than quiz data are sent to students as before (for example classroom
  intelligence, which students see in their own view).
- Share tokens are bearer links: anyone a student forwards the link to can open it until the
  teacher stops sharing.

## What leaves a class

- **A course's link** (`GET /api/courses/:code`) is public. It answers with `CourseLink`: name, subject, mode, code, the live class, and whether the course belongs to whoever asks. Names of students, notes and figures stay with the teacher.
- **Taking a lesson into a study space** goes through `server/lessonCopy.ts`. The teacher takes everything. A student takes what the class was shown: a test after its answers were revealed, homework after they handed it in, their own notes. A closed class gives nothing to someone who was not let in.
- **The picture of the class** (blind spots, confusion, suggested questions) is for the teacher. Students' browsers get it with those lists empty (`intelligenceForStudents`).
- **Topics that were hard** are counted from the confusion marks of the viewer's own classes. Nothing is pooled across accounts. The old table `topic_analytics` is no longer read or written.

`e2e/class-privacy.cjs` checks these with sign-in required.
