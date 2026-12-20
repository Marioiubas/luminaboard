# LuminaBoard: Live Lesson plan

Goal: the teacher teaches and LuminaBoard listens. It writes notes onto the board as the lesson happens, and it does what the teacher asks out loud ("make a quick test", "next slide", "group the stickies"), without anyone touching the laptop.

Target speed: a spoken command acted on within about 1.5 s of the teacher finishing the sentence; live notes on the board within about 3 s.

## Where the time actually goes

| Step | Typical time | How we cut it |
|---|---|---|
| Speech to text | 0.3–1 s | Streaming recognition with interim results; act on the final words as soon as they land |
| Claude thinking and replying | 0.5–2 s | Claude Haiku 5.5 (fastest model), low effort, streamed output, cached system prompts |
| Server and websocket | under 10 ms | Already fast; no change needed |
| Render free plan waking up | 30–60 s after idle | Move the backend to an always-on paid instance before real classes |

Rewriting the server in Rust would only speed up the "under 10 ms" row, so it isn't in this plan. We'll measure each row once Phase 1 is running, and revisit only if the server turns out to be the bottleneck.

## Phases (built one at a time, each shipped and tested before the next)

### Phase 1: Live notes
- A "Live lesson" switch in the teacher view: microphone stays on for the whole lesson, with a clear on-air indicator and a pause button.
- Builds on the existing listener (browser speech recognition): turn on interim results, send finished sentences to the server over the websocket instead of HTTP batches.
- The server keeps a rolling transcript per class and asks Haiku for note updates every few sentences: headings, key points, definitions, formulas.
- Notes appear in a live notes area on the board (its own slide or a side column, teacher's choice), update in place, and can be edited or pinned.
- Students see the notes as they appear.

### Phase 2: Voice commands
- Wake phrase ("Lumina, …") detected in the browser, so commands skip the note pipeline and go straight to Claude.
- Claude picks from a fixed set of board actions (tools): next/previous slide, new slide, write this on the board, make a quiz, group stickies, lesson handout, start a timer, spotlight a student's work, share with class, undo.
- Every action shows a toast with Undo. Anything that sends something to students can require a spoken or tapped confirmation (setting).

### Phase 3: Spoken quick test
- "Let's see what you've understood, quick test" → a quiz built from the transcript and the board of this lesson.
- Delivery setting: show on the screen (default) or send to students' devices. The teacher can override it by voice ("send it to their phones").
- Results come back live to the teacher's screen, using the existing quiz results view.

### Phase 4: Production readiness
- No preloaded demo content or simulator in the production build; a separate "Try a demo" entry point keeps it for showing the app.
- Always-on backend instance, health checks, error reporting, and per-school AI usage limits so one school can't run up the bill.
- System prompts kept in the repository with versions, one set for Lumina as a whole, so changes are reviewed and can be rolled back.
- Clear errors when the mic, network, or AI is unavailable.

### Phase 5: School memory
- Per-school memory in Supabase: curriculum and terminology, past lesson summaries, common misconceptions, teacher preferences (quiz length, note style, delivery default).
- Short-lived cache of the current lesson's context in the server, so each Claude call doesn't rebuild it.
- Relevant memory is added to each Claude request; teachers can view and delete what's stored.

Built as:
- `server/schoolMemory.ts`: notes per school (`school:<email domain>`) or per account (`user:<id>`), kept in the server's SQLite tables `school_memory` and `teacher_prefs`, which cloud sync copies to Supabase. Visitors and classrooms with no signed-in owner keep no memory, and demo lessons never use it.
- Every AI call (except voice commands and the lesson summariser) gets up to 1,800 characters of the notes that match the lesson and request, behind the `memory-block` prompt. Each school's notes are cached for a minute, and the chosen notes for each lesson for five minutes; any change clears the cache.
- "Save this lesson" (and every recap) stores a short summary, the terms taught and the mistakes made, with student names removed. Quiz questions that most students got wrong are recorded from the answers themselves, without the AI. Saving again replaces that classroom's earlier notes.
- Teacher preferences: quick test length, where quick tests appear, live note style, and memory on or off.
- The daily AI allowance (`ai_usage` table) is synced too, so a redeploy no longer resets it.

### Phase 6: Friendlier UI
- First-run walkthrough for teachers ("Turn on Live lesson, try saying 'Lumina, next slide'").
- A visible command cheat-sheet and a "what Lumina heard" strip so teachers trust what it's doing.

## Decisions taken
- Model: Claude Haiku 5.5 for live notes and commands (fastest and cheapest current model). Heavier jobs like full handouts can use a larger model later if quality needs it.
- System prompts live in the codebase and are called through the Messages API with streaming. Console-hosted Managed Agents run in a hosted container per session, which adds startup time, so they're too slow for sentence-by-sentence work.
- Speech to text: the Claude API doesn't take audio, so recognition happens before Claude. Start with the browser's built-in recognition (free, already used; works best in Chrome and Edge). A paid streaming service can be added later for Safari and better accuracy.
