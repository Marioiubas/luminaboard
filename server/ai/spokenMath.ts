import { foldedWithDigits } from './spokenNumbers';

/**
 * Spoken arithmetic ("πόσο κάνει 9,81 επί 2,5 στο τετράγωνο", "what is 12 times 7") turned into an
 * expression the calculator can run, without asking the AI. Anything that is not plainly a sum of
 * numbers returns null and goes to the planner as before.
 */
export interface SpokenSum {
  expr: string;
  onBoard: boolean;
}

/** A whole-word pattern that works for Greek too (`\b` only knows Latin letters). */
function words(source: string, flags = 'gu'): RegExp {
  return new RegExp(`(?<![\\p{L}\\d])(?:${source})(?![\\p{L}])`, flags);
}

const ORDINAL: Record<string, string> = {
  δευτερη: '2', τριτη: '3', τεταρτη: '4', πεμπτη: '5', εκτη: '6', εβδομη: '7', ογδοη: '8', ενατη: '9', δεκατη: '10',
  second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9', tenth: '10',
};
const ORDINALS = Object.keys(ORDINAL).join('|');

const ON_BOARD = words(
  '(?:γραψε|βαλε)(?: το| αυτο)?(?: αποτελεσμα)? (?:στον|στο|στη|στην) (?:πινακα|διαφανεια)|(?:write|put)(?: it| that| the (?:answer|result))? (?:on|onto) the board|on the board|στον πινακα',
  'u'
);
const LEAD = new RegExp(
  '^(?:ποσο (?:κανει|ειναι|βγαινει|μασ κανει)|υπολογισε(?: μου)?|βρεσ(?: μου)?(?: ποσο κανει)?|κανε τον υπολογισμο|what(?:\'s| is)|how much is|calculate|work out|compute)(?![\\p{L}])\\s*',
  'u'
);

export function spokenArithmetic(raw: string): SpokenSum | null {
  // Digits or number words: «πόσο κάνει δώδεκα επί δεκατέσσερα».
  let s = foldedWithDigits(raw).replace(/[“”"«»]/g, ' ').trim();
  if (!/\d/.test(s)) return null;
  const onBoard = ON_BOARD.test(s);
  s = s.replace(/[?;;!.]+$/g, '').replace(new RegExp(ON_BOARD.source, 'gu'), ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(LEAD, '').replace(/^(?:το |τη |την |τον |η |ο |the )/, '').trim();
  s = s
    .replace(/(\d),(\d)/g, '$1.$2')
    // «το 25% του 80», "15 percent of 240"
    .replace(words('(\\d+(?:\\.\\d+)?) ?(?:τοισ (?:εκατο|100)|percent) (?:του|των|of)(?: the)?'), '$1/100*')
    .replace(/(\d+(?:\.\d+)?) ?% (?:του|των|of) /g, '$1/100*')
    .replace(words('στο τετραγωνο|squared'), '^2')
    .replace(words('στον κυβο|cubed'), '^3')
    .replace(words(`(?:στην|εισ την|υψωμενο στην|to the(?: power of)?) (\\d+|${ORDINALS})(?:η|ην|st|nd|rd|th)?(?: power| δυναμη)?`), (_m, n: string) => `^${ORDINAL[n] || n}`)
    .replace(words('(?:τετραγωνικη )?ριζα (?:του |τησ )?|(?:the )?square root of '), 'sqrt ')
    .replace(/sqrt (\d+(?:\.\d+)?)/g, 'sqrt($1)')
    .replace(words('επι|φορεσ|times|multiplied by'), '*')
    .replace(/[×·]|(?<=\d\s*)x(?=\s*\d)/g, '*')
    .replace(words('δια|διαιρεμενο (?:με|δια)|divided by|over'), '/')
    .replace(/÷/g, '/')
    .replace(words('συν|plus'), '+')
    .replace(words('μειον|πλην|minus'), '-')
    .replace(/−/g, '-')
    .replace(/\s+/g, '');
  // Only numbers, operators and brackets may be left, with at least one operator between numbers.
  if (!s || !/^(?:[\d.+\-*/^()]|sqrt)+$/.test(s)) return null;
  if (!/[\d)]\s*[-+*/^]\s*[\d(s]|sqrt\(/.test(s)) return null;
  if (/[-+*/^]{2,}|^[*/^]|[-+*/^]$/.test(s)) return null;
  return { expr: s, onBoard };
}
