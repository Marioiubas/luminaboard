import { foldGreek } from './voiceRulesEl';

/**
 * «Θέλω να μου σχεδιάσεις …», «μπορείς να μας πεις …;», "I'd like you to draw …": the same command, said
 * politely. Returned as the plain command («σχεδίασε …»), or null when it is not one of these. Only verbs
 * that are commands to a board: «θέλω να μου εξηγήσεις», «μπορείς να καθίσεις;» stay as they are.
 */
const VERBS: Record<string, string> = {
  σχεδιασεισ: 'σχεδίασε', ζωγραφισεισ: 'ζωγράφισε', φτιαξεισ: 'φτιάξε', κανεισ: 'κάνε', γραψεισ: 'γράψε', βαλεισ: 'βάλε', δειξεισ: 'δείξε', φερεισ: 'φέρε',
  προσθεσεισ: 'πρόσθεσε', κρυψεισ: 'κρύψε', αποκαλυψεισ: 'αποκάλυψε', κυκλωσεισ: 'κύκλωσε', λυσεισ: 'λύσε', υπολογισεισ: 'υπολόγισε', μετατρεψεισ: 'μετάτρεψε', βρεισ: 'βρες', πεισ: 'πες',
  ανοιξεισ: 'άνοιξε', κλεισεισ: 'κλείσε', αλλαξεισ: 'άλλαξε', διπλασιασεισ: 'διπλασίασε', αυξησεισ: 'αύξησε', μειωσεισ: 'μείωσε', ξεκινησεισ: 'ξεκίνα', σταματησεισ: 'σταμάτα', σβησεισ: 'σβήσε', βγαλεισ: 'βγάλε', πασ: 'πήγαινε', γυρισεισ: 'γύρνα', προχωρησεισ: 'προχώρα',
};
const GREEK = new RegExp(`^(?:(?:λουμινα|παρακαλω|ωραια|λοιπον|και|τωρα)[, ]+)*(?:(?:θα )?(?:ηθελα|θελω|μπορεισ|μπορουσεσ|θα μπορουσεσ)|γινεται)(?: (?:τωρα|παρακαλω|λιγο|σε παρακαλω))? να (?:(μου|μασ|τουσ) )?((?:το|τη|την|τον|τα|τισ) )?(${Object.keys(VERBS).join('|')})(?![\\p{L}])`, 'u');
const ENGLISH = /^(?:(?:lumina|please|ok|okay|so|now)[, ]+)*(?:(?:can|could|would) you(?: please)?|i(?:'d|’d| would) like you to|i want you to|i need you to)\s+(?:please\s+)?(?=(?:draw|sketch|make|show|write|put|add|hide|reveal|circle|solve|calculate|convert|find|tell|open|close|change|double|increase|decrease|start|stop|set|bring|give)\s)/i;

/** «Πες μου πόσο κάνει …», "tell us what … is": the question itself. */
const TELL = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:πεσ|πειτε|tell)(?: (?:μου|μασ|me|us))? (?=(?:ποσ|ποι|τι |αν |what|how|which|is ))/u;
const question = (text: string): string => { const folded = foldGreek(text), m = folded.length === text.length ? TELL.exec(folded) : null; return m ? text.slice(m[0].length) : text; };

/** «…, γράψ' το στον πίνακα», "…, and write it on the board", after a question: the question, to be written. */
const THEN_WRITE = /\s*[,.;?]?\s*(?:(?:και|and|then|μετα)\s+)?(?:(?:γραψε|γραψ['’]?|βαλε|βαλ['’]?|σημειωσε)\s*(?:μου\s+|μασ\s+)?(?:το|τα|την|τη|αυτο)?(?:\s+(?:αποτελεσμα|απαντηση))?(?:\s+(?:στον|στο)\s+πινακα|\s+στη\s+διαφανεια)?|(?:write|put)\s+(?:it|that|this|the\s+(?:answer|result))(?:\s+(?:up|down))?(?:\s+on\s+(?:the\s+)?(?:board|slide))?)\s*(?:please|παρακαλω)?[.!]?$/u;
const QUESTION = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:ποσ|ποι|τι |ποτε |σε ποσ|βρεσ|βρειτε|υπολογισ|μετατρεψ|λυσε|what|how|when|which|find|calculate|compute|work out|solve|convert)/u;
/** «Γράψε στον πίνακα πόσο κάνει …»: the board is where, not what. */
const BOARD_FIRST = /^((?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:γραψε|βαλε|σημειωσε|write|put)(?:\s+(?:μου|μασ|τουσ|me|us))?)\s+(?:(?:στον\s+πινακα|στη\s+διαφανεια|on\s+(?:the\s+)?(?:board|slide))\s*[:,]?\s+(?=(?:ποσ|ποι|τι |what|how|which))|(?=(?:ποσο\s+(?:κανει|ειναι|ισουται)|how\s+much\s+is|what\s+is)\s.*\d))/u;
export function questionToWrite(text: string): string | null {
  const said = text.trim(), folded = foldGreek(said);
  if (folded.length !== said.length) return null;
  const board = BOARD_FIRST.exec(folded);
  const there = /[α-ω]/.test(folded) ? ' στον πίνακα' : ' on the board';
  if (board) return said.slice(board[0].length).replace(/[.;?!\s]+$/, '') + there;
  const tail = QUESTION.test(folded) ? THEN_WRITE.exec(folded) : null, start = tail && said.slice(0, tail.index).replace(/^(?:(?:λούμινα|lumina|παρακαλώ|please)[, ]+)+/i, '');
  return start && /\S\s+\S/.test(start) ? start + there : null;
}

export function plainCommand(text: string): string | null {
  const said = text.trim(), folded = foldGreek(said);
  // Folding keeps the length, so what follows the verb is taken as it was said.
  const m = folded.length === said.length ? GREEK.exec(folded) : null;
  if (m) return question([VERBS[m[3]], m[2]?.trim() && said.slice(folded.indexOf(m[2], m[0].length - m[3].length - m[2].length), m[0].length - m[3].length).trim(), !m[2] && m[1] && { μου: 'μου', μασ: 'μας', τουσ: 'τους' }[m[1]]].filter(Boolean).join(' ') + said.slice(m[0].length));
  const e = ENGLISH.exec(said), plain = question(e ? said.slice(e[0].length) : said);
  return plain === said ? null : plain;
}

const OPENS = /^(?:(?:ωραια|λοιπον|ενταξει|οκ|οκευ|ok|okay|alright|all right|right|great|good|perfect|fine|so|well|and now|now|then|τωρα|και τωρα|τελεια|μπραβο|πολυ ωραια|πολυ καλα|καλα|αρα|(?:σε )?παρακαλω|please)(?:\s*[,.!…:]+\s*|\s+)|(?:παμε|συνεχιζουμε)\s*[,.!…:]+\s*)+/u;
const CLOSES = /[\s,]+(?:(?:σε )?παρακαλω(?: πολυ)?|αν μπορεισ|please|if you can|thank you|thanks|ευχαριστω)$/u;
/** «Ωραία, κάνε το τρίγωνο πιο μεγάλο παρακαλώ», "OK, now open the pendulum please": the command alone. null: nothing around it. */
export function bareCommand(text: string): string | null {
  const said = text.trim().replace(/[.!]+$/, ''), t = foldGreek(said);
  if (t.length !== said.length) return null;
  const open = OPENS.exec(t)?.[0].length ?? 0, close = CLOSES.exec(t)?.index ?? t.length, bare = said.slice(open, close).trim();
  // "Now" alone, "right triangle", «Τώρα»: not an opening.
  return bare && bare.length < said.length && (open ? /^\p{L}{3,}|\s|^\d+\/\d+$/u.test(bare) && !/^(?:triangle|angles?|side|now|then)(?!\p{L})/iu.test(bare) : bare.includes(' ')) ? bare : null;
}

/** «… τώρα», "… now": after a command that has no words of the teacher's in it. */
export const withoutNow = (text: string): string | null => { const m = /[\s,]+(?:τώρα|now|right now)[.!]*$/iu.exec(text.trim()); return m && text.trim().slice(0, m.index).includes(' ') ? text.trim().slice(0, m.index) : null; };
