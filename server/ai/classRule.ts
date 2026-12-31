import { compileExpression } from '../../shared/diagram/expr';
import type { RoomState, VoiceAction } from '../../shared/types';
import { clean } from './exactWords';
import { roomAnswer } from './roomAnswers';
import { spokenFormula } from './spokenFormula';
import { makeGroups, makeTable, pickStudents } from './voiceToolEngines';

/** What is asked for in every lesson and needs no thinking: a table of values, a long timer, someone to answer, groups, a copy of the slide. */
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )+/;
const N = '(-?\\d+(?:\\.\\d+)?)';
const DO = '(?:(?:φτιαξ|καν|γραψ|βαλ|δειξ|φερ)(?:ε|εισ|τε)|θελω|make|write|draw|show|give|create|do)(?: (?:μου|μασ|me|us))? ';
const TABLE = new RegExp(`^(?:${DO})?(?:εναν? |τον |a |the )?(?:πινακα(?:σ)? τιμων|value table|table of values) (?:για |τησ |του |for |of )(.+)$`);
const RANGE = new RegExp(`^(.+?) (?:(?:για|με|with|for|where) (?:το |τα )?(?:x|χι|χ) )?(?:απο|from) (?:το )?${N} (?:μεχρι|εωσ|ωσ|στο|to|up to|until)(?: και)?(?: το)? ${N}(?: (?:με|with|in)(?: a)? (?:βημα|step(?:s)?)(?: of| ισο με)? ${N}| ανα ${N}| in ${N}s)?$`);

function table(t: string, room: RoomState): VoiceAction | null {
  const said = TABLE.exec(t.replace(/(?<!\p{L})(?:μειον|πλην|minus|negative) (?=\d)/gu, '-'));
  if (!said) return null;
  const range = RANGE.exec(said[1]), expr = spokenFormula(range ? range[1] : said[1]);
  if (!expr || !/x/.test(expr) || /[<>=]/.test(expr)) return null;
  try { compileExpression(expr); } catch { return null; }
  const step = range?.slice(4).find(Boolean), [from, to] = range ? [Number(range[2]), Number(range[3])] : [undefined, undefined];
  if (range && !(from! < to!)) return null;
  const made = makeTable({ kind: 'make_table', expr, from, to, ...(Number(step) > 0 ? { step: Number(step) } : {}) }, room);
  return made.kind === 'none' ? null : made;
}

/** «μισή ώρα», «ένα τέταρτο», «δύο και μισό λεπτά», "an hour and a half": in seconds. */
const LONG: Array<[RegExp, (n: number) => number]> = [
  [/^(?:μιση ωρα|μισαωρο|half an hour|a half hour)$/, () => 1800],
  [/^(?:(?:1|μια|ενα) ωρα|an hour|(?:1|one) hour)$/, () => 3600],
  [/^(?:μιαμιση ωρα|(?:1|μια) ωρα και μιση|(?:1|one) and a half hours|an hour and a half)$/, () => 5400],
  [/^(?:(?:1|ενα) τεταρτο(?: τησ ωρασ)?|(?:a )?quarter of an hour)$/, () => 900],
  [/^(?:3|τρια) τεταρτα$/, () => 2700],
  [/^(\d+) (?:και μισ[οα]|and a half) (?:λεπτα|λεπτο|minutes?)$/, (n) => n * 60 + 30],
  [/^(\d+) (?:λεπτα|minutes?) (?:και μισο|and a half)$/, (n) => n * 60 + 30],
];
const TIMER = /^(?:(?:βαλ|ξεκιν|ξεκινησ|δωσ)(?:ε|α|εισ|τε)(?: (?:τουσ|μασ|μου))? |(?:start|set|put on|give (?:them|us)) )?(?:ενα |a |the )?(?:(?:χρονομετρο|αντιστροφη μετρηση|timer|countdown)(?: (?:για|στη|στα|σε|for|of|to))? (.+)|(.+) (?:χρονομετρο|αντιστροφη μετρηση|timer|countdown))$/;
function timer(t: string): VoiceAction | null {
  const m = TIMER.exec(t), said = m?.[1] ?? m?.[2];
  for (const [re, of] of said ? LONG : []) { const k = re.exec(said!); if (k) return { kind: 'start_timer', seconds: Math.min(of(Number(k[1])), 3 * 3600) }; }
  return null;
}

const RANDOM = '(?: (?:στην τυχη|τυχαια|τυχαιουσ|at random|randomly))?(?: (?:να (?:απαντησ(?:ει|ουν)|σηκωθ(?:ει|ουν))|to answer))?';
const PICK = new RegExp(`^(?:διαλεξ(?:ε|εισ|τε)|επιλεξ(?:ε|τε)|βγαλε|pick|choose|select)(?: (?:μου|μασ|me|us))? (?:(?:εναν? |μια |a |an |1 )?(?:τυχαιο |τυχαια |random )?(?:μαθητη|μαθητρια|παιδι|καποιον|student|pupil|someone|somebody)|(\\d+) (?:τυχαι(?:ουσ|α) |random )?(?:μαθητεσ|παιδια|students|pupils))${RANDOM}$`);
const CLASS = '(?:την ταξη|τουσ μαθητεσ|τα παιδια|τουσ|the class|the students|the pupils|them|everyone)';
const GROUPS = new RegExp(`^(?:χωρισ(?:ε|εισ|τε)|μοιρασ(?:ε|τε)|βαλε|split|divide|put)(?: ${CLASS})? (?:σε|into|in) (?:(\\d+) (?:τυχαιεσ |random )?(?:ομαδεσ|groups|teams)|(?:τυχαιεσ |random )?(?:ομαδεσ|groups|teams) (?:των|με|of) (\\d+)(?: (?:ατομων|ατομα|μαθητων|παιδιων|students))?|(ζευγαρια|ζευγη|pairs))(?: (?:στην τυχη|τυχαια|at random|randomly))?$`);
const COPY = /^(?:αντιγραψε|αντεγραψε|διπλασιασε|κανε (?:ενα )?αντιγραφο(?: απο)?|duplicate|copy|make a copy of)(?: (?:αυτη(?:ν)? |the |this )?(?:την |τη |τησ )?(?:διαφανεια(?:σ)?|σελιδα(?:σ)?|slide|page))(?: αυτη(?:ν)?)?$/;

/** «Αναίρεσε τα δύο τελευταία», "undo twice": how many steps back. */
const BACK = /^(?:undo (?:the )?(?:last )?(\d{1,2}|twice)(?: (?:times|things|steps|changes|actions))?|(?:αναιρεσε|παρε πισω)(?: (?:τα|τισ|το))? (?:(\d{1,2}) (?:τελευται(?:α|εσ)|φορεσ|βηματα|αλλαγεσ|κινησεισ)|τελευται(?:α|εσ) (\d{1,2}))(?: (?:πραγματα|αλλαγεσ|κινησεισ|ενεργειεσ|βηματα))?(?: (?:που|that) .{1,20})?)$/;

export function classRule(raw: string, room: RoomState): VoiceAction | null {
  const t = clean(raw).replace(PLEASE, '');
  const found = table(t, room) ?? timer(t) ?? roomAnswer(t, room);
  if (found) return found;
  const pick = PICK.exec(t);
  if (pick) { const count = pick[1] ? Number(pick[1]) : 1; return count >= 1 && count <= 10 ? pickStudents({ kind: 'pick_student', who: 'anyone', count }, room) : null; }
  const back = BACK.exec(t);
  if (back) { const count = back[1] === 'twice' ? 2 : Number(back[1] ?? back[2] ?? back[3]); return count >= 1 && count <= 20 ? { kind: 'undo', ...(count > 1 ? { count } : {}) } : null; }
  const groups = GROUPS.exec(t);
  if (groups) {
    const n = Number(groups[1] ?? groups[2] ?? 2);
    return n < 2 || n > 15 ? null : makeGroups({ kind: 'make_groups', ...(groups[1] ? { groupCount: n } : { count: n }) }, room);
  }
  return COPY.test(t) ? { kind: 'duplicate_slide' } : null;
}
