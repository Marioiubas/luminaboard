import type { RoomState, VoiceAction } from '../../shared/types';
import { MOST_COLUMNS, MOST_ROWS } from '../../shared/diagram/organise';
import { clean } from './exactWords';
import { layoutSpec } from './diagramEngine';

/** Setting the slide up for work, and the clock: the board in parts, an empty table, a printout, how much time is left. */
const BOARD = '(?:τον πινακα|τη διαφανεια|την διαφανεια|τη σελιδα|την οθονη|το ταμπλο|(?:the |this )?(?:board|whiteboard|slide|page|screen))';
const PART = '(?: (?:ισα |equal )?(?:μερη|στηλεσ|κομματια|τμηματα|γραμμεσ|σειρεσ|ζωνεσ|parts|columns|halves|rows|sections|pieces))?';
const FLAT = '(οριζοντι(?:α|εσ|ων)|με οριζοντια γραμμη|horizontally|with a horizontal line)', TALL = '(?:καθετ(?:α|εσ)|κατακορυφα|με (?:μια )?(?:καθετη|κατακορυφη) γραμμη|vertically|with a vertical line)';
const SPLIT = new RegExp(`^(?:χωρισ(?:ε|εισ|τε)|μοιρασ(?:ε|τε)|διαιρεσ(?:ε|τε)|κοψε|split|divide|cut)(?: (?:μου|μασ))? ${BOARD} (?:(?:στα|σε|στη|in|into|down)(?: the)? )?(\\d|μεση|half|two|middle)(${PART})(?: ${FLAT}| ${TALL})?$`);
const MIDDLE = '(?: (?:στη μεση|στο κεντρο|down the middle|in the middle|through the middle|across the middle)(?: (?:του πινακα|τησ διαφανειασ|τησ σελιδασ|of the (?:board|slide|page)))?)';
const LINE = new RegExp(`^(?:κανε|τραβα|τραβηξε|βαλε|σχεδιασε|φερε|draw|put|make|add)(?: (?:μου|μασ))? (?:μια |a |one )?(?:(οριζοντια|horizontal)|καθετη|κατακορυφη|vertical) (?:γραμμη|line)${MIDDLE}$`);
const HEADED = /[,:]?\s+(?:με τίτλους?|με επικεφαλίδες|με ονόματα|titled|with (?:the )?(?:titles|headings)|called)\s+(.+)$/iu;
const PRINT = new RegExp(`^(?:εκτυπωσ(?:ε|τε)|τυπωσ(?:ε|τε)|κατεβασ(?:ε|τε)|αποθηκευσ(?:ε|τε)|print|download|save|export)(?: (?:μου|μασ|out))? (?:${BOARD}|το μαθημα|τισ διαφανειεσ|τα παντα|the (?:lesson|slides))(?: (?:σε|ωσ|as|to|in)(?: a)? (?:pdf|πι ντι εφ|χαρτι|αρχειο|paper|file))?$`);
const EMPTY = '(?:κεν(?:ο|ουσ)|αδει(?:ο|ουσ)|empty|blank)';
const GRID = new RegExp(`^(?:(?:φτιαξ|καν|βαλ|σχεδιασ|δημιουργησ)(?:ε|τε)|make|draw|create|add|put)(?: (?:μου|μασ|me|us))? (?:εναν? |a |an )?(?:${EMPTY} )?(?:(\\d+) ?(?:x|by|επι) ?(\\d+) )?(?:${EMPTY} )?(?:πινακα|πινακακι|table|grid)(?: ${EMPTY})?(?: (?:με|with) (\\d+) (στηλεσ|γραμμεσ|σειρεσ|columns|rows) (?:και|and|επι|by) (\\d+) (στηλεσ|γραμμεσ|σειρεσ|columns|rows)| (\\d+) ?(?:x|επι|by) ?(\\d+))?(?: κενο)?$`);
const LEFT = /^(?:ποσ(?:η ωρα|οσ χρονοσ|ο χρονο|α λεπτα|ο|οσ)(?: (?:ακομα|ακομη))? (?:απομενει|απομενουν|μενει|μενουν|εχουμε(?: ακομα)?|εμεινε)(?: (?:ακομα|ακομη))?(?: στο χρονομετρο| στον χρονο)?|ποσο εμεινε στο χρονομετρο|how (?:much time|long) (?:is |do we have |have we got )?(?:left|remaining)?(?: on the timer)?|how many minutes (?:are )?left(?: on the timer)?|time left)$/;

const parts = (how: 'columns' | 'rows' | 'grid', count: number, titles: string[]): VoiceAction => ({ kind: 'split_board', how, count, ...(titles.length ? { columns: titles } : {}) });

export function boardLayoutRule(raw: string, room: RoomState): VoiceAction | null {
  const headed = HEADED.exec(raw.replace(/[.;!\s]+$/, '')), said = headed ? raw.slice(0, headed.index) : raw;
  const titles = headed ? headed[1].split(/\s*,\s*(?:και\s+|and\s+)?|\s+(?:και|and)\s+/iu).map((s) => s.replace(/^[«"“']+|[»"”']+$/g, '').trim()).filter(Boolean) : [];
  const t = clean(said).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )+/, '');
  const split = SPLIT.exec(t);
  if (split) {
    const n = /^\d$/.test(split[1]) ? Number(split[1]) : 2, word = split[2];
    if (n < 2 || n > 4 || (titles.length && titles.length !== n)) return null;
    const flat = Boolean(split[3]) || /γραμμεσ|σειρεσ|rows/.test(word);
    return parts(flat ? 'rows' : n === 4 && !/στηλεσ|columns/.test(word) ? 'grid' : 'columns', n, titles);
  }
  const line = LINE.exec(t);
  if (line && (!titles.length || titles.length === 2)) return parts(line[1] ? 'rows' : 'columns', 2, titles);
  if (titles.length) return null;
  if (PRINT.test(t)) return { kind: 'lesson_handout' };
  if (LEFT.test(t)) {
    const timer = room.classTimer, el = room.language !== 'en';
    // «Πόση ώρα έχουμε;» without a timer may be about the lesson: the AI knows its clock.
    if (!timer) return null;
    const left = timer.running && timer.endsAt ? Math.max(0, Math.round((timer.endsAt - Date.now()) / 1000)) : timer.remainingSeconds, [m, s] = [Math.floor(left / 60), left % 60];
    const words = [m ? (el ? `${m} ${m === 1 ? 'λεπτό' : 'λεπτά'}` : `${m} minute${m === 1 ? '' : 's'}`) : '', s || !m ? (el ? `${s} ${s === 1 ? 'δευτερόλεπτο' : 'δευτερόλεπτα'}` : `${s} second${s === 1 ? '' : 's'}`) : ''].filter(Boolean).join(el ? ' και ' : ' and ');
    return { kind: 'answer', reply: el ? `Απομένουν ${words}${timer.running ? '' : ' (το χρονόμετρο είναι σε παύση)'}.` : `${words} left${timer.running ? '' : ' (the timer is paused)'}.` };
  }
  const grid = GRID.exec(t);
  if (grid) {
    // «3 επί 4» is rows by columns, as in a matrix.
    const cols = (w?: string) => Boolean(w && /στηλ|col/.test(w));
    const [rows, columns] = grid[3] ? (cols(grid[4]) === cols(grid[6]) ? [0, 0] : cols(grid[4]) ? [Number(grid[5]), Number(grid[3])] : [Number(grid[3]), Number(grid[5])]) : [Number(grid[1] ?? grid[7]), Number(grid[2] ?? grid[8])];
    if (!(rows >= 1 && rows <= MOST_ROWS && columns >= 2 && columns <= MOST_COLUMNS)) return null;
    const out = layoutSpec({ type: 'table', head: [], rows: Array.from({ length: rows }, () => Array(columns).fill('')) }, room.language === 'en' ? 'en' : 'el');
    return out && { kind: 'organise', layout: 'table', diagram: { spec: out.spec, layout: out.layout } };
  }
  return null;
}
