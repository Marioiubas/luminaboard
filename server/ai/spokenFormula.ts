import type { VoiceAction } from '../../shared/types';
import type { StudyTask } from '../../shared/math/ask';
import { readable } from '../../shared/math/study';
import { foldedWithDigits } from './spokenNumbers';

/**
 * A formula said in words, as the maths studio reads it: «χι τετράγωνο μείον τρία χι συν δύο» →
 * x^2-3x+2. Only what can be read in one way is turned; «χι συν ένα δια χι» may be two different
 * things, so that goes to the AI, which also sees the board.
 */
const w = (source: string) => new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}])`, 'gu');

const POWER: Record<string, string> = { δευτερη: '2', τριτη: '3', τεταρτη: '4', πεμπτη: '5', εκτη: '6', εβδομη: '7', ογδοη: '8' };
const FUNCTIONS: Array<[RegExp, string]> = [
  [w('συνημιτονο|συνιμιτονο|cosine'), 'cos'],
  [w('ημιτονο|ιμιτονο|sine'), 'sin'],
  [w('εφαπτομενη'), 'tan'],
  [w('(?:φυσικο(?:σ)? |νεπεριο(?:σ)? )?λογαριθμο(?:σ|υ)?|ελ εν|λν|natural log(?:arithm)?'), 'ln'],
  [w('(?:τετραγωνικη )?ριζα|square root'), 'sqrt'],
];

export function spokenFormula(said: string): string | null {
  let s = ` ${foldedWithDigits(said)} `.replace(/[«»"“”?;!]/g, ' ').replace(/\.(?=\s)/g, ' ').replace(/(\d),(\d)/g, '$1.$2').replace(/−/g, '-');
  // «εφ του χι ίσον», "f(x) =": the name of the function, not a part of it.
  s = s.replace(/^\s*(?:τη |την |το |τησ |του |η )?(?:συναρτηση(?:σ)? )?(?:(?:εφ|φ|f|g|τζι|ζε) ?(?:του |οφ |of |\()?\s*(?:χι|χ|x)\s*\)?|y|ψι|ψ)\s*(?:ειναι |ισον |ισουται με |is equal to |equals |equal to |is |=)\s*/u, ' ');
  s = s.replace(/(?<!\p{L})(?:χι|χ|ξι|εξ|ικσ)(?!\p{L})/gu, 'x').replace(w('πι (δευτερα|τριτα|τεταρτα|εκτα)'), (_m, d) => `π/${{ δευτερα: 2, τριτα: 3, τεταρτα: 4, εκτα: 6 }[d as 'εκτα']}`).replace(w('ε|εψιλον|ιψιλον|εκθετικη'), 'e').replace(w('πι'), 'π').replace(w('ενα|ενασ|μια|one'), '1').replace(w('μισο'), '0.5');
  let words = false;
  const turn = (re: RegExp, to: string | ((...a: string[]) => string)) => {
    const next = s.replace(re, to as string);
    if (next !== s) words = true;
    s = next;
  };
  for (const [re, name] of FUNCTIONS) turn(re, ` ${name} `);
  turn(w('στο τετραγωνο|τετραγωνο|squared'), '^2');
  turn(w('στον κυβο|κυβο|cubed'), '^3');
  turn(new RegExp(`(?<![\\p{L}])(?:υψωμενο )?(?:στην|στη|εισ την|εισ τη|εισ το|στο|to the(?: power(?: of)?)?) (${Object.keys(POWER).join('|')}|(?:(?:μειον|πλην|minus|-) ?)?(?:\\d+ ?)?x|(?:(?:μειον|πλην|minus|-) ?)?\\d+)(?:η)?(?![\\p{L}\\d])`, 'gu'),
    (_m, e) => `^(${POWER[e] ?? e.replace(/μειον|πλην|minus/, '-').replace(/ /g, '')})`);
  turn(w('μεγαλυτερο (?:η )?ισο(?: με| απο| του)?|τουλαχιστον|greater than or equal to'), '>=');
  turn(w('μικροτερο (?:η )?ισο(?: με| απο| του)?|το πολυ|less than or equal to'), '<=');
  turn(w('(?:ειναι )?μεγαλυτερο(?: απο| του)?|greater than'), '>');
  turn(w('(?:ειναι )?μικροτερο(?: απο| του)?|less than'), '<');
  turn(w('ισον(?: με)?|ισουται με|ισο με|equals'), '=');
  turn(w('μειον|πλην|minus|negative'), '-');
  turn(w('επι|φορεσ|times'), '*');
  const over = w('δια|προσ|διαιρεμενο (?:με|δια)|over|divided by');
  const root = / sqrt /.test(s);
  if (over.test(s)) {
    // One over something, or one plain term over another: anything longer can be read in two ways.
    if (/[+-]|(?<![\p{L}])(?:συν|και|plus)(?![\p{L}])/u.test(s.replace(/\^\([^)]*\)/g, '').replace(/[<>=].*$/, '').trim().replace(/^-/, ''))) return null;
    turn(w('δια|προσ|διαιρεμενο (?:με|δια)|over|divided by'), '/');
  }
  // «συν» said between two things is a plus; right before x at the start it is the cosine.
  s = s.replace(/(^|[(*/=<>+-])\s*συν\s*(?=x|\()/gu, '$1 cos ');
  turn(w('συν|και|plus'), '+');
  s = s.replace(w('του|τησ|το|τη|την|of|the|παρενθεση'), ' ');
  // The functions take what comes right after them.
  s = s.replace(/(sin|cos|tan|ln|sqrt)\s+((?:\d+\.?\d*\s*)?[xπe](?:\s*\^\s*(?:\d+|\([^)]*\)))?|\d+\.?\d*)/g, '$1($2)');
  if (root && words && /sqrt\([^)]*\)\s*[+-]/.test(s)) return null;
  s = s.replace(/\s+/g, ' ').replace(/ ?([+\-*/^=<>()]=?) ?/g, '$1').replace(/\^\((\d+|x)\)/g, '^$1').replace(/(\d) (?=x)/g, '$1').trim();
  return s && s.length <= 120 ? s : null;
}

/** «ένα», «μηδέν», «άπειρο», «πι δεύτερα»: one number or end. */
export function spokenPoint(said: string): string | null {
  const t = foldedWithDigits(said).replace(/[.;!]+$/, '').replace(/^(?:το|τον|στο|ισον|=|την|x|χι)\s+/u, '').trim();
  const inf = /^(συν |\+ ?|plus |μειον |πλην |- ?|minus )?(?:το )?(?:απειρο|∞|infinity)$/u.exec(t);
  if (inf) return /^(?:μειον|πλην|-|minus)/.test(inf[1] ?? '') ? '-oo' : '+oo';
  const n = spokenFormula(t.replace(/^(?:ενα|one)$/, '1'));
  return n && !/x|[<>=]/.test(n) && /^[-+*/^().\dπe]+$|sqrt|ln/.test(n) ? n : null;
}

const LEAD = '^(?:lumina |λουμινα )?(?:(?:σε )?παρακαλω )?';
const DO = '(?:κανε|βρεσ|υπολογισε|φτιαξε|δειξε|ανοιξε|θελω|βγαλε)(?: μου| μασ| τουσ)?';
const FN = '(?:τησ συναρτησησ |τησ |του |για τη συναρτηση |για την |για τη |για το )';
const STUDY = new RegExp(`${LEAD}(?:μελετησε(?: μου| μασ)? (?:τη συναρτηση |την |τη )|${DO} (?:μια |τη |την |το |τον |ενα |εναν |τα )?(?:πληρη |αναλυτικη )?(?:μελετη|πεδιο ορισμου|πινακα μεταβολων|μονοτονια(?: και (?:τα )?ακροτατα)?|ακροτατα|ασυμπτωτεσ|κυρτοτητα|σημεια καμπησ) ${FN})(.+)$`, 'u');
const SIGNS = new RegExp(`${LEAD}(?:λυσε(?: μου| μασ)? (?:την |μια )?ανισωση |${DO} (?:το |τον |τα |ενα |εναν )?(?:προσημο|πινακα προσημων|προσημα) ${FN})(.+)$`, 'u');
const STUDY_EN = /^(?:lumina )?(?:please )?(?:study (?:the function )?|(?:find|show)(?: me| us)? the (?:domain|monotonicity|extrema|asymptotes|inflection points) of (?:the function )?)(.+)$/;
const SIGNS_EN = /^(?:lumina )?(?:please )?(?:solve (?:the )?inequality |(?:make|draw|show|find)(?: me| us)? (?:a |the )?sign (?:table|chart)? ?(?:of|for) (?:the function )?|solve (?=.*(?:[<>]|than)))(.+)$/;
const TANGENT = new RegExp(`${LEAD}${DO} (?:την |τη |μια )?(?:εξισωση τησ )?εφαπτομενη(?:σ)? ${FN}(.+?) (?:στο|στο σημειο|οταν|για)(?: σημειο)?(?: με)?(?: (?:x|χι|χ)(?: ?0| μηδεν)?(?: ισον| =)?)? (.+)$`, 'u');
const AREA = new RegExp(`${LEAD}${DO} (?:το )?εμβαδον? (?:αναμεσα |μεταξυ |που περικλειεται |του χωριου )?(?:στισ |στην |των |τησ |απο τισ |απο την |αναμεσα στισ |μεταξυ των )?(.+?)(?: και (?:στην |τησ |την )?(.+?))?(?: απο (?:το )?(.+?) (?:εωσ|ωσ|μεχρι|στο)(?: το)? (.+?))?$`, 'u');
const LIMIT = new RegExp(`${LEAD}${DO} (?:το )?οριο ${FN}(.+?) (?:οταν|καθωσ|οσο|για)(?: το)? (?:x|χι|χ) (?:τεινει |παει |πλησιαζει )?(?:στο|προσ το|στον|στην|→|->|τεινει στο)(?: το)? (.+)$`, 'u');

/** «κάνε μελέτη της …», «λύσε την ανίσωση …», «βρες την εφαπτομένη της … στο …»: with no AI, when every part is read for certain. */
export function studyRule(raw: string): VoiceAction | null {
  const t = foldedWithDigits(raw).replace(/[.;!?]+$/, '');
  const make = (task: StudyTask, said: string, more: Partial<VoiceAction> | null = {}): VoiceAction | null => {
    const expr = spokenFormula(said);
    return expr && more && /x/.test(expr) && readable(expr, task) ? { kind: 'study_function', task, expr, ...more } : null;
  };
  let m = STUDY.exec(t) ?? STUDY_EN.exec(t);
  if (m) return make('study', m[1]);
  m = SIGNS.exec(t) ?? SIGNS_EN.exec(t);
  if (m) return make('signs', m[1]);
  m = TANGENT.exec(t);
  if (m) { const at = spokenPoint(m[2]); return make('tangent', m[1], at ? { at } : null); }
  m = LIMIT.exec(t);
  if (m) { const at = spokenPoint(m[2]); return make('limit', m[1], at ? { at } : null); }
  m = AREA.exec(t);
  if (m) {
    const other = m[2] ? spokenFormula(m[2]) : '';
    const ends = m[3] ? [spokenPoint(m[3]), spokenPoint(m[4])] : [];
    if (other === null || (other && !readable(other, 'area')) || ends.includes(null)) return null;
    return make('area', m[1], { ...(other ? { expr2: other } : {}), ...(ends.length ? { start: ends[0]!, end: ends[1]! } : {}) });
  }
  return null;
}
