import { foldedWithDigits } from './spokenNumbers';

/** The words around an exact drawing: the verbs that ask for one, and those that name no thing of their own. */

export const VERB = /^(?:(?:lumina|λουμινα|παρακαλω|please|μπορεισ να|θελω να|can you|could you|(?:και|and)) )*(?:σχεδιασ(?:ε|εισ|ουμε|τε)|ζωγραφισ(?:ε|εισ|τε)|φτιαξ(?:ε|εισ|τε)|καν(?:ε|εισ|τε)|θελω|δειξ(?:ε|εισ|τε)|γραψ(?:ε|εισ|τε)|βαλ(?:ε|εισ|τε)|φερ(?:ε|εισ|τε)|draw|sketch|show|make|write|put|give)(?: (?:μου|μασ|τουσ|me|us|them))? /;
/** Words that name no thing of their own. */
export const FILLER = new Set(('ο η το τον τη την του τησ τα τουσ των τισ οι ενα εναν ενασ μια μιασ ενοσ με σε στο στη στην στον στα στουσ στισ και για απο που να ειναι εχει εχουν ωσ ' +
  'πινακα πινακασ διαφανεια εδω τωρα παιδια παρακαλω σχημα σχεδιο εικονα δομη παραδειγμα δυο 2 ' +
  'the a an of for in on at with and to its by board slide here now please picture drawing diagram two their showing κατα').split(' '));
export const leaves = (t: string, ...known: RegExp[]) => known.reduce((s, re) => s.replace(re, ' '), t).split(/\s+/).filter((w) => w && !FILLER.has(w));

export const clean = (raw: string) => foldedWithDigits(raw).replace(/(\d),(?=\d)/g, '$1.').replace(/[;!?«»"“”():]+|\.(?!\d)/g, ' ').replace(/(?<!\d),|,(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
