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

### Phase 6: Greek and other languages
The pilot runs in Greek Λύκειο classes, so this comes first and every later phase is built in both languages.
- A translation system with a language switcher. Every teacher and student screen is in Greek and English, and adding another language means translating one file.
- Greek is the default when the browser or school is Greek. Speech recognition defaults to el-GR.
- Wake word «Λούμινα» (also "Lumina"). Greek voice commands («επόμενη διαφάνεια», «κάνε ένα κουίζ», «γράψε στον πίνακα…») go through the instant rules, not just the AI.
- Greek notation in every AI prompt: ημ, συν, εφ, σφ instead of sin, cos, tan; decimal comma; Greek units and terms used in Λύκειο textbooks.
- Live notes, quick tests, handouts and AI answers come out in the lesson's language. Check and keep the speed: Greek text uses more tokens, and the first Greek quick test on the live site took 5.5 s against 2–2.5 s in English.

Built as:
- `client/src/i18n`: `t('English text')` with the English as the key, `tn()` for plurals and `tx()` for sentences with bold or code inside. `el.ts` holds all 2,560 Greek texts; a missing one falls back to English. `npm run i18n:check` lists untranslated and unused texts.
- The language is saved per browser (`lumina.lang`). A Greek browser starts in Greek, a student with no saved choice follows the classroom's language, and a switcher sits in the landing, teacher and student headers. Switching also sets the microphone to el-GR or en-GB.
- Classrooms carry a `language`. Server errors and live messages are translated per request (`X-Lumina-Lang`) and per socket, and templates are built in Greek (`server/templatesEl.ts`, Greek notation: ημ, συν, decimal comma, υ for speed).
- Greek voice rules with the wake word «Λούμινα», Greek keyword matching in the listener and tutor, and a Greek-capable font (Manrope) behind Plus Jakarta Sans.
- Tests: `npm test` (Greek voice rules, server translations, template coverage, placeholder checks) and a Greek voice E2E (el-GR mic, slide, timer, write, quick-test confirm and cancel, student following the room language).
- Still English: Markdown/HTML exports of study packs and the insights digest, the offline copilot's canned content, and the prompts sent to the AI (the AI is told to answer in Greek).

### Phase 7: Math and physics in LaTeX
- Lumina writes formulas on the board as rendered LaTeX: by voice («Λούμινα, γράψε τον τύπο του βεληνεκούς»), in live notes, and in worked steps.
- Quizzes, quick tests, handouts and the tutor render LaTeX in questions, answers and explanations, on the teacher's screen and students' devices.
- Greek math macros (\ημ, \συν, \εφ) and a decimal comma that KaTeX renders correctly.
- A formula editor for teachers with live preview, and the existing handwriting-to-formula tool tied in.

Built as:
- One renderer, `client/src/utils/latex.ts`: Greek functions (\ημ, ημ, \συν …) become `\operatorname`, `9,8` keeps its comma, `υ₀`/`t²` become indices, and `$…$`, `$$…$$`, `\(…\)`, `\[…\]` are split from prose (money such as "$5 and $10" stays text). Every screen uses it: quizzes (teacher and students), quick tests, study packs, question bank, handouts (HTML, print and PDF), notes, flashcards, tutor, copilot, recap and homework pages.
- The board draws formulas and `$…$` inside text and stickies as typeset images (canvas exports and handouts included); a monospace fallback covers browsers that cannot.
- The AI writes math as `$…$` (core prompt `core@2026-12-20.2`), and `repairLatexEscapes` fixes LaTeX whose single backslashes JSON turned into tabs and form feeds (`\frac`, `\theta`, `\times`).
- Formula editor (Insert → Formula, the command palette, or double-click a formula with the Select tool): LaTeX with live preview and error message, insert palette (basics, Greek letters, functions), 16 common Λύκειο formulas in Greek notation, label and size, and "Describe it" (`POST /api/ai/formula`). Loose typing such as `t = sqrt(2h/g)` is converted.
- Voice: «Λούμινα, γράψε τον τύπο της κινητικής ενέργειας» / "Lumina, write the formula for kinetic energy" (`write_formula`). Common formulas (`shared/commonFormulas.ts`) answer instantly without AI; others go to the fast model (`formula@2026-12-20.1`); "write on the board: F = μ·N" becomes a formula, prose stays text, and spoken math («F ίσον μ επί N») is typeset when AI is available.
- The handwriting-to-formula lasso still makes a formula element, which can now be edited in the editor.
- Tests: `tests/latex.test.ts` (renderer, splitting, JSON repair, typed math, common formulas, voice formulas) and E2E for the editor and Greek voice formulas.

### Phase 8: Lumina draws diagrams
- «Λούμινα, σχεδίασε ένα διάγραμμα ελεύθερου σώματος…» → Lumina draws shapes, arrows, axes and labels (with LaTeX) straight onto the board, in a hand-drawn Excalidraw-style look.
- The AI returns a small diagram description; the server lays it out, so diagrams are neat, editable, undoable and synced live to students.
- Ready-made kinds for Λύκειο physics and math: forces, motion and trajectories, circuits, graphs on axes, geometry, flowcharts.

Built as:
- One new board element, `diagram`: the description (`spec`, `shared/diagram/types.ts`) plus the laid-out drawing (`layout`, lines, shapes, arcs and labels). It syncs, undoes and appears in handouts and exports like any other element, and students see it live.
- Six kinds, laid out by `shared/diagram/layout.ts`: free-body diagrams (floor, incline with axes along the slope, ceiling/rope, wall; forces from the centre or the contact surface; motion arrow), graphs on axes (formula curves, point lists, shaded area, marked points with guides, asymptotes; decimal comma in Greek), horizontal and oblique projectiles with velocity components, circuits (series and parallel; battery, resistor, lamp, switch, ammeter, voltmeter, capacitor, coil, diode), geometry (points, polygons, circles, equal-length marks, angle arcs and right angles) and flowcharts (start/end, process, decision, input/output).
- Formulas in graphs go through a small safe parser (`shared/diagram/expr.ts`, no `eval`) that understands ημ/συν/εφ, √, ², implicit multiplication and the decimal comma. AI output is checked by `shared/diagram/sanitize.ts`.
- Drawn hand-drawn with roughjs (a stable seed per diagram, so it does not wobble) or clean, on a white sheet so it reads on any board background; labels use the board's LaTeX renderer.
- Insert → Diagram (also the command palette): describe it, or pick one of 13 ready-made Λύκειο diagrams that need no AI; preview, style (hand-drawn/clean), size. Double-click a diagram with the Select tool to change it in words («κάνε τη γωνία 45°»): the AI gets the current description and returns the changed one.
- Voice: «Λούμινα, σχεδίασε …», «κάνε τη γραφική παράσταση της y = x² − 4», "Lumina, draw / sketch / plot …" (`draw_diagram`, `voice-commands@2026-12-20.3`). The diagram goes into free space on the slide, smaller if needed, with Undo.
- Without AI: a function given as `y = …` is plotted directly, and short plain requests use the ready-made diagrams. Requests with details (numbers, more objects) go to the AI (`diagram@2026-12-20.1`, `POST /api/ai/diagram`), with the ready-made diagram as the fallback. `POST /api/diagram/layout` lays out a description without AI.
- Breaking a diagram apart into separate shapes for freehand editing was built in Phase 9 ("Edit freely in sketch").
- Tests: `tests/diagram.test.ts` (parser, every ready-made diagram in both languages stays inside its box, sanitizer, every kind, matching, voice rules) and E2E for the window, double-click changes, Greek voice with Undo and the student view.

### Phase 9: Excalidraw canvas
- An Excalidraw canvas teachers can open beside the board for free-form diagrams, synced live to students.
- Lumina can draw into it too, and a finished drawing can be placed on the board as an image.
- Loaded only when opened, so the board stays fast.

**Built as:**
- A sketch canvas (Excalidraw 0.18) that opens beside the board from Insert → Sketch canvas or the command palette. It can widen to the full board. Its tools are in Greek: Excalidraw hides Greek because its translation is under 85% complete, so we add it back, and missing labels fall back to English.
- Live for students by default. Students see a read-only copy over their board that follows the teacher's drawing and zooms to fit. They can shrink it to look at the board. With "Only you" on, the server sends students nothing of the drawing. Only the teacher can change it.
- The drawing is saved with the room, so it comes back after a reload. Closing the sketch keeps the drawing.
- Lumina draws into it: the "Ask Lumina to draw…" box, and voice ("Lumina, draw …") while the sketch is open. Diagrams become ordinary grouped shapes, lines, arrows and text that can be moved, recoloured, ungrouped or erased. A new drawing goes beside the earlier ones.
- In the Diagram window, "Edit freely in sketch" breaks a diagram apart (the step left over from Phase 8).
- LaTeX labels become plain Unicode (F₁, 45°, Ω, ½…). Vector arrows are drawn as small arrow shapes, because the sketch fonts can't show the combining arrow.
- "Place on board" puts a PNG of the sketch on the slide, sized to be readable, with Undo. The drawing is kept inside the picture, so double-clicking it reopens it, and "Update on board" replaces the same picture.
- Excalidraw is in separate files loaded only when a sketch opens. The main bundle grew by about 29 KB.
- Excalidraw's fonts are served from our own site (`/excalidraw-assets/`), except the 13 MB Chinese font.
- Sketches are capped at 4,000 elements and 2.5 MB. Images and embeds are turned off, and links other than http(s) are removed.
- Tests: `tests/sketch.test.ts` (LaTeX → Unicode, sanitizer, every preset breaks apart in place in both styles, vector arrows), plus an E2E test with a teacher and a student covering live sync, Live on and off, a student trying to edit, reload, place, edit again, undo, diagram to sketch, voice into the sketch, and fonts.

### Phase 10: Friendlier UI
- First-run walkthrough for teachers ("Turn on Live lesson, try saying 'Lumina, next slide'"), in Greek and English.
- A visible command cheat-sheet and a "what Lumina heard" strip so teachers trust what it's doing.
- Email verification, so a school's shared memory only opens to real addresses at that school.

**Built as:**
- A first-run walkthrough of small cards that point at the real buttons, so nothing is blocked. It has four steps: turn on Live lesson; say "Lumina, next slide" (it notices when the first command works and shows what Lumina did, and "Run it without speaking" works without a microphone); "What can I say?"; done. It opens once per device and can be replayed from the command palette ("walkthrough" or "οδηγός").
- "What can I say?" is a ? button on the Live lesson panel, and an entry in the command palette. It lists the voice commands in groups (slides, writing and drawing, class, quizzes and handouts, fixing things), and "Try it" runs a safe example. It also shows the last few commands with what Lumina heard and what it did.
- The Live lesson panel keeps a "Last command: «…» → result" line under the "what Lumina heard" strip, so the outcome stays visible after the toast fades.
- Email verification:
  - Teachers get a confirmation link when they register. The link lasts 24 hours, works once, and a new one can be sent after a minute. Opening it confirms the address it was sent to.
  - School memory and the school's AI allowance are shared only once the address is confirmed. Until then a teacher at a school domain keeps their own memory, and the memory panel says so and offers to resend the link.
  - The home page shows a "Confirm your email" banner until then, and `/verify-email` confirms the link.
- Email is sent through Resend's API when `RESEND_API_KEY` and `EMAIL_FROM` are set (`PUBLIC_APP_URL` fixes the link's address; without it, production uses only an address from its settings, never one from the request). A development server prints the link instead. A production server without them says that email isn't set up.
- Existing accounts start unconfirmed. Their earlier shared school notes are kept and come back once they confirm.
- Tests: `tests/accounts.test.ts` (sharing only for a confirmed school address, the email), an API test (link, resend wait, once-only, a colleague who hasn't confirmed can't read the school's notes), and a Greek E2E test (walkthrough, cheat-sheet, Try it, last command, replay, banner, memory panel, confirm page, bad link).

## Decisions taken
- Model: Claude Haiku 5.5 for live notes and commands (fastest and cheapest current model). Heavier jobs like full handouts can use a larger model later if quality needs it.
- System prompts live in the codebase and are called through the Messages API with streaming. Console-hosted Managed Agents run in a hosted container per session, which adds startup time, so they're too slow for sentence-by-sentence work.
- Speech to text: the Claude API doesn't take audio, so recognition happens before Claude. Start with the browser's built-in recognition (free, already used; works best in Chrome and Edge). A paid streaming service can be added later for Safari and better accuracy.
