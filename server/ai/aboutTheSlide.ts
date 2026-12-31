/**
 * "Write it in words", "write the next step", «γράψε το πιο απλά», «γράψε τα δεδομένα και τα ζητούμενα»: what is asked for
 * is made from what is already on the slide. Copied as it was said it would be nonsense there. `body` is what follows "write".
 */
const TAIL_EN = '(?:\\s(?:of|in|for|about|from|to|as|with|and|we|you|they|that|which|here|below|under|next to|beside|behind|at)\\b.*)?$';
const EN = [
  /^it\s(?:in|as|more|less|again|once more|another way|differently|shorter|longer|simply|simpler|better|properly|neatly|nicely|without|using|step by step|out)\b/i,
  /^(?:only|just)\s(?:the|its|that|this)\s\S/i,
  new RegExp(`^(?:the|its)\\s(?:opposite|inverse|converse|reverse|rest|theory|results?|numbers|data|givens?|unknowns?|values)${TAIL_EN}`, 'i'),
  new RegExp(`^(?:the|its|some|a few)\\s(?:(?:most|very)\\s)?(?:(?:key|main|important|basic|common|usual|typical|next|last|first|second|third|final|missing|other|remaining|same)\\s)+(?:points?|ideas?|mistakes?|errors?|steps?|results?|facts?|words?|terms?|concepts?|answers?|lines?|things?|quantit(?:y|ies)|symbols?)${TAIL_EN}`, 'i'),
  /^something\s(?:to|that|useful|important|interesting|funny?|short|simple|easy)\b/i,
];
/** "The result is 5", "the next step is to divide": said to be written. */
const SENTENCE_EN = /^(?!it\b).*?\s(?:is|are|was|were|has|have|had|must|will|equals|means)\s/i;

const TAIL_EL = '(?: (?:του|τησ|των|για|απο|που|σε|στ\\S+|και|μαζι|εδω|κατω|διπλα|πανω|με) ?.*)?$';
const EL = [
  /^(?:το|τα|τη|την|τον|αυτο|αυτα) (?:με (?:(?:δικα (?:μασ|σου|τουσ)|αλλα|απλα|λιγα|λιγοτερα|πιο απλα) )?(?:λογια|λεξεισ|συμβολα|αριθμουσ)|(?:λιγο )?πιο \S+|ξανα|παλι|αλλιωσ|απλα|απλουστερα|συντομα|συντομοτερα|αναλυτικα|αναλυτικοτερα|σωστα|καλυτερα|διαφορετικα|σαν|χωρισ)(?= |$)/,
  /^(?:μονο|μοναχα|απλωσ|απλα) (?:το|τη|την|τον|τα|τισ|τουσ) \S/,
  new RegExp(`^(?:το|τα|τη|την|τον|τισ|τουσ) (?:αντιθετο|αντιστροφο|υπολοιπ[οαη]|υπολοιπεσ|υπολοιπουσ|θεωρια|αποτελεσμα|αποτελεσματα|δεδομενα|ζητουμεν[οα]|γνωστα|αγνωστα|αγνωστο|νουμερα)${TAIL_EL}`),
  new RegExp(`^(?:το|τα|τη|την|τον|τισ|τουσ|μερικα|μερικεσ|καποια) (?:(?:πιο|επομεν|τελευται|πρωτ|δευτερ|τριτ|βασικ|κυρι|σημαντικ|συχν|συνηθισμεν|συνηθ|τελικ|ζητουμεν|γνωστ|αγνωστ|αλλ|κλασικ)\\S* )+(?:βημα\\S*|σημει\\S+|λαθ\\S+|αποτελεσμα\\S*|ιδε\\S+|εννοι\\S+|στοιχει\\S+|λεξ\\S+|ορουσ|απαντησ\\S+|πραγματα|μεγεθ\\S+|γραμμ\\S+)${TAIL_EL}`),
  /^κατι (?:να|που|χρησιμο|σημαντικο|ενδιαφερον|αστειο|συντομο|απλο|ευκολο)(?= |$)/,
  /^απο που \S/,
];
const SENTENCE_EL = / (?:ειναι|ηταν|εχ(?:ει|ουν|ουμε)|πρεπει|θα|δεν|ισουται|σημαινει)(?= |$)/;

/** `folded`: in Greek without accents, in small letters (foldGreek); in English as it was said. */
export function fromTheSlide(folded: string): boolean {
  const body = folded.replace(/[\s.!;?]+$/, '').trim();
  if (/[α-ω]/.test(body)) return EL.some((r) => r.test(body)) && !SENTENCE_EL.test(body);
  return EN.some((r) => r.test(body)) && !SENTENCE_EN.test(body);
}

/** "The formula solved for t", «τη σχέση ανάμεσα στα δύο»: which formula, only the slide says. */
export const formulaFromTheSlide = (folded: string): boolean =>
  /^(?:(?:re)?(?:solved|arranged|written)\s(?:for|with respect to|in terms of)\b|in terms of\b|(?:between|of|for)?\s*(?:the|these|those|them)?\s*(?:two|both)$)/i.test(folded.trim()) || /^(?:λυμεν\S+ (?:ωσ|για) |ωσ προσ |(?:σχεση )?(?:αναμεσα|μεταξυ) (?:σε αυτα |στ(?:α|ουσ|ισ) |των )?δυο$)/.test(folded.trim());
