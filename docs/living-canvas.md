# Living canvas (Phase 23)

Diagrams on the board are no longer pictures: they carry numbers you can change while you teach.

## What is live

| Diagram | Live numbers | Where they come from |
|---|---|---|
| Graph | any single letter in a curve other than `x`, `t`, `e`, `π` (up to 4), e.g. `a`, `b`, `k`, `ω` | declared by the AI (`spec.params`) or detected automatically (default 1, range −5…5) |
| Projectile | `angle` (10–80°), `v0` (1–60 m/s), `height` (horizontal launch), `g` (1–25 m/s²) | filled in on first use (v0 20, g 9.81) |

A projectile with `v0` is drawn **to scale** and labelled with real numbers: range `R`, maximum
height `h_max`, launch height, and the launch speed and angle, using a Greek decimal comma (`R = 40,8 m`).

## Exact drawings (29 December)

These kinds of drawing are worked out by the app from their name or numbers, never by the AI
(`shared/diagram/exact.ts`, `conics.ts`, `lens.ts`, `chanceTree.ts`,
`triangleLines.ts`, `mirror.ts`, `motions.ts`; the words are read in `server/ai/exactDrawing.ts`,
`exactReaders.ts`, `exactTriangle.ts` and `exactPhysics.ts`):

| Drawing | Say | Sliders |
| --- | --- | --- |
| Atom or ion, Z 1–36, with its shells | «σχεδίασε το άτομο του νατρίου», "draw a chloride ion" | `z` |
| Molecule from its name (chains up to 8 carbons, or a small molecule with its electron pairs) | «τον συντακτικό τύπο της 2-προπανόλης», "a water molecule" | none |
| Two vectors with their sum, or one with its components, to scale | «τη συνισταμένη δύο κάθετων δυνάμεων 3 και 4 νιούτον» | `a`, `b`, `angle` |
| Trigonometric circle with the exact values | «τον τριγωνομετρικό κύκλο στις 150 μοίρες» | `angle` |
| Circle, ellipse, parabola, hyperbola on axes, with foci, directrix or asymptotes and the equation | «τον κύκλο με κέντρο (1,2) και ακτίνα 3», «την έλλειψη x²/25 + y²/9 = 1» | `x`, `y`, `a`, `b` |
| Thin lens with its two principal rays and the image | «συγκλίνοντα φακό με εστιακή απόσταση 10 και αντικείμενο στα 30» | `f`, `p` |
| Tree of probabilities: coin, children, balls with or without replacement | «το δέντρο πιθανοτήτων για δύο ρίψεις νομίσματος» | `n1`, `n2`, `n3` (balls) |
| Triangle with its inscribed or circumscribed circle, medians, altitudes, bisectors, perpendicular bisectors | «τον εγγεγραμμένο κύκλο ενός τριγώνου», «τρίγωνο με πλευρές 5, 6, 7 και τα ύψη του» | `a`, `b`, `c` |
| Plane, concave or convex mirror with its rays and the image | «ένα κερί μπροστά σε επίπεδο καθρέφτη», «κοίλο κάτοπτρο με εστιακή απόσταση 10» | `f`, `p` |
| Uniform circular motion: velocity and acceleration, or force when a mass is said | «ομαλή κυκλική κίνηση με ακτίνα 2 και ταχύτητα 4» | `r`, `v`, `m` |
| Two bodies on a pulley, or one on a smooth table, with forces, acceleration and tension (g = 10) | «τροχαλία με μάζες 3 και 5 κιλά» | `m1`, `m2` |
| Light from one material to another: refraction, or total reflection past the critical angle | «διάθλαση από τον αέρα στο νερό», «ολική ανάκλαση στο γυαλί» | `angle`, `n1`, `n2` |
| Electric field lines of one charge or two, traced from the law of Coulomb | «δυναμικές γραμμές δύο αντίθετων φορτίων» | `q1`, `q2` |
| Solids: cylinder, cone, sphere, cube, box, square pyramid, with areas and volume | «κύλινδρο με ακτίνα 3 και ύψος 5», «κώνο με ακτίνα 3 και γενέτειρα 5» | `a`, `b`, `c` (radius, height, edges) |
| Quadrilaterals with height, area and, when asked, diagonals; regular polygon in its circle | «παραλληλόγραμμο με τις διαγωνίους του», «κανονικό εξάγωνο» | `a`, `b`, `c`, `angle`; `n`, `a` |
| Two circles in every position; chord, sector, inscribed angle; parallel lines and a transversal | «δύο κύκλους που τέμνονται», «εγγεγραμμένη γωνία 35 μοιρών» | `a`, `b`, `c`; `angle` |
| Two lines that cross or are perpendicular, two parallel lines, the bisector of an angle | «δύο κάθετες ευθείες», «τη διχοτόμο μιας γωνίας» | `angle`; `a` |
| Line and circle in every position; the tangents from a point; Thales; similar triangles | «ευθεία που εφάπτεται σε κύκλο», «όμοια τρίγωνα με λόγο 2» | `a`, `b`, `c`; `k` |
| Two sets with a part coloured, or with their probabilities | «την ένωση δύο συνόλων», «τον προσθετικό νόμο των πιθανοτήτων» | none; `a`, `b`, `c` |
| The eye: where the rays meet, how round the lens is, short and long sight with the glasses for them | «το ανθρώπινο μάτι», «ένα μάτι με μυωπία» | `a` (distance), `b` (length of the eye) |
| White light through a prism of 60°, seven colours each with its own refractive index | «την ανάλυση του λευκού φωτός από πρίσμα» | `a` (angle) |
| Standing wave on a string, with nodes, antinodes and λ/2 | «στάσιμο κύμα με 3 κοιλίες» | `a` (loops), `b` (length), `c` (phase) |
| Supply and demand with the equilibrium, and what a shift does to price and quantity | «τις καμπύλες ζήτησης και προσφοράς», «την αύξηση της ζήτησης» | `a`, `b` |
| Parallel-plate capacitor with its field, capacitance and charge | «πυκνωτή με τάση 12 βολτ και απόσταση 2 χιλιοστά» | `a`, `b`, `c` |
| Body on an inclined plane: forces, components of the weight, friction, acceleration or rest | «σώμα σε κεκλιμένο επίπεδο 30 μοιρών με τριβή 0,2» | `a` (angle), `b` (mass), `c` (coefficient of friction) |
| DNA double helix: complementary bases, their hydrogen bonds, 5′ and 3′ ends, length | «τη διπλή έλικα του DNA» | `a` (base pairs) |
| The cycles of water, carbon and nitrogen in nature, every stage named | «τον κύκλο του νερού», «τον κύκλο του αζώτου» | none |
| Food chain of 3 to 5 organisms, or its pyramid of energy (a tenth passed on at each level) | «τροφική αλυσίδα με 5 οργανισμούς», «πυραμίδα ενέργειας με 20.000 kJ» | `a`; `a`, `b` |
| The digestive, circulatory and respiratory systems, a nerve cell, an animal and a plant cell, a volcano, every part named | «το πεπτικό σύστημα», «την ανθρώπινη καρδιά», «το φυτικό κύτταρο» | none |
| The solar system, the seasons, the phases of the moon, an eclipse of the sun or of the moon, the layers of the earth | «το ηλιακό σύστημα», «τις φάσεις της σελήνης», «την έκλειψη ηλίου» | none |
| Circle with its circumference and area | «κύκλο ακτίνας 4 και βρες το εμβαδόν του», «κυκλικό δίσκο» | `a` (radius) |
| Box plot of a list of numbers, with quartiles, median, range | «θηκόγραμμα των 3, 5, 7, 8, 12» | none; «πρόσθεσε το 25», «βγάλε το 12» |
| Flowchart of a program in ΓΛΩΣΣΑ or «Αλγόριθμος … Τέλος», read from its own commands; a long one goes on in a second or third column | «κάνε το διάγραμμα ροής», «το διάγραμμα ροής της φυσαλίδας» | none |
| Linked list, singly or doubly linked, with its head and its last pointer empty (up to 8 nodes) | «συνδεδεμένη λίστα με 5, 8, 12» | none; «βάλε το 10 ανάμεσα στο 8 και στο 12», «διάγραψε το 8», «κάνε τη διπλά συνδεδεμένη» |
| Binary search tree, every value in its place (up to 15) | «δυαδικό δέντρο αναζήτησης με τις τιμές 50, 30, 70» | none; «βάλε το 60 στο δέντρο», «διάγραψε το 30» |
| Histogram of a list of numbers, in classes of equal width | «ιστόγραμμα των βαθμών 12, 15, 15, 18, 20» | `c` (class width) |

Questions about the numbers of a histogram, box plot, frequency table or chart on the slide («ποια τιμή είναι η πιο
συχνή;», «πόσοι είναι πάνω από 15;», «εξήγησε το ιστόγραμμα») are answered by the app from those numbers
(`server/ai/askedNumbers.ts`), not by the AI.

With one of these on the slide, «κάνε την ακτίνα 5», «βάλε το αντικείμενο στην εστία» or «κάνε το με
επανατοποθέτηση» changes that drawing. «Δείξε και τα ύψη» adds lines to the triangle that is there, also to
one drawn plain by its sides; «μόνο τα ύψη» and «βγάλε τις διαμέσους» take lines away. An empty number line («έναν άξονα αριθμών από το −5 μέχρι το 5»)
is also drawn at once.

Every word of the request must be understood; one that asks for something else sends the whole sentence to the AI.

## Ways to change them

- **Sliders.** Select a live diagram and a small panel appears under it with one slider per number,
  plus a ▶ button that sweeps the first number through its range. Every move is shared with the class.
- **Formula → graph.** Select a formula that starts with `y =` or `f(x) =` and press *Plot this formula*.
  A graph appears beside it and stays **linked**: edit the formula and the graph redraws, keeping the
  values you already set.
- **Voice.** Two new tools, in both the spoken-command path and the realtime (Gemini Live) path:
  - `set_parameter` — “βάλε το a ίσο με 3”, “γωνία 60 μοίρες”, “στη Σελήνη” (g = 1,62).
  - `animate_parameter` — “δείξε τι γίνεται καθώς το a πάει από −2 σε 2”.
  Plain ones are done at once, without the AI (`server/ai/drawingRules.ts`): «διπλασίασε την ταχύτητα»,
  «αύξησε τη γωνία κατά 10», «μείωσε την ακτίνα στο μισό», «δείξε τι γίνεται όσο πλησιάζει το αντικείμενο».
  A number that is said may go past the end of the slider, as far as the drawing can; past that, Lumina says so.
  Greek names resolve: γωνία/θ → angle, ταχύτητα → v0, ύψος → height, βαρύτητα → g.
  Each change is one undo step. If no diagram on the slide has that number, nothing changes and
  Lumina is told so.

## Asking the class what each part is

A drawing that names its parts (body systems, cells, the eye, a volcano, the sky, the cycles of nature, forces, a circuit)
can hide the names: each becomes a number on the board.

- **By hand.** Select the drawing and press *Hide the names*. A tap on a number, on the board or in the panel,
  shows that name; *Show every name* brings them all back; *Point at a part* puts a ring round one.
- **By voice**, at once: «κρύψε τα ονόματα», «κρύψε το συκώτι», «δείξε το 3», «το επόμενο», «πού είναι το
  στομάχι;», «το 5 είναι το συκώτι» (shown if it is right; if not, only “not that one”), «δείξε όλα τα ονόματα».
- **The class gets numbers too.** The names that are hidden are not sent to the students' screens at all, and
  Lumina is told never to say them. A caption that would give a hidden name away is hidden with it.

Lumina's board summary lists each diagram's live numbers (`settable: a=1, v0=20 m/s`), so it knows
what it can move.

## The board as a graphing calculator, pictures and notes (27 December)

A teacher tried the live voice and found: drawings in the corner instead of the middle, a second pair
of axes when a function was asked for *on the existing graph*, "I can't" to "visualise them", writing
on top of writing, the same thing written twice, and thin notes. What changed:

- **`plot`** adds to the graph that is there: functions, points, a tangent, the derivative, an area,
  roots, extrema, where curves meet, new ranges, or takes something off. The axes keep their place and
  size. It is worked out exactly by the app, not by the AI. The graph meant is the one named, else the
  selected one, the last one touched, the newest; "in a new graph" starts another. Common phrases need
  no AI at all. Names on the graph look for a place clear of every line.
- **`visualise`** shows any idea as up to four small pictures. The laws of thermodynamics, Newton's
  laws and the states of matter are ready; anything else the AI puts together from 46 parts, and the
  app lays them out so that no words meet. "Them" is what is written on the slide.
- **`write_notes`** writes a whole page on a topic (definition, formulas, example, what to watch out
  for), as large as fits.
- **Places.** Drawings go in the middle of what the teacher sees, writing goes under the last line,
  and never over anything. When a slide is full, a new one is made and Lumina says so.
- **Once.** The live notes leave out what was a request to Lumina and what is on the slide already; the
  same words or formula sent twice within a moment are written once. An exercise ends at "=".
- **The Live lesson panel** starts folded at the bottom left, and can be dragged.

Limits: pictures and notes on free topics are written by the AI and need the teacher's eye; a picture
is made of simple parts, so it shows an idea, not a realistic scene.

## Code map

- `shared/diagram/plot.ts`, `server/ai/plotRule.ts` — the graph's changes, and the phrases read without AI.
- `shared/diagram/scene.ts`, `scenes.ts`, `server/ai/boardWriter.ts` — pictures from parts, the ready ones, notes.
- `client/src/utils/voiceBoard.ts` — where things go. `lessonSpeech` in `shared/addressee.ts` — lesson or request.
- `tests/voiceBoard.test.ts`; browser check `board-voice` (the teacher's trial, replayed).

- `shared/diagram/params.ts` — which numbers are live, defaults, ranges, name aliases, clamping.
- `shared/diagram/expr.ts` — `compileExpression(src, params)` evaluates curves with those values.
- `shared/diagram/layout.ts` — `projectileNumbers` and the to-scale projectile layout.
- `shared/diagram/presets.ts` — `graphFromLatex` turns a board formula into a graph.
- `client/src/utils/livingDiagram.ts` — relayout in place, pick the target diagram, eased sweeps.
- `client/src/components/LiveDiagramControls.tsx` — the slider panel, and the buttons for the names.
- `shared/diagram/names.ts` — the parts a drawing names, read from its layout; hiding, showing, pointing, checking.
  `server/ai/partsRule.ts` — the same by voice, at once.
- Tests: `tests/phase23.test.ts`; browser check `p23-living` (plot, sliders, linked edit, voice set/sweep).

## Programs on the board

A text element with `code` (`glossa` or `python`) is a program: fixed-width letters, its steps set in, the words of the
language in colour, never broken into other lines.

- **Written at once, without the AI** (`server/ai/programs.ts`, `readyPrograms.ts`): the classic algorithms (sums, average,
  largest, bubble sort, searches, Euclid, factorial, …) as ψευδογλώσσα, as a whole ΓΛΩΣΣΑ program or in Python; the form of each
  command; short lists such as the criteria of an algorithm; definitions; an array, a stack or a queue as cells.
- **A lesson on arrays and lists** (`server/ai/arraysAndLists.ts`, `readyArrays.ts`): how an array is declared, read and shown;
  sums, averages and largest values by rows, by columns and on the diagonal, each run by the tests; an array against a list as a
  table; an array sorted or searched pass by pass (`arraySteps.ts`); one element circled, coloured, changed or swapped by voice ("circle the 12", "put 20 in place 3"). "Write an exercise
  with arrays" gives one without its solution; "write the solution under it" gives the one tested in the ΓΛΩΣΣΑ workbench.
- **Written by the AI** (`write_program`): anything else. ψευδογλώσσα and ΓΛΩΣΣΑ are run by the app before the class sees them;
  a program that stops is written once more with its error. If it still stops, the teacher alone is told to check it.
  One with a choice or a loop is read a second time, next to what it was given and what it showed; when its answer is not the
  right one it is written again, or the teacher alone is told what to check. This second look is an AI too and can miss a mistake.
  Variables that are declared and never used are taken out. The program, its functions and its variables have
  different names, a yes or no is read as text, and a declaration too long for the board takes a second line.
- **Its names say what they hold** (`shared/lab/programNames.ts`): one letter, a cut word or capitals (`θ`, `εμβ`, `Τ_ΚΑΤ`) are found
  by the app, the AI is asked only for other names, and the app puts them in everywhere, so it stays the program that was run.
  Names that the exercise gives itself are kept. A whole number that is given a real value is declared ΠΡΑΓΜΑΤΙΚΗ.
  "Use clearer variable names" does the same for the program on the slide.
- **About the program on the slide**: "run it", "what will it show", "how many times does the loop run", "the table of values",
  "with Όσο instead of Για", "change 100 to 50" are answered by running or changing it (`shared/lab/program.ts`), so the values
  are the program's own. Python is not run.
- **By touch**: choosing a program shows Run, Table of values and Laboratory (it opens in the ΓΛΩΣΣΑ workbench, beside it).
  The pencil opens it for typing: Enter is a new line, Tab sets a line in, a touch outside keeps it.

The live lesson's panel keeps its size on every screen, so on a large one it stands higher on the slide. `seePanel` measures it
before each command, and nothing is written behind it. In the workbench the letters grow with the card.
