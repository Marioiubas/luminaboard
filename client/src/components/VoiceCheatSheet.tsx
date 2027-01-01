import { withoutName } from '@shared/wakePhrase';
import React, { useEffect } from 'react';
import { AlertTriangle, Check, Loader2, MessageSquareText, Play, Send, Sparkles, X } from 'lucide-react';
import { getLang, t } from '../i18n';
import type { VoiceToastStatus } from './VoiceCommandToasts';

export interface VoiceExample {
  say: string;
  does: string;
  /** Can be run as is with "Try it" (examples ending in "…" need the teacher's own words). */
  tryable?: boolean;
}

/** What teachers can say, grouped the way they think about a lesson. Shown by the cheat-sheet. */
export const VOICE_COMMAND_GROUPS: Array<{ title: string; examples: VoiceExample[] }> = [
  {
    title: t('Slides'),
    examples: [
      { say: t('Lumina, next slide'), does: t('Next, previous, or “go to slide 3”'), tryable: true },
      { say: t('Lumina, new slide called Cells'), does: t('Adds a slide'), tryable: true },
    ],
  },
  {
    title: t('Writing and drawing'),
    examples: [
      { say: t('Lumina, write on the board: …'), does: t('Writes your words on the slide') },
      { say: t('Lumina, write the formula for kinetic energy'), does: t('Typesets the formula on the slide'), tryable: true },
      { say: t('Lumina, write the bubble sort algorithm'), does: t('With its lines set in. Also “in ΓΛΩΣΣΑ”, “in Python”, or any program in your own words'), tryable: true },
      { say: t('Lumina, write a program in ΓΛΩΣΣΑ for a car park that charges 2 euros an hour'), does: t('Any problem in your own words, with variables named after it. Also “use clearer variable names”, “rename x to age”'), tryable: true },
      { say: t('Lumina, make its table of values'), does: t('Of the program on the slide, worked out by running it. Also “what does it print?”, “with Όσο instead of Για”, “draw its flowchart”'), tryable: true },
      // Understood in Greek only.
      ...(getLang() === 'el' ? [
        { say: t('Lumina, circle the 12'), does: t('On an array, a stack, a queue or a list that is drawn. Also “colour place 4 green”, “swap the 3 and the 7”, “put 20 in place 3”') },
        { say: t('Lumina, sort the array 5 3 8 1 with bubble sort'), does: t('Pass by pass, as it is done by hand. Also “show the steps of binary search for 7 in the array 1 3 5 7 9”'), tryable: true },
        { say: t('Lumina, write an exercise with arrays'), does: t('Informatics, without its solution. Then “write the solution under it”'), tryable: true },
      ] : []),
      { say: t('Lumina, draw the forces on a box on an incline'), does: t('Draws a neat diagram you can change in words'), tryable: true },
      { say: t('Lumina, draw the sodium atom'), does: t('Or an ion, “the 2-propanol molecule”, “the water molecule”. Exact, with a slider for the atomic number'), tryable: true },
      { say: t('Lumina, draw the resultant of a 3 newton and a 4 newton force at right angles'), does: t('Also “the components of a force” and “the unit circle at 150 degrees”, with sliders to change them'), tryable: true },
      { say: t('Lumina, draw the circle with centre (1,2) and radius 3'), does: t('Also an ellipse, a parabola or a hyperbola from its equation, with foci and sliders. Then “make the radius 5”'), tryable: true },
      { say: t('Lumina, draw a converging lens with the object at 30 centimetres'), does: t('The rays and the image, worked out exactly. Then “put the object at the focus”'), tryable: true },
      { say: t('Lumina, draw a candle in front of a plane mirror'), does: t('Also a concave or convex mirror with its focal length. Then “make it convex”, “move the object to 15”'), tryable: true },
      { say: t('Lumina, draw the refraction of light from air to water'), does: t('The angles from Snell’s law. Then “make it glass”, “from water to air”, or “total reflection”'), tryable: true },
      { say: t('Lumina, draw the field lines of two opposite charges'), does: t('Also of one charge or two like ones, with a slider for each. Then “make them like charges”'), tryable: true },
      { say: t('Lumina, draw the inscribed circle of a triangle'), does: t('Also the circumscribed circle, medians, altitudes, bisectors. Then “show the altitudes too”, “make it equilateral”'), tryable: true },
      { say: t('Lumina, draw a cylinder with radius 3 and height 5'), does: t('Also a cone, sphere, cube, box or pyramid, with areas, volume and sliders. Then “double the radius”'), tryable: true },
      { say: t('Lumina, draw two intersecting circles'), does: t('Also a parallelogram with its diagonals, a regular hexagon, an inscribed angle, parallel lines with a transversal'), tryable: true },
      { say: t('Lumina, draw the tangents from a point to a circle'), does: t('Also perpendicular lines, the bisector of an angle, the theorem of Thales, similar triangles with ratio 2'), tryable: true },
      { say: t('Lumina, show the union of two sets'), does: t('Then “show the intersection”, “show the complement of A”. Also “the addition law of probability”, with sliders'), tryable: true },
      { say: t('Lumina, draw the human eye'), does: t('Also a short-sighted eye, or “put the object at 30 centimetres”: the lens gets rounder'), tryable: true },
      { say: t('Lumina, draw a standing wave with 4 loops'), does: t('Also a prism with white light, a capacitor with 12 volts, supply and demand. Then “increase the demand”'), tryable: true },
      { say: t('Lumina, draw a histogram of the marks 12, 15, 15, 18, 20, 9, 14'), does: t('Also “a box plot” or “a frequency table” of any numbers. Then “add 17”, “make the class width 3”'), tryable: true },
      { say: t('Lumina, draw a binary search tree with 50, 30, 70, 20, 40'), does: t('Also a linked list with 5, 8, 12. Then “add 60”, “delete 30”, “add 10 between 8 and 12”'), tryable: true },
      { say: t('Lumina, which value is the most common?'), does: t('About a histogram, a box plot, a frequency table or a chart on the slide. Also “the mean”, “how many are above 15?”, “explain the histogram”') },
      { say: t('Lumina, draw the water cycle'), does: t('Also the carbon cycle and the nitrogen cycle, with every stage named'), tryable: true },
      { say: t('Lumina, draw a food chain with 5 organisms'), does: t('From the sun to the eagle. Also “draw an energy pyramid with 10,000 kJ”, with a tenth passed on at each level'), tryable: true },
      { say: t('Lumina, draw the solar system on a new slide'), does: t('“… on a new slide” works with whatever you ask to be written or drawn'), tryable: true },
      { say: t('Lumina, draw the digestive system'), does: t('Also the human heart, the lungs, a nerve cell, an animal or plant cell, a volcano, with every part named'), tryable: true },
      { say: t('Lumina, draw the solar system'), does: t('Also the seasons, the phases of the moon, an eclipse of the sun or of the moon, the layers of the earth'), tryable: true },
      { say: t('Lumina, hide the names'), does: t('The names of the drawing become numbers, to ask the class. Then “show number 3”, “the next one”, “number 5 is the liver”, “where is the stomach?”, “show all the names”') },
      { say: t('Lumina, draw a circle with radius 4 and find its area'), does: t('With its circumference and area, and a slider for the radius'), tryable: true },
      { say: t('Lumina, draw a body on an inclined plane of 30 degrees'), does: t('Its forces, the components of the weight and the acceleration, with sliders. Then “add friction 0.4”, “make the angle 45”'), tryable: true },
      { say: t('Lumina, draw the DNA double helix'), does: t('The bases, their bonds and the two ends, with a slider for the number of base pairs'), tryable: true },
      { say: t('Lumina, draw a pulley with masses of 3 and 5 kilos'), does: t('The forces, the acceleration and the tension. Also “uniform circular motion with radius 2 and speed 4”'), tryable: true },
      { say: t('Lumina, draw the probability tree for two coin tosses'), does: t('Also “for a box with 3 red and 2 blue balls, without replacement”, with every probability as a fraction'), tryable: true },
      { say: t('Lumina, double the speed'), does: t('Changes a number of the live drawing on the slide. Also “increase the angle by 10”, “cut the radius in half”, “show what happens as the object moves closer”') },
      { say: t('Lumina, draw an x and y axis'), does: t('Then: “x squared on it”, “its derivative”, “the tangent at 1”, “where do they meet?”'), tryable: true },
      { say: t('Lumina, show us the three laws of thermodynamics in pictures'), does: t('Pictures for any topic, or for what is written on the slide: “visualise them”') },
      { say: t('Lumina, write notes about derivatives'), does: t('Definition, formulas, example and what to watch out for. Say “short” for fewer') },
      { say: t('Lumina, write “Newton’s laws” in red at the top'), does: t('Colour, size and place, all in one sentence. Also “write Pros on the left and Cons on the right”, “in capital letters”') },
      { say: t('Lumina, make it bigger and move it to the left'), does: t('Changes what you just made, or “the second line”') },
      { say: t('Lumina, solve the equation step by step'), does: t('Writes the worked solution of what is on the board') },
      { say: t('Lumina, solve x² − 5x + 6 = 0'), does: t('Worked out exactly, at once. Also a system, a derivative, an integral, “factor x² − 9”'), tryable: true },
      { say: t('Lumina, write the algebraic identities'), does: t('Also the trigonometric ones, the rules of differentiation, the basic integrals, the laws of logarithms or powers, the arithmetic sequence'), tryable: true },
      { say: t('Lumina, convert 72 km/h to m/s'), does: t('Also “the average of 12, 15 and 18”, “is 97 prime?”, “the molar mass of water”, “today’s date”'), tryable: true },
      { say: t('Lumina, make a truth table for p and q'), does: t('Also “25 in binary”, “the first ten squares”, “the line through (1,2) and (3,6)”, “the 7 times table”'), tryable: true },
      { say: t('Lumina, how many moles are 36 grams of water?'), does: t('Also “the pH of 0.01 M HCl”, “the oxidation number of Mn in KMnO4”, “the combustion of propane”, “the kinetic energy of 2 kg at 3 m/s”'), tryable: true },
      { say: t('Lumina, how much is 1/3 + 1/4? Write it on the board'), does: t('Also “0.75 as a fraction”, “what percent is 18 of 24?”, “80 euros with 20% off”, “put 3, 1/2 and 0.7 in order”, “the sine of 60 degrees”'), tryable: true },
      { say: t('Lumina, table of values for x squared from −2 to 2'), does: t('Computes the values exactly'), tryable: true },
      { say: t('Lumina, highlight the formula'), does: t('Marks it, or “connect the formula to the graph with an arrow”') },
      { say: t('Lumina, compare mitosis and meiosis in a table'), does: t('Then: “add a row about where it happens”, “colour the first column green”'), tryable: true },
      { say: t('Lumina, bar chart: A 12, B 18, C 7'), does: t('Also a pie or line chart, a timeline, a number line, a concept map, sets'), tryable: true },
      { say: t('Lumina, hide the solution'), does: t('Covers it for everyone; “show it” or “show the next one” uncovers') },
      { say: t('Lumina, move the last line to the top'), does: t('Or “swap lines 1 and 3”, “put the list in two columns”, “turn each line into a sticky note” to sort or match by hand') },
      { say: t('Lumina, cover the lines one by one'), does: t('Each line gets its own cover; “show the next one” uncovers them in order. Or “hide the words limit and continuity” for blanks to fill') },
      { say: t('Lumina, underline the title and circle the result'), does: t('Marker, frame, circle, underline or crossed out') },
      { say: t('Lumina, underline the word limit in red'), does: t('Only that word of what is written. A short text is called by its own words: “circle Pros”, “write cheap under Pros”. Also “remove the underline”, “change the word … to …”') },
      { say: t('Lumina, put the second formula in a box'), does: t('An item by what it is: the first, the second, the last, or all of them. Also “make the formulas blue”, “hide the definition”, “swap the two formulas”, “centre the title”') },
      { say: t('Lumina, put Pros under Cons'), does: t('Two items by their words or by what they are. Also “swap Pros and Cons”, “move the triangle a bit to the left”, “draw a red arrow from Pros to Cons”, “put a tick next to Pros”') },
      { say: t('Lumina, write apple, pear and banana as a list'), does: t('Also “as a numbered list”, “one under the other”, “15 in Roman numerals”'), tryable: true },
      { say: t('Lumina, draw a red arrow pointing up'), does: t('Also a circle, square, rectangle, triangle or line, with its colour, size and place, and words in it: “a small blue square that says A at the top right”'), tryable: true },
      { say: t('Lumina, add three sticky notes that say solid, liquid and gas'), does: t('One for each word. A single one goes where you say: “a yellow sticky note that says homework at the bottom right”'), tryable: true },
      { say: t('Lumina, make the graph smaller and move it to the left'), does: t('Any item by its name, when there is one of it: “delete the triangle”, “make the title red”, “copy the circle”, “delete the yellow sticky note”') },
      { say: t('Lumina, number the lines'), does: t('Of the list on the slide. Also “sort them alphabetically”, “shuffle the lines”, “delete the second line”, “cover the last line”, “add a line: …”') },
      { say: t('Lumina, split the board in two with headings Theory and Exercises'), does: t('Also in three or four parts. Or “make an empty table with 3 columns and 4 rows” to fill in by hand'), tryable: true },
      { say: t('Lumina, two copies of the shape next to it'), does: t('Copies any item with what is written in it') },
      { say: t('Lumina, throw a die a hundred times'), does: t('Also coins, a random number or “choose one of these”; many throws become a chart'), tryable: true },
      { say: t('Lumina, open the periodic table'), does: t('Any tool card: unit converter, calculators, Punnett square'), tryable: true },
      { say: t('Lumina, wipe everything except the equation'), does: t('Or name only what should go') },
      { say: t('Lumina, a ruler'), does: t('Also a protractor or a compass. Draw along the ruler’s edge with the pen'), tryable: true },
      { say: t('Lumina, draw a circle with radius 3'), does: t('Or “a 40 degree angle”, “a line 5 long”; one unit is one square of the grid'), tryable: true },
      { say: t('Lumina, line up the shapes in a row'), does: t('The ones you selected, or all of them') },
      { say: t('Lumina, tidy up the board'), does: t('Lines everything up, nothing overlapping'), tryable: true },
      { say: t('Lumina, give me the red pen'), does: t('Switches your pen, highlighter or eraser') },
      { say: t('Lumina, how much is 9.81 times 2.5 squared?'), does: t('Worked out exactly, never guessed') },
      { say: t('Lumina, 72 kilometres per hour in metres per second'), does: t('Unit conversions, worked out exactly') },
      { say: t('Lumina, give them a similar exercise'), does: t('New numbers on the board; the answer only for you') },
      { say: t('Lumina, a hint for the equation, not the whole solution'), does: t('Just the first step') },
      { say: t('Lumina, put a tick next to the solution'), does: t('Or a cross, a question mark, a star') },
      { say: t('Lumina, write where the graph crosses the x axis'), does: t('Worked out exactly and written beside it; also the vertex, the extrema, where it increases, the domain, the range') },
      { say: t('Lumina, zoom in on the graph'), does: t('“Show the whole slide” zooms back out') },
    ],
  },
  {
    title: t('School books'),
    examples: [
      { say: t('Lumina, bring the basics of functions from the book'), does: t('The class can be left out: Lumina asks, and “the second year” is enough'), tryable: true },
      { say: t('Lumina, next unit of the book'), does: t('Also “the previous one”, “its exercises”, “close the book”'), tryable: true },
      { say: t('Lumina, notes from the book'), does: t('In her own words, following the unit; the page itself is the official one'), tryable: true },
      { say: t('Lumina, bring an experiment for this unit'), does: t('One of the laboratory that belongs to the unit of the lesson'), tryable: true },
    ],
  },
  {
    title: t('Experiments'),
    examples: [
      { say: t('Lumina, bring the inclined plane with angle 30 degrees and mass 2 kilos'), does: t('It opens already set the way you describe it'), tryable: true },
      { say: t('Lumina, open the collisions experiment'), does: t('Any experiment of the laboratory, on this slide'), tryable: true },
      { say: t('Lumina, set the angle to 30 degrees'), does: t('Any slider or choice of the open experiment, by its name') },
      { say: t('Lumina, how does the range depend on the angle?'), does: t('The experiment measures by itself and draws the graph; also “measure the range for angles from 10 to 80”') },
      { say: t('Lumina, make a table of values for the experiment'), does: t('It measures by itself, with a graph; then “write the measurements on the board”') },
      { say: t('Lumina, put a picture of the experiment on the board'), does: t('As it is now, with its settings, to compare it after you change it') },
      { say: t('Lumina, write a solved exercise about the experiment'), does: t('One the app worked out itself. Without “solved”, only the exercise; then “write the solution”. Also “write three exercises”') },
      { say: t('Lumina, give us a challenge'), does: t('A result the class must reach with the sliders; also “set a target of 40 metres for the range”') },
      { say: t('Lumina, write the formulas of the experiment'), does: t('Its own formulas, beside it; also “write the conclusion of the experiment”') },
      { say: t('Lumina, put the experiment and the book side by side'), does: t('Also “move the experiment to a new slide”, “make it bigger”, “bring back the experiment”') },
      { say: t('Lumina, start the experiment'), does: t('Also pause, from the beginning, slower') },
      { say: t('Lumina, record the measurement'), does: t('Writes the settings and results in a table') },
      { say: t('Lumina, hide the results'), does: t('So the class guesses first; “show the results” brings them back') },
      { say: t('Lumina, show what happens as the angle grows'), does: t('The slider moves by itself while the class watches') },
    ],
  },
  {
    title: t('Class'),
    examples: [
      { say: t('Lumina, start a scoreboard for three teams'), does: t('The whole class sees it. Then “give 2 points to team A”, “a point for every team”, “add a team”, “who is winning?”, “close the scoreboard”'), tryable: true },
      { say: t('Lumina, how many days until Easter?'), does: t('Also “how many weeks until 30 May?”, “what day is 25 March?”'), tryable: true },
      { say: t('Lumina, start a five minute timer'), does: t('Also “for one and a half minutes”, “two more minutes”, “pause the timer”, “how much time is left?”'), tryable: true },
      { say: t('Lumina, pick the next raised hand'), does: t('The student is told it is their turn. Also “who has a hand up?”, “lower all hands”'), tryable: true },
      { say: t('Lumina, who is here?'), does: t('Also “who is lost?”, “how many students are here?”, “what time is it?”'), tryable: true },
      { say: t('Lumina, group the sticky notes'), does: t('Sorts stickies by theme') },
      { say: t('Lumina, cover the sticky notes'), does: t('Then mix them up and say “show the next one”: a quick quiz. Also “how many sticky notes are there”') },
      { say: t('Lumina, mix up the sticky notes'), does: t('Or “tidy up”, “make them green”, “pick one at random”, “turn them into a list”, “delete them all”') },
      { say: t('Lumina, show Maria’s work'), does: t('Spotlights a mini-board') },
      { say: t('Lumina, share this with the class'), does: t('Sends what’s open to students') },
      { say: t('Lumina, ask the class which force is bigger, A or B'), does: t('Starts a poll (asks “yes” first)') },
      { say: t('Lumina, give Maria the chalk'), does: t('Lets one student write on the board') },
      { say: t('Lumina, lock the room'), does: t('Also exam mode, let students in') },
      { say: t('Lumina, pick someone at random'), does: t('Or “someone who got it wrong”, “someone who hasn’t answered”'), tryable: true },
      { say: t('Lumina, split the class into groups of three'), does: t('Random groups on a new slide') },
      { say: t('Lumina, tell the students they have two minutes left'), does: t('A banner on every student’s screen') },
      { say: t('Lumina, tell Maria to upload her solution'), does: t('A private message to one student') },
      { say: t('Lumina, clear the signals'), does: t('Everyone back to “following” after you explain again') },
    ],
  },
  {
    title: t('Quizzes and handouts'),
    examples: [
      { say: t('Lumina, quick test'), does: t('Quiz from this lesson, to your default place') },
      { say: t('Lumina, quick test on their phones'), does: t('Override: send it to students’ devices') },
      { say: t('Lumina, show the answers'), does: t('Reveals the answers to the class') },
      { say: t('Lumina, make a handout'), does: t('Turns the board into a handout') },
      { say: t('Lumina, sum up the lesson so far'), does: t('Key points on a new slide, from what you said') },
    ],
  },
  {
    title: t('Fixing things'),
    examples: [
      { say: t('Lumina, what can I say?'), does: t('Opens this list') },
      { say: t('Lumina, go back two slides'), does: t('Stops at the first slide') },
      { say: t('Lumina, close'), does: t('Closes the open quiz or window') },
      { say: t('Lumina, undo'), does: t('Takes back the last voice action; “do it again” brings it back'), tryable: true },
      { say: t('Lumina, undo the last three'), does: t('Takes several steps back at once') },
      { say: t('Lumina, clear the board'), does: t('Wipes this slide, experiments and books too (undo brings it all back)') },
      { say: t('Lumina, who hasn’t voted yet?'), does: t('Answers from the board and the class, on screen') },
      { say: t('Lumina, who got question 2 wrong?'), does: t('Looks up quiz results, mini-boards, attendance, what you said') },
      { say: t('Lumina, go to the slide about momentum'), does: t('Finds the slide by what is on it') },
      { say: t('Lumina, make a lesson plan about momentum'), does: t('Proposes the parts and their minutes; only you see it') },
      { say: t('Lumina, on to the next part'), does: t('Moves the plan on and shares the time that is left') },
      { say: t('Lumina, make three groups by what each finds hard'), does: t('Opens the groups for you to check and give out') },
      { say: t('Lumina, what do my notes say about momentum?'), does: t('Answers from your own files, with the page') },
      { say: t('Lumina, what did they vote?'), does: t('Poll results, questions, time per slide, constants') },
      { say: t('Lumina, remember that this class struggles with vectors'), does: t('Kept for future lessons (never students’ names)') },
      { say: t('Lumina, note that this will be in the exam'), does: t('Adds it to the lesson notes') },
      { say: t('Lumina, new slide called Forces and start a five minute timer'), does: t('Several things in one go; one undo takes them all back') },
    ],
  },
];

/** The flat list (kept for places that only need a few examples). */
export const VOICE_COMMAND_EXAMPLES: VoiceExample[] = VOICE_COMMAND_GROUPS.flatMap((g) => g.examples);

export interface VoiceLogEntry {
  id: string;
  heard: string;
  status: VoiceToastStatus;
  title: string;
  at: number;
}

const LOG_ICON: Record<VoiceToastStatus, React.ReactNode> = {
  thinking: <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />,
  done: <Check className="h-3.5 w-3.5 text-emerald-600" />,
  partial: <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />,
  confirm: <Send className="h-3.5 w-3.5 text-amber-600" />,
  info: <Sparkles className="h-3.5 w-3.5 text-violet-600" />,
  error: <X className="h-3.5 w-3.5 text-rose-600" />,
};

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Runs an example as if the teacher had said it. */
  onTry?: (say: string) => void;
  /** Recent commands, newest last: what Lumina heard and what it did. */
  log?: VoiceLogEntry[];
  /** False when the browser can't hear (the teacher types commands instead). */
  canListen?: boolean;
  /** The ideas under the slide, on or off. */
  ideas?: boolean;
  onIdeas?: (on: boolean) => void;
}

/** "What can I say?": every voice command with an example, plus what Lumina did with the last few. */
export const VoiceCheatSheet: React.FC<Props> = ({ isOpen, onClose, onTry, log = [], canListen = true, ideas, onIdeas }) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;
  const recent = log.slice(-6).reverse();
  return (
    <aside
      role="dialog"
      aria-label={t('What you can say to Lumina')}
      data-testid="voice-cheatsheet"
      className="fixed right-3 top-16 z-[66] flex max-h-[calc(100vh-88px)] w-[min(400px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-modal"
    >
      <div className="flex items-start gap-2.5 border-b border-slate-200 bg-violet-50 px-4 py-3">
        <MessageSquareText className="mt-0.5 h-4 w-4 flex-shrink-0 text-violet-700" />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-900">{t('What you can say to Lumina')}</h2>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-600">
            {canListen
              ? t('Start with “Lumina”, then say what you want. Pause a moment after the name if it misses the start.')
              : t('This browser can’t hear you. Type the same words in the Live lesson box instead.')}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close')}
          data-testid="voice-cheatsheet-close"
          className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 custom-scrollbar">
        {recent.length > 0 && (
          <section aria-label={t('What Lumina heard and did')} className="mb-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t('Just now')}</h3>
            <ul data-testid="voice-log" className="mt-1.5 space-y-1">
              {recent.map((e) => (
                <li key={e.id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px]">
                  <span className="mt-0.5 flex-shrink-0">{LOG_ICON[e.status]}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-slate-500" title={e.heard}>
                      {e.heard ? t('“Lumina, {heard}”', { heard: withoutName(e.heard) }) : t('Lumina')}
                    </span>
                    <span className="block font-medium text-slate-800">{e.title}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {onIdeas && (
          <label className="mb-3 flex cursor-pointer items-center gap-2 text-[12px] text-slate-700">
            <input type="checkbox" checked={Boolean(ideas)} onChange={(e) => onIdeas(e.target.checked)} className="h-4 w-4 accent-violet-700" />
            {t('Show ideas under the slide')}
          </label>
        )}

        <ul aria-label={t('Things you can say')} className="space-y-3">
          {VOICE_COMMAND_GROUPS.map((group) => (
            <li key={group.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-violet-700">{group.title}</h3>
              <ul className="mt-1 space-y-1">
                {group.examples.map((ex) => (
                  <li key={ex.say} className="flex items-start gap-2 text-[12px] leading-snug">
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold text-slate-900">{t('“{text}”', { text: ex.say })}</span>
                      <span className="block text-[11px] text-slate-500">{ex.does}</span>
                    </span>
                    {onTry && ex.tryable && (
                      <button
                        type="button"
                        onClick={() => onTry(ex.say)}
                        title={t('Run this now, as if you said it')}
                        className="inline-flex h-6 flex-shrink-0 items-center gap-1 rounded-md border border-violet-200 px-1.5 text-[11px] font-semibold text-violet-700 hover:bg-violet-50"
                      >
                        <Play className="h-3 w-3" />
                        {t('Try it')}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <p className="mt-3 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-snug text-slate-600">
          {t('Anything else, just ask in your own words. Every action can be undone.')}
          {' '}
          {t('With “Act without hearing “Lumina”” on, plain instructions like “next slide” work too; talk to students is left alone.')}
        </p>
      </div>
    </aside>
  );
};
