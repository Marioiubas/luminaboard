import { textToArrange, type LineAct } from '../../shared/textLines';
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
const ONE = new RegExp(`^(σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|remove|erase|take out|κρυψε|καλυψε|σκεπασε|hide|cover(?: up)?|υπογραμμισε|underline|κυκλωσε|circle|πλαισιωσε|box|frame|τονισε|μαρκαρε|επισημανε|χρωματισε|highlight|mark|cross out|strike (?:out|through)) (?:την? |το |the )?(?:${NTH} (?:γραμμη|line)|(?:γραμμη|line) (?:νουμερο |number )?(\\d{1,2}))(?: (?:του κειμενου|τησ λιστασ|of the (?:text|list)))?$`);
const ADDED = /^(?:προσθεσ(?:ε|τε)|βαλε|γραψε|add)\s+(?:(?:μου|μασ)\s+)?(?:(?:μια|αλλη\s+μια|ακομα\s+μια|ακομη\s+μια|a|another|one\s+more)\s+)(?:νεα\s+|new\s+)?(?:γραμμη|line)(?:\s+(?:στο\s+τελοσ|απο\s+κατω|στη\s+λιστα|at\s+the\s+end|below|to\s+the\s+list))?(?:\s*:\s*|\s+(?:που\s+(?:να\s+)?λεει|με\s+το\s+κειμενο|saying|that\s+says|with\s+the\s+text)\s*:?\s*)(\S.*)$/;

export function lineRule(raw: string, room: Pick<RoomState, 'pages' | 'currentPageId'>, pointed: Array<string | undefined> = []): VoiceAction | null {
  const here = room.pages.find((p) => p.id === room.currentPageId)?.elements ?? [];
  // A line of a table, of a graph, or one drawn by hand may be meant: then the AI looks at the slide.
  const drawn = here.some((e) => e.kind === 'diagram' || e.kind === 'stroke' || (e.kind === 'shape' && !e.cover && !e.markOf));
  const on = (how: LineAct, more: Partial<VoiceAction> = {}): VoiceAction | null => { const el = textToArrange(here, how, pointed); return el && { kind: 'text_lines', elementId: el.id, how, ...more }; };
  const t = clean(raw).replace(PLEASE, '');
  const whole = WHOLE.find(([, re]) => re.test(t));
  if (whole) return on(whole[0]);
  const one = ONE.exec(t);
  if (one && !drawn) {
    const line = one[2] ? (one[2] === 'τελευται' ? -1 : one[2] === 'προτελευται' ? -2 : ORDER.indexOf(one[2]) + 1) : one[3] ? (one[3] === 'last' ? -1 : ENGLISH.indexOf(one[3]) + 1) : Number(one[4] ?? one[5]), verb = one[1];
    if (!line) return null;
    if (/^(?:σβησε|διαγραψε|βγαλε|αφαιρεσε|delete|remove|erase|take)/.test(verb)) return on('remove', { line });
    if (/^(?:κρυψε|καλυψε|σκεπασε|hide|cover)/.test(verb)) return on('cover', { line });
    return on('mark', { line, style: /^(?:υπογρ|underl)/.test(verb) ? 'underline' : /^(?:κυκλ|circle)/.test(verb) ? 'circle' : /^(?:πλαισ|box|frame)/.test(verb) ? 'box' : /^(?:cross|strike)/.test(verb) ? 'strike' : 'marker' });
  }
  const said = raw.trim().replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, ''), folded = foldGreek(said), added = folded.length === said.length ? ADDED.exec(folded) : null;
  return added && !drawn ? on('add', { text: said.slice(said.length - added[1].length).trim() }) : null;
}
