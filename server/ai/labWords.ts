import { labById } from '../../shared/lab/catalog';
import { pickName, type LabVoice } from '../../shared/lab/voice';
import { labIdOf } from '../../shared/lab/widget';
import type { RoomState, VoiceAction } from '../../shared/types';
import { cardsHere, noneHere } from './cardRule';
import { exerciseAsked, exerciseWished, isExerciseAct, writeExercise } from './labExercise';
import { plainSaid } from './labRules';
import { foldGreek } from './voiceRulesEl';
import { exampleNamed } from '../../shared/sim/examples';
import { say } from '../../shared/sim/spec';

/**
 * «Κάνε ένα κουίζ για το πείραμα», "draw the experiment": the words point at the experiment that is open. A quiz about the
 * word "experiment", or a table of √x for it, is what comes out when they are passed on as they were said.
 */
export function openLab(room: RoomState, labTitle?: string): { el: string; en: string } | undefined {
  const labs = cardsHere(room).map((w) => labById(labIdOf(w.widgetKind) ?? '')?.title).filter((t) => t !== undefined);
  return labs.find((t) => t.el === labTitle || t.en === labTitle) ?? labs.pop();
}

/**
 * The same for what is only written or asked about it: the text went on to a new slide, and "the experiment" is still the one
 * of the slide before. `next`: only of the very slide before, for words that do not name the experiment.
 */
export function openLabNear(room: RoomState, labTitle?: string, next = false): { el: string; en: string } | undefined {
  const here = openLab(room, labTitle);
  if (here) return here;
  const at = room.pages.findIndex((p) => p.id === room.currentPageId);
  for (let i = at - 1; i >= (next ? at - 1 : 0) && i >= 0; i--) {
    const lab = openLab({ ...room, currentPageId: room.pages[i].id });
    if (lab) return lab;
  }
  return undefined;
}

const IT = /^(?:το |του |στο |αυτο το |αυτου του |the |this |that )?(?:πειραμα(?:τοσ)?|experiment|simulation)$/;
const NAME_OF_IT = /^(?:το ονομα|τον τιτλο|ο τιτλοσ|τιτλοσ|ονομα|the (?:name|title)|name|title) (?:του|αυτου του|of (?:the|this)) (?:πειραματοσ|experiment)$/;
/** Inside a sentence: «τη διάταξη του πειράματος». Not «το πείραμα του Μίλικαν», "the experiment with the two carts". */
const IN_TEXT = /(?<!\p{L})(?:πειραμα(?:τοσ)?|experiment)(?!\p{L})(?! (?:του|τησ|των|με|για|of|about|with|that|που|«|“|"))/u;

/** «Άνοιξε το πείραμα για την πτώση με αντίσταση αέρα»: the studio opens on that simulation, not on its first one. */
export function onItsSimulation(step: VoiceAction, said: string, room: RoomState): VoiceAction {
  if (step.kind !== 'open_lab' || step.lab !== 'studio' || step.simulation) return step;
  const spec = exampleNamed(foldGreek(said));
  return spec ? { ...step, simulation: JSON.stringify(spec), label: say(spec.title, room.language === 'en' ? 'en' : 'el'), details: undefined } : step;
}

/** The step with the experiment's own name where it was only pointed at. */
export function aboutOpenLab(step: VoiceAction, room: RoomState, open?: Pick<LabVoice, 'title' | 'now'>, said = ''): VoiceAction {
  const labTitle = open?.title;
  if (step.kind === 'run_experiment' && isExerciseAct(step.act)) return step.act === 'write_solution' || openLabNear(room, labTitle) ? writeExercise(step, room, open, undefined, said) : noneHere((w) => Boolean(labIdOf(w.widgetKind)), true, room);
  const topic = step.topic && IT.test(foldGreek(step.topic).trim()), title = step.kind === 'rename_slide' && step.title && NAME_OF_IT.test(foldGreek(step.title).trim());
  const at = /^(?:draw_diagram|visualise)$/.test(step.kind) && step.text && !step.elementId ? IN_TEXT.exec(foldGreek(step.text)) : null;
  if (!topic && !title && !at) return step;
  // "Draw the experiment": as it stands on the screen.
  if (at && IT.test(foldGreek(step.text!).trim()) && openLab(room, labTitle)) return { kind: 'run_experiment', act: 'picture_on_board' };
  const lab = openLabNear(room, labTitle);
  // None here: the quiz is about the lesson, and there is nothing to draw.
  if (!lab) return topic ? { ...step, topic: undefined } : !title && IT.test(foldGreek(step.text!).trim()) ? noneHere((w) => Boolean(labIdOf(w.widgetKind)), true, room) : step;
  const name = room.language === 'en' ? lab.en : lab.el;
  if (topic) return { ...step, topic: name };
  if (title) return { ...step, title: name };
  const end = at!.index + at![0].length, text = step.text!;
  return foldGreek(text).length === text.length ? { ...step, text: `${text.slice(0, end)} ${room.language === 'en' ? `“${name}”` : `«${name}»`}${text.slice(end)}` } : step;
}

const DO = '(?:φτιαξε|κανε|γραψε|βγαλε|δωσε|βαλε|δειξε|σχεδιασε|εμφανισε|make|create|draw|show|give|write|do|plot|put)(?: (?:μασ|μου|us|me))?';
const A = '(?: (?:ενα|εναν|μια|το|τον|τη|την|a|an|the))?';
const OF_LAB = '(?:για|του|απο|με|of|for|from|with) (?:αυτο |αυτου )?(?:το |του |the |this )?(?:πειραμα(?:τοσ)?|experiment|simulation)';
const READ = '(?:τισ |των |τα |the )?(?:μετρησεισ|μετρησεων|αποτελεσματα|αποτελεσματων|δεδομενα|δεδομενων|τιμεσ|τιμων|measurements|results|data|readings|values)';
const TABLE = `(?:πινακα (?:με )?${READ}|(?:value|data|results?|measurements?) table|table of ${READ})`;
const GRAPH = '(?:γραφικη παρασταση|γραφημα|διαγραμμα|graph|plot|chart)';
const MEASURED = [
  new RegExp(`^${DO}${A} (?:${TABLE}|${GRAPH})(?: (?:απο |με |of |from |with )?${READ})? ${OF_LAB}$`),
  new RegExp(`^${DO}${A} ${GRAPH} (?:απο |με |of |from |with )?${READ}$`),
  new RegExp(`^(?:graph|plot|chart) ${READ}(?: ${OF_LAB})?$`),
  new RegExp(`^(?:δειξε|εμφανισε|show)(?: (?:μασ|μου|us|me))? (?:τον |the )?${TABLE}$`),
];
const WRITTEN = new RegExp(`^(?:γραψε|βαλε|περασε|αντιγραψε|write|put|copy)(?: (?:μασ|μου))? (?:(?:τον |the )?${TABLE}|(?:τισ |the )?(?:μετρησεισ|measurements))(?: ${OF_LAB})?(?: (?:(?:πανω )?στον πινακα|στη διαφανεια|(?:on|to) the (?:board|whiteboard|slide)))?$`);
const PICTURE = /^(?:βαλε|κρατα|κρατησε|τραβα|τραβηξε|βγαλε|παρε|κανε|αντιγραψε|take|put|keep|make|grab|copy|paste|add)(?: (?:μασ|μου|us|me))? (?:μια |την |ενα |το |a |an |the )?(?:φωτογραφια|εικονα|στιγμιοτυπο|picture|photo|snapshot|screenshot|image) (?:του|απο το|αυτου του|of (?:the|this)) (?:πειραματοσ|πειραμα|experiment)(?: (?:στον πινακα|στη διαφανεια|διπλα(?: του)?|on(?:to)? the (?:board|slide)|next to it|beside it))?$/;
const DRAWN = /^(?:σχεδιασε|σχεδιασεισ|ζωγραφισε|draw|sketch)(?: (?:μασ|μου|us|me))? (?:το |αυτο το |the |this )(?:πειραμα|experiment)(?: (?:στον πινακα|εδω|on the board|here))?$/;
const VALUE = /^(?:ποι(?:ο|α|οσ|οι|εσ)|ποσ(?:ο|η|οσ|οι|εσ)) (?:ειναι|εχουμε|βγαινει|βγηκε) (?:τωρα )?(?:το |τη |την |η |ο |οι |τα )?(.+?)(?: (?:τωρα|εδω|αυτη τη στιγμη|στο πειραμα|του πειραματοσ))?$/;
// "What is the momentum" may ask what it means.
const VALUE_EN = /^(?:(?:what(?: i|')?s(?: now)? (?:the )?(.+?) (?:now|right now|here|in the experiment|of the experiment))|how (?:big|long|high|far|fast|large|much) is (?:the )?(.+?)(?: now| right now| here| in the experiment)?)$/;

const ALL = /^(?:διαβασε|πεσ|read|tell)(?: (?:μασ|μου|us|me))?(?: out)? (?:(?:ολα )?τα |the )?(?:αποτελεσματα|results)(?: (?:του πειραματοσ|of the experiment))?(?: out)?$/;

/** What is asked of the open experiment itself. A table or a graph for it is measured on it, never made up. */
export function ofOpenLab(said: string, room: RoomState, lab?: LabVoice): VoiceAction | null {
  const t = plainSaid(said);
  if (!t || said.includes(':') || t.split(' ').length > 14) return null;
  const task = exerciseAsked(said, room, lab?.title);
  if (task) return task;
  const wished = exerciseWished(said, room, lab?.title);
  if (wished) return wished;
  const here = Boolean(lab ?? openLab(room)), named = /πειραμα|experiment|simulation/.test(t);
  // Without an experiment on the slide «γράφημα από τις τιμές» is about something else; the board says when none is open.
  if (!here && !named) return null;
  if (DRAWN.test(t)) return here ? { kind: 'run_experiment', act: 'picture_on_board' } : { kind: 'draw_diagram', text: room.language === 'en' ? 'the experiment' : 'το πείραμα' };
  if (PICTURE.test(t)) return { kind: 'run_experiment', act: 'picture_on_board' };
  if (WRITTEN.test(t)) return { kind: 'run_experiment', act: 'write_measurements' };
  if (MEASURED.some((re) => re.test(t))) return { kind: 'run_experiment', act: 'show_measurements' };
  if (lab?.results.length && ALL.test(t)) return { kind: 'none', reply: lab.results.slice(0, 6).map(([k, v]) => `${k}: ${v}`).join('. ') };
  // «Now» is said out of politeness elsewhere; here it tells a value from a definition.
  const asked = lab && !lab.hidden ? VALUE.exec(t) ?? VALUE_EN.exec(foldGreek(said).replace(/[?.!,;]+/g, ' ').replace(/^(?: *(?:lumina|please))+/, '').replace(/\s+/g, ' ').trim()) : null, words = asked?.[1] ?? asked?.[2];
  if (!lab || !words) return null;
  const shown: Array<[string, string]> = [...lab.results, ...lab.settings.filter((s) => s.kind === 'number' && s.name).map((s): [string, string] => [s.name, `${String(s.value).replace('.', room.language === 'en' ? '.' : ',')}${s.unit ? (s.unit === '°' ? '°' : ` ${s.unit}`) : ''}`])];
  const hit = pickName(words, shown.map(([name]) => name));
  return hit && 'at' in hit ? { kind: 'none', reply: `${shown[hit.at][0]}: ${shown[hit.at][1]}` } : null;
}

/** «Πίνακα τιμών για το πείραμα» with no function said: the AI made one up. */
export const madeUpTable = (step: VoiceAction, said: string): boolean =>
  step.kind === 'make_table' && /(?<!\p{L})(?:πειραμα(?:τοσ)?|experiment)(?!\p{L})/u.test(foldGreek(said)) && !/(?<!\p{L})(?:[xχ]|f|y|ημ|συν|εφ|sin|cos|συναρτηση\p{L}*|function|τετραγωνο|squared)(?!\p{L})|[=²³^]/u.test(foldGreek(said));
