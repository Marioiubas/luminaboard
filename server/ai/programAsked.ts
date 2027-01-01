import type { VoiceAction } from '../../shared/types';
import type { ProgramForm } from './readyPrograms';

/** Ways of asking for a program, and the one that only shows a message, written with no AI. */

const NOUN = '(?:πρόγραμμα|προγραμμα|αλγόριθμο|αλγοριθμο|κώδικα|κωδικα)';

/** The same request in the usual order: «γράψε σε γλώσσα ένα πρόγραμμα που …» → «γράψε ένα πρόγραμμα σε γλώσσα που …». */
export function usualOrder(raw: string): string {
  let t = raw.replace(/(?<=^|\s)(?:σε|στη|στην|με)\s+(?:τη\s+)?(?:γλώσσα\s+προγραμματισμού\s+)?["«“]?(?:γλώσσα|γλωσσα|ΓΛΩΣΣΑ|Γλώσσα|glossa|glosa)["»”]?(?=\s|$|[.,;])/giu, 'σε γλώσσα');
  const at = ' σε γλώσσα';
  t = t.replace(new RegExp(`^(\\s*\\S+(?:\\s+(?:μου|μας))?)${at}\\s+((?:έναν?|ενα|το|τον|μια)\\s+)?((?:απλό|μικρό)\\s+)?(${NOUN})(?=\\s|$)`, 'iu'), (_, verb: string, one = '', plain = '', noun: string) => `${verb} ${one}${plain}${noun}${at}`);
  // «Προγραμμάτισε σε γλώσσα ένα παιχνίδι», «θέλω ένα πρόγραμμα σε γλώσσα», and the noun alone.
  t = t.replace(new RegExp(`^\\s*(?:προγραμμάτισε|προγραμματισε|κωδικοποίησε|κωδικοποιησε)(?:\\s+(?:μου|μας))?${at}\\s+(που|να)?\\s*`, 'iu'), (_, w?: string) => `γράψε ένα πρόγραμμα${at} ${w ? `${w} ` : 'για '}`);
  return t.replace(new RegExp(`^\\s*(?:(?:θέλω|θελω|θέλουμε|χρειάζομαι|χρειαζόμαστε)\\s+)?((?:έναν?|ενα)\\s+)?((?:απλό|μικρό)\\s+)?(${NOUN}${at})(?=\\s)`, 'iu'), (_, one = '', plain = '', noun: string) => `γράψε ${one}${plain}${noun}`);
}

const LANGS: Array<[RegExp, ProgramForm]> = [[/\bpython\b/i, 'python'], [/\bpseudo-?\s?(?:code|language)\b/i, 'algorithm'], [/\b(?:glossa|glosa)\b|γλ[ωώ]σσα/iu, 'program']];
/** "Build a program in glossa that prints hi", said in English. */
export function askedInEnglish(raw: string): { form: ProgramForm } | null {
  const t = raw.trim();
  const m = /^(?:please |can you |could you )*(?:write|build|make|create|code|give me|show me|do)\s+(?:me |us )?(?:an? |the |some )?(?:simple |small |short |little |basic )*((?:glossa|glosa|γλώσσα|python|pseudo-?\s?code)\s+)?(?:program|algorithm|code|script)\b(.*)$/iu.exec(t);
  // Two things in one sentence are for the planner.
  if (!m || /,?\s(?:and|then)\s(?:then\s)?(?:explain|draw|run|show me|open|delete|make|write)\b/i.test(m[2])) return null;
  const named = m[1] ?? /\b(?:in|using|with)\s+(?:the\s+)?(?:language\s+)?(\S+(?:\s\S+)?)/i.exec(m[2])?.[1], form = named && LANGS.find(([re]) => re.test(named))?.[1];
  return form && (m[1] || /\b(?:that|which|to|for|of|with)\b/i.test(m[2])) ? { form } : null;
}

const GREETING = /^(?:(?:ένα|ενα|a|an)\s+)?(?:(?:γεια|γειά)(?:\s+(?:σου|σας))?,?(?:\s+(?:κόσμε|κοσμε|παιδιά|παιδια|μαθητές))?|(?:καλημέρα|καλημερα|καλησπέρα|καλησπερα|καληνύχτα|καλώς\s+ήρθατε|χαίρετε)(?:\s+(?:σας|σου))?(?:\s+(?:κόσμε|κοσμε|παιδιά|παιδια))?|hi|hey|hello|hello,?\s+(?:world|class|everyone)|hi\s+(?:world|class|everyone)|good\s+morning|welcome)$/iu;
/** «… που εμφανίζει γεια», «… που τυπώνει το μήνυμα Τέλος μαθήματος»: one line to show, in the words said. */
export function showsMessage(raw: string, form: ProgramForm): VoiceAction | null {
  const what = /\s(?:που|that|which|to)\s+(?:να\s+|θα\s+)?(?:(?:απλά|απλώς|μόνο|just|only|simply)\s+)?(?:εμφανίζει|εμφανιζει|τυπώνει|τυπωνει|εκτυπώνει|γράφει|γραφει|λέει|λεει|δείχνει|prints?|displays?|shows?|says?|writes?|outputs?)\s+(?:(?:στην\s+οθόνη|on\s+(?:the\s+)?screen)\s+)?(.+?)(?:\s+(?:στην\s+οθόνη|on\s+(?:the\s+)?screen|σε\s+(?:γλώσσα|ψευδογλώσσα|python)|in\s+(?:glossa|python|pseudocode)))?\s*[.;!?]*\s*$/iu.exec(raw)?.[1];
  if (!what) return null;
  const quoted = /^(?:(?:το\s+μήνυμα|τη\s+(?:φράση|λέξη)|the\s+(?:message|words?|text))\s+)?["«“']([^"»”']{1,60})["»”']$/iu.exec(what)?.[1];
  const named = /^(?:το\s+(?:μήνυμα|μηνυμα|κείμενο)|τη\s+(?:φράση|φραση|λέξη|λεξη)|the\s+(?:message|words?|text))\s*:?\s+(.{1,60})$/iu.exec(what)?.[1];
  // «Το μήνυμα ότι είναι άρτιος», «το μήνυμα 10 φορές»: more than a line to show.
  const told = quoted ?? (named && !/\d|(?:^|\s)(?:αν|όταν|ότι|που|και|ανάλογα|φορές|if|when|that|times|and)(?:\s|$)/iu.test(named) ? named : GREETING.test(what) ? what.replace(/^(?:ένα|ενα|an?)\s+/iu, '') : null);
  if (!told) return null;
  const words = told.trim().replace(/'/g, '’'), line = (words[0].toLocaleUpperCase('el') === words[0] ? words : words[0].toUpperCase() + words.slice(1)), name = GREETING.test(words) ? 'Χαιρετισμός' : 'Μήνυμα';
  return form === 'python' ? { kind: 'write_on_board', text: `print(${JSON.stringify(line)})`, code: 'python' }
    : { kind: 'write_on_board', code: 'glossa', text: form === 'program' ? `ΠΡΟΓΡΑΜΜΑ ${name}\nΑΡΧΗ\n   ΓΡΑΨΕ '${line}'\nΤΕΛΟΣ_ΠΡΟΓΡΑΜΜΑΤΟΣ` : `Αλγόριθμος ${name}\n   Εμφάνισε '${line}'\nΤέλος ${name}` };
}

/** "Rename x to age": said as the Greek rule has it. */
export const renameSaid = (raw: string): string =>
  raw.replace(/^\s*(?:rename|change the name of)\s+(?:the\s+)?(?:variable\s+)?(\S+)\s+(?:to|as|into)\s+([\p{L}_][\p{L}\p{N}_]*)[.!]?\s*$/iu, 'μετονόμασε το $1 σε $2');

/** «Βάλε πιο καθαρά ονόματα στις μεταβλητές», "use clearer variable names". */
export const asksClearNames = (folded: string): boolean =>
  /^(?:βαλε|δωσε|κανε|αλλαξε|γραψε|χρησιμοποιησε|διορθωσε|φτιαξε)(?: (?:μου|μασ))? .*(?:ονομα|ονοματα)(?: |$)/.test(folded) && /μεταβλητ|προγραμμα|αλγοριθμο/.test(folded) && !/ σε \S+$/.test(folded.replace(/ (?:σε|στο|στισ|στον) (?:ολεσ |ολο )?(?:τισ |το |τον )?(?:μεταβλητεσ|προγραμμα|αλγοριθμο)$/, ''))
  || /^(?:use|give|make|put|change|write)\b.*\b(?:clear(?:er)?|better|meaningful|proper|descriptive|recogni[sz]able)\b.*\bnames?\b/.test(folded);
