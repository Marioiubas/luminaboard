import { LAYOUTS } from './diagram/organise';
import { LINE_ACTS, NOTE_ACTS } from './textLines';
import { LABS } from './lab/catalog';
import { NAME_ACTS } from './diagram/names';
import { LAB_ACTS, LAB_CHANGES } from './lab/voice';
import type { VoiceAction, VoiceActionKind } from './types';

/**
 * Every tool Lumina may use when the teacher speaks. The AI prompt, the input checks on the
 * server and the tests are all built from this one list, so adding a tool here (plus its
 * executor in TeacherView) is all it takes to make an app feature voice-controllable.
 */

export type VoiceToolRisk =
  /** Runs at once and can be undone. */
  | 'safe'
  /** Reaches students' devices: waits for a yes when the teacher asked for that. */
  | 'students'
  /** Deletes or locks something: always waits for a yes. */
  | 'destructive';

export type VoiceToolGroup = 'slides' | 'board' | 'class' | 'content' | 'lumina';

type ParamType =
  | { type: 'string'; max: number }
  | { type: 'number'; min: number; max: number; integer?: boolean }
  | { type: 'boolean' }
  | { type: 'enum'; values: readonly string[] }
  | { type: 'strings'; max: number; maxItems: number; minItems?: number };

export interface VoiceToolParam {
  name: keyof VoiceAction;
  required?: boolean;
  /** Short hint for the AI. */
  hint?: string;
  spec: ParamType;
}

export interface VoiceTool {
  kind: VoiceActionKind;
  group: VoiceToolGroup;
  risk: VoiceToolRisk;
  /** What it does, for the AI. */
  does: string;
  /** A Greek example of how a teacher would ask. */
  example?: string;
  params?: VoiceToolParam[];
  /** Reply when a required input is missing. */
  missing?: string;
}

export const VOICE_COLORS = ['black', 'red', 'blue', 'green', 'orange', 'purple', 'brown', 'gray', 'white'] as const;
/** The ink each spoken colour becomes on the board. */
export const VOICE_COLOR_HEX: Record<(typeof VOICE_COLORS)[number], string> = {
  black: '#0f172a',
  red: '#dc2626',
  blue: '#2563eb',
  green: '#16a34a',
  orange: '#ea580c',
  purple: '#7c3aed',
  brown: '#92400e',
  gray: '#64748b',
  white: '#ffffff',
};
export const VOICE_POSITIONS = [
  'top-left',
  'top',
  'top-right',
  'left',
  'center',
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
] as const;
export const VOICE_SIZES = ['small', 'normal', 'large', 'bigger', 'smaller'] as const;
export const VOICE_SHAPES = ['rect', 'ellipse', 'triangle', 'diamond', 'line', 'arrow', 'double_arrow', 'axes'] as const;
export const VOICE_BACKGROUNDS = ['white', 'dots', 'grid', 'lined', 'chalkboard', 'cornell', 'split'] as const;
export const VOICE_TEMPLATES = [
  'physics-projectile',
  'math-waves',
  'biology-mitosis',
  'energy-dashboard',
  'chem-orbitals',
  'cs-sorting',
  'calc-integrals',
  'humanities-argument',
] as const;
/** The tool cards that can be opened on the slide. */
export const TOOL_CARDS = ['periodic_table', 'molar_mass', 'scientific_calculator', 'graphing_calculator', 'unit_converter', 'probability_lab', 'protractor', 'punnett_square', 'code_sandbox', 'timeline', 'argument_builder'] as const;
/** Instruments that lie on top of the teacher's board; what they draw stays on the slide. */
export const INSTRUMENTS = ['ruler', 'protractor', 'compass'] as const;
export type InstrumentKind = (typeof INSTRUMENTS)[number];
export const ARRANGE_HOW = ['left', 'center', 'right', 'top', 'middle', 'bottom', 'row', 'column', 'side_by_side'] as const;
export type ArrangeHow = (typeof ARRANGE_HOW)[number];
export const VOICE_STICKY_COLORS = ['amber', 'sky', 'emerald', 'rose', 'violet'] as const;

const ENUM_ALIASES: Record<string, string[]> = {
  circle: ['ellipse'],
  oval: ['ellipse'],
  rectangle: ['rect'],
  square: ['rect'],
  box: ['rect'],
  middle: ['center'],
  centre: ['center'],
  highlight: ['marker'],
  frame: ['box'],
  crossed: ['strike'],
  die: ['dice'],
  // the class of the Λύκειο
  α: ['a'],
  'α΄': ['a'],
  β: ['b'],
  'β΄': ['b'],
  γ: ['c'],
  'γ΄': ['c'],
  grey: ['gray'],
  // sticky-note papers
  yellow: ['amber'],
  orange: ['amber'],
  blue: ['sky'],
  green: ['emerald'],
  red: ['rose'],
  pink: ['rose'],
  purple: ['violet'],
};

const color: VoiceToolParam = { name: 'color', spec: { type: 'enum', values: VOICE_COLORS } };
const position: VoiceToolParam = {
  name: 'position',
  hint: 'only when the teacher names a place on the slide; otherwise leave it out: lines go one under the other',
  spec: { type: 'enum', values: VOICE_POSITIONS },
};
const target: VoiceToolParam = {
  name: 'target',
  required: true,
  hint: 'item ref from the board list, like "#3"; "new" = what the step before it in this plan makes',
  spec: { type: 'string', max: 8 },
};
const studentName: VoiceToolParam = { name: 'studentName', required: true, hint: 'closest name from the class list', spec: { type: 'string', max: 80 } };

export const VOICE_TOOLS: VoiceTool[] = [
  // ---------- Slides ----------
  { kind: 'next_slide', group: 'slides', risk: 'safe', does: 'go to the next slide', example: 'επόμενη διαφάνεια' },
  { kind: 'previous_slide', group: 'slides', risk: 'safe', does: 'go back one slide', example: 'πάμε πίσω' },
  {
    kind: 'go_to_slide',
    group: 'slides',
    risk: 'safe',
    does: 'open slide N (1-based; -1 = last)',
    example: 'πήγαινε στη διαφάνεια τρία',
    params: [{ name: 'slideNumber', required: true, spec: { type: 'number', min: -1, max: 500, integer: true } }],
    missing: 'Which slide number?',
  },
  {
    kind: 'new_slide',
    group: 'slides',
    risk: 'safe',
    does: 'add a new slide after this one and open it',
    example: 'νέα διαφάνεια με τίτλο Ορμή',
    params: [
      { name: 'title', spec: { type: 'string', max: 80 } },
      { name: 'background', spec: { type: 'enum', values: VOICE_BACKGROUNDS } },
    ],
  },
  {
    kind: 'rename_slide',
    group: 'slides',
    risk: 'safe',
    does: 'change the title of a slide (the open one unless slideNumber is given)',
    example: 'μετονόμασε τη διαφάνεια σε Ενέργεια',
    params: [
      { name: 'title', required: true, spec: { type: 'string', max: 80 } },
      { name: 'slideNumber', spec: { type: 'number', min: -1, max: 500, integer: true } },
    ],
    missing: 'What should the slide be called?',
  },
  {
    kind: 'delete_slide',
    group: 'slides',
    risk: 'destructive',
    does: 'delete a slide (the open one unless slideNumber is given)',
    example: 'διέγραψε αυτή τη διαφάνεια',
    params: [{ name: 'slideNumber', spec: { type: 'number', min: -1, max: 500, integer: true } }],
  },
  {
    kind: 'move_slide',
    group: 'slides',
    risk: 'safe',
    does: 'change the order of the slides: put a slide (the open one unless slideNumber is given) first, last, before or after slide toSlide, at place number toSlide, one place earlier or later, or swap = the two slides change places. go_to_slide only opens a slide',
    example: 'πήγαινε τη διαφάνεια 2 μετά την 4',
    params: [
      { name: 'place', required: true, spec: { type: 'enum', values: ['first', 'last', 'before', 'after', 'at', 'earlier', 'later', 'swap'] } },
      { name: 'slideNumber', spec: { type: 'number', min: -1, max: 500, integer: true } },
      { name: 'toSlide', hint: 'the other slide, as numbered now', spec: { type: 'number', min: -1, max: 500, integer: true } },
    ],
    missing: 'Where should the slide go?',
  },
  { kind: 'duplicate_slide', group: 'slides', risk: 'safe', does: 'make a copy of the open slide right after it', example: 'κάνε αντίγραφο της διαφάνειας' },
  {
    kind: 'set_background',
    group: 'slides',
    risk: 'safe',
    does: 'change the background of the open slide (grid = τετραγωνάκια, lined = γραμμές, chalkboard = μαυροπίνακας)',
    example: 'βάλε τετραγωνάκια στο φόντο',
    params: [{ name: 'background', required: true, spec: { type: 'enum', values: VOICE_BACKGROUNDS } }],
    missing: 'Which background?',
  },
  {
    kind: 'load_template',
    group: 'slides',
    risk: 'safe',
    does: 'add ready-made interactive slides for a topic',
    example: 'φόρτωσε το πρότυπο για την οριζόντια βολή',
    params: [{ name: 'templateId', required: true, spec: { type: 'enum', values: VOICE_TEMPLATES } }],
    missing: 'Which template?',
  },

  // ---------- Writing and drawing ----------
  {
    kind: 'write_on_board',
    group: 'board',
    risk: 'safe',
    does: 'write words on the slide, cleaned of filler ("write that the mitochondria makes ATP" -> "The mitochondria makes ATP")',
    example: 'γράψε στον πίνακα ο νόμος του Νεύτωνα',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 700 } },
      color,
      { name: 'size', spec: { type: 'enum', values: ['small', 'normal', 'large'] } },
      position,
    ],
    missing: 'What should I write?',
  },
  {
    kind: 'write_program',
    group: 'board',
    risk: 'safe',
    does:
      'write an algorithm or a program (ψευδογλώσσα, ΓΛΩΣΣΑ, Python) with its lines set in; the app writes the code and runs it to check it. For every program, also the solution of an informatics exercise, or to change a program on the slide (target). Never code with write_on_board or write_formula. text = what it has to do, with all its numbers, in the teacher\'s words',
    example: 'γράψε αλγόριθμο που διαβάζει δέκα βαθμούς και βρίσκει τον μέσο όρο',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 600 } },
      { name: 'program', hint: 'algorithm = Αλγόριθμος … Τέλος (usual), program = ΠΡΟΓΡΑΜΜΑ in ΓΛΩΣΣΑ with ΜΕΤΑΒΛΗΤΕΣ, python', spec: { type: 'enum', values: ['algorithm', 'program', 'python'] } },
      { name: 'target', hint: 'only to change that program', spec: { type: 'string', max: 8 } },
      position,
    ],
    missing: 'What should the program do?',
  },
  {
    kind: 'write_formula',
    group: 'board',
    risk: 'safe',
    does:
      'write a formula, equation or law typeset (a definition in words is write_on_board). text = the formula asked for, in the teacher\'s words. latex = bare KaTeX only when sure (Greek school physics: υ speed, α acceleration, \\ημ \\συν \\εφ). Leave the side after = empty when they want it blank («= και κενό»); never put ? there. label = 2-5 word name of a known law, nothing for an exercise or a dictated expression. A whole list every class knows (the algebraic or trigonometric identities, the rules of differentiation, the laws of logarithms or powers, the basic integrals…) is one call with only its name in text',
    example: 'γράψε τον τύπο της κινητικής ενέργειας',
    params: [
      { name: 'text', spec: { type: 'string', max: 200 } },
      { name: 'latex', spec: { type: 'string', max: 600 } },
      { name: 'label', spec: { type: 'string', max: 80 } },
      color,
      position,
    ],
  },
  {
    kind: 'plot',
    group: 'board',
    risk: 'safe',
    does:
      'the graphing tool, instant and exact: draw x and y axes, and put functions, circles, lines, points, tangents, derivatives and areas on them. It ADDS to the graph already on the slide (same axes, same style) unless fresh. "Draw x and y axes" = plot with nothing else. "Draw x squared on them" = plot {functions:["x^2"]}. Use it for every function or curve whose formula you know or can write («παραβολή» = x^2, a circle of radius 3 = x^2+y^2=9), and to take things off or change the ranges. Several things at once go in one call',
    example: 'σχεδίασε την y = x² στους ίδιους άξονες και την εφαπτομένη της στο 1',
    params: [
      { name: 'functions', hint: 'formulas in plain text: "x^2", "y=2x+1", "f(x)=ln(x)", "x^2+y^2=9", "x=2", "x^2, 0<=x<=2", "υ=5+2t"; also sqrt sin cos tan |x| e^x; a letter such as a becomes a slider', spec: { type: 'strings', max: 120, maxItems: 8 } },
      { name: 'points', hint: '"A(1, 2)", or "A: x=1" for the point of the curve there', spec: { type: 'strings', max: 40, maxItems: 10 } },
      { name: 'at', hint: 'tangent line (a line that touches the curve) where x is this: "1", "π/2"; the app works out its equation', spec: { type: 'string', max: 30 } },
      { name: 'derivative', hint: 'also draw the derivative', spec: { type: 'boolean' } },
      { name: 'area', hint: 'shade under the curve, or between two curves; start and end = from which x to which x, if said', spec: { type: 'boolean' } },
      { name: 'start', spec: { type: 'string', max: 30 } },
      { name: 'end', spec: { type: 'string', max: 30 } },
      { name: 'find', hint: 'mark with points: roots, extrema, intersections', spec: { type: 'strings', max: 20, maxItems: 3 } },
      { name: 'remove', hint: 'take off: a function, or all, points, tangent, area, derivative', spec: { type: 'strings', max: 80, maxItems: 8 } },
      { name: 'xMin', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'xMax', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'yMin', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'yMax', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'fresh', hint: 'true only for a separate, new graph', spec: { type: 'boolean' } },
      { name: 'target', hint: 'which graph, by its ref, when there are several', spec: { type: 'string', max: 8 } },
      color,
    ],
  },
  {
    kind: 'organise',
    group: 'board',
    risk: 'safe',
    does:
      'put information in a neat layout: a table with your words (comparison, two columns «Δεδομένα / Ζητούμενα», conjugation, truth table), a bar, line or pie chart of given numbers, a number line with points and intervals, a timeline, a concept map, a Venn diagram. You write the contents. Also changes one that is there: target + add:true with the new rows only, or remove. rows, one string each, cells separated by " | ": table "cell | cell | cell" under columns; charts "label | number" (several numbers = several series, named in columns after the first); number_line: only what must be marked, "−2", "3 | A" (a name only if one was given) or an interval "(−2, 3]", "x > 2"; its two ends, if given, in columns; timeline "1821 | what happened"; concept_map "branch | leaf | leaf" with title = the centre; venn "even numbers | 2, 4, 6": each set by its name with ALL its items, the shared ones in every set they belong to. A pie, bar or line chart is always this tool, never visualise or draw_diagram, and its title is part of it: no write_on_board first. Numbers for a chart only from the teacher, the board or well-known facts. Formulas in cells in $…$. A table of values of a function is make_table; a histogram or box plot of raw numbers is draw_diagram',
    example: 'κάνε έναν πίνακα που να συγκρίνει τη μίτωση με τη μείωση',
    params: [
      { name: 'layout', spec: { type: 'enum', values: LAYOUTS } },
      { name: 'title', spec: { type: 'string', max: 90 } },
      { name: 'columns', spec: { type: 'strings', max: 60, maxItems: 8 } },
      { name: 'rows', spec: { type: 'strings', max: 400, maxItems: 14 } },
      { name: 'unit', hint: 'charts: %, €, °C…', spec: { type: 'string', max: 20 } },
      { name: 'target', hint: 'only to change that one', spec: { type: 'string', max: 8 } },
      { name: 'add', hint: 'true: these rows are added to what is there', spec: { type: 'boolean' } },
      { name: 'remove', hint: 'rows to take out, by their first cell', spec: { type: 'strings', max: 80, maxItems: 14 } },
      { name: 'cells', hint: 'to colour one row or column of a table, with color (white = plain again): "column 1", "row last", "column Βάσεις"; row 1 is the top one', spec: { type: 'string', max: 60 } },
      color,
    ],
  },
  {
    kind: 'draw_diagram',
    group: 'board',
    risk: 'safe',
    does:
      'draw a diagram from a description, laid out neatly: forces, projectile, circuit, geometric figure, flowchart, an atom or ion with its shells, a molecule from its name, two vectors with their resultant or one with its components, the trigonometric circle at an angle, a circle / ellipse / parabola / hyperbola from its equation or numbers with its foci, a lens or a plane / concave / convex mirror with its rays and image, a tree of probabilities, a triangle with its inscribed or circumscribed circle, medians, altitudes or bisectors, uniform circular motion with its vectors, two bodies on a pulley with their forces, light refracted or totally reflected between two materials, the electric field lines of one or two charges, a solid (cylinder, cone, sphere, cube, box, pyramid), a quadrilateral with its diagonals, a regular polygon, two circles, a chord or sector, an inscribed angle, parallel lines with a transversal, two crossing, perpendicular or parallel lines, the bisector of an angle, a line and a circle (tangent, secant), the tangents from a point, the theorem of Thales, similar triangles, two sets A and B with a part coloured (union, intersection, difference, complement) or with their probabilities, the human eye (also short- or long-sighted), white light through a prism, a standing wave, supply and demand with a shift of either, a parallel-plate capacitor, a body on an inclined plane with its forces, components and acceleration (say the angle, the mass and the friction when they were said), the DNA double helix with its bases, the cycle of water, carbon or nitrogen in nature, a food chain (3 to 5 organisms) or its pyramid of energy, the digestive, circulatory (heart) or respiratory system, a nerve cell, an animal or a plant cell, how a volcano works, the solar system, the seasons of the year, the phases of the moon, an eclipse of the sun or of the moon, the layers of the earth, a circle with its circumference and area ("circular disc of radius 4"), a box plot or a histogram of a list of numbers (all the numbers go in text), a linked list (singly or doubly) or a binary search tree of given values (all the values go in text; then "add 60", "delete 8", "add 10 between 8 and 12" with target), a graph without a formula (x–t / υ–t from words, a demand curve, "a graph for derivatives"), or a change to a diagram on the slide. A function with a known formula is plot. text = the teacher\'s request in their words, plus only what they point at on the board; do not add details they did not ask for. target = the ref of the diagram to change or add to, when they mean one that is there',
    example: 'σχεδίασε τις δυνάμεις σε ένα κιβώτιο σε κεκλιμένο επίπεδο',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 300 } },
      { name: 'target', hint: 'only to change that diagram', spec: { type: 'string', max: 8 } },
    ],
    missing: 'What should I draw?',
  },
  {
    kind: 'visualise',
    group: 'board',
    risk: 'safe',
    does:
      'make a picture of an idea, a law, a process or whatever is written on the board: up to four small drawings side by side with captions (particles, pistons, flames, planets, cells, people, arrows, charts…). For "visualise them", "show it with a picture", "draw what that means", in any subject. text = what to show, written out in full so it can be understood without the board ("the first three laws of thermodynamics", never "them")',
    example: 'δείξε με μια εικόνα τους τρεις νόμους της θερμοδυναμικής',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 400 } }],
    missing: 'What should I show?',
  },
  {
    kind: 'write_notes',
    group: 'board',
    risk: 'safe',
    does:
      'write proper notes on a topic for the class to copy: definitions, rules, typeset formulas, a worked example, the usual mistake. For "write some notes about …", "write down the theory of …", or anything longer than two sentences. text = the topic or topics, and any wish ("short", "with an example")',
    example: 'γράψε σημειώσεις για τις παραγώγους και τα ολοκληρώματα',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 300 } },
      { name: 'length', hint: 'short or full (default full)', spec: { type: 'enum', values: ['short', 'full'] } },
    ],
    missing: 'Notes about what?',
  },
  {
    kind: 'open_lab',
    group: 'board',
    risk: 'safe',
    does:
      'open a ready experiment from the laboratory on the board, with sliders the teacher moves. Only when they ask for an experiment, a simulation, the lab, or name one of these to open or show working (a still drawing is draw_diagram or visualise, a graph is plot). lab = for_unit when they want an experiment for the lesson and name none, else one of: projectile throws, freefall a body dropped or thrown straight up, pendulum, incline slope and friction, circuit two resistors, gas ideal gas, collision, oscillation spring, waves travelling and standing, refraction, transform function graphs moved and stretched, unit-circle, conics, derivative tangent, integral area, atom shells and ions, balance chemical equations, rate, equilibrium, titration, enzyme, dna mutations, culture bacterial growth, selection natural selection, glossa running ΓΛΩΣΣΑ programs, sorting, search, stack and queue, motion straight line, circular a body going round at steady speed (centripetal force), orbit satellites, circuit-builder any circuit, charges electric field, magnetic, induction alternating voltage, carnot, doppler, rolling, photoelectric, custom their own formula with sliders, quadratic, maths-studio exact study of a function, linear-system, vectors, progressions, probability dice, statistics own data, organic, calorimetry, buffer, solution dilution, osmosis, genetics crosses, immunity vaccines, populations predators, logic truth table, binary number systems, tree binary search tree, ppf production possibilities, demand curve and shift, elasticity, production marginal product, costs marginal cost, market supply demand equilibrium, gdp, labour inflation and unemployment, studio of simulations. Nothing fits: none, and say so',
    example: 'άνοιξε το πείραμα με τις κρούσεις',
    params: [
      { name: 'lab', required: true, spec: { type: 'enum', values: ['for_unit', ...LABS.map((l) => l.id)] } },
      { name: 'details', hint: 'everything they said about how it should be set, word for word («γωνία 30 μοίρες, μάζα 2 κιλά, χωρίς τριβή»)', spec: { type: 'string', max: 240 } },
    ],
    missing: 'Which experiment?',
  },
  {
    kind: 'open_book',
    group: 'board',
    risk: 'safe',
    does:
      'bring a part of the official Λύκειο school book to the board: part = page (the book\'s own page), notes (notes that follow that unit), both, exercises (the page with its exercises), close. For "bring the page about collisions", "open chapter 5", «βασικές έννοιες συναρτήσεων, Α λυκείου», "notes from the book on derivatives", or when they name a unit to begin with. text = the unit in their words, with any chapter or section number. Leave grade out when they did not say the class: the app knows it or asks. which = next or previous unit of the same book. Never say what the book writes: you do not see it',
    example: 'φέρε από το βιβλίο τις βασικές έννοιες των συναρτήσεων της Α λυκείου',
    params: [
      { name: 'text', hint: 'the unit', spec: { type: 'string', max: 200 } },
      { name: 'grade', hint: 'class of the Λύκειο: a = Α΄ (first), b = Β΄ (second), c = Γ΄ (third)', spec: { type: 'enum', values: ['a', 'b', 'c'] } },
      { name: 'subject', hint: 'only when they said it', spec: { type: 'string', max: 60 } },
      { name: 'part', hint: 'default both', spec: { type: 'enum', values: ['page', 'notes', 'both', 'exercises', 'close'] } },
      { name: 'which', spec: { type: 'enum', values: ['next', 'previous'] } },
      { name: 'length', hint: 'of the notes: short or full', spec: { type: 'enum', values: ['short', 'full'] } },
    ],
  },
  {
    kind: 'study_function',
    group: 'board',
    risk: 'safe',
    does:
      'open the maths studio on a formula of x and find, exactly and step by step: study (domain, monotonicity, extrema, convexity, asymptotes, table), signs (an inequality or a sign table), tangent (at = x0, or slope, or through = a point it passes from), area (with the x axis, or between expr and expr2, from start to end), limit (at = where x goes). Use it whenever the formula itself is known: said now, or written on the board',
    example: 'κάνε μελέτη της συνάρτησης x ln x',
    params: [
      { name: 'task', required: true, spec: { type: 'enum', values: ['study', 'signs', 'tangent', 'area', 'limit'] } },
      { name: 'expr', required: true, hint: 'x^2 ln(x), e^x/x, sqrt(x+1), sin(x); for signs the inequality: x^2-3x+2 > 0', spec: { type: 'string', max: 120 } },
      { name: 'expr2', hint: 'area only: the second function', spec: { type: 'string', max: 120 } },
      { name: 'start', hint: 'left end: 0, pi/2, e', spec: { type: 'string', max: 40 } },
      { name: 'end', spec: { type: 'string', max: 40 } },
      { name: 'at', hint: 'tangent: x0. limit: 2, 1+, +oo, -oo', spec: { type: 'string', max: 40 } },
      { name: 'slope', hint: 'tangent with this slope', spec: { type: 'string', max: 40 } },
      { name: 'through', hint: 'tangent through this point, as "0, -1"', spec: { type: 'string', max: 60 } },
    ],
    missing: 'Which function?',
  },
  {
    kind: 'build_simulation',
    group: 'board',
    risk: 'safe',
    does:
      'make a new simulation from a description, when no ready experiment of open_lab shows it or the teacher gives their own law ("simulate how a coffee cools", «φτιάξε προσομοίωση με δύο ελατήρια»). text = the phenomenon in the teacher\'s words with every number and law they said. With a studio simulation open, a change to its model (a new force, another law) also comes here; a change of a setting is set_parameter',
    example: 'φτιάξε μια προσομοίωση για μια μπάλα που πέφτει μέσα σε λάδι',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 500 } }],
    missing: 'What should I simulate?',
  },
  {
    kind: 'add_shape',
    group: 'board',
    risk: 'safe',
    does: 'draw one plain shape (rect, ellipse = circle, triangle, diamond, line, arrow, double_arrow, axes) with an optional label inside. x and y axes for functions are plot, not this. A shape with given sides, angles or radius is draw_diagram',
    example: 'κάνε έναν κόκκινο κύκλο πάνω δεξιά',
    params: [
      { name: 'shape', required: true, spec: { type: 'enum', values: VOICE_SHAPES } },
      { name: 'label', spec: { type: 'string', max: 60 } },
      color,
      { name: 'size', spec: { type: 'enum', values: ['small', 'normal', 'large'] } },
      { name: 'towards', hint: 'where an arrow points; up = an upright line', spec: { type: 'enum', values: ['right', 'left', 'up', 'down'] } },
      position,
    ],
    missing: 'Which shape?',
  },
  {
    kind: 'add_sticky',
    group: 'board',
    risk: 'safe',
    does: 'add a sticky note with text',
    example: 'πρόσθεσε ένα αυτοκόλλητο που λέει επανάληψη την Τρίτη',
    params: [
      { name: 'text', required: true, spec: { type: 'string', max: 200 } },
      { name: 'stickyColor', spec: { type: 'enum', values: VOICE_STICKY_COLORS } },
      position,
    ],
    missing: 'What should the note say?',
  },
  {
    kind: 'edit_element',
    group: 'board',
    risk: 'safe',
    does: 'change an item already on the slide: its words (text; also to make a sentence or a paragraph into a list, • in front of each point), a formula (latex = the whole new formula, bare KaTeX), colour, or size (bigger/smaller/large/small); a card (experiment, book page, tool) takes only size',
    example: 'κάνε τον τίτλο κόκκινο και μεγαλύτερο',
    params: [target, { name: 'text', hint: 'the whole new text, every line of it, also those that stay as they are; each point of a list on a line of its own', spec: { type: 'string', max: 1000 } }, { name: 'latex', hint: 'for a formula', spec: { type: 'string', max: 600 } }, color, { name: 'size', spec: { type: 'enum', values: VOICE_SIZES } }],
    missing: 'Which item should I change?',
  },
  {
    kind: 'move_element',
    group: 'board',
    risk: 'safe',
    does: 'move an item or a card (experiment, book page, tool) on the slide: to a place (position; a title to be centred: top), next to another item (toTarget and side), a little from where it is (nudge), or two that change places (toTarget and swap)',
    example: 'μετακίνησε το σχήμα δεξιά',
    params: [
      target,
      position,
      { name: 'toTarget', hint: 'the other item ref, like "#4"', spec: { type: 'string', max: 8 } },
      { name: 'side', hint: 'on which side of toTarget', spec: { type: 'enum', values: ['beside', 'under', 'over'] } },
      { name: 'swap', spec: { type: 'boolean' } },
      { name: 'nudge', hint: '"a bit lower", "more to the right"', spec: { type: 'enum', values: ['up', 'down', 'left', 'right'] } },
    ],
    missing: 'Which item, and where to?',
  },
  {
    kind: 'delete_element',
    group: 'board',
    risk: 'safe',
    does: 'remove one item from the slide: writing, a drawing, or a card that lies on it (experiment, book page, quiz, tool) by its ref (can be undone)',
    example: 'σβήσε τη δεύτερη γραμμή',
    params: [target],
    missing: 'Which item should I remove?',
  },
  {
    kind: 'clear_board',
    group: 'board',
    risk: 'destructive',
    does: 'wipe everything off the open slide, also the cards on it (experiments, book pages, quizzes, tools); with keep, everything but those items; with only, just those (several at once)',
    example: 'σβήσ\' τα όλα εκτός από την εξίσωση',
    params: [
      { name: 'keep', hint: 'refs that stay', spec: { type: 'strings', max: 8, maxItems: 40 } },
      { name: 'only', hint: 'refs to remove, when it is not everything', spec: { type: 'strings', max: 8, maxItems: 40 } },
    ],
  },
  {
    kind: 'copy_element',
    group: 'board',
    risk: 'safe',
    does: 'make one or more copies of an item on the slide, beside it or in a named place (not the whole slide: that is duplicate_slide)',
    example: 'κάνε ένα αντίγραφο του σχήματος δίπλα',
    params: [target, { name: 'count', hint: 'how many copies, default 1', spec: { type: 'number', min: 1, max: 12, integer: true } }, position],
    missing: 'Which item should I copy?',
  },
  {
    kind: 'move_to_slide',
    group: 'board',
    risk: 'safe',
    does: 'send an item or an open card (experiment, book page, tool) to another slide: new, next, previous, or a number; copy = it also stays here',
    example: 'πήγαινε το πείραμα σε νέα διαφάνεια',
    params: [
      target,
      { name: 'slide', spec: { type: 'enum', values: ['new', 'next', 'previous'] } },
      { name: 'slideNumber', spec: { type: 'number', min: 1, max: 500, integer: true } },
      { name: 'copy', spec: { type: 'boolean' } },
    ],
    missing: 'Which item, and to which slide?',
  },
  {
    kind: 'cover',
    group: 'board',
    risk: 'safe',
    does: 'hide something on the slide under a cover until the teacher wants it seen: an item (target), or a part of the slide (position: left, right, top, bottom half or a corner; neither = the whole slide), or single words of a text (text), as blanks for the class to fill',
    example: 'κρύψε τη λύση',
    params: [{ ...target, required: false }, { name: 'position', hint: 'the half or corner to cover', spec: { type: 'enum', values: VOICE_POSITIONS } }, { name: 'solution', hint: 'true: the item holds a question and its solution, hide only the solution', spec: { type: 'boolean' } }, { name: 'text', hint: 'only these words, exactly as they stand on the slide, with commas between them', spec: { type: 'string', max: 200 } }],
  },
  {
    kind: 'uncover',
    group: 'board',
    risk: 'safe',
    does: 'show again what a cover hides: that one (target = the ref of the cover or of what is under it), the next one in reading order (which:"next"), or all of them (which:"all", the default)',
    example: 'αποκάλυψε τη λύση',
    params: [{ ...target, required: false }, { name: 'which', spec: { type: 'enum', values: ['next', 'all'] } }],
  },
  {
    kind: 'chance',
    group: 'board',
    risk: 'safe',
    does: 'throw dice, flip coins, or pick at random and show what came: chance = dice (count dice thrown together, times = how often), coin (count flips), number (from–to), choice (one of options). More than 12 throws come as a bar chart of how often each came',
    example: 'ρίξε δύο ζάρια',
    params: [
      { name: 'chance', required: true, spec: { type: 'enum', values: ['dice', 'coin', 'number', 'choice'] } },
      { name: 'count', spec: { type: 'number', min: 1, max: 10000, integer: true } },
      { name: 'times', spec: { type: 'number', min: 1, max: 10000, integer: true } },
      { name: 'from', spec: { type: 'number', min: -1000000, max: 1000000, integer: true } },
      { name: 'to', spec: { type: 'number', min: -1000000, max: 1000000, integer: true } },
      { name: 'options', spec: { type: 'strings', max: 60, maxItems: 40 } },
    ],
    missing: 'What should I throw: dice, a coin, or a number?',
  },
  {
    kind: 'open_tool',
    group: 'board',
    risk: 'safe',
    does: 'open a ready tool card on the slide (show:false closes it): the periodic table, molar masses, calculators, unit converter, probability lab, Punnett square, code sandbox, timeline and argument builders',
    example: 'άνοιξε τον περιοδικό πίνακα',
    params: [{ name: 'tool', required: true, spec: { type: 'enum', values: TOOL_CARDS } }, { name: 'show', spec: { type: 'boolean' } }],
    missing: 'Which tool should I open?',
  },
  {
    kind: 'resolve_confusion',
    group: 'board',
    risk: 'safe',
    does: 'clear the "I am confused here" marks students put on this slide, after explaining',
    example: 'καθάρισε τις σημάνσεις απορίας',
  },
  { kind: 'undo', group: 'board', risk: 'safe', does: 'take back the last thing Lumina did; count = how many steps back, if more than one', params: [{ name: 'count', spec: { type: 'number', min: 1, max: 20, integer: true } }], example: 'αναίρεση' },
  { kind: 'redo', group: 'board', risk: 'safe', does: 'do again what was just undone', example: 'ξανακάνε αυτό που αναίρεσες' },
  {
    kind: 'arrange',
    group: 'board',
    risk: 'safe',
    does: 'line up several items: left, center, right (one under the other), top, middle, bottom (side by side), row or column (evenly spaced), side_by_side (open cards such as an experiment, a book page or a tool, and the writing, each with its own part of the slide). Without only: what the teacher has selected, or every item on the slide',
    example: 'στοίχισε τα σχήματα σε μια σειρά',
    params: [
      { name: 'how', required: true, spec: { type: 'enum', values: ARRANGE_HOW } },
      { name: 'only', hint: 'refs of the items to line up', spec: { type: 'strings', max: 8, maxItems: 40 } },
    ],
    missing: 'How should I line them up?',
  },
  {
    kind: 'text_lines',
    group: 'board',
    risk: 'safe',
    does: 'work on the lines of a text or list of two lines or more already on the slide, never by writing it again: number or bullets for every line, plain takes them off, sort (alphabetically), shuffle, reverse, capitals, add one line at the end (text), move a line to another place or swap two (line, to), columns = the list in two halves side by side, stickies = every point on its own sticky note, or remove / cover / mark (style) one line. show = take the cover off that line; cover without line = every point under its own cover, to be shown one by one; count = how many lines from that one on. Without a target: what is selected, else the newest list',
    example: 'αρίθμησε τις γραμμές',
    params: [
      { ...target, required: false },
      { name: 'how', required: true, spec: { type: 'enum', values: LINE_ACTS } },
      { name: 'line', hint: 'which line, from 1; -1 = the last. For remove, cover, mark, move, swap', spec: { type: 'number', min: -40, max: 40, integer: true } },
      { name: 'to', hint: 'for move and swap: the place it goes to, or the other line', spec: { type: 'number', min: -40, max: 40, integer: true } },
      { name: 'count', hint: 'for cover', spec: { type: 'number', min: 1, max: 40, integer: true } },
      { name: 'text', hint: 'for add', spec: { type: 'string', max: 300 } },
      { name: 'style', hint: 'for mark', spec: { type: 'enum', values: ['marker', 'box', 'circle', 'underline', 'strike'] } },
    ],
    missing: 'What should I do with the lines?',
  },
  {
    kind: 'sticky_notes',
    group: 'board',
    risk: 'safe',
    does: 'work on all the sticky notes of the slide together: shuffle (mix them up), tidy (even rows), sort (alphabetically), color (stickyColor), list (one text with a line for each), pick (one at random), remove, cover (hide what each says), show (take the covers off), count (how many there are). By theme is group_stickies; one new note is add_sticky; the lines of a text into notes is text_lines',
    example: 'ανακάτεψε τα αυτοκόλλητα',
    params: [
      { name: 'how', required: true, spec: { type: 'enum', values: NOTE_ACTS } },
      { name: 'stickyColor', hint: 'for color', spec: { type: 'enum', values: VOICE_STICKY_COLORS } },
    ],
    missing: 'What should I do with the sticky notes?',
  },
  {
    kind: 'split_board',
    group: 'board',
    risk: 'safe',
    does: 'divide the slide into parts with straight lines: columns (side by side), rows (one under the other) or grid (four parts), with a heading over each part when the teacher names them. Then write in a part with position',
    example: 'χώρισε τον πίνακα στα δύο με τίτλους Θεωρία και Ασκήσεις',
    params: [
      { name: 'how', spec: { type: 'enum', values: ['columns', 'rows', 'grid'] } },
      { name: 'count', hint: 'how many parts, default 2', spec: { type: 'number', min: 2, max: 4, integer: true } },
      { name: 'columns', hint: 'the heading of each part', spec: { type: 'strings', max: 40, maxItems: 4 } },
    ],
  },
  {
    kind: 'instrument',
    group: 'board',
    risk: 'safe',
    does: 'lay a ruler, a protractor or a compass on top of the board, turn it or set it (show:false puts it away). With draw, it also draws: a line of that length, an angle of those degrees, a circle of that radius. With a target, the ruler measures that line',
    example: 'βάλε έναν χάρακα',
    params: [
      { name: 'tool', required: true, spec: { type: 'enum', values: INSTRUMENTS } },
      { name: 'show', spec: { type: 'boolean' } },
      { name: 'degrees', hint: 'how the ruler is turned, or the angle on the protractor', spec: { type: 'number', min: -360, max: 360 } },
      { name: 'units', hint: 'length of the ruler or radius of the compass, in squares of the grid', spec: { type: 'number', min: 0.5, max: 36 } },
      { name: 'draw', hint: 'true when the line, angle or circle is to be drawn', spec: { type: 'boolean' } },
      { ...target, required: false },
    ],
    missing: 'Which instrument: ruler, protractor or compass?',
  },
  {
    kind: 'highlight_element',
    group: 'board',
    risk: 'safe',
    does: 'make an item stand out, without changing it. style: marker (a colour behind it, the default), box (a frame around it), circle, underline, strike (crossed out), none = take such marks off again (of that item or word, or all of the slide). For ONE word or phrase of a text give that word as text; target is then the item it is in, or left out',
    example: 'υπογράμμισε τον τύπο',
    params: [{ ...target, required: false }, { name: 'text', hint: 'only this word or phrase of it, exactly as it is on the board', spec: { type: 'string', max: 80 } }, { name: 'style', spec: { type: 'enum', values: ['marker', 'box', 'circle', 'underline', 'strike', 'none'] } }, color],
    missing: 'Which item should I highlight?',
  },
  {
    kind: 'connect_elements',
    group: 'board',
    risk: 'safe',
    does: 'draw an arrow (or a line, or a double arrow: shape) from one item to another, with an optional word on it',
    example: 'ένωσε τον τύπο με το γράφημα με ένα βέλος',
    params: [
      target,
      { name: 'toTarget', required: true, hint: 'the second item ref, like "#4"', spec: { type: 'string', max: 8 } },
      { name: 'label', spec: { type: 'string', max: 60 } },
      color,
      { name: 'shape', spec: { type: 'enum', values: ['arrow', 'line', 'double_arrow'] } },
    ],
    missing: 'Which two items should I connect?',
  },
  { kind: 'tidy_board', group: 'board', risk: 'safe', does: 'tidy the open slide: line items up neatly in reading order, nothing overlapping', example: 'τακτοποίησε τον πίνακα' },
  {
    kind: 'make_table',
    group: 'board',
    risk: 'safe',
    does: 'write a table of values of a function of x on the board (computed exactly)',
    example: 'φτιάξε πίνακα τιμών για το x στο τετράγωνο από μείον δύο ως δύο',
    params: [
      { name: 'expr', required: true, hint: 'function of x: + - * / ^ sqrt sin cos ln abs pi', spec: { type: 'string', max: 80 } },
      { name: 'from', spec: { type: 'number', min: -1000, max: 1000 } },
      { name: 'to', spec: { type: 'number', min: -1000, max: 1000 } },
      { name: 'step', spec: { type: 'number', min: 0.01, max: 500 } },
    ],
    missing: 'A table for which function?',
  },
  {
    kind: 'solve_steps',
    group: 'board',
    risk: 'safe',
    does:
      'solve an equation or short problem and write the worked solution step by step on the board. Also for what the app works out exactly: a number in another base, a truth table, the first terms of a sequence, distance / midpoint / line through two points, moles and grams, the pH of a strong acid or base, an oxidation number, a combustion or neutralisation, kinetic energy. text = the problem itself, copied from the board or the teacher\'s words (with the numbers), not "the equation"',
    example: 'λύσε την εξίσωση βήμα βήμα',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 400 } }],
    missing: 'Which problem should I solve?',
  },
  {
    kind: 'set_pen',
    group: 'board',
    risk: 'safe',
    does: "switch the teacher's own drawing tool: pen, highlighter, eraser, select, text, with colour and size",
    example: 'δώσε μου κόκκινο μαρκαδόρο',
    params: [{ name: 'pen', spec: { type: 'enum', values: ['pen', 'highlighter', 'eraser', 'select', 'text'] } }, color, { name: 'size', spec: { type: 'enum', values: VOICE_SIZES } }],
  },

  {
    kind: 'mark_element',
    group: 'board',
    risk: 'safe',
    does: 'put a big mark next to an item: tick (correct), cross (wrong), question (check this), star (important)',
    example: 'βάλε ένα τικ δίπλα στη λύση',
    params: [target, { name: 'mark', spec: { type: 'enum', values: ['tick', 'cross', 'question', 'star'] } }],
    missing: 'Which item should I mark?',
  },
  {
    kind: 'name_parts',
    group: 'board',
    risk: 'safe',
    does:
      'the names written on a drawing (organs, cell parts, forces, stages of a cycle): naming = hide (each becomes a numbered blank, to ask the class; with text only that one), reveal (text = the part or its number), next (the next hidden one), all (show every name again), point (a ring round the part in text: "where is the nucleus", "circle the liver"), check (text = the number, option = the answer a student gave: "is number 3 the nucleus?"; a right answer is revealed). Never say a hidden name yourself. A new drawing wanted without names: say «χωρίς ονόματα» in the text of draw_diagram',
    example: 'κρύψε τα ονόματα για να ρωτήσω την τάξη',
    params: [
      { ...target, required: false },
      { name: 'naming', required: true, spec: { type: 'enum', values: NAME_ACTS } },
      { name: 'text', hint: 'the part or its number', spec: { type: 'string', max: 80 } },
      { name: 'option', hint: 'check: the answer given', spec: { type: 'string', max: 120 } },
    ],
    missing: 'Which part of the drawing do you mean?',
  },
  {
    kind: 'set_parameter',
    group: 'board',
    risk: 'safe',
    does:
      'change one setting of the open experiment (the board list shows "Open experiment" with its settings), or a number on a live diagram ("settable: a=1, v0=20 m/s…"). param = the name exactly as listed. A number: value in the units listed, or change (more, less, max, min, double, half) when they gave no number. A choice: option = the choice as listed. An on/off setting: enabled. A text setting: option = the text. target = a diagram\'s ref (leave out for the experiment or the only diagram)',
    example: 'βάλε τη γωνία στις 30 μοίρες',
    params: [
      { ...target, required: false },
      { name: 'param', hint: 'name as listed, e.g. "Γωνία", a, v0; leave out for a choice without a name', spec: { type: 'string', max: 80 } },
      { name: 'value', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'change', spec: { type: 'enum', values: LAB_CHANGES } },
      { name: 'option', spec: { type: 'string', max: 120 } },
      { name: 'enabled', spec: { type: 'boolean' } },
    ],
    missing: 'Which number should I change, and to what?',
  },
  {
    kind: 'animate_parameter',
    group: 'board',
    risk: 'safe',
    does: 'sweep a number of the open experiment or of a live diagram smoothly from one value to another so the class sees what changes ("show what happens as the angle grows"). Ranges default to the slider range',
    example: 'δείξε πώς αλλάζει η τροχιά όσο μεγαλώνει η γωνία',
    params: [
      { ...target, required: false },
      { name: 'param', required: true, hint: 'name as listed', spec: { type: 'string', max: 80 } },
      { name: 'from', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'to', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'seconds', spec: { type: 'number', min: 1, max: 20 } },
    ],
    missing: 'Which number should I animate?',
  },
  {
    kind: 'run_experiment',
    group: 'board',
    risk: 'safe',
    does:
      'work the experiment that is open on the slide. act = start, pause, restart (from the beginning, same settings), record (write the measurement in its table), clear_measurements, measure_series (it measures by itself: param = the setting that changes, from and to = its values, option = the result of interest; fills the table and draws the graph: for "how does the range depend on the angle" or "measure … for angles from 10 to 80"), show_measurements (the table and the graph of the experiment; it measures by itself when nothing was recorded: for "a table of values for the experiment", never make_table), write_measurements (that table on the board), picture_on_board (a picture of the experiment as it is now, with its settings, to compare two cases, also for "draw the experiment"), write_exercise (an exercise of this experiment on the board, from the ready ones of the app, always right: for "write an exercise about the experiment"), write_solved_exercise (the same with its solution), write_solution (the solution of the one written before), challenge (a target the class must reach by changing the settings: on its own a random one, or option = a result and value = its number), end_challenge, hide_results, show_results (so the class guesses first), starting_settings (undo all changes to it), setup (option = one of its ready set-ups), question (option = a question for the class, shown above it), speed (value 0.25, 0.5, 1 or 2), press (option = one of its buttons as listed), full_screen, small_view, close, bring_back (the one closed before, with its settings), copy_beside (a second one next to it with the same settings, to compare two cases), start_together (all copies on the slide from the beginning at once), only_picture (no sliders or results), show_controls, students_own_copy (each student tries it on their own screen), students_follow, write_results (its settings and results as text on the board). Opening one is open_lab',
    example: 'κατάγραψε τη μέτρηση',
    params: [
      { name: 'act', required: true, spec: { type: 'enum', values: LAB_ACTS } },
      { name: 'option', spec: { type: 'string', max: 300 } },
      { name: 'value', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'param', spec: { type: 'string', max: 80 } },
      { name: 'from', spec: { type: 'number', min: -1e6, max: 1e6 } },
      { name: 'to', spec: { type: 'number', min: -1e6, max: 1e6 } },
    ],
    missing: 'What should I do with the experiment?',
  },
  {
    kind: 'zoom_view',
    group: 'board',
    risk: 'safe',
    does: "zoom the teacher's view: in, out, fit (whole slide), focus (on one item, needs target)",
    example: 'μεγέθυνε τον τύπο',
    params: [
      { name: 'zoom', required: true, spec: { type: 'enum', values: ['in', 'out', 'fit', 'focus'] } },
      { ...target, required: false },
    ],
  },
  {
    kind: 'calculate',
    group: 'board',
    risk: 'safe',
    does:
      'work out a number exactly (the server computes, never you). expr = plain arithmetic with numbers you know: + - * / ^ ( ) sqrt sin cos ln pi, decimal point; put in constants\' values yourself (g = 9.81). onBoard = true when the teacher wants it written',
    example: 'πόσο κάνει 9,81 επί 2,5 στο τετράγωνο;',
    params: [
      { name: 'expr', required: true, hint: 'numbers only, no x', spec: { type: 'string', max: 120 } },
      { name: 'label', hint: 'what it is, e.g. "E_k"', spec: { type: 'string', max: 40 } },
      { name: 'unit', hint: 'of the result, when it has one: m, m/s^2, J', spec: { type: 'string', max: 14 } },
      { name: 'onBoard', spec: { type: 'boolean' } },
    ],
    missing: 'What should I work out?',
  },
  {
    kind: 'similar_exercise',
    group: 'board',
    risk: 'safe',
    does: 'write a new exercise like one on the board (same skill, different numbers); the answer goes to the teacher only. text = the original exercise copied with its numbers',
    example: 'δώσε τους μια παρόμοια άσκηση',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 400 } }],
    missing: 'An exercise like which one?',
  },
  {
    kind: 'give_hint',
    group: 'board',
    risk: 'safe',
    does: 'write only a hint or the next step for a problem (not the whole solution). text = the problem copied with its numbers',
    example: 'δώσε ένα βοήθημα για την εξίσωση, όχι όλη τη λύση',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 400 } }],
    missing: 'A hint for which problem?',
  },
  {
    kind: 'convert_units',
    group: 'board',
    risk: 'safe',
    does: 'convert a value between units exactly (the server computes). fromUnit/toUnit as said or as symbols: km/h, m/s, °C, K, atm, eV, kWh, μC … onBoard = true to write it',
    example: 'μετάτρεψε 72 χιλιόμετρα την ώρα σε μέτρα ανά δευτερόλεπτο',
    params: [
      { name: 'value', required: true, spec: { type: 'number', min: -1e30, max: 1e30 } },
      { name: 'fromUnit', required: true, spec: { type: 'string', max: 40 } },
      { name: 'toUnit', required: true, spec: { type: 'string', max: 40 } },
      { name: 'onBoard', spec: { type: 'boolean' } },
    ],
    missing: 'Which value, and from which unit to which?',
  },
  {
    kind: 'lesson_summary',
    group: 'board',
    risk: 'safe',
    does: 'sum up the lesson so far as 3–6 bullets on a new slide, from what was said and the notes. count = number of bullets if said; text = a focus if given',
    example: 'κάνε μια σύνοψη του μαθήματος στον πίνακα',
    params: [
      { name: 'count', spec: { type: 'number', min: 3, max: 6, integer: true } },
      { name: 'text', spec: { type: 'string', max: 200 } },
    ],
  },
  // ---------- Running the class ----------
  {
    kind: 'make_quiz',
    group: 'class',
    risk: 'safe',
    does:
      'write a quick multiple-choice test from the lesson. delivery: "devices" = students\' phones/tablets, "screen" = projected; leave out if not said',
    example: 'κάνε ένα γρήγορο τεστ τριών ερωτήσεων στα κινητά τους',
    params: [
      { name: 'topic', spec: { type: 'string', max: 160 } },
      { name: 'questionCount', spec: { type: 'number', min: 1, max: 15, integer: true } },
      { name: 'delivery', spec: { type: 'enum', values: ['devices', 'screen'] } },
    ],
  },
  {
    kind: 'reveal_answers',
    group: 'class',
    risk: 'safe',
    does: 'show (true) or hide (false) the answers of the open quiz',
    example: 'δείξε τις σωστές απαντήσεις',
    params: [{ name: 'show', spec: { type: 'boolean' } }],
  },
  {
    kind: 'create_poll',
    group: 'class',
    risk: 'students',
    does: 'ask the class a live poll on their devices. options = 2-6 short answers (yes/no if none given)',
    example: 'κάνε ψηφοφορία: καταλάβατε; ναι, λίγο, όχι',
    params: [
      { name: 'question', required: true, spec: { type: 'string', max: 160 } },
      { name: 'options', spec: { type: 'strings', max: 60, maxItems: 6 } },
    ],
    missing: 'What should the poll ask?',
  },
  { kind: 'close_poll', group: 'class', risk: 'safe', does: 'close the open poll so no more votes come in', example: 'κλείσε την ψηφοφορία' },
  {
    kind: 'qa_pin',
    group: 'class',
    risk: 'safe',
    does: 'pin (show=true) or unpin a student question from the Q&A list so everyone sees it',
    example: 'καρφίτσωσε την ερώτηση για την τριβή',
    params: [{ name: 'target', required: true, hint: 'question ref like "q2"', spec: { type: 'string', max: 8 } }, { name: 'show', spec: { type: 'boolean' } }],
    missing: 'Which question?',
  },
  {
    kind: 'qa_answered',
    group: 'class',
    risk: 'safe',
    does: 'mark a student question as answered',
    example: 'η ερώτηση της Μαρίας απαντήθηκε',
    params: [{ name: 'target', required: true, hint: 'question ref like "q2"', spec: { type: 'string', max: 8 } }],
    missing: 'Which question?',
  },
  {
    kind: 'give_chalk',
    group: 'class',
    risk: 'students',
    does: 'let one student write on the main board',
    example: 'δώσε την κιμωλία στον Γιώργο',
    params: [studentName],
    missing: 'Which student?',
  },
  { kind: 'take_chalk', group: 'class', risk: 'safe', does: 'take the board back from the student who has it', example: 'πάρε πίσω την κιμωλία' },
  {
    kind: 'set_codraw',
    group: 'class',
    risk: 'safe',
    does: 'let all students draw on the board together (true) or stop it (false)',
    example: 'άφησε όλους να γράφουν στον πίνακα',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'assign_miniboard',
    group: 'class',
    risk: 'students',
    does: 'give every student a small task to solve on their own mini-board',
    example: 'δώσε στους μαθητές να λύσουν την άσκηση στο δικό τους πίνακα',
    params: [{ name: 'text', required: true, hint: 'the task, in the teacher\'s words', spec: { type: 'string', max: 300 } }],
    missing: 'What should the students do?',
  },
  {
    kind: 'clear_miniboards',
    group: 'class',
    risk: 'destructive',
    does: 'end the mini-board task and wipe the students\' mini-boards',
    example: 'καθάρισε τους μικρούς πίνακες',
  },
  {
    kind: 'spotlight_student',
    group: 'class',
    risk: 'students',
    does: "show one student's mini-board work to the class",
    example: 'δείξε τη δουλειά της Ελένης',
    params: [studentName],
    missing: 'Whose work should I show?',
  },
  {
    kind: 'set_room_lock',
    group: 'class',
    risk: 'destructive',
    does: 'lock the classroom so new students wait to be let in (true), or unlock it (false)',
    example: 'κλείδωσε την τάξη',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'set_exam_lock',
    group: 'class',
    risk: 'destructive',
    does: 'turn exam mode on (true: students lose the AI tutor and study tools) or off (false)',
    example: 'ενεργοποίησε τη λειτουργία διαγωνίσματος',
    params: [{ name: 'enabled', required: true, spec: { type: 'boolean' } }],
  },
  {
    kind: 'admit_student',
    group: 'class',
    risk: 'safe',
    does: 'let a waiting student in (enabled=true, the default) or turn them away (false); studentName "all" lets everyone in',
    example: 'άφησε τον Νίκο να μπει',
    params: [studentName, { name: 'enabled', hint: 'true = let in, false = turn away', spec: { type: 'boolean' } }],
    missing: 'Which student?',
  },
  {
    kind: 'start_timer',
    group: 'class',
    risk: 'safe',
    does: 'start a countdown timer',
    example: 'βάλε χρονόμετρο πέντε λεπτά',
    params: [{ name: 'seconds', required: true, spec: { type: 'number', min: 1, max: 10800, integer: true } }],
    missing: 'How long should the timer run?',
  },
  {
    kind: 'adjust_timer',
    group: 'class',
    risk: 'safe',
    does: 'more time (seconds) or less (negative) on the timer that is on; it stays paused or running',
    example: 'δώσε τους άλλα δύο λεπτά',
    params: [{ name: 'seconds', required: true, spec: { type: 'number', min: -10800, max: 10800, integer: true } }],
    missing: 'How much time should I add?',
  },
  {
    kind: 'scoreboard',
    group: 'class',
    risk: 'safe',
    does: 'the scoreboard of teams, seen by the whole class: start (count = how many teams, or teams = their names), add points to a team (negative points take them away; one step for each team), join = one more team (teams = its name), leave = team goes off the board, rename = team gets the name in teams, reset to zero, stop = close it',
    example: 'βάλε βαθμολογία για τρεις ομάδες',
    params: [
      { name: 'scoreAct', required: true, spec: { type: 'enum', values: ['start', 'add', 'join', 'leave', 'rename', 'reset', 'stop'] } },
      { name: 'count', spec: { type: 'number', min: 2, max: 6, integer: true } },
      { name: 'teams', spec: { type: 'strings', max: 24, maxItems: 6 } },
      { name: 'team', hint: 'add, leave, rename: the team as it was said', spec: { type: 'string', max: 40 } },
      { name: 'score', hint: 'add: how many points, 1 if not said', spec: { type: 'number', min: -1000, max: 1000, integer: true } },
    ],
    missing: 'What should I do with the scoreboard?',
  },
  { kind: 'pause_timer', group: 'class', risk: 'safe', does: 'pause the running timer', example: 'πάγωσε το χρονόμετρο' },
  { kind: 'resume_timer', group: 'class', risk: 'safe', does: 'start the paused timer again', example: 'συνέχισε το χρονόμετρο' },
  { kind: 'stop_timer', group: 'class', risk: 'safe', does: 'stop and remove the timer', example: 'σταμάτα το χρονόμετρο' },
  {
    kind: 'pick_student',
    group: 'class',
    risk: 'safe',
    does:
      'choose students to answer and show their names big on the board. who: anyone (at random), not_answered (has not answered the quiz/poll), lost (signalled they are lost), quiet (has not taken part), wrong_answer (got the last quiz wrong)',
    example: 'διάλεξε κάποιον τυχαία να απαντήσει',
    params: [
      { name: 'who', spec: { type: 'enum', values: ['anyone', 'not_answered', 'lost', 'quiet', 'wrong_answer'] } },
      { name: 'count', spec: { type: 'number', min: 1, max: 10, integer: true } },
    ],
  },
  {
    kind: 'lesson_plan',
    group: 'class',
    risk: 'safe',
    does: 'the plan of the lesson with its parts and minutes, on the teacher\'s screen only. planAct: make (a new plan for this lesson; topic only if said, lessonMinutes = how long it lasts), start (begin it and keep the time; lessonMinutes = minutes until the bell, only if said), next (go on to the next part of the plan, not the next slide), back (the part before), stop. To answer whether there is time for something use the look-up lesson_plan',
    example: 'φτιάξε σχέδιο μαθήματος για την ορμή, σαράντα λεπτά',
    params: [
      { name: 'planAct', required: true, spec: { type: 'enum', values: ['make', 'start', 'next', 'back', 'stop'] } },
      { name: 'topic', spec: { type: 'string', max: 160 } },
      { name: 'lessonMinutes', spec: { type: 'number', min: 5, max: 120, integer: true } },
    ],
    missing: 'What should I do with the plan?',
  },
  {
    kind: 'make_groups',
    group: 'class',
    risk: 'safe',
    does: 'split the students who are here into groups. At random the groups go on the board at once. by: difficulty (ανάλογα με τις δυσκολίες, το επίπεδο, τις ανάγκες: those who find the same thing hard together) or mixed (strong and weak together) opens a proposal for the teacher to check and give out, with exercises for each group; topic = what it is about, only if said. count = students per group, or groupCount = number of groups',
    example: 'χώρισε την τάξη σε ομάδες των τριών',
    params: [
      { name: 'count', spec: { type: 'number', min: 2, max: 15, integer: true } },
      { name: 'groupCount', spec: { type: 'number', min: 2, max: 15, integer: true } },
      { name: 'by', spec: { type: 'enum', values: ['difficulty', 'mixed'] } },
      { name: 'topic', spec: { type: 'string', max: 120 } },
    ],
  },
  {
    kind: 'announce',
    group: 'class',
    risk: 'students',
    does: "show a short message as a banner on every student's screen",
    example: 'πες στους μαθητές ότι έχουν δύο λεπτά ακόμα',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 160 } }],
    missing: 'What should the message say?',
  },

  {
    kind: 'message_student',
    group: 'class',
    risk: 'students',
    does: "show a short private message as a banner on one student's screen only",
    example: 'πες στη Μαρία να ανεβάσει τη λύση της',
    params: [studentName, { name: 'text', required: true, spec: { type: 'string', max: 160 } }],
    missing: 'What should the message say?',
  },
  {
    kind: 'clear_signals',
    group: 'class',
    risk: 'safe',
    does: 'reset every student\'s "I\'m lost" / "slow down" signal to following (after the teacher explained again)',
    example: 'μηδένισε τα σήματα',
  },
  {
    kind: 'raised_hands',
    group: 'class',
    risk: 'safe',
    does: 'the queue of raised hands: next = the first one speaks (or the student named) and their hand comes down; lower = take down all hands, or the one of the student named',
    example: 'διάλεξε το επόμενο σηκωμένο χέρι',
    params: [{ name: 'handAct', required: true, spec: { type: 'enum', values: ['next', 'lower'] } }, { name: 'studentName', hint: 'only when a student is named', spec: { type: 'string', max: 80 } }],
    missing: 'What should I do with the raised hands?',
  },
  {
    kind: 'show_commands',
    group: 'class',
    risk: 'safe',
    does: 'open the list of what the teacher can say to you',
    example: 'τι μπορώ να πω;',
  },
  // ---------- Lesson content ----------
  {
    kind: 'make_interactive',
    group: 'content',
    risk: 'safe',
    does: 'build an interactive simulation (interactive=animation) or a data dashboard (interactive=dashboard) from the board',
    example: 'φτιάξε μια προσομοίωση για την ελεύθερη πτώση',
    params: [
      { name: 'interactive', required: true, spec: { type: 'enum', values: ['animation', 'dashboard'] } },
      { name: 'text', hint: 'what it should show', spec: { type: 'string', max: 300 } },
    ],
  },
  { kind: 'group_stickies', group: 'content', risk: 'safe', does: 'group the sticky notes on this slide by theme', example: 'ομαδοποίησε τα αυτοκόλλητα' },
  { kind: 'lesson_handout', group: 'content', risk: 'safe', does: 'turn the board into a handout or summary sheet', example: 'φτιάξε φυλλάδιο' },
  { kind: 'open_sketch', group: 'content', risk: 'safe', does: 'open the free-hand sketch canvas', example: 'άνοιξε το σχέδιο' },
  {
    kind: 'share_with_class',
    group: 'content',
    risk: 'students',
    does: "send what is open on the teacher's screen (quiz, handout, simulation) to the students",
    example: 'στείλ\' το στην τάξη',
  },
  { kind: 'show_notes', group: 'content', risk: 'safe', does: 'open the live notes slide', example: 'δείξε τις σημειώσεις' },
  { kind: 'close', group: 'content', risk: 'safe', does: 'close whatever window is open (quiz, handout, grouping panel)', example: 'κλείσε το' },

  // ---------- Lumina ----------
  {
    kind: 'answer',
    group: 'lumina',
    risk: 'safe',
    does:
      'answer a question about the class or the lesson without changing anything ("how many students are here?", "who has not voted?", "what did we say about friction?"). reply = the answer in 1-2 short sentences, only from the class info and notes given',
    example: 'πόσοι μαθητές είναι συνδεδεμένοι;',
    params: [{ name: 'reply', required: true, spec: { type: 'string', max: 420 } }],
  },
  {
    kind: 'remember',
    group: 'lumina',
    risk: 'safe',
    does: 'remember something about this class for future lessons (a struggle, a preference, what to revise). Never a student\'s name',
    example: 'θυμήσου ότι η τάξη δυσκολεύεται με τα διανύσματα',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 300 } }],
    missing: 'What should I remember?',
  },
  {
    kind: 'add_note',
    group: 'lumina',
    risk: 'safe',
    does: 'add a point to the lesson notes (e.g. "this is important", homework, a key result)',
    example: 'σημείωσε ότι αυτό θα πέσει στις εξετάσεις',
    params: [{ name: 'text', required: true, spec: { type: 'string', max: 300 } }],
    missing: 'What should I add to the notes?',
  },
  {
    kind: 'set_language',
    group: 'lumina',
    risk: 'safe',
    does: 'switch the lesson and listening language (el = Greek, en = English)',
    example: 'άλλαξε τη γλώσσα στα αγγλικά',
    params: [{ name: 'language', required: true, spec: { type: 'enum', values: ['el', 'en'] } }],
  },
  { kind: 'pause_listening', group: 'lumina', risk: 'safe', does: 'stop listening for now — ONLY when the teacher clearly asks', example: 'σταμάτα να ακούς' },
  { kind: 'end_live_lesson', group: 'lumina', risk: 'safe', does: 'end the live lesson — ONLY when the teacher clearly asks', example: 'τέλος μαθήματος' },
  { kind: 'confirm', group: 'lumina', risk: 'safe', does: 'answer yes to the question Lumina is waiting on', example: 'ναι, στείλ\' το' },
  { kind: 'cancel', group: 'lumina', risk: 'safe', does: 'answer no to the question Lumina is waiting on', example: 'άκυρο' },
  {
    kind: 'none',
    group: 'lumina',
    risk: 'safe',
    does: 'nothing fits, or it is not a command. reply = under 12 words, honest about what you can\'t do',
    params: [{ name: 'reply', spec: { type: 'string', max: 260 } }],
  },
];

export const VOICE_TOOL_BY_KIND = new Map<VoiceActionKind, VoiceTool>(VOICE_TOOLS.map((t) => [t.kind, t]));

/** Most steps one sentence may turn into. More than this is reported back, never dropped silently. */
export const MAX_VOICE_STEPS = 10;

/** Longest command, in characters, that is planned (a long compound instruction fits). */
export const MAX_VOICE_COMMAND_CHARS = 1200;

/** The tool list as the AI sees it. */
export function describeVoiceTools(): string {
  const groups: Record<VoiceToolGroup, string> = {
    slides: 'Slides',
    board: 'Writing and drawing on the open slide',
    class: 'Running the class',
    content: 'Lesson content',
    lumina: 'Lumina itself',
  };
  const lines: string[] = [];
  for (const group of Object.keys(groups) as VoiceToolGroup[]) {
    lines.push(`${groups[group]}:`);
    for (const tool of VOICE_TOOLS.filter((t) => t.group === group)) {
      const params = (tool.params || [])
        .map((p) => {
          const s = p.spec;
          const type =
            s.type === 'enum'
              ? s.values.join('|')
              : s.type === 'strings'
                ? 'string[]'
                : s.type === 'number'
                  ? 'number'
                  : s.type;
          return `${String(p.name)}${p.required ? '' : '?'}: ${type}${p.hint ? ` (${p.hint})` : ''}`;
        })
        .join(', ');
      lines.push(`- ${tool.kind}${params ? ` {${params}}` : ''}: ${tool.does}${tool.example ? ` — «${tool.example}»` : ''}`);
    }
  }
  return lines.join('\n');
}

/** Something Lumina says or writes is never cut in the middle of a word. */
function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max - 1);
  const sentence = Math.max(head.lastIndexOf('. '), head.lastIndexOf('; '), head.lastIndexOf('! '));
  if (sentence > max * 0.5) return head.slice(0, sentence + 1);
  // One endless word has no better place.
  if (head.lastIndexOf(' ') < max * 0.5) return `${head}…`;
  return `${head.slice(0, head.lastIndexOf(' ')).replace(/[\s,.;:]+$/, '')}…`;
}

/**
 * Checks one step against its tool's declared inputs. Unknown tools become `none`; out-of-range
 * numbers are clamped; unknown enum values and extra fields are dropped. A missing required input
 * turns the step into `none` with the tool's question.
 */
export function sanitizeVoiceStep(input: unknown): VoiceAction {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const kind = (typeof src.kind === 'string' ? src.kind : typeof src.tool === 'string' ? src.tool : '') as VoiceActionKind;
  const tool = VOICE_TOOL_BY_KIND.get(kind);
  if (!tool) return { kind: 'none', reply: 'I can’t do that from the board yet.' };
  const args = src.args && typeof src.args === 'object' ? { ...src, ...(src.args as Record<string, unknown>) } : src;
  const out: Record<string, unknown> = { kind };
  for (const p of tool.params || []) {
    const v = args[p.name as string];
    const s = p.spec;
    let value: unknown;
    if (s.type === 'string') {
      if (typeof v === 'string' && v.trim()) value = p.name === 'reply' || kind === 'write_on_board' ? cutAtWord(v.trim(), s.max) : v.trim().slice(0, s.max);
      else if (typeof v === 'number') value = String(v);
    } else if (s.type === 'number') {
      const n = typeof v === 'string' ? Number(v) : v;
      if (typeof n === 'number' && Number.isFinite(n)) {
        const c = Math.max(s.min, Math.min(s.max, n));
        value = s.integer ? Math.round(c) : c;
      }
    } else if (s.type === 'boolean') {
      if (typeof v === 'boolean') value = v;
      else if (v === 'true' || v === 'false') value = v === 'true';
    } else if (s.type === 'enum') {
      const key = typeof v === 'string' ? v.trim().toLowerCase() : '';
      // The word itself first, then what it usually means for this list (yellow → an amber sticky).
      const k = [key, ...(ENUM_ALIASES[key] || [])].find((c) => s.values.includes(c));
      if (k) value = k;
    } else if (s.type === 'strings') {
      // One thing alone may come without its list.
      if (Array.isArray(v) || (typeof v === 'string' && v.trim())) {
        const items = (Array.isArray(v) ? v : [v])
          .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
          .map((x) => String(x).trim().slice(0, s.max))
          .filter(Boolean)
          .slice(0, s.maxItems);
        if (items.length) value = items;
      }
    }
    if (value !== undefined) out[p.name as string] = value;
    else if (p.required) return { kind: 'none', reply: tool.missing || 'I need a bit more detail for that.' };
  }
  if (kind === 'none' && !out.reply) out.reply = 'I can change slides, write, draw, run polls, timers, quizzes and more.';
  if (kind === 'reveal_answers') out.show = out.show !== false;
  if (kind === 'write_formula' && !out.text && !out.latex) return { kind: 'none', reply: 'Which formula?' };
  return out as unknown as VoiceAction;
}

/**
 * Reads the AI's plan. Accepts {"steps":[...]} (several actions), {"action":{...}} or a bare
 * action. A step that could not be understood stays in the plan as a `none` step with the reason,
 * so the teacher sees which part was not done; nothing is dropped silently. Steps past
 * MAX_VOICE_STEPS are not run, and a last `none` step says so.
 */
export function sanitizeVoicePlan(input: unknown): { steps: VoiceAction[]; say?: string } {
  const src = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const rawSteps = Array.isArray(src.steps) ? src.steps : src.action ? [src.action] : [src];
  const steps = rawSteps.slice(0, MAX_VOICE_STEPS).map(sanitizeVoiceStep);
  const say = typeof src.say === 'string' && src.say.trim() ? src.say.trim().slice(0, 200) : undefined;
  if (!steps.length) return { steps: [{ kind: 'none', reply: 'I didn’t catch a command.' }], say };
  const useful = steps.filter((s) => s.kind !== 'none');
  // One plain reply (a question back, "I can't do that") needs no failed-step framing.
  if (!useful.length) return { steps: [steps.find((s) => s.reply) || steps[0]], say };
  const out = steps.map((s) => (s.kind === 'none' ? { ...s, failed: true } : s));
  if (rawSteps.length > MAX_VOICE_STEPS) {
    out.push({ kind: 'none', failed: true, reply: `I did the first ${MAX_VOICE_STEPS} steps. Say the rest again.` });
  }
  return { steps: out, say };
}
