import { changedNumber, foldName, nameWords, pickName, sameWord, unitFits, type LabChange, type LabSetting, type LabVoice } from '../../shared/lab/voice';
import { findLab } from '../../shared/lab/catalog';
import type { VoiceAction } from '../../shared/types';
import { exploreRule } from './labExplore';
import { foldedWithDigits } from './spokenNumbers';

/**
 * Commands for the experiment on the slide that need no AI: «βάλε τη γωνία στις 30 μοίρες»,
 * «κατάγραψε τη μέτρηση», «κρύψε τα αποτελέσματα», "set the mass to 2 kg". They only fire while an
 * experiment is open and when the words fit one of its own settings; anything less certain is
 * left for the AI, which gets the same list of settings.
 */

const THE_EXPERIMENT = '(?:το |την |τη |the )?(?:πειραμα|προσομοιωση|κινηση|εφε|experiment|simulation|motion)';
const START = new RegExp(`^(?:ξεκινα|ξεκινησε|αρχισε|τρεξε|παιξε|start|run|play|begin)(?: ${THE_EXPERIMENT})?$`);
const PAUSE = new RegExp(`^(?:(?:σταματα|σταματησε|παγωσε|κανε παυση|παυση|pause|stop|freeze)(?: (?:σε |σ)?${THE_EXPERIMENT})?)$`);
const RESTART = new RegExp(`^(?:(?:παλι |ξεκινα |ξεκινησε |βαλε |παμε )?(?:${THE_EXPERIMENT} )?(?:απο την αρχη|απ την αρχη|ξανα απο την αρχη)|(?:restart|rewind)(?: ${THE_EXPERIMENT})?|start (?:${THE_EXPERIMENT} )?(?:over|again|from the beginning))$`);
const RECORD =
  /^(?:(?:καταγραψε|κατεγραψε|κρατα|κρατησε|σημειωσε|αποθηκευσε|γραψε)(?: αυτη)? (?:τη |την |τισ |μια |αλλη μια )?(?:μετρηση|μετρησεισ|τιμη|τιμεσ)(?: στον πινακα(?: μετρησεων)?)?|(?:παρε|καταγραψε) (?:μια |αλλη μια )?μετρηση|(?:record|take|note|save)(?: down)? (?:the |a |this |another )?(?:measurement|reading|readings|value|values))$/;
const RESULTS = '(?:(?:ολα )?τα |τισ |the )?(?:αποτελεσματα|μετρησεισ|τιμεσ|results|readings)(?: (?:του πειραματοσ|of the experiment))?';
const HIDE = new RegExp(`^(?:κρυψε|αποκρυψε|καλυψε|hide|cover) ${RESULTS}$`);
const SHOW = new RegExp(`^(?:δειξε|εμφανισε|αποκαλυψε|φανερωσε|show|reveal)(?: (?:μασ|τουσ|us|them))? ${RESULTS}$`);
const DEFAULTS = /^(?:(?:βαλε |γυρνα |γυρισε |επαναφερε )?(?:σε |στισ |τισ )?αρχικεσ (?:ρυθμισεισ|τιμεσ)(?: του πειραματοσ)?|επαναφορα (?:του πειραματοσ|των ρυθμισεων)|(?:back to |restore |use )?(?:the )?(?:starting|default|initial) (?:settings|values)|reset (?:the )?(?:experiment|settings))$/;
const CLOSE = /^(?:κλεισε|βγαλε|αφαιρεσε|σβησε|close|remove) (?:το |την |the )?(?:πειραμα|προσομοιωση|experiment|simulation)$/;
const BIG = /^(?:μεγαλωσε|ανοιξε|βαλε|δειξε|show|open|make|put) (?:το |την |the )?(?:πειραμα|προσομοιωση|experiment|simulation)(?: (?:σε|in|on|to))? ?(?:πληρη προβολη|ολη την οθονη|πληρη οθονη|μεγαλο|full screen|full view|bigger|the whole screen)$/;

const COPY = /^(?:(?:βαλε|ανοιξε|φτιαξε|προσθεσε|δειξε) (?:μου |μασ )?(?:(?:αλλο )?ενα |αλλη )?(?:(?:διπλα|ακομα|ακομη|δευτερο|ενα|ιδιο|ιδιο πειραμα|αντιγραφο|αντιγραφο του|αλλο) ?)+(?:πειραμα |του πειραματοσ |ενα )?(?:διπλα|διπλα του|διπλα σε αυτο|για συγκριση)|(?:βαλε|ανοιξε|φτιαξε|προσθεσε) (?:μου |μασ )?διπλα (?:του |σε αυτο )?(?:(?:ενα|αλλο|ακομα|ακομη|δευτερο|ιδιο|το) )+(?:πειραμα|αντιγραφο)|(?:διπλασιασε|αντεγραψε) (?:το |την )(?:πειραμα|προσομοιωση)(?: διπλα)?|(?:duplicate|copy) (?:the |this )(?:experiment|simulation)|(?:put|add|open) (?:another|a second|a copy|one more|a second copy|another one)(?: (?:experiment|copy|one|of it))? (?:beside|next to)(?: it)?)$/;
const TOGETHER = /^(?:(?:ξεκινα|ξεκινησε|τρεξε|παιξε) (?:τα |και τα )?(?:δυο |2 |ολα |δυο πειραματα |2 πειραματα |πειραματα |ολα τα πειραματα )?(?:μαζι|ταυτοχρονα)|(?:start|run|play) (?:them |both |all |both of them |all of them |the experiments |both experiments )?(?:together|at the same time|at once))$/;
const CONTROLS = '(?:τισ ρυθμισεισ|τα χειριστηρια|τουσ δρομεισ|τα κουμπια|the controls|the sliders|the settings)(?: (?:του πειραματοσ|of the experiment))?';
const BARE = new RegExp(`^(?:(?:δειξε|αφησε|ασε|κρατα)(?: μασ| μου)? μονο (?:την εικονα|το σχημα|το σχεδιο)(?: του πειραματοσ)?|(?:show|leave|keep) (?:only|just) the (?:picture|drawing)|(?:κρυψε|βγαλε|hide) ${CONTROLS})$`);
const CONTROLS_BACK = new RegExp(`^(?:δειξε|εμφανισε|φερε|show|bring back)(?: μασ| μου| ξανα| παλι)* ${CONTROLS}(?: ξανα| παλι| again)?$`);
const OWN = /^(?:(?:ασε|αφησε)(?: τουσ| τα)? (?:μαθητεσ|παιδια) να (?:το )?(?:δοκιμασουν|πειραματιστουν|αλλαξουν|παιξουν|δουλεψουν)(?: (?:το πειραμα|μονοι τουσ|μονα τουσ|με το πειραμα))*|(?:ο )?καθε μαθητησ (?:μονοσ του|στο δικο του|το δικο του(?: πειραμα| αντιγραφο)?)|let (?:the |my )?students (?:try|change|explore) (?:it|the experiment)(?: (?:on their own|themselves|by themselves))?|(?:each|every) student on their own)$/;
const FOLLOW = /^(?:(?:οι μαθητεσ|τα παιδια) να (?:με )?ακολουθουν(?: εμενα| ξανα| παλι)*|(?:the )?students (?:should )?follow me(?: again)?|make (?:the )?students follow me(?: again)?)$/;
const WRITE = new RegExp(`^(?:(?:γραψε|βαλε|περασε)(?: μασ| μου)? ${RESULTS} (?:στον|πανω στον) πινακα|(?:write|put) ${RESULTS} on the (?:board|whiteboard)|(?:γραψε|write)(?: μασ| μου| us)? (?:(?:ολα )?τα |τισ |the )?(?:αποτελεσματα|δεδομενα|τιμεσ|results|data|values|readings) (?:του πειραματοσ|απο το πειραμα|(?:of|from) (?:the|this) experiment)(?: (?:στον πινακα|on the board))?)$`);

const SET = '(?:βαλε|βαλτε|κανε|αλλαξε|ρυθμισε|θεσε|ορισε|πηγαινε|παμε|ανεβασε|κατεβασε|αυξησε|μειωσε|set|make|put|change|turn|move|raise|lower|increase|decrease|bring)';
const TO = '(?:στισ|στουσ|στο|στη|στην|στον|στα|σε|ισο με|ιση με|ισα με|ισον|να ειναι|να γινει|ωσ|μεχρι|to be|equal to|to|at|as|=)';
const NUMBER = '([-−]?\\d+(?:[.,]\\d+)?)';
/** «βάλε τη γωνία στις 30 μοίρες», "set the angle to 30 degrees", and just «γωνία 30 μοίρες». */
export const SET_NUMBER = new RegExp(`^(?:(${SET})(?: μου| μασ)? )?(.+?)(?: (${TO}))? (μειον |minus )?${NUMBER} ?(\\D*)$`, 'u');
export const BY = new RegExp(`^(αυξησε|μεγαλωσε|ανεβασε|μειωσε|μικρυνε|κατεβασε|χαμηλωσε|increase|raise|decrease|reduce|lower) (.+?) (?:κατα|by) ${NUMBER} ?(\\D*)$`, 'u');
export const CHANGES: Array<[RegExp, LabChange]> = [
  [/^(?:βαλε|κανε|παμε|πηγαινε|ανεβασε|set|put|turn) (.+?) (?:στο|στη|στην|to|to the|at the|at) (?:μεγιστο|μεγιστη|τερμα|maximum|max|highest)$/, 'max'],
  [/^(?:βαλε|κανε|παμε|πηγαινε|κατεβασε|set|put|turn) (.+?) (?:στο|στη|στην|to|to the|at the|at) (?:ελαχιστο|ελαχιστη|minimum|min|lowest)$/, 'min'],
  [/^(?:μειωσε|κατεβασε|κανε|κοψε) (.+?) (?:στο μισο|στα μισα|μιση|μισο)$|^(?:reduce|cut|make|lower) (.+?) (?:by half|in half|to half|half as (?:big|large|much))$/, 'half'],
  [/^(?:αυξησε|ανεβασε|κανε) (.+?) (?:στο διπλασιο|διπλασι(?:α|ο|ουσ))$|^(?:make) (.+?) (?:twice as (?:big|large|much|fast)|double)$/, 'double'],
  [/^(?:διπλασιασε|double) (.+)$/, 'double'],
  [/^(?:υποδιπλασιασε|halve) (.+)$/, 'half'],
  [/^(?:αυξησε|μεγαλωσε|ανεβασε|increase|raise)(?: λιγο)? (.+?)(?: λιγο| a (?:bit|little))?$/, 'more'],
  [/^(?:μειωσε|μικρυνε|κατεβασε|χαμηλωσε|decrease|reduce|lower)(?: λιγο)? (.+?)(?: λιγο| a (?:bit|little))?$/, 'less'],
];
const PICK = /^(?:βαλε|βαλ|διαλεξε|επιλεξε|κανε|καν|αλλαξε|παμε|πηγαινε|ας παμε|choose|pick|select|use|set|make|switch to|go to|put)(?: (?:το|τη|την|τον|the|it|this))? (.+)$/;
const ON_OFF = /^(δειξε|εμφανισε|αναψε|ενεργοποιησε|show|turn on|switch on|κρυψε|σβησε|αποκρυψε|απενεργοποιησε|hide|turn off|switch off)(?: (?:μασ|us))? (.+)$/;

/** «Κόψτε» on the button is «κόψε» out loud. */
const oneWay = (s: string): string[] => nameWords(s).map((w) => w.replace(/([σψξνρλ])τε$/, '$1ε'));

const act = (a: NonNullable<VoiceAction['act']>, more: Partial<VoiceAction> = {}): VoiceAction => ({ kind: 'run_experiment', act: a, ...more });

/** A command without its polite words, with numbers in digits. */
export const plainSaid = (said: string): string =>
  // «τοις εκατό» is a sign, not the number 100.
  foldedWithDigits(foldName(said).replace(/ (?:τοισ εκατο|επι τοισ εκατο|per ?cent)(?![α-ωa-z])/g, '%'))
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/[!;'’«»"]+|[.,](?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:(?:τωρα|λοιπον|ωραια|now|ok|okay) )?(?:(?:σε )?παρακαλω|μπορεισ να|please|can you|could you|τωρα|now) /, '')
    .replace(/ (?:(?:σε )?παρακαλω|τωρα|please|now)$/, '');

/** `busy`: a quiz or poll is up too, so "the results" may be its own. `waiting`: a question to the teacher is open. */
export function labRule(said: string, lab: LabVoice, now: { busy?: boolean; waiting?: boolean } = {}): VoiceAction | null {
  const t = plainSaid(said);
  if (!t || t.split(' ').length > 18) return null;
  const own = exploreRule(t, lab);
  if (own) return own;
  if (t.split(' ').length > 12) return null;

  if (COPY.test(t)) return act('copy_beside');
  if (OWN.test(t)) return act('students_own_copy');
  if (FOLLOW.test(t)) return act('students_follow');
  if (BARE.test(t)) return act('only_picture');
  if (CONTROLS_BACK.test(t)) return act('show_controls');
  if (lab.playing !== null) {
    if (TOGETHER.test(t)) return act('start_together');
    if (RESTART.test(t)) return act('restart');
    if (START.test(t) && !now.waiting) return act('start');
    // A bare «σταμάτα» is the experiment's while it runs; otherwise it stops Lumina herself.
    if (PAUSE.test(t) && !now.waiting && (lab.playing || /πειραμα|προσομοιωσ|κινηση|experiment|simulation|motion/.test(t))) return act('pause');
  }
  if (WRITE.test(t) && !now.busy) return act('write_results');
  if (lab.measures) {
    if (RECORD.test(t)) return act('record');
    if (HIDE.test(t) && !now.busy) return act('hide_results');
    if (SHOW.test(t) && (lab.hidden || !now.busy)) return act('show_results');
  }
  if (DEFAULTS.test(t)) return act('starting_settings');
  if (CLOSE.test(t)) return act('close');
  if (BIG.test(t)) return act('full_screen');

  const numbers = lab.settings.filter((s) => s.kind === 'number' && s.name);
  /** The one setting meant, or null when none or several fit. */
  const only = (name: string, unit = ''): LabSetting | null => {
    // «αύξησε τη ζήτηση κατά 20%»: of all that speak of demand, the one in per cent.
    const fit = numbers.filter((s) => unit.trim() && s.unit && unitFits(unit, s.unit));
    for (const some of fit.length ? [fit, numbers] : [numbers]) {
      const hit = pickName(name, some.map((s) => s.name));
      if (hit && 'at' in hit) return some[hit.at];
    }
    return null;
  };
  // «κόψε το νήμα»: a button of this experiment, by all the words on it.
  const pressed = lab.buttons.find((b) => { const [a, c] = [oneWay(t), oneWay(b)]; return a.length > 1 && a.length === c.length && a.every((w) => c.includes(w)); });
  if (pressed && !now.waiting) return act('press', { option: pressed });

  const by = BY.exec(t);
  if (by) {
    const s = only(by[2], by[4]);
    if (!s || !unitFits(by[4], s.unit)) return null;
    const down = /^(?:μει|μικ|κατ|χαμ|dec|red|low)/.test(by[1]);
    return { kind: 'set_parameter', param: s.name, value: Number(((s.value as number) + (down ? -1 : 1) * Number(by[3])).toFixed(6)) };
  }
  const set = SET_NUMBER.exec(t);
  if (set) {
    const s = only(set[2], set[6]);
    // Said without a verb and without a unit («μάζα 2»), it may be talk about "mass 2".
    if (s && unitFits(set[6], s.unit) && (set[1] || set[3] || set[6])) {
      const n = Number(set[5].replace('−', '-'));
      return { kind: 'set_parameter', param: s.name, value: set[4] ? -Math.abs(n) : n };
    }
  }
  for (const [re, change] of CHANGES) {
    const m = re.exec(t);
    const s = m && only(m[1] ?? m[2]);
    if (s) return { kind: 'set_parameter', param: s.name, change, value: changedNumber(s as Parameters<typeof changedNumber>[0], change) };
  }
  const flip = ON_OFF.exec(t);
  if (flip) {
    const switches = lab.settings.filter((s) => s.kind === 'switch');
    // The names start with the verb themselves («Δείξε τις ταχύτητες»).
    const hit = pickName(flip[2], switches.map((s) => s.name));
    if (hit && 'at' in hit) return { kind: 'set_parameter', param: switches[hit.at].name, enabled: !/^(?:κρυψε|σβησε|αποκρυψε|απενεργ|hide|turn off|switch off)/.test(flip[1]) };
  }
  const pick = PICK.exec(t);
  return pick ? toOption(pick[1], lab) : null;
}

const toOption = (words: string, lab: LabVoice): VoiceAction | null => {
  if (!nameWords(words).some((w) => w.length >= 3)) return null;
  const all = lab.settings.filter((s) => s.kind === 'choice').flatMap((s) => (s.options || []).map((option) => ({ s, option })));
  // «ασθενές οξύ»: the option, with the name of what is chosen.
  const hit = pickName(words, all.map((o) => o.option)) ?? pickName(words, all.map((o) => `${o.option} ${o.s.name}`));
  return hit && 'at' in hit ? { kind: 'set_parameter', param: all[hit.at].s.name || undefined, option: all[hit.at].option } : null;
};

/**
 * What was said about an experiment as it was being opened («που γλιστράει σε κεκλιμένο, 35 μοίρες, 4
 * κιλά»): the settings that are clear, and the words left for the AI. What only names it is neither.
 */
export function openingSteps(said: string, lab: LabVoice): { steps: VoiceAction[]; left: string[] } {
  const steps: VoiceAction[] = [], left: string[] = [];
  for (const part of labParts(said)) {
    const found = partSteps(part, lab) ?? within(part, lab);
    if (found) {
      steps.push(...found);
      continue;
    }
    const option = toOption(plainPart(part).replace(/^(?:με|with|an?|the|it is|ειναι|να ειναι) /, ''), lab);
    if (option) steps.push(option);
    else if (namesIt(part, lab)) steps.push(...chosenIn(part, lab)); // "strong acid titration": the experiment, and one of its choices
    else left.push(part);
  }
  return { steps, left };
}
/** The choices that single words of a sentence name («στη Σελήνη», «ισχυρού οξέος»). */
function chosenIn(words: string, lab: LabVoice): VoiceAction[] {
  const own = nameWords(lab.title), steps: VoiceAction[] = [];
  for (const w of plainPart(words).replace(/\d\S*/g, ' ').split(' ').filter((x) => x.length > 3 && !/^(?:πειραμα|προσομοιωσ|experiment|simulation)/.test(x) && !own.some((o) => sameWord(o, x)))) {
    const option = toOption(w, lab);
    if (option && !steps.some((s) => s.param === option.param)) steps.push(option);
  }
  return steps;
}
const namesIt = (part: string, lab: LabVoice): boolean => {
  if (/\d/.test(plainPart(part))) return false;
  const meant = findLab(part);
  return Boolean(meant && (meant.title.el === lab.title || meant.title.en === lab.title));
};
/** «a block of 4 kilos on a slope at 35 degrees»: each number with the word before or after it. */
function within(part: string, lab: LabVoice): VoiceAction[] | null {
  const t = plainPart(part);
  const found = [...t.matchAll(/(?<![\d.,])[-−]?\d+(?:[.,]\d+)?(?: ?[^\d\s]+){0,2}/g)];
  if (!found.length) return null;
  const steps: VoiceAction[] = [];
  for (const m of found) {
    const words = m[0].split(' ');
    const before = t.slice(0, m.index).trim().split(' ').filter((w) => w.length > 3).slice(-2);
    // «μήκους 2 μέτρα», «ύψος 45 m» before the bare «45 m».
    const tries = [...before.reverse().map((w) => `${w} ${words.join(' ')}`), ...before.map((w) => `${w} ${words.slice(0, 2).join(' ')}`), words.slice(0, 2).join(' '), words.join(' ')];
    const hit = tries.map((x) => partSteps(x, lab)).find(Boolean);
    if (!hit) return null;
    steps.push(...hit);
  }
  // «a ball at 20 m/s on the Moon»
  return [...steps, ...chosenIn(t, lab)];
}

/** The AI took a ready set-up for a choice that has the same name («κάν' την πλαστική»): only the choice changes, the numbers stay. */
export function choiceNotSetup(steps: VoiceAction[], said: string, lab: LabVoice): VoiceAction[] {
  if (/διαταξ|ετοιμ|παραδειγμα|set ?up|ready|preset|example/.test(foldName(said))) return steps;
  return steps.map((s) => {
    if (s.kind !== 'run_experiment' || s.act !== 'setup' || !s.option) return s;
    const words = nameWords(s.option).filter((w) => w.length > 3);
    const named = words.map((w) => toOption(w, lab)).find((o) => o && nameWords(o.option!).some((w) => nameWords(said).some((x) => sameWord(w, x))));
    return named ?? s;
  });
}

/** Several settings in one breath, each clear by itself: «γωνία 30 μοίρες, μάζα 2 κιλά και χωρίς τριβή». Null when any of them is not. */
export function labSteps(said: string, lab: LabVoice): VoiceAction[] | null {
  const parts = labParts(said);
  if (parts.length > 8) return null;
  const steps = parts.map((p) => partSteps(p, lab));
  if (steps.some((s) => !s) || (parts.length < 2 && !BARE_PART.test(plainPart(said)) && !WITHOUT.test(plainPart(said)))) return null;
  return steps.flat() as VoiceAction[];
}

const labParts = (said: string): string[] =>
  said.replace(/\bfrictionless\b/gi, ', without friction, ').split(/\s*[,;·]\s+(?:και\s+|and\s+)?|\s+(?:και|and)\s+(?:με\s+|with\s+)?|\s+(?=(?:χωρίς|without)\s)/i).map((p) => p.trim()).filter((p) => /\d|\p{L}{3}/u.test(p));
const WITHOUT = /^(?:χωρισ|without|with no|no|μηδενικη|μηδενικο|zero) (?:καθολου |καμια |any |the |την |τη |το )?(.+)$/;
const BARE_PART = /^(?:(?:βαλε|βαλ|κανε|καν|make|set|put|turn) (?:το|τη|την|it|that|this) (?:(?:στισ|στουσ|στα|στο|στη|στην|to|at) )?)?([-−]?\d+(?:[.,]\d+)?) ?(\D+)$/;

const plainPart = (s: string): string => foldedWithDigits(foldName(s)).replace(/[!;'’«»"]+|[.,](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

/** One of the things said about an experiment: a named setting, «χωρίς τριβή», or a number whose unit only one setting has («35 μοίρες»). */
function partSteps(part: string, lab: LabVoice): VoiceAction[] | null {
  const one = labRule(part, lab);
  if (one) return one.kind === 'set_parameter' ? [one] : null;
  const t = plainPart(part);
  const numbers = lab.settings.filter((s) => s.kind === 'number' && s.name);
  const none = WITHOUT.exec(t);
  if (none) {
    const words = nameWords(none[1]).filter((w) => w.length >= 3);
    const hit = words.length ? numbers.filter((s) => (s.min ?? 0) <= 0 && words.every((w) => nameWords(s.name).some((n) => sameWord(n, w)))) : [];
    return hit.length ? hit.map((s) => ({ kind: 'set_parameter' as const, param: s.name, value: 0 })) : null;
  }
  // «ταχύτητα 15», with other settings beside it.
  const named = /^(?:(?:με|with|an?) )?(\D{3,}?) ([-−]?\d+(?:[.,]\d+)?)$/.exec(t);
  if (named && !BARE_PART.test(t)) {
    const hit = pickName(named[1], numbers.map((s) => s.name));
    return hit && 'at' in hit ? [{ kind: 'set_parameter', param: numbers[hit.at].name, value: Number(named[2].replace('−', '-').replace(',', '.')) }] : null;
  }
  const bare = BARE_PART.exec(t);
  if (bare) {
    const fit = numbers.filter((s) => s.unit && unitFits(bare[2], s.unit));
    if (fit.length === 1) return [{ kind: 'set_parameter', param: fit[0].name, value: Number(bare[1].replace('−', '-').replace(',', '.')) }];
  }
  return null;
}

/** The AI's settings for an experiment, with what was plainly said and it left out. Ready set-ups come first: they put every setting back. */
export function withPlainSettings(steps: VoiceAction[], said: string, lab: LabVoice): VoiceAction[] {
  const parts = labParts(said);
  if (parts.length < 2 || !steps.every((s) => s.kind === 'set_parameter' || s.kind === 'run_experiment' || s.kind === 'none')) return steps;
  const named = new Set(steps.map((s) => s.param && foldName(s.param)));
  const left = parts.flatMap((p) => partSteps(p, lab) ?? []).filter((s) => !named.has(foldName(s.param ?? '')));
  if (!left.length) return steps;
  const first = steps.filter((s) => s.kind === 'run_experiment' && s.act === 'setup');
  return [...first, ...steps.filter((s) => !first.includes(s)), ...left];
}
