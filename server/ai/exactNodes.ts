import { MOST_NODES, sanitizeNodes, without, type NodesSpec } from '../../shared/diagram/nodes';
import { foldGreek } from './voiceRulesEl';
import { VERB, clean, leaves, numbersOf } from './exactWords';

/** «Μια συνδεδεμένη λίστα με τους κόμβους 5, 8, 12», "a binary search tree with 50, 30, 70": the values are the ones that were said. */
const LIST = /^(?:μια |την? |a |the )?(?:(απλα|απλη|διπλα|διπλη|singly|doubly|double) )?(?:(συνδεδεμενη|linked) )?(?:λιστα|list)(?: (.+))?$/;
/** Any other binary tree has its nodes where its teacher says, so it is not one of these. */
const TREE = /^(?:ενα |το |a |the )?(?:δυαδικο δεν[δτ]ρο αναζητησησ|δεν[δτ]ρο (?:δυαδικησ )?αναζητησησ|binary search tree)(?: (.+))?$/;
const WITH = /(?<!\p{L})(?:με|για|από|απο|with|for|from|of)(?!\p{L})/iu;
const THINGS = /(?<!\p{L})(?:κομβ(?:ουσ|οι|ων)|στοιχει(?:α|ων)|τιμ(?:εσ|ων)|αριθμ(?:ουσ|οι|ων)|γραμματα|ονοματα|λεξεισ|εξησ|τα|τουσ|τισ|κλειδια|nodes|values|elements|numbers|letters|keys|names)(?!\p{L})/gu;
const SAMPLE = { list: ['5', '8', '12', '20', '3', '15', '9', '7'], searchtree: ['50', '30', '70', '20', '40', '60', '80'] };

/** The values that follow «με»: numbers, or words with a comma or «και» between them. */
function valuesIn(raw: string): string[] | null {
  const from = WITH.exec(raw), tail = from ? raw.slice(from.index + from[0].length) : '';
  const { list, rest } = numbersOf(tail);
  if (list.length) return leaves(rest, THINGS).length ? null : list.map(String);
  const folded = foldGreek(tail), lead = /^\s*(?:τουσ|τα|τισ|the)?\s*(?:κομβουσ|στοιχεια|τιμεσ|γραμματα|ονοματα|λεξεισ|nodes|values|elements|letters|names)?\s*:?\s*/.exec(folded)![0].length;
  const words = tail.slice(lead).replace(/[.;!]+\s*$/, '').split(/\s*,\s*(?:και\s+|and\s+)?|\s+(?:και|and)\s+/u).map((w) => w.trim());
  return words.length > 1 && words.every((w) => /^[\p{L}\d]{1,12}$/u.test(w)) ? words.map((w) => (w.length === 1 ? w.toUpperCase() : w)) : null;
}

export function nodesFrom(raw: string): NodesSpec | null {
  const t = clean(raw).replace(VERB, '').trim(), list = LIST.exec(t), tree = list ? null : TREE.exec(t);
  if (!list && !tree) return null;
  const kind = list ? 'list' : 'searchtree', rest = (list ? list[3] : tree![1]) ?? '', linked = Boolean(tree || list?.[2] || /κομβ|nodes/.test(rest)), double = /διπλ|doubl/.test(list?.[1] ?? '');
  const size = /^(?:με|with) (\d+) (?:κομβουσ|στοιχεια|nodes|elements)$/.exec(rest);
  const data = !rest ? (linked ? SAMPLE[kind].slice(0, list ? 3 : 7) : null) : size ? (Number(size[1]) <= SAMPLE[kind].length && linked ? SAMPLE[kind].slice(0, Number(size[1])) : null) : valuesIn(raw);
  // «Μια λίστα με ψωμί και γάλα» is a list of words; of numbers, it is the structure.
  if (!data || data.length < 2 || data.length > MOST_NODES[kind] || (!linked && !data.every((v) => /^-?[\d.]+$/.test(v)))) return null;
  return sanitizeNodes({ kind, data, ...(double ? { double } : {}) });
}

const V = '(-?\\d+(?:\\.\\d+)?|[\\p{L}\\d]{1,12})', FILL = '((?:(?:εναν?|μια|νεο|νεου|το|τον|του|τησ|τη|την|ενοσ|τιμη|τιμησ|αριθμο|αριθμου|κομβο|κομβου|στοιχειο|στοιχειου|με|ακομα|και|a|an|the|new|node|value|number|of|with) )*)';
const IN_IT = / (?:μεσα )?(?:στη|στην|στο|απο τη|απο την|απο το|in|into|to|from)(?: the)? ?(?:συνδεδεμενη |δυαδικο |linked |binary |search )*(?:λιστα|δεν[δτ]ρο|list|tree)(?= |$)/;
const ADD = new RegExp(`^(?:(?:κανε|βαλε) )?(?:εισαγωγη|εισηγαγε|εισαγαγε|προσθεσε|προσθηκη|βαλε|insert|add|put) ${FILL}${V}(?: (.+))?$`, 'u');
const DROP = new RegExp(`^(?:κανε )?(?:διαγραφη|διαγραψε|διεγραψε|σβησε|βγαλε|αφαιρεσε|delete|remove) ${FILL}${V}$`, 'u');
const WHERE = new RegExp(`^(?:(?:(μετα|after)|(πριν|before))(?: απο)? ${FILL}${V}|(στην αρχη|πρωτο|at the (?:start|beginning|front|head))|(στο τελοσ|τελευταιο|at the end)|(?:αναμεσα|μεταξυ|between)(?: απο| σε| στουσ| στα)? (?:στο |στον |στη |του |τον |το |the )?(?:κομβο )?${V} (?:και|and) (?:στο |στον |στη |του |τον |το |the )?(?:κομβο )?${V})$`, 'u');

/** «Βάλε το 60 στο δένδρο», «εισαγωγή του 10 ανάμεσα στο 7 και στο 9», «σβήσε τον κόμβο 8», «κάνε τη διπλά συνδεδεμένη». */
export function changedNodes(previous: NodesSpec, said: string): NodesSpec | null {
  const whole = clean(said).replace(/^(?:(?:lumina|λουμινα|παρακαλω|please|τωρα|και|now|and) )+/, ''), t = whole.replace(IN_IT, ''), inIt = t !== whole, tree = previous.kind === 'searchtree';
  const keep = (data: string[]) => sanitizeNodes({ ...previous, data }, previous.title);
  const turned = /^(?:κανε|μετατρεψε|αλλαξε|make|turn)(?: (?:τη|την|τη λιστα|την λιστα|it|the list))?(?: (?:σε|into))? (?:(απλα|singly)|διπλα|doubly) (?:συνδεδεμενη|linked)(?: list)?$/.exec(whole);
  if (turned && !tree) return sanitizeNodes({ ...previous, double: !turned[1] });
  /** The one of this name that is there. */
  const there = (v: string) => previous.data.findIndex((x) => foldGreek(x) === v);
  const drop = DROP.exec(t);
  if (drop) {
    const at = there(drop[2]);
    if (at < 0 || previous.data.length < 2) return null;
    return keep(tree ? without(previous.data, previous.data[at]) : previous.data.filter((_, i) => i !== at));
  }
  const add = ADD.exec(t);
  if (!add || previous.data.length >= MOST_NODES[previous.kind]) return null;
  const number = /^-?\d/.test(add[2]), numbers = previous.data.every((x) => /^-?\d/.test(x));
  // «Βάλε τίτλο» is no value: a word must be called a node, or be put in the list.
  if (number !== numbers || (!number && !inIt && !/κομβο|στοιχειο|node|value/.test(add[1]) && !(add[2].length === 1 && previous.data.every((x) => /^\p{L}$/u.test(x))))) return null;
  const as = said.split(/[\s,.;!]+/).find((w) => foldGreek(w) === add[2]) ?? add[2], value = number ? add[2] : as.length === 1 ? as.toUpperCase() : as, data = [...previous.data];
  if (tree) return add[3] || there(add[2]) >= 0 ? null : keep([...data, value]);
  const where = add[3] ? WHERE.exec(add[3]) : null;
  if (add[3] && !where) return null;
  let at = data.length;
  if (where?.[4]) { const by = there(where[4]); if (by < 0) return null; at = where[1] ? by + 1 : by; }
  else if (where?.[5]) at = 0;
  else if (where?.[7]) { const a = there(where[7]), b = there(where[8]); if (a < 0 || b < 0 || Math.abs(a - b) !== 1) return null; at = Math.max(a, b); }
  data.splice(at, 0, value);
  return keep(data);
}
