# Phase 12 plan: Lumina knows when you are talking to it

Goal: the teacher teaches normally. Lumina listens the whole lesson and acts when a sentence is
meant for the board, with or without its name. Lesson talk, answers to students and thinking aloud
are left alone (they still go to the live notes).

## Where it stands today

- Lumina already understands free speech and can use every tool in the app (Phase 11): there is
  no list of fixed phrases. «Λούμινα, γράψε την παράγωγο του ημίτονου» works in any wording.
- What is still fixed is **the name**. A sentence without «Λούμινα» never reaches Lumina; it only
  goes to the notes. That is the part this phase removes.

## How Lumina will decide "is this for me?"

Every finished sentence of the lesson goes through three short gates. Most sentences stop at the
first, which costs nothing.

1. **Instant check in the browser (no AI).** Keep only sentences that could be an instruction:
   - a singular command to the board: «γράψε», «σχεδίασε», «δείξε», «σβήσε», «βάλε», «κάνε»,
     «φτιάξε», «άλλαξε», «πήγαινε», «ξεκίνα» … / write, draw, show, clear, put, make …
   - or "let's / now we'll" about the board: «ας γράψουμε», «πάμε να σχεδιάσουμε», «θα
     φτιάξουμε ένα γράφημα» / let's draw …
   - Dropped at once: plural commands to the class («γράψτε στα τετράδιά σας»), sentences that
     start with a student's name («Γιώργο, γράψε…»), questions to the class («τι λέτε;»).
     Greek grammar helps here: «γράψε» is one person, «γράψτε» is the class.
2. **The fast AI decides who it was for.** The candidate sentence goes to the fast model with the
   last few sentences of the lesson, the list of students' names and what is on the board. It
   answers: *for Lumina*, *for a student*, *explaining to the class*, plus how sure it is.
3. **What happens:**
   - sure it's for Lumina → it runs at once (with the same Undo and «ναι» rules as today);
   - not sure → a small "Να το κάνω;" chip appears for 6 seconds; «ναι» or a tap runs it,
     silence lets it fade;
   - for a student / explaining → nothing on the board.
   - Saying «Λούμινα» still works and skips the guessing.

Example: «οπότε η παράγωγος του ημίτονου είναι το συνημίτονο» stays in the notes; «γράψε την
παράγωγο του ημίτονου» writes $(\eta\mu x)' = \sigma\upsilon\nu x$; «Μαρία, γράψε το στο τετράδιο»
does nothing.

## Faster, closer to real time

- Start the decision on the unfinished sentence as soon as there is a pause (already done for
  «Λούμινα» in the voice fixes), so the board reacts while the teacher is still at the board.
- The decision and the action are one AI call when the sentence is clearly a command, two only
  when it is borderline. Target: the board changes within about 1.5 s of the pause.

## Optional "follow along" mode (off unless the teacher turns it on)

Lumina also *offers* what the teacher is explaining, without being asked: the formula just said,
the graph just described. Offers appear as a quiet card at the side of the board (tap to place);
they never draw on the board by themselves. Off by default because it can feel busy.

## Safety and trust

- A visible "listening for instructions" state in the live bar, and one tap to go back to
  "only when I say Lumina".
- Everything Lumina does from a sentence without its name shows the sentence it acted on, with
  Undo. A wrong guess is one tap to undo, and is logged so the rules get better.
- The «ναι» rules stay: nothing reaches students, deletes or locks without a yes.
- Speech already goes to the AI for the live notes; this phase adds no new kind of data.

## Steps (each tested, then committed)

1. **12-A: the decision.** Browser pre-check (Greek + English), the server "who is this for"
   call, a test set of about 150 real-sounding lesson sentences in Greek and English (commands,
   lesson talk, talk to students, thinking aloud) with the target: almost no false actions,
   most commands caught.
2. **12-B: in the lesson.** Wire it to the live speech, the confirm chip, the live-bar state and
   the setting; keep «Λούμινα» as the sure path.
3. **12-C: follow along (optional mode).** Offer cards for formulas and graphs the teacher
   describes.
4. **12-D: proof.** E2E with a simulated microphone (a whole mini-lesson in Greek and English),
   the test set run against the live AI, timings, and the AI cost per lesson measured from the
   usage log.

## Decisions for you

1. **Without the name, act at once or ask first?** Suggestion: act at once when Lumina is sure,
   show the "Να το κάνω;" chip when it isn't.
2. **"Follow along" offers:** build it in this phase (off by default), or leave it for later?
3. **Default:** listening for instructions on for every live lesson, or a switch the teacher
   turns on? Suggestion: on, with the switch in the live bar.
