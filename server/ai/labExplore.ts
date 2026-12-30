import { pickName, type LabVoice } from '../../shared/lab/voice';
import type { VoiceAction } from '../../shared/types';

/**
 * «μέτρησε το βεληνεκές για γωνίες από 10 έως 80», "how does the range depend on the angle?", «βάλε μας μια
 * πρόκληση», "set a target of 40 m for the range": work the open experiment does by itself, understood at once.
 * `t` is folded, with its numbers in digits.
 */
const NUM = '(-?\\d+(?:[.,]\\d+)?)';
const FROM_TO = new RegExp(`(?: τιμεσ| values)? (?:απο|from|between)(?: τισ| τα| τουσ| το)? ${NUM}(?: ?(?:μοιρεσ|°|[a-zα-ω/²]+))? (?:εωσ|μεχρι|ωσ|στισ|στα|στο|και|to|until|and|up to)(?: τισ| τα| τουσ| το)? ${NUM}(?: ?[^\\d]*)?$`);
const ART = '(?:το |τη |την |τον |τα |τισ |τουσ |η |ο |οι |the |an? )?';
const X = '(.+?)', Y = '(.+)';
const SERIES: Array<{ re: RegExp; result: number; setting: number }> = [
  // «μέτρησε το βεληνεκές για γωνίες …», "measure the range for angles …"
  { re: new RegExp(`^(?:μετρησε|καταγραψε|measure|record)(?: μασ| μου)? ${ART}${X} (?:για (?:διαφορ(?:εσ|ετικεσ|ετικα|α|ουσ) |καθε )?|αλλαζοντασ |καθωσ αλλαζει |οσο αλλαζει |for (?:different |various )?|as |against |while changing |changing )${ART}${Y}$`), result: 1, setting: 2 },
  // «κάνε σειρά μετρήσεων αλλάζοντας τη γωνία», "take a series of measurements changing the angle"
  { re: new RegExp(`^(?:κανε|παρε|φτιαξε|βγαλε|δωσε|take|make|do|run)(?: μασ| μου| us)? (?:μια |εναν |a )?(?:σειρα (?:απο )?μετρησε(?:ων|ισ)|πινακα (?:με )?(?:μετρησε(?:ων|ισ)|τιμε(?:ων|σ)|τιμων)|πολλεσ μετρησεισ|μετρησεισ|series of measurements|table of (?:measurements|values)|measurements)(?: (?:για (?:διαφορ(?:εσ|ετικεσ) )?|αλλαζοντασ |με |for (?:different )?|changing |while changing |of )${ART}${Y})?$`), result: 0, setting: 1 },
  // «πώς εξαρτάται το βεληνεκές από τη γωνία», "how does the range change with the angle"
  { re: new RegExp(`^(?:δειξε(?: μασ| μου)? )?(?:πωσ|με ποιον τροπο) (?:εξαρταται|αλλαζει|μεταβαλλεται) ${ART}${X} (?:απο |με |οταν αλλαζει |σε σχεση με |συναρτησει |οσο αλλαζει |καθωσ αλλαζει )${ART}${Y}$`), result: 1, setting: 2 },
  { re: new RegExp(`^(?:show (?:us |me )?)?how (?:does |do )?${ART}${X} (?:depends? on|changes? (?:with|when we change)|var(?:y|ies) with) ${ART}${Y}$`), result: 1, setting: 2 },
  // «κάνε τη γραφική παράσταση του βεληνεκούς με τη γωνία», "graph the range against the angle"
  { re: new RegExp(`^(?:κανε|φτιαξε|σχεδιασε|δειξε)(?: μασ| μου)? ${ART}(?:γραφικη παρασταση|γραφημα|διαγραμμα) (?:του |τησ |των )${X} (?:συναρτησει |ωσ προσ |σε σχεση με |με |απο )(?:του |τησ |των |το |τη |την )?${Y}$`), result: 1, setting: 2 },
  { re: new RegExp(`^(?:graph|plot|chart) ${ART}${X} (?:against|versus|vs|as a function of|over) ${ART}${Y}$`), result: 1, setting: 2 },
];

const CALL = '(?:προκληση|στοχο|στοχοσ|challenge|target|goal|αποστολη|mission)';
const NEW_GOAL = new RegExp(`^(?:(?:βαλε|δωσε|κανε|φτιαξε|θελουμε|θελω|ξεκινα|παμε|give|set|make|start|let'?s have)(?: μασ| μου| τουσ| us| me| them| the class| στην ταξη| στα παιδια)? )?(?:ενα |εναν |μια |αλλη |αλλο |αλλον |νεα |νεο |καινουργι(?:α|ο) |μια αλλη |εναν αλλο |a |an |another |a new |new )*${CALL}(?: (?:με το πειραμα|στο πειραμα|για την ταξη|στην ταξη|with the experiment|for the class|on the experiment))?$`);
const END_GOAL = new RegExp(`^(?:τελοσ|σταματα|βγαλε|σβησε|ακυρωσε|αφαιρεσε|κλεισε|end|stop|remove|cancel|clear)(?: με)? (?:την |το |τον |the )?${CALL}$`);
const GOAL_AT = [
  // «βάλε στόχο βεληνεκές 40 μέτρα», "set a target range of 40 metres"
  new RegExp(`^(?:βαλε|δωσε|θεσε|ορισε|set|give)(?: μασ| us| τουσ| them)? (?:ενα |εναν |a |the )?${CALL}:? (?:το |τη |την |να ειναι |να γινει |for |of |the )*${X} (?:(?:ισο |ιση )?(?:με |στα |στο |στισ |σε )|να ειναι |να γινει |ισον |of |at |= |to be |equal to |to )?${NUM}(?: ?[^\\d]*)?$`),
];
const GOAL_THEN = new RegExp(`^set (?:a |the )?(?:target|goal) of ${NUM}(?: ?[a-z/°%²]+)* for ${ART}${Y}$`);

const value = (s: string) => Number(s.replace(',', '.'));

export function exploreRule(t: string, lab: LabVoice): VoiceAction | null {
  if (!lab.measures) return null;
  if (END_GOAL.test(t)) return { kind: 'run_experiment', act: 'end_challenge' };
  if (NEW_GOAL.test(t)) return { kind: 'run_experiment', act: 'challenge' };
  /** A result by its name. While the experiment runs or hides them none are listed: then the words go on as they are. */
  const result = (words: string): string | null => {
    const names = lab.results.map((r) => r[0]);
    const hit = pickName(words, names);
    return hit && 'at' in hit ? names[hit.at] : names.length ? null : words;
  };
  const then = GOAL_THEN.exec(t), at = GOAL_AT.map((re) => re.exec(t)).find(Boolean);
  if (then || at) {
    const option = result(then ? then[2] : at![1]);
    return option ? { kind: 'run_experiment', act: 'challenge', option, value: value(then ? then[1] : at![2]) } : null;
  }
  const range = FROM_TO.exec(t);
  const said = range ? t.slice(0, range.index) : t;
  const numbers = lab.settings.filter((s) => s.kind === 'number' && s.name).map((s) => s.name);
  for (const { re, result: r, setting } of SERIES) {
    const m = re.exec(said);
    if (!m) continue;
    const named = m[setting];
    const hit = named ? pickName(named, numbers) : null;
    if (named && !(hit && 'at' in hit)) continue;
    const option = r ? result(m[r]) : undefined;
    // «μέτρησε τον χρόνο για …» of something this experiment does not show.
    if (r && !option) continue;
    return { kind: 'run_experiment', act: 'measure_series', ...(hit && 'at' in hit ? { param: numbers[hit.at] } : {}), ...(option ? { option } : {}), ...(range ? { from: value(range[1]), to: value(range[2]) } : {}) };
  }
  return null;
}
