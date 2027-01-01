import { bookKeyOf } from '../../shared/books/widget';
import { cardLab } from './cardTitle';
import { formulaFor, formulasOf } from '../../shared/lab/formulas';
import { labIdOf } from '../../shared/lab/widget';
import type { RoomState, VoiceAction } from '../../shared/types';
import { cardsHere } from './cardRule';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε Άσκηση 1 δίπλα στο πείραμα», "draw a circle next to the experiment": what to write or draw, without where. The
 * place is not part of the text; the board reads it from the sentence and makes room there.
 */
const MAKES = /^(?:(?:λουμινα|lumina)[, ]+)?(?:(?:σε )?παρακαλω |please |can you |could you |μπορεισ να )?(?:γραψε|γραψεισ|σημειωσε|σχεδιασε|σχεδιασεισ|ζωγραφισε|φτιαξε|κανε(?= (?:εναν?|μια|τη γραφικη|γραφικη|πινακα) )|βαλε(?= (?:τον|την) (?:τυπο|εξισωση) )|write|draw|sketch|plot|graph|chart)(?= )/;
const LAB = 'πειραμα|προσομοιωση|experiment|simulation';
const BOOK = '(?:σελιδα του )?βιβλιου?|σελιδα|(?:book|textbook)(?: page)?|page(?: of the book)?';
const NEAR = new RegExp(`[\\s,]*(?<!\\p{L})(?:(?:ακριβωσ |right |just )?(?:(?:διπλα|στο πλαι|πλαι|κατω|(?:ε)?πανω) (?:απο |σε |με )?(?:το |τη |την |στο |στη |στην |αυτο το |αυτη τη )?|(?:next to|beside|alongside|below|beneath|underneath|under|above) (?:the |this |that )?))(?:(${LAB})|(${BOOK}))(?!\\p{L})(?! (?:του|τησ|των|με|για|of|about|with|that) )`, 'u');

export function withoutCardPlace(text: string, room: RoomState): string | null {
  const said = text.trim(), folded = foldGreek(said);
  if (folded.length !== said.length || said.includes(':')) return null;
  const verb = MAKES.exec(folded), m = verb && NEAR.exec(folded);
  // «Πάνω στο πείραμα» is on it, not over it.
  if (!verb || !m || /πανω στ/.test(m[0]) || !cardsHere(room).some((w) => (m[1] ? labIdOf(w.widgetKind) : bookKeyOf(w.widgetKind)))) return null;
  // «Γράψε το θερμόμετρο είναι δίπλα στο πείραμα»: dictated, all of it.
  if (/(?:ειναι|ηταν|βρισκ(?:εται|ονται)|μπαιν(?:ει|ουν)| is| are| was| stands?| sits?| goes?| stays?)$/.test(folded.slice(0, m.index))) return null;
  const rest = `${said.slice(0, m.index)} ${said.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').replace(/ (?=[.,!])/g, '').trim();
  return rest.length > verb[0].length + 1 ? rest : null;
}

/** The same for a step the AI made: «έναν κύκλο δίπλα στο πείραμα» is drawn as «έναν κύκλο». */
export function stepWithoutPlace(step: VoiceAction, room: RoomState): VoiceAction {
  if (!step.text || !/^(?:write_on_board|write_formula|draw_diagram|visualise|organise)$/.test(step.kind)) return step;
  const rest = withoutCardPlace(`write ${step.text}`, room);
  return rest ? { ...step, text: rest.slice('write '.length) } : step;
}

/**
 * «Γράψε δίπλα γιατί σταθεροποιείται η ταχύτητα», "write next to it that …": beside what, is not said. The place is no part of
 * the text. «Γράψε το βιβλίο είναι δίπλα» is dictated.
 */
// «Διπλά συνδεδεμένη λίστα» is no place, though it folds like one.
const ASIDE = '(?:(?:ακριβωσ |απο |εκει |right |just )?(?:διπλα(?! συνδεδεμεν)|στο πλαι|πλαι)(?: (?:του|τησ|σ αυτο|σε αυτο|σε αυτη(?:ν)?)(?= ))?|(?:right |just )?(?:next to|beside|alongside) (?:it|this|that)|to the side|at the side|on the side)';
const FIRST = new RegExp(`^((?:(?:λουμινα|lumina)[, ]+)?(?:γραψε|γραψεισ|σημειωσε|σχεδιασε|ζωγραφισε|write|note|draw|sketch)(?: (?:μου|μασ|τουσ|me|us|down))?) ${ASIDE}[:,]? +(?!(?:στο|στη|στην|στον|στα|στισ|στουσ|σε|απο|με|of)(?!\\p{L}))(?=\\S)`, 'u');
const LAST = new RegExp(`^(?:(?:λουμινα|lumina)[, ]+)?(?:γραψε|γραψεισ|σημειωσε|write)(?: (?:μου|μασ|τουσ|me|us|down))? .*\\S,? ${ASIDE}[.!]?$`, 'u');
export function withoutAside(text: string): string | null {
  const said = text.trim(), folded = foldGreek(said);
  if (folded.length !== said.length) return null;
  const first = FIRST.exec(folded);
  if (first) return `${said.slice(0, first[1].length)} ${said.slice(first[0].length)}`;
  if (!LAST.test(folded) || said.includes(':')) return null;
  const at = new RegExp(`,? ${ASIDE}[.!]?$`, 'u').exec(folded)!.index, start = folded.slice(0, at);
  return /(?:ειναι|ηταν|βρισκ(?:εται|ονται)|μπαιν(?:ει|ουν)|μεν(?:ει|ουν)|παει|και| is| are| was| stands?| sits?| goes?| stays?| and)$/.test(start) ? null : said.slice(0, at);
}

const NAME = /^(?:γραψε|γραψεισ|βαλε|write|put)(?: (?:μασ|μου|us|me|down))? (?:(?:ωσ|για|as) )?(?:το ονομα|τον τιτλο|the (?:name|title)) (?:του πειραματοσ|αυτου του πειραματοσ|of (?:the|this) experiment)(?: (?:στον πινακα|on the board))?$/;
/** Words that speak of the experiment without naming it: no name of a formula, and nothing to write as it stands. */
const OF_IT = /(?<!\p{L})(?:(?:του|αυτου του) πειραματοσ|(?:για|απο) (?:αυτο )?το πειραμα|(?:of|for|about|behind|from) (?:the|this) experiment)(?!\p{L})(?! (?:του|τησ|των|με|για|of|about|with|that)(?!\p{L}))/u;

/** «Γράψε τους τύπους του πειράματος», «γράψε τον τύπο» with the experiment open, "write the equations behind this experiment". */
const ONE_FORMULA = /^(?:γραψε|γραψεισ|βαλε|δειξε|write|put|show)(?: (?:μασ|μου|us|me|down|up))?(?: (?:τον|την|the))? (?:τυπο|εξισωση|formula|equation) (?:(?:για )?(?:τησ|του|την|τη|το|τον)|(?:of|for)(?: the)?) (.+?)(?: (?:του πειραματοσ|(?:of|for|in) (?:the|this) experiment))?(?: (?:στον πινακα|εδω|on the board|here))?$/u;
const FORMULAS = /^(?:γραψε|γραψεισ|βαλε|δειξε|write|put|show)(?: (?:μασ|μου|us|me|down|up))?(?: (?:ολουσ|ολεσ|all))?(?: (?:τουσ|τον|τισ|την|the))?(?: (?:βασικ|κυρι|μαθηματικ|main|basic|key)\p{L}*)? (?:(τυπουσ|εξισωσεισ|formulas|formulae|equations)|τυπο|εξισωση|formula|equation)(?: (?:(?:του|αυτου του) πειραματοσ|(?:για|απο) (?:αυτο )?το πειραμα|που (?:ισχυουν|ισχυει|χρησιμοποιει|περιγραφουν|περιγραφει|εξηγουν|εξηγει) (?:σε αυτο )?(?:το|στο) πειραμα|(?:of|for|about|behind|from|in) (?:the|this) experiment))?(?: (?:στον πινακα|εδω|on the board|here))?$/u;

/**
 * «Γράψε τον τίτλο του πειράματος»: its own. Its formulas: from our list of them, as the experiment runs on them. Anything
 * else about it, or an experiment without formulas: null, the AI knows which experiment is open.
 */
export function ofTheExperiment(text: string, room: RoomState, labTitle?: string): { action: VoiceAction | null } | null {
  const t = foldGreek(text).replace(/[.!,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (text.includes(':') || !/^(?:γραψε|γραψεισ|βαλε|δειξε|write|put|show) /.test(t)) return null;
  const labs = cardsHere(room).map((w) => cardLab(w, room)).filter((x) => x !== undefined);
  const lab = labs.find((x) => x.called(labTitle)) ?? labs.pop();
  if (!lab) return null;
  const title = room.language === 'en' ? lab.shown.en : lab.shown.el, formulas = FORMULAS.exec(t);
  if (NAME.test(t)) return { action: { kind: 'write_on_board', text: title } };
  const latex = formulas && formulasOf(lab.example ? `studio:${lab.example}` : lab.id, room.language !== 'en', Boolean(formulas[1]));
  if (latex) return { action: { kind: 'write_formula', latex, label: title } };
  const one = ONE_FORMULA.exec(t), mine = one && formulaFor(lab.example ? `studio:${lab.example}` : lab.id, room.language !== 'en', one[1]);
  if (mine) return { action: { kind: 'write_formula', latex: mine, label: title } };
  return OF_IT.test(t) && /^(?:γραψε|γραψεισ|write)/.test(t) ? { action: null } : null;
}
