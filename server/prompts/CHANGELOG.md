# Prompt changelog

Every AI call LuminaBoard makes starts with Lumina's core prompt (`core.ts`), followed by the
feature's own prompt. Prompts live in the repository so each change is reviewed in a pull request
and can be rolled back by reverting it.

To change a prompt:

1. Edit the text and bump its version (`name@YYYY-MM-DD.N`).
2. Add a line below saying what changed and why.
3. Check it against the live AI: `/api/health` shows the versions a server is running.

| Version | Change |
| --- | --- |
| `core@2026-12-20.1` | First Lumina-wide core prompt: classroom audience, accuracy, stay within lesson material, teacher's language, exact output format. |
| `live-notes@2026-12-20.1` | Moved into `server/prompts/` unchanged (written in Phase 1). |
| `voice-commands@2026-12-20.1` | Moved into `server/prompts/` unchanged (Phase 2, with quick-test delivery and reveal-answers fields from Phase 3). |
| `quick-test@2026-12-20.1` | Moved into `server/prompts/` unchanged (written in Phase 3). |
| `lesson-memory@2026-12-20.1` | New: turns a finished lesson into a short summary, the terms the teacher taught and the mistakes students made, with no student names. |
| `memory-block@2026-12-20.1` | New: the heading in front of the school memory added to AI requests; tells the model to use it only where it fits and never mention it. |
| `language@2026-12-20.1` | New: when the lesson is in Greek, every reader-facing string is Greek (JSON keys stay English), with Λύκειο notation: ημ/συν/εφ/σφ, decimal comma, υ/α symbols, SI units. |
| `core@2026-12-20.2` | Math notation rule: formulas in reader-facing text as `$…$`/`$$…$$` KaTeX LaTeX, bare LaTeX in `latex`/`formula` fields, no `$` for money, backslashes doubled in JSON. Every screen now typesets `$…$` (Phase 7). |
| `formula@2026-12-20.1` | New: turns a description, spoken math (with Greek spoken operators: «συν» = plus, «επί» = times) or loose typing into one board formula as bare LaTeX plus a short label. |
| `voice-commands@2026-12-20.2` | New `write_formula` action (text, optional latex and label) so "Lumina, write the formula for …" / «γράψε τον τύπο …» puts a typeset formula on the board. |
| `formula@2026-12-20.2` | Greek classes: υ/α and \ημ/\συν/\εφ inside the LaTeX too (the model was writing v and a). The server also converts kinematics formulas to Greek notation. |
| `diagram@2026-12-20.1` | New: Lumina describes a diagram (forces, graph, projectile, circuit, geometry, flowchart) as JSON and the server lays it out; also used to change an existing diagram. |
| `voice-commands@2026-12-20.3` | New `draw_diagram` action (text) so "Lumina, draw …" / «σχεδίασε …» puts a laid-out diagram on the board. |
| `diagram@2026-12-20.2` | Shows the piecewise-graph format with a worked υ–t example and says every graph needs a curve: the first production probe returned a υ–t graph whose points did not come through. |
| `voice-commands@2026-12-20.4` | Adds `clear_board`. Pause/end listening only on a clear request, and unknown commands ("lock the board") answer `none` instead of a near miss; production picked pause_listening for «κλείδωσε τον πίνακα». |
| `formula@2026-12-20.3` | Greek speech recognition spells Latin letters as syllables («εφ ίσον μα» = F = m·α); read them as symbols and prefer the likely textbook formula over asking back. |
| `voice-commands@2026-12-20.5` | Phase 11: the tool list is generated from `shared/voiceTools.ts` (51 tools). The model now returns a plan of up to 5 steps, sees the open slide's items with refs (#1…), student questions (q1…), the class state and the lesson notes, and can answer questions about the class. |
| `voice-commands@2026-12-20.6` | "say" describes what Lumina is about to do, not a finished result: a live check showed it saying the room was locked while the lock still waited for the teacher's yes. |
| `voice-commands@2026-12-20.7` | Every request for a graph or plot goes to the diagram tool, even a vague one, and its request keeps the teacher's words. A live check showed «δείξε μου ένα γράφημα της παραγώγου» refused, or rewritten with details that were then lost. «εφ του χι» is read as f(x), not εφ x. |
| `diagram@2026-12-20.3` | Graphs: a tangent is drawn as one more curve; "the derivative" draws f and f′ together; with no function named, a textbook one with a tangent at a point. «εφ του χι» = f(x). |
| `formula@2026-12-20.4` | «εφ του χι» = f(x) and «εφ τόνος» = f′(x), not the tangent function. |
| `overheard@2026-12-20.1` | New (Phase 12): for a sentence heard without «Λούμινα» that passed the browser pre-check, decide who it was for (Lumina, a student, the class, or the teacher explaining) and how sure, and plan steps only when it was for Lumina. With follow-along on, it may instead offer one formula or graph for what was just explained; the teacher places it. |
| `voice-commands@2026-12-21.1` | Phase 13: 68 tools, plus read-only look-ups. The model can answer `{"look":[...]}` first (board, slides, quiz results, mini-boards, class, a student, what the teacher said, notes, class memory, lesson insights); the server runs them and asks once more with the results. New rules: "solve it" → `solve_steps` with the real problem text; «ρώτα την τάξη…» → a poll. |
| `overheard@2026-12-21.1` | Fixes from the first live check (51/60 acted on, 0 wrong actions): singular imperatives (with fillers), «ρώτα την τάξη», «μοίρασε», «δώσε την κιμωλία», «διάλεξε κάποιον», «πάμε να φτιάξουμε» count as for Lumina with sure ≥ 0.85. May ask for a look-up, used only when the sentence was for Lumina. |
| `solve@2026-12-21.1` | New: writes a worked solution as aligned LaTeX steps (at most 8 lines, arithmetic checked), Greek notation in Greek lessons. |
| `voice-commands@2026-12-21.2` | Phase 14: 75 tools and 14 look-ups. Numbers always go to `calculate` (the server computes; the model never does arithmetic, constants come from the `constants` look-up). «παρόμοια άσκηση» → `similar_exercise`, «υπόδειξη, όχι όλη τη λύση» → `give_hint`, one student → `message_student`, the class → `announce`. |
| `exercise@2026-12-21.1` | New: one practice exercise like the teacher's (same skill, new numbers, clean answer) as LaTeX; the answer goes to the teacher's card only. |
| `hint@2026-12-21.1` | New: one hint or first step for a problem, never the final answer. |
| `voice-commands@2026-12-21.3` | Phase 15: new tools `convert_units` (the model never converts units itself) and `lesson_summary`; lesson and slide time are answered from the summary's "Lesson time" line instead of a look-up round. |
| `summary@2026-12-21.1` | New: the lesson so far as 3–6 short points and a slide title, from what the teacher said, the lesson notes and the slide titles; nothing that was not covered. |
| `voice-commands@2026-12-21.4` | Phase 16: up to 10 steps per command (was 5); "this/that/it" means the item the teacher selected (marked SELECTED in the board list) before the newest item. |
| `handwriting@2026-12-21.1` | Phase 17, new: reads the teacher's pen writing and drawings from a slide image (where + what, math as LaTeX, unclear parts marked (?)), so voice commands can refer to handwriting. |
| `realtime@2026-12-21.1` | New (Phase 18): Lumina as a continuous Gemini Live voice session. Stays silent for lesson talk; acts only through tools; never says "done" before a tool says so; asks yes/no on `needs_confirmation`; mid-sentence corrections keep the last version; «άκυρο»/"stop" call cancel, «αναίρεση» calls undo; arithmetic and conversions only through tools; slow tools run in the background; very short spoken replies in the teacher's language. |
| `quick-test@2026-12-21.2` | Each question carries a `topic`, so quiz answers feed per-student mastery (Phase 24). |
| `voice-commands@2026-12-22.1` | From a 191-sentence stress test against the live AI: asked-for content (a definition, examples, a list, the date) is written, not copied or refused; "write" and "title" are about the open slide (a title once went to slide 3); «πάρ' το πίσω» is undo (it took the chalk away); «βρες την παράγωγο» → `solve_steps`; more time changes the timer (it was only announced). The board summary now carries today's date. |
| `formula@2026-12-22.1` | «πι» is p in physics (was written π = m·υ); the relation asked for, not the definition of its first word; several formulas on separate lines. |
| `diagram@2026-12-22.1` | Draws the usual textbook version when details are missing instead of asking; asks back in the class's language (a Greek question came back in an English class). |
| `voice-commands@2026-12-22.2` | From the live rerun: a definition is a sentence in words (came back as p = m·υ); "answer" never claims something was recorded, and «απάντησα στη Μαρία» is `qa_answered`; a shape with given sides goes to `draw_diagram`. Code backs all three: an instant rule for the question, a triangle worked out from its sides, and a note on definition requests. |
| `voice-commands@2026-12-22.3` | «κάνε το κόκκινο» sometimes coloured the newest item instead of the one Lumina had just written. The screen now says which item that was; a plain colour or size for "it" is done at once, without AI. |
| `language@2026-12-22.1` | "Write every word in Greek" had no exception, so a request for English was refused. A text the teacher asks for in another language is written in that language. |
| `voice-commands@2026-12-22.4` | «μετάφρασε τον τίτλο στα αγγλικά» was refused, or renamed the slide in the list instead of changing the title on the board. A note on such requests backs the new rule, and the instant rules no longer copy «… στα αγγλικά» onto the board as text. |
| `realtime@2026-12-22.1` | The same for the spoken conversation: a requested translation goes on the board. |
| `voice-commands@2026-12-22.5` | «σβήσ' το» was sometimes read as "clear the whole board", and «σβήσε το» always as "undo", even with something selected. It now removes the selected item, else the one Lumina last wrote or changed, at once and without AI; when the screen doesn't know which, the AI picks an item or asks, and never clears the board. |
| `realtime@2026-12-22.2` | The same for the spoken conversation: "delete it" is one item, not the board. |
| `simulation@2026-12-22.1` | New (Phase 27): writes a simulation as data (sliders, rates, results, drawings, laws), never as code. The app checks units, numbers and laws; a refused answer goes back once with the list of mistakes. |
| `simulation@2026-12-22.2` | First live check: 4 of 9 simulations multiplied or divided by 100 for a % or cm quantity that is already in base units (a satellite at 1 % of its speed). Says so with examples, and the app now refuses such formulas. Also: show the whole phenomenon, in a unit of time that suits it. |
| `solve@2026-12-25.1`, `exercise@2026-12-25.1`, `hint@2026-12-25.1`, `summary@2026-12-25.1` | The replies are now held to a fixed form, so "reply" is always there: empty, or the question back. |
| `voice-commands@2026-12-25.1` | Greek commands as recognisers really write them: endings («γράψει» for «γράψε»), maths by sound, and the recogniser's other guesses at the same words, sent with the command. Garbled words are asked about, not written. |
| `realtime@2026-12-25.1` | On the live site she answered 22 of 36 lesson sentences that were not for her («Σωστά, η ορμή διατηρείται»). The rule now names the kinds of sentences to leave alone; the server also holds her voice until she is spoken to (`speechGate.ts`), because the rule alone was not kept. |
| `scene@2026-12-27.1` | New: a picture of an idea ("visualise the three laws"), put together from ready-made parts, for everything the six exact diagram types cannot show. |
| `notes@2026-12-27.1` | New: full notes on a topic (definition, meaning, formulas, method, worked example, usual mistake), told what is already on the slide. |
| `voice-commands@2026-12-27.1`, `realtime@2026-12-27.1` | From a teacher's first lesson with the voice: "x squared on the existing graph" drew new axes, "visualise them" was refused, an exercise got "=?" . Graphs now go through `plot`, which adds to the graph on the slide; "I can't" only after looking for a way with the tools together; each thing is written once; an open exercise ends at "=". |
| `diagram@2026-12-27.1` | When none of the six kinds fits it answers `picture`, and the request is drawn by `scene` instead of being refused. |
| `formula@2026-12-27.1` | No label that spells out dictated maths, and no "?" after "=". |
| `live-notes@2026-12-27.1` | Fuller bullets (with the reason, condition or units), a formula beside each stated relation, commands to Lumina never noted, nothing repeated that is already on the board. |
| `voice-commands@2026-12-27.2` | An open experiment can be copied beside itself to compare two cases, the copies started together, shown as a picture only, given to each student as their own copy, and its results written on the board. |
| `realtime@2026-12-27.2` | The same acts for the live conversation. |
| `voice-commands@2026-12-27.3` | Exercises to work on are content too: Lumina thinks of them (one typeset formula each, or numbered problems) and leaves the answers out. The instant rule used to copy «three integrals as exercises» onto the board as it was said. |
| `voice-commands@2026-12-28.1` | A dictated sentence is written as said (Lumina had turned «ένα σώμα πέφτει από ύψος δέκα μέτρων» into a whole exercise), and a place on the slide is given only when the teacher names one (three integrals had landed left, middle and right). "A line that touches it at 2" is `at`: Lumina had worked one out herself, and wrongly. |
| `realtime@2026-12-28.1` | The same two rules for the live conversation. |
| `scene@2026-12-28.1` | Curved paths, and how arrows go: out of what gives, into what takes. The first live pictures had light in loose pieces round a black hole and the work of a gas pointing into it. |
| `notes@2026-12-28.1` | Limits, integrals with ends and fractions get their own line; "the first three laws" are the 1st, 2nd and 3rd; every sentence read again. |
| `scene@2026-12-28.2` | What passes by a body (light near a black hole) goes past it and out the other side, bending towards it; the undisturbed path is a straight dashed line. In a live replay the light stopped at the black hole. |
| `notes@2026-12-28.2` | Each formula once; with several topics, a worked example for each. |
| `voice-commands@2026-12-28.2`, `realtime@2026-12-28.2` | From 58 unseen requests on the live site: tables, charts, number lines, timelines, concept maps and Venn diagrams (`organise`), covering and showing again, copies of an item, frames and underlines, dice and coins, tool cards, "everything except…". A bar chart had come out as empty axes, a table as "I can't", "copy the shape" as a copied slide. |
| `diagram@2026-12-28.1` | A seventh kind, `organise`: the same layouts from the Diagram window. |
| `voice-commands@2026-12-28.3`, `realtime@2026-12-28.3` | Ruler, protractor and compass (`instrument`), lining up several items (`arrange`), `redo`. |
| `diagram@2026-12-28.2` | Sets by name with all their items. The voice prompts (`.3`) also send every pie, bar or line chart to `organise`. |
| `voice-commands@2026-12-28.4` | When to use the new `open_book` tool (a unit of the school book: its official page, notes that follow it), an experiment for the unit being taught (`open_lab` with `for_unit`), and an experiment described with its settings (`details`). |
| `realtime@2026-12-28.4` | The same, and what to do when several classes teach the topic (ask, then call again) or when an experiment goes with the unit (offer it once). |
| `notes@2026-12-28.3` | An English class gets a decimal point: the notes on energy had 9{,}8 in them. The server also puts right what still comes with a comma. |
| `formula@2026-12-28.1` | The request itself now says the language of the label: the compound interest formula came back with a Greek name in an English lesson. The server also drops a Greek name there. |
| `voice-commands@2026-12-29.1`, `realtime@2026-12-29.1` | One row or column of a table in a colour is `organise` with `cells`: on the live site `edit_element` coloured only the title and said it was done. |
| `scene@2026-12-29.1` | A `pivot` part for levers and seesaws: the AI drew a lever with nothing for it to turn on. A lever in balance is also drawn ready-made, with its arms to scale. |
| `diagram@2026-12-29.1` | The class language is said, with the English symbols: an English lesson got a Greek title and B for the weight. People and everyday things go to the picture, not to a force diagram. |
| `scene@2026-12-29.2` | Everyday things are drawn with the nearest parts: "a house with a tree" came back empty. |
| `scene@2026-12-29.3` | A part has every field of one of four forms: the one form with optional fields was refused as too complex, so replies were held to nothing. Who pulls stands in front of the body, who pushes behind it. |
| `scene@2026-12-29.4` | Which way weight, friction and the push of a floor or a liquid point; the steps of a cycle go from one body to the next, all the same way round; captions of at most 20 words. Live: weights on a seesaw pointed up, friction pointed forward, a refrigerator's arrows ended in nothing and its caption was cut. The server now also puts such forces right by rule (`shared/diagram/sceneForces.ts`). |
| `scene@2026-12-29.5` | New part `cycle`: the AI names the steps and what passes between them, the board places them in a ring. Live: the refrigerator, the heart and the water cycle had arrows that ended in nothing and boxes left out. |
| `voice-commands@2026-12-29.2`, `realtime@2026-12-29.2` | The list of what `draw_diagram` draws also names atoms and ions, molecules by name, two vectors with their resultant or components, and the trigonometric circle: the app draws these exactly, with sliders. |
| `voice-commands@2026-12-29.3`, `realtime@2026-12-29.3` | `draw_diagram` also names the conics with their foci, a lens with its rays, and a tree of probabilities, drawn exactly by the app. Live, the AI drew a circle as an unfinished spiral, a lens with a bent ray and the tree as a flowchart. |
| `voice-commands@2026-12-29.4`, `realtime@2026-12-29.4` | `draw_diagram` also names mirrors, a triangle with its circles and lines, circular motion and two bodies on a pulley, drawn exactly by the app. Live, the AI drew the inscribed circle outside the triangle, a pulley with one of its two masses, and mirrors whose rays met nowhere. |
| `voice-commands@2026-12-29.5`, `realtime@2026-12-29.5` | `draw_diagram` also names light refracted or totally reflected, and the electric field lines of one or two charges, drawn exactly by the app. |
| `voice-commands@2026-12-29.6`, `realtime@2026-12-29.6` | `draw_diagram` also names the figures of school geometry (solids, quadrilaterals, regular polygons, two circles, chord, sector, inscribed angle, parallel lines), drawn exactly by the app. |
| `voice-commands@2026-12-29.7`, `realtime@2026-12-29.7` | The drawing tool's text names the new exact figures: crossing, perpendicular and parallel lines, the bisector, a line and a circle, tangents from a point, Thales, similar triangles, two sets with a coloured part or their probabilities. |
| `voice-commands@2026-12-29.8`, `realtime@2026-12-29.8` | The drawing tool's text names five more drawings the app makes exactly: the eye, a prism with white light, a standing wave, supply and demand, a capacitor. |
| `voice-commands@2026-12-29.9`, `realtime@2026-12-29.9` | The drawing tool's text names the DNA double helix, and the box plot and histogram of a list of numbers, all drawn exactly by the app; the chart tool sends those two there. The formula tool takes the name of a list every class knows (identities, rules of differentiation, laws of logarithms…). Live, a box plot came out as a table, a histogram as a bar chart, and the identities as plain text. |
| `voice-commands@2026-12-29.10`, `realtime@2026-12-29.10` | The drawing tool's text names the cycles of water, carbon and nitrogen and the circle with its measures, drawn exactly by the app; the writing tool takes up to 700 characters. Live, the AI's own water cycle had labels on top of each other, and its explanation was cut in the middle of a word at 400. |
| `voice-commands@2026-12-29.11`, `realtime@2026-12-29.11` | The drawing tool's text names the digestive, circulatory and respiratory systems, a nerve cell, an animal and a plant cell, and a volcano, all drawn exactly by the app. Live, the AI's own digestive system was a stick figure with words. |
| `notes@2026-12-29.1` | Notes never speak about themselves, the class, or which subject or book the topic belongs to: live, a page on volcanoes told a maths class that its topic was not maths. |
