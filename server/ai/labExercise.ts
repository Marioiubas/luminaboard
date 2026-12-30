import { labById } from '../../shared/lab/catalog';
import { cardLab } from './cardTitle';
import { exercise, nextKey, otherNumbers, templatesOf, isGoal, type Exercise, type Lang } from '../../shared/lab/exercises';
import { numbersFrom } from '../../shared/lab/ownNumbers';
import type { LabVoice } from '../../shared/lab/voice';
import { labIdOf } from '../../shared/lab/widget';
import { plainSubscripts, richTextToUnicode } from '../../shared/latexUnicode';
import type { CopilotBlock, PinnedWidget, RoomState, VoiceAction } from '../../shared/types';
import { noteSentence } from './boardWriter';
import { plainSaid } from './labRules';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε μια λυμένη άσκηση για το πείραμα»: from the experiment's own exercises (shared/lab/exerciseBank.ts), whose answer
 * the experiment itself works out. At once, and never a sum that is wrong. Anything more particular is the AI's.
 */
const OF_LAB = '(?: (?:για|του|απο|πανω σε|πανω στο|στο|με|for|about|of|from|on) (?:αυτο |αυτου )?(?:το |του |the |this )?(?:πειραμα(?:τοσ)?|experiment|simulation))';
const COUNTS: Record<string, number> = { δυο: 2, two: 2, '2': 2, 'a couple of': 2, τρεισ: 3, τρια: 3, three: 3, '3': 3, λιγεσ: 3, μερικεσ: 3, some: 2, 'a few': 3, τεσσερισ: 4, τεσσερα: 4, four: 4, '4': 4 };
const HOW_MANY = `(?:μια ακομα|ακομα μια|αλλη μια|μια αλλη|μια νεα|μια|ενα|αλλη|νεα|an?|another|one more|one|a new|${Object.keys(COUNTS).sort((a, b) => b.length - a.length).join('|')})`;
const SOLVED = '(?:λυμεν(?:η|εσ|ο|α)|solved|worked)';
const WITH_IT = '(?: (?:με|μαζι με|και) (?:τη|την|τισ)? ?(?:αναλυτικη )?(?:λυση|λυσεισ|επιλυση)(?: (?:τησ|τουσ))?| και λυσε (?:την|τη|τισ)| with (?:its |the |their |a )?(?:full )?(?:solutions?|answers?)| and (?:solve (?:it|them)|(?:its|the|their) solutions?))';
const WHERE = '(?: (?:(?:πανω )?στον πινακα|στη διαφανεια|εδω|on the (?:board|slide)|here|διπλα(?: του| στο πειραμα)?|(?:next to|beside) (?:it|the experiment)))?(?: (?:για την ταξη|για τουσ μαθητεσ|for the class|for the students))?';
const ASKED = new RegExp(`^(?:γραψε|γραψεισ|βαλε|δωσε|φτιαξε|κανε|ετοιμασε|write|give|make|put|create|set|prepare|show|δειξε)(?: (?:μασ|μου|τουσ|us|me|them|up|down))? (?:(${HOW_MANY}) )?(?:(${SOLVED}) )?(?:ασκησ(?:η|εισ)|προβλημα(?:τα)?|exercises?|problems?|(παραδειγμα(?:τα)?|examples?))(${OF_LAB})?(${WITH_IT})?(${OF_LAB})?${WHERE}$`);
const SOLUTION = /^(?:γραψε|γραψεισ|βαλε|δωσε|δειξε|write|give|put|show)(?: (?:μασ|μου|τουσ|us|me|them|up|down))? (?:και )?(?:τη|την|τισ|the|its|their) (?:αναλυτικη |full )?(?:λυση|λυσεισ|επιλυση|απαντηση|απαντησεισ|solutions?|answers?)(?: (?:τησ|τουσ|των|of the|to the|for the)(?: (?:ασκησησ|ασκησεων|προβληματοσ|exercises?|problems?))?)?(?: (?:στον πινακα|on the board|here|εδω))?$/;

const langOf = (room: RoomState): Lang => (room.language === 'en' ? 'en' : 'el');
const cards = (room: RoomState): PinnedWidget[] => (room.pinnedWidgets ?? []).filter((w) => w.pageId === room.currentPageId && labIdOf(w.widgetKind));

/** The card that is meant: the one touched last (by its title), else the last one. `near`: named on a slide after its own. */
function cardOf(room: RoomState, labTitle?: string, near = false): PinnedWidget | undefined {
  let here = cards(room);
  for (let i = room.pages.findIndex((p) => p.id === room.currentPageId) - 1; near && !here.length && i >= 0; i--) here = cards({ ...room, currentPageId: room.pages[i].id });
  return here.find((w) => { const t = labById(labIdOf(w.widgetKind)!)?.title; return t && (t.el === labTitle || t.en === labTitle); }) ?? here.pop();
}
/** The ones with a number to find. «Set the experiment so that …» is worked on the experiment itself. */
const findable = (lab: string, state?: Record<string, unknown>) => templatesOf(lab, state as never).filter((t) => !isGoal(t));

/** What is written on a slide leads back to its solution. Kept by its words, the latest few hundred. */
const written = new Map<string, { key: string; lab: string; lang: Lang; state?: Record<string, unknown> }>();
const inOneLine = (s: string) => s.replace(/\s+/g, '');
function remember(e: Exercise, lab: string, lang: Lang, state?: Record<string, unknown>) {
  if (written.size > 600) written.delete(written.keys().next().value!);
  written.set(inOneLine(e.text), { key: e.key, lab, lang, state });
}
/** The exercises of the open slide that we wrote and that are not solved there yet, in the order they stand. */
function unsolved(room: RoomState): Array<{ e: Exercise; n?: string }> {
  const texts = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).flatMap((el) => (el.kind === 'text' ? [el.text] : []));
  const all = texts.flatMap((t) => {
    const m = /^(?:(\d)\. )?(.+)$/s.exec(t.trim()), known = m && written.get(inOneLine(m[2]));
    const e = known && exercise(known.key, known.lab, known.lang, known.state as never);
    return e ? [{ e, n: m![1] }] : [];
  });
  const flat = texts.map(inOneLine);
  return all.filter(({ e }) => !flat.some((t) => t.includes(inOneLine(answerOf(e, langOf(room))))));
}

const answerOf = (e: Exercise, lang: Lang) => `${lang === 'el' ? 'Απάντηση' : 'Answer'}: ${e.answer}`;

/** A line of a solution as the board writes it: a formula typeset, words as words. */
export function solutionBlocks(e: Exercise, lang: Lang): CopilotBlock[] {
  const lines = e.how.flatMap((line): CopilotBlock[] => {
    const whole = /^\$([^$]+)\$[.·]?$/.exec(line.trim());
    if (whole) return [{ type: 'math', content: whole[1].trim() }];
    // «N = …, T = …»: formulas and commas, nothing said. Typeset, or K_before reads "Kbefore".
    const parts = line.match(/\$[^$]+\$(?:[ ~]?[A-Za-z]{1,3}(?:\/[a-z]{1,2}²?)?(?=[,.; ]|$))?/g);
    if (parts && /^[\s,.;·]*$/.test(parts.reduce((left, p) => left.replace(p, ''), line))) return [{ type: 'math', content: parts.map((p) => p.replace(/^\$([^$]+)\$[ ~]?(.*)$/, (_, f: string, unit: string) => f.trim() + (unit ? `\\ \\text{${unit}}` : ''))).join(',\\quad ') }];
    return noteSentence(line).map((p): CopilotBlock => (p.math ? { type: 'math', content: p.s } : { type: 'text', content: plainSubscripts(richTextToUnicode(p.s)).replace(/\u20D7/g, '') }));
  });
  return [...lines, { type: 'text', content: answerOf(e, lang) }];
}

type Act = 'write_exercise' | 'write_solved_exercise' | 'write_solution';
export const isExerciseAct = (act?: string): act is Act => act === 'write_exercise' || act === 'write_solved_exercise' || act === 'write_solution';

const ADJECTIVES = '(?:πολυ|πιο|λιγο|κατα πολυ|λιγακι|a bit|a little|much|more|very|really|δυσκολ\\S*|ευκολ\\S*|απαιτητικ\\S*|συνθετ\\S*|πρωτοτυπ\\S*|καλη|αλλη|νεα|harder|hard|easy|easier|difficult|challenging|tricky|tough|advanced|new|good|combined|exam|λυμεν\\S*|solved|worked)';
const WISHED = new RegExp(`^(?:θελω|θα ηθελα|γραψε|γραψεισ|βαλε|δωσε|φτιαξε|κανε|ετοιμασε|δειξε|i want|write|give|make|put|create|set|prepare|show)(?: (?:μασ|μου|τουσ|us|me|them|up|down))? (?:(${HOW_MANY}) )?(?:${ADJECTIVES} )*(?:ασκησ(?:η|εισ)|θεμα(?:τα)?|προβλημα(?:τα)?|exercises?|problems?|questions?)(?= |$)`);
/**
 * «Μια πιο δύσκολη λυμένη άσκηση με τριβή για το πείραμα»: for the AI, but plainly an exercise. Left to the planner, it was
 * refused half of the time. Only when the experiment is named: «μια δύσκολη άσκηση στα ολοκληρώματα» is about something else.
 */
export function exerciseWished(said: string, room: RoomState, labTitle?: string): VoiceAction | null {
  if (said.includes(':')) return null;
  const t = plainSaid(said), m = WISHED.exec(t);
  if (!m || !new RegExp(`${OF_LAB}(?= |$)`).test(t) || !particular(t)) return null;
  // Two requests in one sentence are planned.
  if (/ (?:και|and|μετα|then) (?:μετα )?(?:γραψε|βαλε|κανε|φτιαξε|σχεδιασε|ανοιξε|δειξε|σβησε|write|draw|open|make|show|put|delete|start)(?= )/.test(t)) return null;
  const card = cardOf(room, labTitle, true), lab = card && cardLab(card, room);
  if (!lab) return null;
  const n = COUNTS[m[1] ?? ''] ?? (/ασκησεισ|θεματα|προβληματα|exercises|problems|questions/.test(m[0]) ? 2 : 1);
  return { kind: 'write_notes', length: /λυμεν|λυση|λυσε|solved|worked|solution|solve/.test(t) && !/(?:χωρισ|without) /.test(t) ? 'solved' : 'exercise', text: room.language === 'en' ? lab.shown.en : lab.shown.el, topic: said, ...(n > 1 ? { questionCount: n } : {}) };
}

/** What was said, as an act on the experiment. Null: it is for the AI (a topic of its own, "a hard one", no exercises here). */
export function exerciseAsked(said: string, room: RoomState, labTitle?: string): VoiceAction | null {
  if (said.includes(':')) return null;
  const t = plainSaid(said);
  if (SOLUTION.test(t)) return unsolved(room).length ? { kind: 'run_experiment', act: 'write_solution' } : null;
  const m = ASKED.exec(t), card = m && cardOf(room, labTitle, Boolean(m[4] || m[6]));
  if (!m || !card) return null;
  const [, many, solved, example, of1, with_, of2] = m, all = Boolean(solved || with_);
  // «Γράψε ένα παράδειγμα» is an example of anything; «ένα λυμένο παράδειγμα» is an exercise.
  if (example && !(all && (of1 || of2))) return null;
  // «Γράψε ασκήσεις», «κάνε την άσκηση»: how many, or which, is not said.
  if (!many && !solved && !of1 && !of2) return null;
  if (!findable(labIdOf(card.widgetKind)!, room.artifactSyncStates?.[card.artifactId]).length) return null;
  const plural = /ασκησεισ|προβληματα|exercises|problems|examples|παραδειγματα/.test(t), n = COUNTS[many ?? ''] ?? (plural ? 2 : 1);
  return { kind: 'run_experiment', act: all ? 'write_solved_exercise' : 'write_exercise', ...(n > 1 ? { questionCount: n } : {}) };
}

/**
 * «Πιο δύσκολη», "with two bodies": more than the experiment's own list can promise. What follows «με» is a wish, unless it
 * is the solution or the experiment itself.
 */
const WISH = /(?<!\p{L})(?:δυσκολ|ευκολ|απαιτητικ|συνθετ|πανελλ|εξετασ|πρωτοτυπ|harder|hard|easy|easier|difficult|challenging|tricky|tough|advanced|exam)|(?<!\p{L})(?:με|χωρισ|οπου|που|with|without|where|in which)(?= )(?! (?:(?:τη|την|τισ|τα|το|τουσ|its|the|their|a|an|full|all|αναλυτικη|αναλυτικεσ|πληρη) )*(?:λυσ|επιλυσ|απαντησ|αποτελεσμ|πειραμα|αριθμουσ|νουμερα|τιμεσ|ρυθμισεισ|solution|answer|result|experiment|simulation|numbers|values|settings|steps|βηματα))/u;
export const particular = (said: string): boolean => WISH.test(foldGreek(said));

/** The exercise itself, or its solution, ready to be written. `said`: the words, for what the experiment's own list cannot promise. */
export function writeExercise(step: VoiceAction, room: RoomState, open?: Pick<LabVoice, 'title' | 'now'>, spin: () => number = () => Math.floor(Math.random() * 99999), said = ''): VoiceAction {
  const lang = langOf(room), el = lang === 'el', act = step.act as Act;
  const notes = (title: string, blocks: CopilotBlock[], from: 'exercise' | 'solution'): VoiceAction => ({ kind: 'write_notes', text: title, label: title, notes: { title, blocks, from } });
  if (act === 'write_solution') {
    const open = unsolved(room);
    if (!open.length) return { kind: 'none', reply: 'Which exercise? I have none of the experiment’s on this slide.' };
    return notes(el ? (open.length > 1 ? 'Λύσεις' : 'Λύση') : open.length > 1 ? 'Solutions' : 'Solution', open.flatMap(({ e, n }, i): CopilotBlock[] => [...(open.length > 1 ? [{ type: 'heading' as const, content: `${n ?? i + 1}.` }] : []), ...solutionBlocks(e, lang)]), 'solution');
  }
  const card = cardOf(room, open?.title, true), lab = card && labIdOf(card.widgetKind)!, titles = lab ? labById(lab)?.title : undefined, name = card && cardLab(card, room)?.shown[lang];
  // The room keeps only what was changed; the teacher's screen knows them all.
  const state = card && { ...(open && (titles?.el === open.title || titles?.en === open.title) ? open.now : null), ...room.artifactSyncStates?.[card.artifactId] };
  const list = lab ? findable(lab, state) : [], solved = act === 'write_solved_exercise';
  // No exercises of its own: the AI writes one, about this experiment by its name.
  if (!lab || !list.length || particular(said)) return { kind: 'write_notes', length: solved ? 'solved' : 'exercise', text: name ?? '', ...(said ? { topic: said } : {}), ...((step.questionCount ?? 1) > 1 ? { questionCount: Math.min(4, step.questionCount!) } : {}) };
  const ids = new Set(list.map((t) => t.id)), n = Math.min(4, Math.max(1, step.questionCount ?? 1));
  const slide = (room.pages.find((p) => p.id === room.currentPageId)?.elements ?? []).flatMap((x) => (x.kind === 'text' ? [inOneLine(x.text.replace(/^\d\. /, ''))] : []));
  // Another one than the last of this experiment, and not one that stands there already.
  let key = last.get(`${room.code} ${lab}`) ?? '';
  const made: Exercise[] = [];
  for (let i = 0; i < 60 && made.length < n; i++) {
    key = nextKey(lab, spin(), key, state as never) ?? '';
    if (!ids.has(key.split(':')[0])) continue;
    // A solved one has the numbers the experiment stands at, when they make one: the screen shows the same result.
    const own = solved && i < 12 && !made.length && state && Object.keys(state).length ? numbersFrom(state as never, key, lab, lang) : null;
    const e = exercise(own && 'key' in own && ids.has(own.key.split(':')[0]) ? own.key : i > 20 ? otherNumbers(key, spin()) : key, lab, lang, state as never);
    if (!e || e.kind !== 'find' || slide.includes(inOneLine(e.text)) || made.some((x) => x.text === e.text)) continue;
    made.push(e);
    remember(e, lab, lang, state);
  }
  if (last.size > 600) last.delete(last.keys().next().value!);
  last.set(`${room.code} ${lab}`, key);
  const many = made.length > 1;
  const title = el ? (many ? (solved ? 'Λυμένες ασκήσεις' : 'Ασκήσεις') : solved ? 'Λυμένη άσκηση' : 'Άσκηση') : many ? (solved ? 'Solved exercises' : 'Exercises') : solved ? 'Solved exercise' : 'Exercise';
  return notes(title, made.flatMap((e, i): CopilotBlock[] => [{ type: 'text', content: `${many ? `${i + 1}. ` : ''}${e.text}` }, ...(solved ? [...(many ? [] : [{ type: 'heading' as const, content: el ? 'Λύση' : 'Solution' }]), ...solutionBlocks(e, lang)] : [])]), solved ? 'solution' : 'exercise');
}
const last = new Map<string, string>();
