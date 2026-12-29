import { pointsOf, textToArrange, type LineAct } from '../../shared/textLines';
import type { RoomState, VoiceAction } from '../../shared/types';
import { clean } from './exactWords';
import { foldGreek } from './voiceRulesEl';

/** «Αρίθμησε τις γραμμές», "sort the list alphabetically", «σβήσε τη δεύτερη γραμμή»: the lines of a text, without the AI. */
const PLEASE = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|can you|could you) )+/;
const LINES = '(?:(?:τισ |την? |τα |το |τουσ |των? |the |these |this |all (?:the |of (?:the|them) ?)?|ολεσ τισ |ολα τα |each |every )?(?:γραμμ(?:εσ|ων)|σειρεσ|λιστα(?:σ)?|στοιχεια|σημεια|λεξεισ|κειμενο|προτασεισ|βηματα|ονοματα|lines?|list|items?|points?|words|text|sentences|steps|names)(?: τησ λιστασ| of the (?:list|text))?)';
const IT = `(?:${LINES}|τα|το|τισ|αυτα|αυτο|it|them|these|this|everything)`, AT = `(?: (?:σε |στισ |στα |στη |στην |στο |μπροστα (?:απο |στισ |στα |σε )(?:καθε )?|απο |on |to |in front of |before |from )${LINES}| (?:σε |μπροστα (?:απο |σε ))?καθε (?:γραμμη|λεξη|σημειο|στοιχειο|προταση))?`;
const PUT = '(?:βαλε|βαλτε|προσθεσε|κανε|κανετε|put|add|use|give|make|turn)(?: (?:μου|μασ))?', TAKE = '(?:βγαλε|σβησε|αφαιρεσε|remove|delete|take (?:off|away|out)|drop)';
const WHOLE: Array<[LineAct, RegExp]> = [
  ['number', new RegExp(`^(?:(?:αριθμησε|αριθμηστε|number) ${IT}|${PUT} (?:αριθμουσ|αριθμηση|νουμερα|numbers)${AT}|${PUT} (?:${IT} )?(?:(?:σε |into |in )?(?:μια |a )?(?:αριθμημενη λιστα|numbered list)|(?:into |in )?(?:a )?list with numbers|λιστα με αριθμουσ))$`)],
  ['bullets', new RegExp(`^(?:${PUT} ${IT} (?:(?:σε |into |in )?(?:μια |a )?(?:λιστα(?: με (?:κουκκιδεσ|κουκιδεσ|τελειεσ))?|bullet(?:ed)? list|bullet points?|bullets)|με (?:κουκκιδεσ|κουκιδεσ))|${PUT} (?:κουκκιδεσ|κουκιδεσ|(?:a )?bullets?(?: points?)?)(?: (?:σε|στισ|στα|στη|στην|στο|μπροστα απο|on|to|in front of|before) (?:καθε (?:γραμμη|λεξη|σημειο)|${LINES}))|${PUT} (?:bullets|bullet points))$`)],
  ['plain', new RegExp(`^${TAKE} (?:τουσ |τισ |τα |την |the )?(?:αριθμουσ|αριθμηση|κουκκιδεσ|κουκιδεσ|νουμερα|numbers|numbering|bullets|bullet points)${AT}$`)],
  ['sort', new RegExp(`^(?:(?:βαλε|βαλτε|put|arrange|ταξινομησε|τακτοποιησε) ${IT} (?:σε |με |κατ |κατα |in |into )?(?:την )?(?:αλφαβητικη σειρα|αλφαβητικα|alphabetical order|alphabetically)|(?:sort|order|alphabeti[sz]e|ταξινομησε)(?: ${IT})?(?: (?:alphabetically|in alphabetical order|from a to z|by alphabet|αλφαβητικα))|alphabeti[sz]e ${IT}|sort ${LINES})$`)],
  ['shuffle', new RegExp(`^(?:(?:ανακατεψε|ανακατεψτε|μπερδεψε|shuffle|scramble|mix(?: up)?) ${LINES}|(?:βαλε|put|arrange) ${IT} (?:σε |in |into )?(?:a )?(?:τυχαια σειρα|random order))$`)],
  ['reverse', new RegExp(`^(?:αντιστρεψε|reverse) (?:${LINES}|(?:την? |the )?(?:σειρα|order)(?: (?:τησ|των|of) ${LINES})?)$`)],
  ['capitals', new RegExp(`^(?:κανε|γραψε|βαλε|make|write|put|turn) (?:${IT}|τον τιτλο|the title) (?:με |σε |ολα |ολο |in |into |all )*(?:κεφαλαια(?: γραμματα)?|uppercase|upper case|capitals?(?: letters)?|all caps|caps)$`)],
];
const NTH = '(?:(πρωτ|δευτερ|τριτ|τεταρτ|πεμπτ|εκτ|εβδομ|ογδο|ενατ|δεκατ|τελευται|προτελευται)[ηοα]|(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)|(\\d{1,2})(?:η|ο|st|nd|rd|th)?)';
const ORDER = ['πρωτ', 'δευτερ', 'τριτ', 'τεταρτ', 'πεμπτ', 'εκτ', 'εβδομ', 'ογδο', 'ενατ', 'δεκατ'], ENGLISH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const SHOW = 'δειξε|δειξτε|αποκαλυψε|φανερωσε|εμφανισε|ξεσκεπασε|show|reveal|uncover';
const ONE = new RegExp(`^(${SHOW}|σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|remove|erase|take out|κρυψε|καλυψε|σκεπασε|hide|cover(?: up)?|υπογραμμισε|underline|κυκλωσε|circle|πλαισιωσε|box|frame|τονισε|μαρκαρε|επισημανε|χρωματισε|highlight|mark|cross out|strike (?:out|through)) (?:την? |το |the )?(?:${NTH} (?:γραμμη|line)|(?:γραμμη|line) (?:νουμερο |number )?(\\d{1,2}))(?: (?:του κειμενου|τησ λιστασ|of the (?:text|list)))?$`);
const FEW = '(?:(?:τισ |τουσ |τα )?(πρωτεσ|πρωτοι|πρωτα|τελευταιεσ|τελευταια) (\\d)|(?:τισ |τα )?(\\d) (πρωτεσ|πρωτα|τελευταιεσ|τελευταια)|(?:the )?(first|last) (\\d))';
const HIDE = '(?:κρυψε|κρυψτε|καλυψε|καλυψτε|σκεπασε|hide|cover(?: up)?)', ONE_BY_ONE = '(?: (?:μια μια|ενα ενα|1 1|μια προσ μια|μια-μια|(?:one|1) (?:by|at a) (?:one|1|time)|separately|ξεχωριστα|χωριστα))';
const COVER_FEW = new RegExp(`^${HIDE} ${FEW} (?:γραμμεσ|σημεια|lines|points|items)$`);
const COVER_ALL = new RegExp(`^${HIDE} (?:${LINES}${ONE_BY_ONE}|(?:ολεσ τισ |τισ |all (?:the |of the )?|the |every |each )(?:γραμμεσ|lines?)|ολα τα σημεια|all the points|καθε (?:γραμμη|σημειο) (?:ξεχωριστα|χωριστα))$`);
/** «Δείξε το επόμενο», when something on the slide is covered. */
const OPEN = '(?:δειξε|δειξτε|αποκαλυψε|αποκαλυψτε|εμφανισε|φανερωσε|ξεσκεπασε|show|reveal|uncover|open)(?: (?:μου|μασ|me|us))?', COVERED = '(?:γραμμη|λεξη|απαντηση|σημειο|βημα|κενο|line|word|answer|point|step|blank|cover)';
const NEXT_ONE = new RegExp(`^(?:${OPEN} (?:το |τη |την |the )?(?:επομεν(?:ο|η)|next)(?: (?:one|1))?(?: ${COVERED})?|(?:επομεν(?:ο|η)|next) ${COVERED})$`);
const ALL_OF_THEM = new RegExp(`^${OPEN} (?:τα ολα|ολα|ολεσ|τα παντα|ολεσ τισ (?:γραμμεσ|λεξεισ|απαντησεισ)|ολα τα (?:κενα|σημεια|βηματα)|them all|all of them|all|everything|all the (?:lines|words|answers|points|steps|blanks))$`);
/** «Διάλεξε μια γραμμή στην τύχη»: whose turn, which question. */
const ANY_ONE = /^(?:(?:διαλεξε|επιλεξε|βγαλε|pick|choose|select)(?: (?:μου|μασ))? (?:τυχαια )?(?:μια|ενα|1|a|one)(?: (?:random|τυχαια|τυχαιο))? (?:γραμμη|στοιχειο|σημειο|line|item|point)(?: (?:απο (?:τη )?λιστα|απο το κειμενο|(?:from|of|in) the (?:list|text)))?(?: (?:στην τυχη|τυχαια|at random|randomly))?)$/;
const NTH_LINE = `(?:την? |το |the |στην? |με την? |with the )?(?:${NTH}(?: (?:γραμμη|σειρα|σημειο|βημα|line|item|point|step))?|(?:line|item|point|step|γραμμη|σημειο|βημα) (\\d{1,2}))`;
const WHERE = '(?:(?:στην |στο |to the |to |at the |as the |ωσ )?(?:(πρωτη|πρωτο|αρχη|κορυφη|πανω πανω|πανω μερος|top|first|beginning|start|first place)|(τελευταια|τελευταιο|τελοσ|κατω κατω|bottom|last|end|last place)|(?:θεση |line |position |place |number )?(\\d{1,2})(?:η|ο|st|nd|rd|th)?(?: (?:θεση|γραμμη|place|line|position))?|(μια θεση πανω|1 θεση πανω|πιο πανω|πανω|up)|(μια θεση κατω|1 θεση κατω|πιο κατω|κατω|down)))';
const MOVE_LINE = new RegExp(`^(?:βαλε|πηγαινε|μετακινησε|μεταφερε|ανεβασε|κατεβασε|φερε|κανε|move|put|bring|make|send) ${NTH_LINE} ${WHERE}$`);
const SWAP_LINES = new RegExp(`^(?:αντιμεταθεσε|ανταλλαξε|αλλαξε (?:τη )?θεση(?: σε)?|αλλαξε|swap|switch|exchange) (?:μεταξυ τουσ )?(?:τισ γραμμεσ |lines |items |points |steps )?${NTH_LINE} (?:και|με|and|with) ${NTH_LINE}(?: (?:γραμμη|lines|μεταξυ τουσ))?$`);
const COLUMNS = new RegExp(`^(?:χωρισε|βαλε|κανε|γραψε|μοιρασε|split|put|arrange|make|break|divide|divide up) ${IT} (?:σε |in |into |in to )2 (?:στηλεσ|columns)$`);
const STICKIES = new RegExp(`^(?:κανε|βαλε|γραψε|μετατρεψε|φτιαξε|turn|make|put|convert|write) (?:${LINES}|καθε (?:γραμμη|σημειο|λεξη|στοιχειο)) (?:σε |in |into |on |onto |to )?(?:(?:ενα |a |its own |δικο τησ |δικο του |ξεχωριστο |ξεχωριστα |separate )*)(?:αυτοκολλητ[οα](?: χαρτακι(?:α)?)?|χαρτακι(?:α)?|sticky(?: notes?)?|stickies|sticky-notes?|post-?its?)$`);
/** Four groups of one ordinal: Greek, English, a number after it, a number before it. */
const nth = (m: Array<string | undefined>): number => (m[0] ? (m[0] === 'τελευται' ? -1 : m[0] === 'προτελευται' ? -2 : ORDER.indexOf(m[0]) + 1) : m[1] ? (m[1] === 'last' ? -1 : ENGLISH.indexOf(m[1]) + 1) : Number(m[2] ?? m[3]));
const ADDED = /^(?:προσθεσ(?:ε|τε)|βαλε|γραψε|add)\s+(?:(?:μου|μασ)\s+)?(?:(?:μια|αλλη\s+μια|ακομα\s+μια|ακομη\s+μια|a|another|one\s+more)\s+)(?:νεα\s+|new\s+)?(?:γραμμη|line)(?:\s+(?:στο\s+τελοσ|απο\s+κατω|στη\s+λιστα|at\s+the\s+end|below|to\s+the\s+list))?(?:\s*:\s*|\s+(?:που\s+(?:να\s+)?λεει|με\s+το\s+κειμενο|saying|that\s+says|with\s+the\s+text)\s*:?\s*)(\S.*)$/;

export function lineRule(raw: string, room: Pick<RoomState, 'pages' | 'currentPageId'>, pointed: Array<string | undefined> = []): VoiceAction | null {
  const here = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
  // A line of a table, of a graph, or one drawn by hand may be meant: then the AI looks at the slide.
  const drawn = here.some((e) => e.kind === 'diagram' || e.kind === 'stroke' || (e.kind === 'shape' && !e.cover && !e.markOf));
  const on = (how: LineAct, more: Partial<VoiceAction> = {}): VoiceAction | null => { const el = textToArrange(here, how, pointed); return el && { kind: 'text_lines', elementId: el.id, how, ...more }; };
  const t = clean(raw).replace(PLEASE, '');
  const covers = here.filter((e) => e.kind === 'shape' && e.cover).length, asking = here.some((e) => e.kind === 'diagram' && (e.names?.hidden.length ?? 0) > 0);
  if (covers && !asking) {
    if (NEXT_ONE.test(t)) return { kind: 'uncover', which: 'next' };
    if (ALL_OF_THEM.test(t)) return { kind: 'uncover', which: 'all' };
  }
  const whole = WHOLE.find(([, re]) => re.test(t));
  if (whole) return on(whole[0]);
  if (ANY_ONE.test(t)) {
    const el = textToArrange(here, 'number', pointed), options = el ? pointsOf(el.text).filter((p) => !/[$]/.test(p) && p.length <= 80) : [];
    return options.length > 1 && options.length <= 30 ? { kind: 'chance', chance: 'choice', options } : null;
  }
  const few = drawn ? null : COVER_FEW.exec(t);
  if (few) {
    const n = Number(few[2] ?? few[3] ?? few[6]), last = /τελ|last/.test(few[1] ?? few[4] ?? few[5]);
    return n > 0 ? on('cover', { line: last ? -n : 1, count: n }) : null;
  }
  if (COVER_ALL.test(t)) return on('cover');
  if (COLUMNS.test(t)) return on('columns');
  if (STICKIES.test(t)) return on('stickies');
  // A slide has its place too: only what says «line» in it, or a list to work on.
  const saysLine = /(?:γραμμ|σειρα|σημειο|βημα|\b(?:lines?|items?|points?|steps?)\b)/.test(t) && !/(?:διαφανει|σελιδ|slide|page)/.test(t);
  const swapped = !drawn && saysLine ? SWAP_LINES.exec(t) : null;
  if (swapped) { const [a, b] = [nth(swapped.slice(1, 5)), nth(swapped.slice(5, 9))]; return a && b ? on('swap', { line: a, to: b }) : null; }
  const moved = !drawn && saysLine ? MOVE_LINE.exec(t) : null;
  if (moved) {
    const line = nth(moved.slice(1, 5)), [first, last, place, up, down] = moved.slice(5);
    const to = first ? 1 : last ? -1 : place ? Number(place) : up ? line - 1 : down ? line + 1 : 0;
    return line && to ? on('move', { line, to }) : null;
  }
  const one = ONE.exec(t);
  if (one && !drawn) {
    const line = one[2] ? (one[2] === 'τελευται' ? -1 : one[2] === 'προτελευται' ? -2 : ORDER.indexOf(one[2]) + 1) : one[3] ? (one[3] === 'last' ? -1 : ENGLISH.indexOf(one[3]) + 1) : Number(one[4] ?? one[5]), verb = one[1];
    if (!line) return null;
    if (/^(?:σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|remove|erase|take)/.test(verb)) return on('remove', { line });
    if (new RegExp(`^(?:${SHOW})`).test(verb)) return covers ? on('show', { line }) : null;
    if (/^(?:κρυψε|καλυψε|σκεπασε|hide|cover)/.test(verb)) return on('cover', { line });
    return on('mark', { line, style: /^(?:υπογρ|underl)/.test(verb) ? 'underline' : /^(?:κυκλ|circle)/.test(verb) ? 'circle' : /^(?:πλαισ|box|frame)/.test(verb) ? 'box' : /^(?:cross|strike)/.test(verb) ? 'strike' : 'marker' });
  }
  const said = raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, ''), folded = foldGreek(said), added = folded.length === said.length ? ADDED.exec(folded) : null;
  return added && !drawn ? on('add', { text: said.slice(said.length - added[1].length).trim() }) : null;
}
