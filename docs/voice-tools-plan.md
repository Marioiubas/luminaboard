# Phase 11 plan: Lumina can use every tool in the app

**Goal.** During a live lesson the teacher says what they want in their own words, in Greek or
English, and Lumina does it with whatever tools the app has. That can be one action or several
in a row. Nothing needs to be memorised and nothing needs a button press.

> «Λούμινα, γράψε τον δεύτερο νόμο του Νεύτωνα με κόκκινο, κάνε τον τίτλο μεγαλύτερο και μετά
> στείλε ένα κουίζ τριών ερωτήσεων στα κινητά τους.»

That one sentence turns into four steps: write the formula, colour it red, enlarge the title, and
send the quiz to the students' phones (which still waits for the teacher's «ναι»). One «αναίρεση»
takes back the whole sentence.

## Where it stands today

- Every command goes through a fast check of the most common phrases first (about 0.1 s). Anything
  else goes to the AI, which understands free speech. **This part already works and stays.**
- The limit is what the AI may do: **23 actions**. The app itself can do about **100 things**
  (25 kinds of board change, 14 room controls, polls, Q&A, timers, mini-boards, widgets, chalk,
  AI generators…). Anything outside the 23 gets "I can't do that".
- The AI picks **one** action per sentence and sees only the slide titles. It can't see what is on
  the board, so it can't do "make *that* red" or "delete the second line".

## What changes

### 1. One list of tools that both sides share (`shared/voiceTools.ts`)

Each tool is declared once with:

- a name and a short description for the AI, in plain words, with a Greek example;
- its inputs, with types and limits (checked on the server before anything runs);
- a **risk level**: `safe` (runs at once), `students` (reaches students' devices) or `destructive`
  (deletes something). The last two follow the existing "ask before sending" rule.
- whether it can be undone, and how.

The AI prompt, the input checks, the client executor, the voice command list in the app and the
tests are all generated from this one list. A new app feature becomes voice-controllable by adding
one entry, and the list in the app can never drift from what Lumina can really do.

### 2. Lumina sees the board

Each command is sent with a short, private summary of the teacher's screen:

- the slides (number, title) and which one is open;
- what is on the open slide: each item's kind, short text and position (top/middle/bottom,
  left/right), e.g. `#3 text "Νόμος του Νεύτωνα" top-left, red, 32px`;
- what is open: quiz, poll, timer, handout, sketch, notes;
- the students who are connected (first names only) and who is in the waiting room;
- the last 3 things Lumina did (so "undo that" and "make it bigger" have a target).

This stays small (about 1–2 KB). Nothing in it is stored.

### 3. A plan of steps instead of a single action

The AI answers with up to 5 steps, `{"steps":[{"tool":"…","args":{…}}],"say":"…"}`. The client
runs them in order and shows one card listing what happened. If a step fails, the steps after it
are skipped and the card says which one failed and why. One undo reverts every step of the sentence.

### 4. The tools (about 45)

**Slides:** next / previous / go to, new slide (title, background), rename slide, delete slide
(asks first), change background (white, grid, lined, dots, chalkboard, Cornell, split), load a
subject template.

**Writing and drawing on the board:** write text (position, colour, size), write formula, draw
diagram, add shape (rectangle, circle, arrow, line, with label and colour), add sticky note,
**edit an item** (text, colour, size), **move an item** ("to the right", "under the title"),
**delete an item**, clear the slide, tidy the board (the existing AI beautify), translate the slide
(Greek ↔ English), open the sketch canvas and draw in it.

**Running the class:** timer (start, pause, stop), poll (ask with options, close, show results),
quick test (count, topic, screen or devices), show or hide answers, Q&A (pin, mark answered),
give the chalk to a student or take it back, let students draw together on or off, spotlight a
student's work, give every student a mini-board task, clear the mini-boards, lock the room,
admit a waiting student, exam lock (asks first), mark a confusing spot on the slide as resolved.

**Lesson content:** make a handout, group the sticky notes, make an interactive simulation or
dashboard (the existing AI generator), share what is open with the class, close it, show the
live notes.

**Lumina itself:** pause listening, end the live lesson, switch the lesson language.

**Questions:** Lumina can also answer questions about the class without changing anything:
"how many students are here?", "who hasn't answered the quiz?", "what did we say about friction?"
(from the live notes). The answer shows on the card.

**Left out on purpose:** anything outside the classroom (email, files on the computer), deleting
the classroom, account settings, and grading or student records. When nothing fits, Lumina says
so plainly instead of doing something close.

### 5. Speed

| Command | Target |
| --- | --- |
| Common phrases (next slide, timer, quiz…) | under 0.2 s, as now, no AI |
| One-step free speech | under 1.5 s |
| Several steps | under 2.5 s |

How:
- The tool list is a fixed prompt, so it is cached by the AI provider.
- The board summary is kept short.
- The fast model (Haiku) is used. A stronger model is used only when the fast one
  returns an invalid plan, and only once.

The card shows "Working on it…" from the moment the teacher pauses.

### 6. Safety

- Every tool input is checked against its declared limits before it runs. A plan with an unknown
  tool or bad input is rejected as a whole.
- `students` and `destructive` tools wait for «ναι» / "yes" (or the button), as quizzes do today.
- Lumina never acts on students' speech, only the teacher's microphone.
- The daily AI budget per school still applies. The common phrases stay free.

## Steps (each one is tested, then committed)

1. **11-A: tool list and planner (server).** Build `shared/voiceTools.ts` with the 23 existing
   actions moved into it, plus the multi-step plan format, input checks and the board summary.
   Behaviour stays the same. Unit tests for every tool's input checks.
2. **11-B: board tools (client).** Add text, shape, sticky, edit, move, delete, background, rename,
   template, tidy and translate. Items are found by "the title", "the last thing", "the red
   one" or `#3`. One combined undo per sentence.
3. **11-C: class tools.** Add poll, Q&A, chalk, drawing together, mini-boards, room and exam
   lock, admitting students, confusing spots and timer pause. Wire the confirmation rules.
4. **11-D: content tools and questions.** Add the simulation/dashboard generator, sketch,
   language switch and read-only answers about the class.
5. **11-E: proof.** E2E tests in Greek and English for every group, multi-step sentences, undo
   of a whole sentence, and the confirmation rules. Run a test against the live server with real
   Greek sentences and measure the times above. Generate the in-app command list from the tool list.

## Decisions for you

1. **Spoken replies.** Should Lumina also *say* its answer out loud through the speakers, or only
   show it on screen? Suggestion: screen only, with spoken replies as an option, since the board
   is usually projected in front of the class.
2. **What waits for «ναι».** Suggestion: anything that reaches students' devices, deletes a slide,
   clears the board, locks the room or starts an exam lock. Everything else runs at once and can
   be undone.
3. **Cost.** Each free-speech command uses one call to the fast model; the common phrases cost
   nothing. The tool list makes each call longer, but it is cached. Step 11-E measures the real
   cost per lesson from the AI usage log before this goes to schools.

## Built as (Phase 11)

- **Decisions used:** answers on screen only; «ναι» before anything that reaches students (when
  the teacher's "ask before sending" setting is on), and always before deleting a slide, clearing
  the board, wiping mini-boards, locking the room or turning on exam mode. Unlocking and turning
  exam mode off run at once.
- **Tool list:** `shared/voiceTools.ts` holds 52 actions. The planner prompt
  (`voice-commands@2026-12-20.5`) is generated from it, and the same entries check every step the
  model returns: wrong types are dropped, numbers clamped, words mapped to the list they belong to
  (a yellow sticky is `amber`, a circle is `ellipse`), and a step missing what it needs becomes a
  question instead of a guess.
- **Board summary:** `server/ai/voiceContext.ts` gives the model the slides, the open slide's items
  as `#1…#30` (newest marked), students online / waiting / signalling trouble, poll, timer, Q&A
  (`q1…`), locks and Lumina's last three actions. `#3`, `q2` and student names are turned into real
  ids on the server; a name or item that isn't there becomes an honest "I couldn't find…".
- **Routing:** the instant rules still answer the common phrases. A sentence with "and / then /
  και / μετά", or a "write" with a colour, size or place in it, goes to the planner. Without an AI
  key the plain rules keep working.
- **Running a plan:** up to 5 steps, one after another, each seeing the board as the step before
  left it. A step that needs «ναι» pauses the plan; «όχι» (or no answer in 30 s) stops the rest.
  One toast sums up the sentence and one Undo takes all of it back.
- **Cheat-sheet:** hand-written examples for the new tools (Greek and English), not generated
  from the tool list: generated lines read worse than examples a teacher would actually say.

### Checks

- Unit tests: 37/37 (tool list vs prompt, sanitizing and aliases, plan cap, board summary refs,
  name and ref resolution, routing).
- E2E `p11-tools` (simulated microphone, Greek and English, 64/64): colour/size/place in one
  sentence; two edits to "it" with one undo; circle with label (not a diagram); sticky note;
  delete by ref; new slide + background in one sentence; rename; delete slide after «ναι»; lock +
  timer plan stopped by «όχι» and run by «ναι»; pause/resume timer; chalk to a named student +
  co-draw; poll open/close; exam mode after «ναι»; an on-screen answer that leaves the board alone;
  recent actions sent with every command. The planner's replies are scripted in this test because
  the dev server has no AI key; rules, confirmations and every board change are real.
- Still to do after deploy: real Greek and English sentences against the live server, with the
  times (target under 1.5 s for one step, under 2.5 s for several) and the cost per lesson from
  the AI usage log.

## Phase 13 — look-ups (read) and more write tools

Lumina can now **look things up** before acting, and has 12 more things she can **do**.

### Look-ups (read-only, `shared/voiceLookups.ts`, `server/ai/voiceLookups.ts`)

The planner (and the overheard planner, when the sentence was for Lumina) may first answer
`{"look":[...]}`, at most 3 look-ups. The server runs them in-process and asks the model once more
with the results; the toast shows "🔎 Looked at: …".

| Look-up | Gives |
| --- | --- |
| `read_board` | every item of a slide in full (not cut short) |
| `find_slides` | slides whose content matches words ("the slide about momentum") |
| `quiz_results` | per question: right/wrong counts, who, most common wrong answer, who hasn't answered |
| `student_work` | what is on the students' mini-boards |
| `class_status` | online / waiting / lost / quiet students, poll, timer, locks |
| `student` | one student: online, answers, signals, questions |
| `transcript` | what the teacher said in the last N minutes |
| `lesson_notes` | the live lesson notes |
| `class_memory` | what Lumina remembers about this class / school (no student names) |
| `lesson_insights` | lesson intelligence (confusion, pace, exam emphasis) |

These are tools inside the server, not an external MCP server: one extra AI round costs ~0.5–1 s,
and an MCP hop would add network latency and a second auth surface for no gain while the teacher
is speaking. The same functions could later be exposed through an MCP endpoint.

### New write tools

| Tool | What it does |
| --- | --- |
| `solve_steps` | worked solution of the problem on the board as aligned LaTeX (`solve` prompt) |
| `make_table` | table of values, computed exactly on the server (Greek decimal comma) |
| `highlight_element` | marks an item (highlighter stroke or frame) |
| `connect_elements` | arrow from one item to another, optional label |
| `tidy_board` | lines up the slide in reading order, no overlaps (undo restores) |
| `set_pen` | pen / highlighter / eraser / select / text, colour and width |
| `duplicate_slide` | copies a slide |
| `pick_student` | random student: anyone, lost, not answered, got it wrong, quiet — online only |
| `make_groups` | random groups on a new slide |
| `announce` | banner on every student's screen (asks «ναι» first) |
| `remember` | adds to class memory (student names removed) |
| `add_note` | adds a line to the lesson notes |

### Checks

- Unit: 56/56 (`tests/luminaTools.test.ts`: look-ups described and read safely, each look-up's
  detail, sanitizing, ref resolution, real class list for pick/groups, exact table values, one
  look-up round, overheard look-up only when for Lumina, names stripped from memory, solve →
  formula).
- E2E `p13-tools` (Greek and English, 38/38) with the planner scripted (no AI key on dev);
  regression suites p12-overheard, p11-tools, p11-realtime, voice-e2e, p6-voice-el, p10-friendly,
  live-notes, p8-diagram all pass.

## Phase 14 — more look-ups and tools

### Live check of Phase 13 (production)

- Heard without the name (122 sentences, populated board): **59/60** instructions acted on (was
  51/60); 0 wrong actions after the browser's pre-check (one plural «σημειώστε…» the AI alone
  took for Lumina was stopped by it). Median 0.79 s; p90 2.0 s, pulled up by diagram requests,
  which make a second AI call (2.0–2.9 s).
- New tools, one sentence each (29, Greek + English): 28 right, median 0.84 s, p90 1.8 s. The
  miss: a mini-board saved with text only (no drawing) crashed the `student_work` look-up and the
  command answered "AI unavailable". Strokes are now always a list, and one failing look-up can no
  longer fail the whole command (unit-tested; to re-check live after the next deploy).

### New look-ups

| Look-up | Gives |
| --- | --- |
| `poll_results` | votes per option, who chose what (kept on the server, never sent to students), who has not voted |
| `questions` | students' questions, open and most up-voted first; anonymous ones stay anonymous |
| `lesson_clock` | lesson length, time left on the timer, minutes per slide |
| `constants` | Λύκειο physics/chemistry constants in SI (g, c, G, k, e, m_e, N_A, R, h…) |

### New tools

| Tool | What it does |
| --- | --- |
| `calculate` | the server works the number out exactly (Greek decimal comma, powers of ten); on the card, or on the board when asked |
| `similar_exercise` | a new exercise like one on the board; the answer only on the teacher's card |
| `give_hint` | one hint or first step, never the answer |
| `mark_element` | a big ✓ ✗ ? ★ next to an item |
| `zoom_view` | zoom in / out / whole slide / onto one item (undo restores the view) |
| `message_student` | a private banner to one student (asks first) |
| `clear_signals` | everyone's "lost" / "slow down" back to following |

### Checks

- Unit: 64/64 (`tests/luminaTools14.test.ts`: poll choices, question order and anonymity, lesson
  clock, constants, exact calculation and refusal of x / division by zero, target and name
  resolution, exercise answer kept for the teacher and never in a hint).
- E2E `p14-tools` 24/24 (Greek + English); regression suites pass; build and i18n pass.

## Phase 15 — faster replies and two more tools

### Phase 14 in production

24 live cases (Greek + English). The board tools (`mark_element`, `zoom_view`, `message_student`,
`clear_signals`) were right in both languages at about 0.85–1.1 s; look-ups took 1.3–2.4 s; the
mini-board look-up now works (the text-only crash fix). Three misses were real and are fixed here:
«γράψε στον πίνακα πόσο κάνει…» was caught by the write rule, «πόση ώρα είμαστε σε αυτή τη
διαφάνεια;» did not use the clock, and the calculate reply repeated the expression.

### Where the time goes, and why not Rust

A voice command spends almost all of its time waiting: on the speech recogniser deciding the
sentence has ended (about 1.1 s of silence), then on the network and the model (about 0.7–2 s).
The server's own work — rules, the board summary, the exact maths — takes 1–15 ms. Rewriting that
part in Rust would save a few milliseconds out of 1–3 seconds, and add a second toolchain to build
and deploy. So Phase 15 cuts the waiting instead:

| Change | Effect |
| --- | --- |
| Instant sums | «πόσο κάνει 9,81 επί 2,5 στο τετράγωνο» / "what is 12 times 7" are read on the server and worked out exactly, no AI call: about 5 ms instead of about 1 s. Works without an AI key. |
| More instant rules | zoom in / out / whole slide, clear the signals (Greek + English). |
| Early planning | While the teacher is still finishing the sentence (0.45 s of silence) the client sends the words so far; the server starts planning at once. If the final words match, the plan is reused (`early: true`) — about 0.65 s sooner. Previews share the command rate limit and are dropped after 5 s. |
| Prompt caching | The long, unchanging system prompt is cached for an hour on fast calls, so the model reads less each time. `/api/health` shows `ai.promptCache` (cached calls, tokens read from cache). |
| Clock in the summary | Lesson time and minutes on the open slide ride along, so time questions need no look-up round. |

### New tools

| Tool | What it does |
| --- | --- |
| `convert_units` | exact unit conversion on the server (length, time, speed, mass, energy, power, force, pressure, volume, area, angle, charge, frequency, temperature); Greek and English unit names; on the card or on the board |
| `lesson_summary` | the lesson so far as 3–6 points on a new slide, from what the teacher said and the live notes; one Undo removes both |

### Checks

- Unit: 75/75 (`tests/luminaTools15.test.ts`: spoken sums in Greek and English and what is *not* a
  sum, the no-AI path, unit conversions and refusals, the write rule's exclusions, zoom/signal
  rules, the clock line, the summary through the planner, preview keys, cache marking).
- Local E2E (`p15-local-probe`): 11/11, 1–13 ms each, preview reuse confirmed.

## Phase 16 — doing what it says (execution correctness)

From an outside review of how commands run. DeepSeek was considered and dropped.

- **No false "done".** A step of a several-step command counts only once its card really ends: done, answered, failed or turned down. A step still working after 90 s is reported as "still working", never as done. The summary says "Did 2 of 3 steps" (amber, with Undo) instead of "Done".
- **Parts that can't be done are shown,** marked ✗ with the reason, instead of being dropped. A step that fails or is turned down stops the steps after it.
- **Longer commands:** up to 1200 characters (was 300) and 10 steps (was 5); anything past 10 is reported ("I did the first 10 steps. Say the rest again.").
- **Stop means stop.** "Stop" on a working card, or saying «σταμάτα» / "stop" (now recognised instantly, no AI call), sends `live:command_cancel`. The server aborts the planning and every AI call it started (one abort signal carried through `AsyncLocalStorage`, so look-ups, hints and summaries stop too). A plan already running stops before its next step.
- **Deadlines everywhere.** Gemini calls now have a timeout like Anthropic's. The planner works within a 14 s budget and the server gives up at 15.5 s ("That took too long… Nothing was changed."). The teacher's screen waits 18 s, then cancels on the server. An answer arriving after that is ignored, never carried out late.
- **Stale plans.** Each answer names the slide it was planned for. If the teacher has moved to another slide and the plan points at items on the old one, nothing is done and the card says so.
- **Better view of the board.** Up to 120 items are listed (the first 40 in full) instead of 30. The teacher's selection is marked so "make this red" has a target. Handwriting is placed ("12 pen strokes at top-left") instead of only counted.
- **Not in this phase:** reading the words of handwriting (done in Phase 17), and native real-time voice models (a separate plan).

## Phase 17 — reading the teacher's handwriting

- During a live lesson, once the pen has been still for about 2.5 s, the teacher's screen sends one picture of the open slide (`live:ink_snapshot`, PNG, about 1100 px wide). Nothing is sent outside a live lesson, or when the ink hasn't changed.
- The server reads it once with the vision model (`handwriting@2026-12-21.1`, fast model, 12 s limit, counted in the school's AI budget). The reading is kept with a fingerprint of the strokes (`shared/ink.ts`), so the same ink is never read twice. A picture of ink that has since changed is skipped.
- Voice commands get the reading in the board summary: where each piece is and what it says, math as LaTeX, unclear writing marked (?). A command said straight after writing waits up to 2 s for a reading still being made. A reading older than the latest strokes is labelled as such. Overheard sentences never wait.
- So "Lumina, solve the equation I wrote", "write what I wrote neatly" or "make a quiz from my notes" can use the handwriting.
- Privacy: only the teacher's own slide is sent, only during a live lesson. Student boards are never read this way.


## Phase 18 — the realtime engine

### Three execution defects fixed

- **Handwriting race.** Each picture of the slide gets a capture number when it is taken. A reading
  only replaces the stored one if it comes from a *later* capture, so a slow read of old ink that
  finishes last can no longer overwrite a newer reading (it used to compare finish times).
- **Action-specific acknowledgements.** While a voice step runs, every change it sends to the
  server carries an `ackId`. The server answers each one with `action:ack`: applied, refused (with
  the reason) or nothing changed. A step counts as done only when all its changes are confirmed;
  a refused or unanswered change (4 s) marks it "not confirmed (why)", takes back what the screen
  already showed, and stops the steps after it. Waiting for "some room update" is no longer proof.
- **Dependencies.** A step still running past its deadline now blocks the rest of the plan: later
  steps are shown as "Not started: step N is still running" instead of running on a board that
  isn't ready. The same rule holds in the live session: a call that did not finish makes the later
  calls of that turn come back `not_started`.

### Live voice with Lumina (Gemini Live)

- "Talk with Lumina" in the Live lesson panel opens one continuous voice session. The microphone
  streams to our server (16 kHz PCM, 100 ms chunks); the server holds the Gemini Live connection
  (`gemini-live-1`) and the key never reaches the browser. Lumina's voice streams back (24 kHz) and
  stops the moment the teacher talks over her. What was heard and said shows in the strip.
- While it is on, the browser's own speech recognition rests; it comes back when the session ends.
- **Tools, not commands.** Every board tool in `shared/voiceTools.ts` is offered to the model as a
  function, plus `look_up` (answered on the server). Each call is checked and finished on the server
  exactly like a planned step (refs, names, solutions, formulas), run on the teacher's screen with
  the usual card and Undo, confirmed by the server's acks, and only then answered: `done`,
  `partial`, `failed` (why), `not_started`, `needs_confirmation` (the card waits for a yes; Lumina
  asks, then calls `confirm` or `cancel`), `cancelled` or `running` (no result within 25 s; slow
  tools get 100 s and run without blocking her).
- **Board awareness.** Lumina gets the board summary (with refs, the selection and the handwriting
  reading) as background whenever it changes (checked every 3 s, and right after each tool call),
  never as a question.
- **Quiet unless spoken to.** Gemini may comment on anything it hears, and that can't be switched off. `server/ai/speechGate.ts`
  holds her audio and words on the server until the teacher said her name or a request, she used a tool, she reports a
  tool's result, or her own question is being answered; otherwise they are dropped. `/api/health` counts the dropped
  replies (`silenced`). A call that carries the model's own notes instead of content (`<thought>`, "system
  instruction") fails instead of being written on the board, and the same call twice in a turn runs once.
- **Session care.** One session per room; closed after 100 s without audio, when the teacher's
  socket closes or the live lesson ends. A GoAway or dropped line reconnects with the resumption
  handle. Cost: 2 units at start and 1 per minute against the school's daily AI allowance.

### What she hears

- **Clean sound.** The microphone runs at 44.1 or 48 kHz and Gemini takes 16 kHz. `shared/resample.ts` filters first and
  carries samples from block to block; the plain averaging before it left gaps and folded hiss into the voice.
- **Hints.** `server/ai/liveSession.ts` tells Gemini the languages and up to a hundred words of the board and the school
  (`shared/speechHints.ts`), and waits a little longer (700 ms) before it takes a pause for the end. If the service refuses
  these settings, the session starts again without them and the log says "speech settings refused".
- **Misheard commands.** `shared/heardGreek.ts` and `shared/heardEnglish.ts` put right words that sound alike ("clean the
  bored", «νέα διαφήμιση»), only when nothing was understood as heard. What is to be written on the board is never
  changed. Checks: `tests/heardSpeech.test.ts`, `tests/resample.test.ts`.

### Setup and hosting notes

- Live voice needs `GEMINI_LIVE_KEY` on the server (Render → Environment). Use this name, not
  `GEMINI_API_KEY`: with the provider on "auto", `GEMINI_API_KEY` also moves every text AI feature
  (quizzes, diagrams, solving…) from Claude to Gemini. Without a key Live voice says it is not set
  up and the browser listener is used, as before. `GEMINI_LIVE_URL` and `GEMINI_LIVE_MODEL`
  override the endpoint and model.
- Starting a Live lesson starts Lumina's Gemini listening by itself (the browser's own speech
  recognition missed most Greek speech). What Gemini hears goes into the lesson notes and the
  "heard" strip; words addressed to Lumina stay out of the notes. If Gemini is unavailable or
  fails, the browser listener takes over. A teacher who switches it off keeps the browser
  listener for later lessons on that device (`lumina.realtimeAuto` in local storage).
- The API runs on Render's free plan, which sleeps after about 15 minutes idle. The first request
  after that wakes it, which takes up to a minute: the first "Talk with Lumina" of the day (or the
  first page load) can be slow, and a lesson that starts on a cold server waits for it. Kept as is
  by choice; a paid instance removes the wait.

### Greek intent benchmark

- `tests/benchmarks/greekIntents.ts`: 39 things Greek Λύκειο teachers say, with the tools they
  should become (slides, writing with colours and corrections, spoken f(x), class tools, content,
  undo/cancel/confirm, several steps at once).
- `tests/greekBench.test.ts` checks the 20 instant cases need no AI call and come out right.
- `node --import tsx scripts/bench-greek-intents.ts` runs every case against the configured AI and
  prints accuracy with p50/p95 planning time (one AI call per non-instant case).

### Checks

- Unit: 100/100 (`tests/phase18.test.ts`: capture order, ack bookkeeping; `tests/realtime.test.ts`:
  tool schema, a fake Gemini Live server for setup, context, audio, honest results, the dependency
  stop, slow-tool scheduling, invalid steps, cancellation, GoAway resumption, budget refusal).
- Browser (`p18-exec`, `p18-realtime` with a fake microphone and a fake Gemini Live server), Greek
  and English: refused and lost changes, the stuck-step stop, and the whole voice session.
