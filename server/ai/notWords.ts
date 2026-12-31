import type { VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';

/**
 * «Γράψε Προσοχή μέσα σε πλαίσιο», "write pi to ten decimals", «… είναι κενό»: some of these words say how, not what. Copied
 * as they stand they would be on the board for the class to read.
 */
const WRITES = /^(?:(?:λουμινα|lumina|παρακαλω|please)[, ]+)*(?:γραψε|γραψτε|σημειωσε|βαλε|προσθεσε|write(?: down)?|put|add)(?: (?:μου|μασ|me|us))? (?=\S)/u;
/** How the words are set out, or a frame around them: more than one step. */
const SET_OUT = new RegExp(
  '(?:^| )(?:' +
    [
      '(?:μεσα )?σε (?:εναν? |μια )?(?:\\S+ )?(?:πλαισιο|κουτι|κουτακι)', 'μεσα σε (?:εναν? )?(?:\\S+ )?κυκλο', 'in(?:side)? an? (?:\\S+ )?(?:box|frame)', 'inside an? (?:\\S+ )?circle',
      '(?:το ενα|το καθενα|τη μια|τον εναν?|η μια|ο ενασ)(?: \\S+)? (?:(?:κατω|διπλα|πανω) απο (?:το|την?|τον)|διπλα στ\\S+) αλλ\\S+', 'one (?:under(?:neath)?|below|beside|next to|above) (?:the other|another)', '(?:το )?(?:ενα|καθενα|μια|καθεμια) σε καθε (?:γραμμη|σειρα)', '(?:one|each) (?:per|on (?:a|its own|a new|a separate)) line',
      'συλλαβιστα', 'χωρισμεν\\S+ σε συλλαβεσ', 'in syllables', '(?:letter by letter|γραμμα γραμμα)',
    ].join('|') + ')$', 'u');
/** Sets, inequalities and roots said in words: a formula, for the AI to write. */
const SYMBOLS = /(?:^| )(?:ανηκει στ|στο συνολο των (?:πραγματικων|φυσικων|ακεραιων|ρητων))|^(?:το )?συνολο \S(?: (?:με στοιχεια|ισον|εχει στοιχεια|=) )|^(?:τετραγωνικη |κυβικη )?ριζα (?:του |τησ )?\S+ (?:δια|επι|συν|πλην|μειον) |\bis an element of\b|\belement of the (?:real|natural|integer)|\bbelongs to (?:r|the reals?|the real numbers)\b|^(?:the )?set [a-z] (?:equals|is|with elements?|contains|has) |^(?:the )?(?:square |cube )?root (?:of )?\S+ (?:over|divided by|times|plus|minus) /u;
/** «Το αποτέλεσμα», «αυτό που είπα πριν», «το όνομά μου»: words for something else, which has to be found first. And room left for the class to write in. */
const MEANT = /^(?:the (?:results?|answers?|solution)|(?:ο,?τι|αυτο που|αυτα που|οσα) (?:λεω|ειπα|ειπαμε|λεμε|ακουσ\S+)(?: πριν| τωρα| μολισ)?|το ονομα (?:μου|μασ)|my name|(?:the )?(?:solution|answer|result) (?:below|under(?:neath)?|here))$|(?: και| and|,) (?:αφησε|ασε|leave) (?:μου |μασ |them |us )?(?:λιγο |αρκετο |some |a |enough |the )?(?:κενο |empty |blank )?(?:χωρο|κενο|γραμμεσ|space|room|gap|lines)(?: |$)/u;
/** Three decimals and more; the class can count them. */
const PI = '3.14159265358979323846264338327950288419716939937510';
const COUNT: Record<string, number> = { δυο: 2, τρια: 3, τεσσερα: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, δεκαπεντε: 15, εικοσι: 20, τριαντα: 30, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
const PI_SAID = /^(?:το |τον αριθμο |the number )?(?:π|πι|pi) (?:με|to|with|up to) (\S+) (?:δεκαδικα?(?: ψηφια)?|ψηφια|decimals?(?: places?| digits?)?|digits)$/u;
/** A gap for the class to fill in. Only in a sentence: «κενό» alone is a word of physics. */
const GAP = /(?<=\S )(?:κενο|τελιτσεσ|παυλα παυλα|blank)(?= \S|$)/gu, GAP_IN = /(?:^| )(?:ειναι|ισουται με|λεγεται|ονομαζεται|στουσ?|στισ?|στον?|στην?) (?:κενο|τελιτσεσ)$|(?:^| )τελιτσεσ(?: |$)|(?:^| )(?:is|are|at|in|called|equals?|of|the|by|to) blank(?: |$)/u;
const NOT_A_GAP = /(?:^| )(?:στο κενο|in a blank|vacuum|blank (?:page|space|line|slide))(?: |$)/u;

/**
 * "Three pros and three cons" written as one long text on an empty slide: two lists, each at its own side. Only when both begin
 * with a heading of their own ("Pros of solar panels:").
 */
export function twoLists(steps: VoiceAction[], empty: boolean): VoiceAction[] {
  const [first, ...rest] = steps.filter((s) => s.kind !== 'new_slide'), text = first?.text ?? '';
  if (rest.length || first?.kind !== 'write_on_board' || first.position || first.near || !(empty || steps.length === 2)) return steps;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), heads = lines.flatMap((l, i) => (/^[^\d•\-–].{2,38}:$/.test(l) ? [i] : []));
  if (heads.length !== 2 || heads[0] !== 0 || heads[1] < 3 || lines.length - heads[1] < 3 || lines.length > 14) return steps;
  return steps.flatMap((s) => (s === first ? [{ ...s, text: lines.slice(0, heads[1]).join('\n'), position: 'left' as const }, { ...s, text: lines.slice(heads[1]).join('\n'), position: 'right' as const }] : [s]));
}

/** The step that writes what is meant; 'ai' when that takes more than one step; null when the words are the words. */
export function notWords(text: string): VoiceAction | 'ai' | null {
  const said = text.trim().replace(/[.!]+$/, ''), t = foldGreek(said), start = t.length === said.length ? WRITES.exec(t) : null;
  // «Γράψε: …», «γράψε τη λέξη …»: exactly these words.
  if (!start || /[:«"“]/.test(said)) return null;
  const what = said.slice(start[0].length), w = t.slice(start[0].length);
  const pi = PI_SAID.exec(w), many = pi && (COUNT[pi[1]] ?? Number(pi[1]));
  if (many && Number.isInteger(many)) {
    if (many < 1 || many > PI.length - 3) return 'ai';
    // Rounded, as a class writes it: 3,1416.
    const digits = BigInt(PI.replace('.', '').slice(0, many + 2)), round = String((digits + 5n) / 10n);
    return { kind: 'write_formula', text: 'π', latex: `\\pi \\approx ${round[0]}${/[α-ω]/.test(t.slice(0, start[0].length)) ? '{,}' : '.'}${round.slice(1)}` };
  }
  // «Βάλε το Υπέρ σε πλαίσιο»: something that is there.
  if (SET_OUT.test(w) && !(/(?:βαλε|put)(?: \S+)? $/.test(start[0]) && /^(?:το|τον|την?|τα|the) /.test(w)) && !/^(?:την? )?(?:λεξη|φραση|the word|the phrase) \S+$/u.test(w)) return 'ai';
  if (SYMBOLS.test(w) || MEANT.test(w)) return 'ai';
  // «Πρόσθεσε στο τέλος και θερμότητα»: more words for a text that is there.
  if (/^(?:στο τελοσ|στην αρχη) |[^ ] (?:at the (?:very )?end|at the beginning)$/.test(w) && w.split(' ').length <= 7) return 'ai';
  if (w.split(' ').length > 2 && GAP_IN.test(w) && !NOT_A_GAP.test(w)) {
    let out = '', at = 0;
    for (const m of w.matchAll(GAP)) { out += `${what.slice(at, m.index)}_____`; at = m.index + m[0].length; }
    const line = (out + what.slice(at)).replace(/^(?:την? πρόταση|the sentence)\s+/i, '');
    return { kind: 'write_on_board', text: line.charAt(0).toLocaleUpperCase('el') + line.slice(1) };
  }
  const asked = /^(?:ωσ|σαν) ερωτηση (?=\S)|^as a question (?=\S)/u.exec(w);
  if (asked) { const q = what.slice(asked[0].length).replace(/[;?]+$/, ''); return { kind: 'write_on_board', text: `${q.charAt(0).toLocaleUpperCase('el')}${q.slice(1)}${/[α-ω]/.test(w) ? ';' : '?'}` }; }
  return null;
}
