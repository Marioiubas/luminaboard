import type { VoiceAction } from '../../shared/types';
import { asksExactDrawing } from './exactDrawing';
import { placeOfIt } from './cardRule';
import { placeSaidLast } from './placedWriting';
import { shapeRule, COLOURS, SIZES } from './shapeRule';
import { PAPER, stickyRule } from './stickyRule';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε Κύματα στον πίνακα παρακαλώ», "write Waves at the top right in red": how and where it is written, apart from what is
 * written. What is left is read as any other command, so these words never end up on the slide.
 */
export interface How { plain: string; /** «Τη λέξη όριο»: these words, whatever they may mean. */ literal?: boolean; color?: string; size?: 'small' | 'large'; capitals?: boolean; position?: VoiceAction['position'] }

const WRITES = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:γραψε|γραψτε|σημειωσε|write(?: down)?)(?: (?:μου|μασ|τουσ|me|us))?(?= )/u;
const POLITE = /[\s,]+(?:(?:σε )?παρακαλω|αν μπορεισ|για μενα|για εμασ|please|if you can|for me|for us|για να (?:το |τα |την? )?(?:δουν|βλεπουν|αντιγραψουν|δει|βλεπει)(?: ολοι| ολη η ταξη| η ταξη| τα παιδια| οι μαθητεσ)?|so (?:that )?(?:everyone|they|the class|the students) can (?:see|read|copy)(?: it)?)$/u;
const ON_BOARD = /\s+(?:(?:πανω )?(?:στον|στο) (?:ασπρο)?πινακα|στη διαφανεια|(?:up )?on(?:to)? the (?:(?:white|black)?board|slide|screen))$/u;
const WORD = '[^\\s,.;:]+';
const LAST = new RegExp(`\\s(?:με|σε|in|with|using)((?: ${WORD}){1,4})$`, 'u');
/** The longest first: «με μεγάλα γράμματα», not «με μεγάλα». */
const FIRST = [4, 3, 2, 1].map((n) => new RegExp(`^ (?:με|σε|in|with)((?: ${WORD}){${n}})[\\s,:]+(?=\\S)`, 'u'));
const FILLER = /^(?:γραμματα|χρωμα|μελανι|μαρκαδορο|letters?|ink|colou?r|text|writing|λιγο|πολυ|very|the)$/, CAPITALS = /^(?:κεφαλαια|capitals?|uppercase|caps)$/;
/** Said of the words, and not among the things the board can do in one step: for the AI. */
const OTHER = /(?:^| )(?:(?:με |in )?(?:πλαγια|εντονα|υπογραμμισμεν\S*|bold|italics?|underlined|crossed out)(?: (?:γραμματα|letters))?|(?:δυο|τρεισ|τεσσερισ|πεντε|\d+) φορεσ|twice|(?:two|three|four|five|\d+) times)$/u;
/** «Το φως είναι κόκκινο», "the light turns in red": the colour belongs to the sentence. */
const VERB_BEFORE = /(?:^| )(?:is|are|was|were|turns?|goes|dressed|painted|ειναι|ηταν|γινεται|βαφεται)$/u;

/** «μεγάλα κόκκινα γράμματα», "big red letters": nothing else among them. */
function styleOf(words: string): Omit<How, 'plain'> | null {
  const how: Omit<How, 'plain'> = {};
  for (const w of words.trim().split(/ +/)) {
    const color = COLOURS.find(([re]) => re.test(w))?.[1], size = SIZES.find(([re]) => re.test(w))?.[1];
    if (color && !how.color) how.color = color;
    else if (size && !how.size) how.size = size;
    else if (CAPITALS.test(w)) how.capitals = true;
    else if (!FILLER.test(w)) return null;
  }
  return how.color || how.size || how.capitals ? how : null;
}

/** The style at the end of `t`, and where it starts. */
function styleLast(t: string): { at: number; how: Omit<How, 'plain'> } | null {
  // The longest run of style words: «με μεγάλα κόκκινα γράμματα», not only «γράμματα».
  const m = LAST.exec(t), how = m && styleOf(m[1]);
  return m && how && !VERB_BEFORE.test(t.slice(0, m.index)) ? { at: m.index, how } : null;
}

/** «Βάλε τη λέξη Κύματα πάνω δεξιά», "add a title that says Waves": writing, with another verb. */
const PUTS = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:βαλε|προσθεσε|put|add|insert)(?: (?:μου|μασ|me|us))? (?:(?:(?:ενα|εναν|μια|τον|το|τη|την|an?|the) )?(?:τιτλο|επικεφαλιδα|κειμενο|title|heading|text)(?: που (?:να )?(?:λεει|γραφει)|,? (?:that|which) (?:says|reads)| saying| με (?:τη λεξη|τισ λεξεισ))|(?:τη λεξη|τη φραση|τισ λεξεισ|the words?|the phrase))[ :]+(?=\S)/u;
/** «Γράψε τώρα τον τίτλο …», «γράψε εκεί …»: said to Lumina, not for the board. */
const ASIDE = /^ (?:τωρα|ξανα|παλι|again|εκει|εδω|λοιπον|now|also|there)[ ,]+(?=\S)(?!(?:is|are|was|were|we|you|it|will|υπαρχ\S*|ειναι)(?: |$))/u;

/** null: said plainly. `plain: ''`: said with something only the AI can do. */
export function howWritten(text: string): How | null {
  let said = text.trim().replace(/[.!]+$/, ''), t = foldGreek(said);
  const puts = t.length === said.length ? PUTS.exec(t) : null;
  if (puts) { const word = /[α-ω]/.test(puts[0]) ? 'γράψε τη λέξη ' : 'write the word '; said = word + said.slice(puts[0].length); t = foldGreek(said); }
  const start = WRITES.exec(t);
  if (t.length !== said.length || !start) return null;
  const how: Omit<How, 'plain'> = {}, cut = (at: number) => { said = said.slice(0, at).trimEnd(); t = t.slice(0, said.length); };
  const whole = said;
  for (let i = 0; i < 5; i++) {
    const end = POLITE.exec(t) ?? ON_BOARD.exec(t);
    if (end && end.index > start[0].length) { cut(end.index); continue; }
    const style = styleLast(t);
    if (style && style.at > start[0].length) { Object.assign(how, style.how); cut(style.at); continue; }
    // «… με μπλε γράμματα πάνω δεξιά»: the place after the style. Alone, the place is read elsewhere.
    const place = placeSaidLast(t), before = place && !how.position ? styleLast(t.slice(0, place.at)) : null;
    if (place && before && before.at > start[0].length) { Object.assign(how, before.how, { position: place.position }); cut(before.at); continue; }
    break;
  }
  if (OTHER.test(t.slice(start[0].length))) return { plain: '' };
  const head = said.slice(0, start[0].length);
  let rest = said.slice(start[0].length);
  const aside = ASIDE.exec(foldGreek(rest));
  if (aside) rest = ` ${rest.slice(aside[0].length)}`;
  // «Γράψε με κόκκινο Προσοχή».
  const f = foldGreek(rest), first = FIRST.map((re) => re.exec(f)).find((m) => m && styleOf(m[1])), style = first && styleOf(first[1]);
  if (first && style) { Object.assign(how, style); rest = ` ${rest.slice(first[0].length)}`; }
  if (OTHER.test(foldGreek(rest).split(' ').slice(0, 3).join(' ').trim())) return { plain: '' };
  // «Γράψε το με κόκκινο», "write this on the board": something else is meant.
  if (/^ ?(?:το|τα|τη|την|τον|αυτο|αυτα|αυτη|αυτην|it|this|that|them|these|those)$/.test(foldGreek(rest).trimEnd())) return { plain: '' };
  // «Γράψε τη λέξη Κύματα»: the word itself.
  const word = /^ (?:τη λεξη|τη φραση|τισ λεξεισ|την προταση|the words?|the phrase|the sentence)[ :]+(?=\S)/u.exec(foldGreek(rest));
  if (word) {
    rest = rest.slice(word[0].length);
    const at = how.position ? null : placeSaidLast(foldGreek(rest));
    if (at && at.at && rest.slice(0, at.at).trim().split(/\s+/).length <= 3) { how.position = at.position; rest = rest.slice(0, at.at); }
    rest = ` ${rest.trim().replace(/^[«"“']+|[»"”']+$/g, '')}`;
  }
  const plain = `${head}${rest}`;
  if (plain === whole || !rest.trim()) return null;
  // A long sentence that ends in a colour may be the sentence itself.
  if ((how.color || how.size) && rest.trim().split(/\s+/).length > 8) return null;
  return { plain: word ? rest.trim() : plain, ...(word ? { literal: true } : {}), ...how };
}

/** «ΥΠΕΡ», not «ΥΠΈΡ». */
const inCapitals = (text: string): string => text.normalize('NFD').replace(/(\p{Script=Greek})[\u0300\u0301\u0342]/gu, '$1').normalize('NFC').toLocaleUpperCase('el');

/** What was written plainly, with its style. null: this step cannot carry it. */
export function withHow(step: VoiceAction | null, how: How): VoiceAction | null {
  const { plain: _, literal: __, color, size, capitals, position } = how;
  if (!step) return null;
  if (!color && !size && !capitals && !position) return step;
  if ((step.kind !== 'write_on_board' && step.kind !== 'write_formula') || (color && step.color) || (position && step.position)) return null;
  if (step.kind === 'write_formula' && (size || capitals)) return null;
  const text = capitals && step.text ? inCapitals(step.text) : step.text;
  return { ...step, ...(text ? { text } : {}), ...(color ? { color } : {}), ...(size ? { size } : {}), ...(position ? { position } : {}) };
}

/** «… και κάνε το κόκκινο», "… and put it at the top right": about what the step before has just made, so the two are one step. */
export function madeSo(step: VoiceAction, said: string): VoiceAction | null {
  if (!/^(?:write_on_board|write_formula|add_shape|add_sticky)$/.test(step.kind)) return null;
  const position = placeOfIt(said);
  if (position) return step.position ? null : { ...step, position };
  const m = /^(?:κανε|βαψε|χρωματισε|make|colou?r|paint)\s*(?:το|τον|τη|την|it) (\S.*)$/u.exec(foldGreek(said.trim().replace(/[.!]+$/, '')).replace(/['’]/g, ' ')), how = m && styleOf(m[1].replace(/^πιο /, ''));
  if (!how || how.capitals) return null;
  if (step.kind === 'add_sticky') { const paper = !how.size && PAPER.find(([w]) => m![1].split(' ').some((x) => new RegExp(`^(?:${w})$`, 'u').test(x)))?.[1]; return paper ? { ...step, stickyColor: paper } : null; }
  return (how.color && step.color) || (how.size && (step.size || step.kind === 'write_formula')) ? null : { ...step, ...(how.color ? { color: how.color } : {}), ...(how.size ? { size: how.size } : {}) };
}

const NUMBERS: Array<[RegExp, number]> = [[/^(?:δυο|2|two)$/, 2], [/^(?:τρια|τρεισ|3|three)$/, 3], [/^(?:τεσσερα|τεσσερισ|τεσσερεισ|4|four)$/, 4], [/^(?:πεντε|5|five)$/, 5], [/^(?:εξι|6|six)$/, 6]];
const MAKE = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:βαλε|βαλτε|προσθεσε|κολλησε|φτιαξε|κανε|σχεδιασε|ζωγραφισε|γραψε|add|put|stick|make|create|draw|sketch)(?: (?:μου|μασ|me|us))? /u;
const ONE_OF: Array<[RegExp, string]> = [
  [/^(?:κυκλουσ|κυκλοι|κυκλακια)$/, 'κυκλο'], [/^τετραγωνα(?:κια)?$/, 'τετραγωνο'], [/^(?:ορθογωνια|πλαισια|κουτια|κουτακια)$/, 'ορθογωνιο'], [/^τριγωνα(?:κια)?$/, 'τριγωνο'], [/^(?:βελη|βελακια)$/, 'βελοσ'], [/^(?:γραμμεσ)$/, 'γραμμη'],
  [/^(circle|square|rectangle|frame|triangle|diamond|arrow|line)s$/, '$1'], [/^boxes$/, 'box'],
];
const list = (s: string): string[] => s.split(/\s*[,;]\s*(?:(?:και|κι|and)\s+)?|\s+(?:και|κι|and)\s+/i).map((x) => x.trim().replace(/^[«"“'\s]+|[»"”'\s]+$/g, '')).filter(Boolean);

/** «Βάλε τρία αυτοκόλλητα που λένε Στερεό, Υγρό και Αέριο», "draw three red arrows", «έναν κύκλο και ένα τρίγωνο»: one step for each. */
export function severalOf(text: string): VoiceAction[] | null {
  const said = text.trim().replace(/[.!]+$/, ''), t = foldGreek(said), make = MAKE.exec(t);
  if (t.length !== said.length || !make) return null;
  let rest = t.slice(make[0].length), from = make[0].length;
  const words = rest.split(' '), n = NUMBERS.find(([re]) => re.test(words[0]))?.[1];
  if (n) { from += words[0].length + 1; rest = t.slice(from); }
  const labels = (at: number): string[] | null => { const all = list(said.slice(at)); return (n ? all.length === n : all.length > 1) && all.length <= 8 && all.every((x) => x.length <= 60) ? all : null; };
  const notes = /^(?:(\S+) )?(?:αυτοκολλητα(?: χαρτακια)?|χαρτακια|sticky notes|stickies|post-?its)(?: (\S+))??\s*(?::|(?:που (?:να )?(?:λενε|γραφουν)|με τισ λεξεισ|με τα λογια|(?:that|which) (?:say|read)|saying|with the words)[ :])\s*(?=\S)/u.exec(rest);
  if (notes) {
    const hue = notes[1] ?? notes[2], paper = hue && PAPER.find(([w]) => new RegExp(`^(?:${w})$`, 'u').test(hue))?.[1], all = labels(from + notes[0].length);
    return (hue && !paper) || !all ? null : all.map((x): VoiceAction => ({ kind: 'add_sticky', text: x[0].toUpperCase() + x.slice(1), ...(paper ? { stickyColor: paper } : {}) }));
  }
  if (n) {
    if (asksExactDrawing(said)) return null;
    const tells = / (?:που (?:να )?(?:λενε|γραφουν)|με τισ λεξεισ|(?:that|which) (?:say|read)|with the words)[ :]+(?=\S)/u.exec(rest), what = tells ? rest.slice(0, tells.index) : rest;
    const names = tells ? labels(from + tells.index + tells[0].length) : null;
    if (tells && !names) return null;
    const one = shapeRule(`draw a ${what.split(' ').map((w) => { const f = ONE_OF.find(([re]) => re.test(w)); return f ? w.replace(f[0], f[1]) : w; }).join(' ')}`);
    return !one || one.position || one.label || what.split(' ').every((w) => !ONE_OF.some(([re]) => re.test(w))) ? null : Array.from({ length: n }, (_, i): VoiceAction => ({ ...one, ...(names ? { label: names[i] } : {}) }));
  }
  // «έναν κύκλο και ένα τρίγωνο»: the verb is said once.
  const verb = said.slice(0, make[0].length), parts: string[] = [], seam = /\s*(?:,\s*(?:(?:και|κι|and)\s+)?|\s(?:και|κι|and)\s+)(?=(?:ενα|εναν|μια|an?|one|another|αλλο ενα|αλλη μια)\s)/gu;
  let at = 0;
  for (const m of rest.matchAll(seam)) { parts.push(said.slice(from + at, from + m.index)); at = m.index + m[0].length; }
  parts.push(said.slice(from + at));
  if (parts.length < 2 || parts.length > 6) return null;
  const steps = parts.map((p) => { const one = p.replace(/^(?:άλλο ένα|another)\s/iu, (w) => (/^a/i.test(w) ? 'a ' : 'ένα ')); return shapeRule(`${verb}${one}`) ?? stickyRule(`${verb}${one}`, () => true); });
  return steps.every(Boolean) ? (steps as VoiceAction[]) : null;
}
