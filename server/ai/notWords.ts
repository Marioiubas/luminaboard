import type { VoiceAction } from '../../shared/types';
import { foldGreek } from './voiceRulesEl';
import { saidInSigns } from './saidInSigns';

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
/** The rest of what is said in words and written in signs: «x μεγαλύτερο του 3», "AB is parallel to CD", «διάνυσμα α». */
const SIGNS = /υποσυνολο του \S{1,2}$|\bis a (?:proper )?subset of \S{1,2}$|^\S{1,2} (?:ειναι )?(?:μεγαλυτερο|μικροτερο)(?: η ισο)? (?:του|απο) |^\S{1,2} (?:is )?(?:greater|less|smaller|bigger|larger) than |^(?:την? |the )?(?:απολυτη τιμη του|absolute value of) \S{1,2}(?: |$)|^(?:τη )?γωνια \S{1,3} (?:ισον|ειναι ιση με|ιση με) |^(?:the )?angle \S{1,3} (?:equals|is equal to) |^\S{1,3} (?:ειναι )?(?:καθετη|παραλληλη) (?:στην?|με την?|προσ την?) \S{1,3}$|^\S{1,3} (?:is )?(?:perpendicular|parallel) to \S{1,3}$|^(?:το )?διανυσμα \S{1,2}$|^(?:the )?vector \S{1,2}$|^\S{1,2} (?:τεινει στο|tends to|approaches) /u;
/** «… στα αγγλικά»: to be translated first. */
const OTHER_TONGUE = /(?:^| )(?:στα|σε) (?:αγγλικα|ελληνικα|γαλλικα|γερμανικα|λατινικα|αρχαια(?: ελληνικα)?)$| in (?:english|(?:ancient )?greek|french|german|latin)$/u;
/** «… σε λίστα», «… το ένα κάτω από το άλλο»: some words with commas between them, each on its own line. */
const AS_LIST = /[ ,]+(?:(?:σε|σαν|ωσ)(?: μια)?( αριθμημενη)?(?: μορφη)? λιστασ?|με (?:κουκκιδεσ|κουκιδεσ|τελειεσ)|(αριθμημενα|με αριθμουσ|με αριθμηση)|(?:as|in) an?( numbered)?(?: bullet(?:ed)?)? list|(?:as|with) bullet(?:s| points)|(numbered)|(?:(?:το ενα|τη μια|τον ενα|η μια) κατω απο (?:το|την?|τον) αλλ\S+|one (?:under(?:neath)?|below) (?:the other|another)|(?:το )?(?:ενα|καθενα) σε καθε (?:γραμμη|σειρα)|one (?:per|on each) line))$/u;
const NOT_AN_ITEM = /^(?:ο|η|το|τον|την?|τα|τουσ|τισ|οι|the|a|an|εναν?|μιαν?|δυο|τρια|τρεισ|τεσσερα|τεσσερισ|πεντε|μερικ\S+|λιγ\S+|two|three|four|five|some|\d+) \S/u;
const ROMAN: Array<[number, string]> = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
const IN_ROMAN = /^(?:τον? |την? |the )?(?:αριθμο |number |ετοσ |year )?(\d{1,4}) (?:σε|με|στουσ|in|as) (?:λατινικ|ρωμαικ|roman|latin)\S*(?: (?:αριθμ|ψηφι|αριθμησ|numeral|number)\S*)?$/u;
/** Three decimals and more; the class can count them. */
const PI = '3.14159265358979323846264338327950288419716939937510';
const COUNT: Record<string, number> = { δυο: 2, τρια: 3, τεσσερα: 4, πεντε: 5, εξι: 6, επτα: 7, εφτα: 7, οκτω: 8, οχτω: 8, εννεα: 9, εννια: 9, δεκα: 10, δεκαπεντε: 15, εικοσι: 20, τριαντα: 30, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30 };
const PI_SAID = /^(?:το |τον αριθμο |the number )?(?:π|πι|pi) (?:με|to|with|up to) (\S+) (?:δεκαδικα?(?: ψηφια)?|ψηφια|decimals?(?: places?| digits?)?|digits)$/u;
/** A gap for the class to fill in. Only in a sentence: «κενό» alone is a word of physics. */
const GAP = /(?<=\S )(?:κενο|τελιτσεσ|παυλα παυλα|blank)(?= \S|$)/gu, GAP_IN = /(?:^| )(?:ειναι|ισουται με|λεγεται|ονομαζεται|στουσ?|στισ?|στον?|στην?) (?:κενο|τελιτσεσ)$|(?:^| )τελιτσεσ(?: |$)|(?:^| )(?:is|are|at|in|called|equals?|of|the|by|to) blank(?: |$)/u;
const NOT_A_GAP = /(?:^| )(?:στο κενο|in a blank|vacuum|blank (?:page|space|line|slide))(?: |$)/u;

/** A heading of such a list, also when the lines under it have no bullets. */
const PRO_CON = /^(?:pros|cons|(?:dis)?advantages|benefits|drawbacks|υπερ|κατα|πλεονεκτηματα|μειονεκτηματα|θετικα|αρνητικα)(?: (?:of|του|τησ|των) .{1,40})?:?$/u;
/**
 * "Three pros and three cons" written as one long text on an empty slide: two lists, each at its own side. Only when both begin
 * with a heading of their own ("Pros of solar panels:").
 */
export function twoLists(steps: VoiceAction[], empty: boolean): VoiceAction[] {
  const writes = steps.filter((s) => s.kind !== 'new_slide'), first = writes[0], text = writes.map((s) => s.text ?? '').join('\n');
  // Planned line by line, it is the same two lists.
  if (!first || writes.some((s) => s.kind !== 'write_on_board' || s.position || s.near) || !(empty || steps[0].kind === 'new_slide')) return steps;
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean), item = (l?: string) => /^(?:\d+[.)]|[•\-–✓✗+])\s*\S/u.test(l ?? '');
  const heads = lines.flatMap((l, i) => ((!item(l) && l.length < 60 && item(lines[i + 1])) || PRO_CON.test(foldGreek(l)) || /^[^\d•\-–].{2,38}:$/.test(l) ? [i] : []));
  if (heads.length !== 2 || heads[0] !== 0 || heads[1] < 3 || lines.length - heads[1] < 3 || lines.length > 14) return steps;
  return steps.flatMap((s) => (s !== first && writes.includes(s) ? [] : s === first ? [{ ...s, text: lines.slice(0, heads[1]).join('\n'), position: 'left' as const }, { ...s, text: lines.slice(heads[1]).join('\n'), position: 'right' as const }] : [s]));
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
  const roman = IN_ROMAN.exec(w), n = Number(roman?.[1]);
  if (roman && n > 0 && n < 4000) {
    let left = n, out = '';
    for (const [v, r] of ROMAN) while (left >= v) { out += r; left -= v; }
    return { kind: 'write_on_board', text: `${n} = ${out}` };
  }
  const list = AS_LIST.exec(w);
  if (list) {
    const items = what.slice(0, list.index).split(/\s*,\s*(?:και\s+|and\s+)?|\s+(?:και|and)\s+/iu).map((i) => i.trim()).filter(Boolean);
    if (items.length < 2 || items.some((i) => i.split(/\s+/).length > 3 || NOT_AN_ITEM.test(foldGreek(i)))) return 'ai';
    const numbered = list.slice(1).some(Boolean), plain = /(?:αλλ\S+|other|another|γραμμη|σειρα|line)$/u.test(w);
    // Letters stay as they were said: a, b, c.
    const big = (i: string) => (i.length > 1 ? i.charAt(0).toUpperCase() + i.slice(1) : i);
    return { kind: 'write_on_board', text: items.map((i, at) => `${numbered ? `${at + 1}. ` : plain ? '' : '• '}${big(i)}`).join('\n') };
  }
  // «Βάλε το Υπέρ σε πλαίσιο»: something that is there.
  if (SET_OUT.test(w) && !(/(?:βαλε|put)(?: \S+)? $/.test(start[0]) && /^(?:το|τον|την?|τα|the) /.test(w)) && !/^(?:την? )?(?:λεξη|φραση|the word|the phrase) \S+$/u.test(w)) return 'ai';
  // «Άσκηση 1 και άφησε χώρο για τη λύση»: only the heading is written; the rest of the slide is the room.
  const room = /^(?:(?:ασκηση|ερωτηση|θεμα|προβλημα|exercise|question|problem|task) \S{1,4}|(?:λυση|απαντηση|solution|answer))(?=(?: και| and|,) (?:αφησε|ασε|leave) )/u.exec(w);
  if (room && MEANT.test(w)) return { kind: 'write_on_board', text: what.charAt(0).toUpperCase() + what.slice(1, room[0].length) };
  const signs = saidInSigns(what, w);
  if (signs) return signs;
  if (SYMBOLS.test(w) || SIGNS.test(w) || MEANT.test(w) || (OTHER_TONGUE.test(w) && !/^(?:μεταφραση|translation|ασκησ|exercise)/.test(w))) return 'ai';
  // «Πρόσθεσε στο τέλος και θερμότητα»: more words for a text that is there.
  if (/^(?:στο τελοσ|στην αρχη) |[^ ] (?:at the (?:very )?end|at the beginning)$/.test(w) && w.split(' ').length <= 7) return 'ai';
  if (w.split(' ').length > 2 && GAP_IN.test(w) && !NOT_A_GAP.test(w)) {
    let out = '', at = 0;
    for (const m of w.matchAll(GAP)) { out += `${what.slice(at, m.index)}_____`; at = m.index + m[0].length; }
    const line = (out + what.slice(at)).replace(/^(?:την? πρόταση|the sentence)\s+/i, '');
    return { kind: 'write_on_board', text: line.charAt(0).toUpperCase() + line.slice(1) };
  }
  const asked = /^(?:ωσ|σαν) ερωτηση (?=\S)|^as a question (?=\S)/u.exec(w);
  if (asked) { const q = what.slice(asked[0].length).replace(/[;?]+$/, ''); return { kind: 'write_on_board', text: `${q.charAt(0).toUpperCase()}${q.slice(1)}${/[α-ω]/.test(w) ? ';' : '?'}` }; }
  return null;
}
