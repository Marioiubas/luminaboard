/** Typed answers that are neither a measurement nor a formula of mathematics: years, ratios, substances, Σ/Λ, a letter of a choice, a name. */
import { sameSet, readSet } from './exam/answers';
import { sameChem } from './exam/chemWords';

/** `null`: the reference is of another kind. `ask`: of this kind, and a person has to look. */
export type Said = 'full' | 'none' | 'ask' | null;
const low = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ς/g, 'σ').trim();

/** «1453», «490 π.Χ.» in «29 Μαΐου 1453», «28/10/1940», «490 πΧ». */
function year(said: string, ref: string): Said {
  const read = (s: string) => [...low(s).matchAll(/(?<![\d.,])(\d{1,4})(?![\d.,]*\d)\s*(?:(π|μ|b|a)\s*\.?\s*(χ|x|c|d)(?![\p{L}])\.?)?/gu)].map((m) => ({ y: Number(m[1]), era: m[2] ? (/π|b/.test(m[2]) ? 'b' : 'a') : '' }));
  const asked = /^\s*(?:το\s+)?\d{1,4}\s*(?:[πμ]\.?\s*χ\.?)?\s*$/iu.test(ref) ? read(ref)[0] : undefined;
  if (!asked || !asked.era && (asked.y < 1000 || asked.y > 2100)) return null;
  // Without an era, only a date or a phrase around the year is read here; a bare number is compared as a number.
  if (!asked.era && !/\p{L}|\d\s*[/.-]\s*\d/u.test(said)) return null;
  const got = read(said.replace(/\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*(?=\d{4})/g, '')).filter((g) => g.era || asked.era || g.y >= 1000);
  const years = [...new Set(got.map((g) => g.y))];
  if (years.length !== 1) return asked.era || got.length ? 'ask' : null;
  if (years[0] !== asked.y) return 'none';
  const era = got[0].era;
  return !asked.era || era === asked.era ? 'full' : era ? 'none' : 'ask';
}

/** «3:1» as «3 προς 1», «3/1», «αναλογία 3:1», «9-3-3-1». The order counts. */
function ratio(said: string, ref: string): Said {
  if (!/^\s*\d+(?:\s*:\s*\d+)+\s*$/.test(ref)) return null;
  const want = ref.match(/\d+/g)!.map(Number), m = /\d+(?:\s*(?::|\/|-|προς|προσ|to)\s*\d+)+/iu.exec(said);
  if (!m || /\d/.test(said.replace(m[0], ''))) return 'ask';
  const got = m[0].match(/\d+/g)!.map(Number);
  return got.length === want.length && got.every((g, i) => g * want[0] === want[i] * got[0]) ? 'full' : 'none';
}

const ELEMENTS = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Ag Cd Sn Sb I Xe Cs Ba W Pt Au Hg Pb Bi U'.split(' '));
const plainChem = (s: string) => s.normalize('NFKC').replace(/[\s_{}$\-–=≡]|\\(?:mathrm|text|ce)/g, '');
/** The atoms of a formula, and null when it is not one. */
function atoms(s: string): Map<string, number> | null {
  const t = plainChem(s).replace(/[ΑΒΕΖΗΙΚΜΝΟΡΤΥΧο]/g, (c) => 'ABEZHIKMNOPTYXo'['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧο'.indexOf(c)]);
  if (!/^(?:[A-Z][a-z]?\d*|\((?:[A-Z][a-z]?\d*)+\)\d*)+$/.test(t)) return null;
  const out = new Map<string, number>();
  for (const g of t.matchAll(/\(([^()]*)\)(\d*)|([A-Z][a-z]?)(\d*)/g)) for (const a of g[1] ? g[1].matchAll(/([A-Z][a-z]?)(\d*)/g) : [[, g[3], g[4]] as const]) {
    if (!ELEMENTS.has(a[1]!)) return null;
    out.set(a[1]!, (out.get(a[1]!) ?? 0) + Number(a[2] || 1) * Number(g[1] ? g[2] || 1 : 1));
  }
  return out;
}
const SIMPLE = new Set(['CO', 'NO', 'HF', 'HI', 'KI', 'KF', 'KOH', 'HCN', 'Co', 'Cu', 'Fe', 'Na', 'Mg', 'Al', 'Ca', 'Zn', 'Ag', 'Au', 'Pb', 'Hg']);
/** «H_2SO_4», «CH₃COOH». The same atoms in another order may be the same substance or an isomer of it. */
function substance(said: string, ref: string): Said {
  if (/\s|=(?!C)/.test(ref.trim())) return null;
  const r = plainChem(ref), want = atoms(ref);
  if (!want || !/\d|[A-Z][a-z][A-Z(]|^[A-Z][A-Z][a-z]/.test(r) && !SIMPLE.has(r)) return null;
  const s = plainChem(said);
  if (sameChem(s, [r]) || s === s.toLowerCase() && s === r.toLowerCase() && r.length > 2) return 'full';
  const got = atoms(said);
  if (!got) return 'ask';
  return got.size === want.size && [...got].every(([a, n]) => want.get(a) === n) ? 'ask' : 'none';
}

/** «1s² 2s² 2p⁶» with or without the signs of a power. */
function shells(said: string, ref: string): Said {
  const read = (s: string) => { const t = s.normalize('NFKC').replace(/[\^{}$\s,]/g, ''); return /^(?:[1-7][spdf]\d{1,2}?)+$/.test(t) ? t : null; };
  const want = read(ref);
  if (!want || !/[spdf]/.test(want)) return null;
  const got = read(said);
  return got === null ? 'ask' : got === want ? 'full' : 'none';
}

const YES = new Set(['σ', 'σωστο', 'σωστη', 'σωστα', 'αληθησ', 'αληθεσ', 'true', 'correct']), NO = new Set(['λ', 'λαθοσ', 'λανθασμενη', 'λανθασμενο', 'ψευδησ', 'ψευδεσ', 'false', 'wrong']);
/** Σωστό / Λάθος. */
function verdict(said: string, ref: string): Said {
  const side = (s: string) => { if (/[\d=+*/<>^]/.test(s)) return null; const w = low(s).replace(/[^\p{L}\s]/gu, '').trim(); return YES.has(w) ? 1 : NO.has(w) ? 0 : null; };
  const want = side(ref), got = side(said);
  return want === null || got === null ? null : got === want ? 'full' : 'none';
}

const LATIN: Record<string, string> = { a: 'α', b: 'β', g: 'γ', c: 'γ', d: 'δ', e: 'ε', v: 'ν' };
/** One letter of a choice: «β», «το β)», «Β.». */
function letter(said: string, ref: string): Said {
  const one = (s: string) => /^(?:(?:το|η|ο)\s+)?\(?(\p{L})[).'’΄]*$/u.exec(low(s))?.[1];
  const want = one(ref), got = one(said);
  if (want && !got && /^[α-ε]$/.test(LATIN[want] ?? want) && /^\s*\p{L}(?:\s*(?:,|\/|ή|η|και|or|and)\s*\p{L})+\s*$/iu.test(said)) return 'ask';
  if (!want || !got || !/^[α-ε]$/.test(LATIN[want] ?? want)) return null;
  // «c» is the third letter: γ in one alphabet, and what c looks like in no other.
  return want === got || (LATIN[got] ?? got) === want || (LATIN[want] ?? want) === got ? 'full' : 'none';
}

/** «Βενιζέλος», «ο Ελ. Βενιζέλος» for «Ελευθέριος Βενιζέλος»: the surname, with nothing that says somebody else. */
function person(said: string, ref: string): Said {
  const m = /^\s*(\p{Lu}\p{Ll}+(?:ος|ης|ής|ας|άς|ός|έας|ης))\s+(\p{Lu}\p{Ll}+(?:ς|ου|ού))\s*$/u.exec(ref.normalize('NFC'));
  if (!m) return null;
  const words = low(said).split(/[^\p{L}]+/u).filter((w) => w && !['ο', 'η', 'τον', 'του', 'ηταν', 'κ'].includes(w));
  const [first, last] = [low(m[1]), low(m[2])];
  if (!words.includes(last)) return null;
  // «Αυγουστίνος Καποδίστριας» is somebody else.
  return words.every((w) => w === last || first.startsWith(w)) ? 'full' : words.length === 2 ? 'none' : null;
}

/** «1011», «(1011)₂», «1011_2». */
function binary(said: string, ref: string): Said {
  const read = (s: string) => /^\(?\s*([01]{2,})\s*\)?\s*(?:_?\s*\{?\(?2\)?\}?)?$/.exec(s.normalize('NFKC').replace(/[$\\]/g, '').trim())?.[1];
  const want = /_|[₂(]/.test(ref) || /^[01]{4,}$/.test(ref.trim()) ? read(ref) : undefined;
  if (!want) return null;
  const got = read(said);
  return got === undefined ? null : got.replace(/^0+(?=.)/, '') === want.replace(/^0+(?=.)/, '') ? 'full' : 'none';
}

/** «Γνησίως αύξουσα στο [1, +∞)», «φθίνουσα για x < 2»: which way, and where. The ends do not matter. */
function behaviour(said: string, ref: string): Said {
  const read = (s: string) => {
    const kinds = low(s).match(/αυξουσ|φθινουσ|κυρτ|κοιλ/g), at = s.search(/[[(]|(?<!\p{L})\p{L}\s*[<>≤≥]/u);
    return kinds?.length === 1 && at >= 0 ? { kind: kinds[0], where: s.slice(at).replace(/^\((?=\p{L})|(?<=\p{L}[^()[]*)\)$/gu, '') } : null;
  };
  const want = read(ref), set = want && readSet(want.where);
  if (!want || !set) return null;
  const got = read(said), same = got && sameSet(got.where, set, true);
  return !got || same === null ? 'ask' : got.kind === want.kind && same ? 'full' : 'none';
}

const MONTHS = ['ιανουαρ', 'φεβρουαρ', 'μαρτ', 'απριλ', 'μαι', 'ιουν', 'ιουλ', 'αυγουστ', 'σεπτεμβρ', 'οκτωβρ', 'νοεμβρ', 'δεκεμβρ'];
/** «25 Μαρτίου 1821», «25/3/1821». */
function date(said: string, ref: string): Said {
  const read = (s: string): string | null => {
    const t = low(s), n = /(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})(?!\d)/.exec(t), w = /(?<!\d)(\d{1,2})(?:η|ησ)?\s+(\p{L}+)\.?\s+(?:του\s+)?(\d{4})(?!\d)/u.exec(t);
    const month = n ? Number(n[2]) : w ? MONTHS.findIndex((m) => w[2].startsWith(m)) + 1 : 0, m = n ?? w;
    return m && month ? `${Number(m[1])}/${month}/${m[3]}` : null;
  };
  const want = read(ref);
  if (!want || ref.trim().split(/\s+/).length > 4) return null;
  const got = read(said);
  return got === null ? 'ask' : got === want ? 'full' : 'none';
}
/** «2F», «0x2f», «(2F)₁₆». */
function hexadecimal(said: string, ref: string): Said {
  const read = (s: string) => /^\(?(?:0x)?([0-9A-F]+)\)?(?:h|_?\{?\(?16\)?\}?)?$/i.exec(s.normalize('NFKC').replace(/[$\s]/g, '').replace(/[ΑΒΕ]/g, (c) => ({ Α: 'A', Β: 'B', Ε: 'E' })[c]!))?.[1].toUpperCase();
  if (!/^\(?(?=[0-9A-F]*\d)(?=[0-9A-F]*[A-F])[0-9A-F]+\)?(?:_?\{?16\}?|₁₆)?$/.test(ref.trim())) return null;
  const got = read(said);
  return got === undefined ? null : got === read(ref) ? 'full' : 'none';
}
/** «K(2) L(8) M(1)»: electrons by shell. */
function electrons(said: string, ref: string): Said {
  const read = (s: string) => { const t = s.replace(/Κ/g, 'K').replace(/Μ/g, 'M').replace(/Ν/g, 'N').replace(/[\s(),;:=_{}$-]/g, ''); return /^(?:[KLMN]\d{1,2}){2,}$/.test(t) ? t : null; };
  const want = read(ref);
  if (!want) return null;
  const got = read(said);
  return got === null ? 'ask' : got === want ? 'full' : 'none';
}
/** «S ← S + i», «Α MOD 2 = 0»: the same line of ΓΛΩΣΣΑ, whatever is typed for the arrow. Another line may do the same work. */
function program(said: string, ref: string): Said {
  if (!/←|\b(?:MOD|DIV)\b/.test(ref)) return null;
  const read = (s: string) => s.normalize('NFKC').replace(/<\s*[-−]+|:=|⟵/g, '←').toUpperCase().replace(/[ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ]/g, (c) => 'ABEZHIKMNOPTYX'['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧ'.indexOf(c)]).replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/≠/g, '<>').replace(/[−–]/g, '-').replace(/\s+/g, '');
  return read(said) === read(ref) ? 'full' : 'ask';
}
/** «τετραγωνική, O(n²)»: only the O(…) counts. */
function order(said: string, ref: string): Said {
  const read = (s: string) => /[OΟ]\s*\((.+)\)/u.exec(s.normalize('NFC').replace(/[$\\\s]/g, '').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[{}]/g, ''))?.[1].toLowerCase().replace(/ν/g, 'n').replace(/[·*]/g, '').replace(/log_?2/g, 'log');
  if (!/^\s*\$?\s*[OΟ]\s*\(.+\)\s*\$?\s*$/u.test(ref)) return null;
  const got = read(said);
  return got === undefined ? 'ask' : got === read(ref) ? 'full' : 'none';
}
/** What happens to a quantity: «αυξάνεται», «μεγαλώνει», «δεν αλλάζει», «γίνεται διπλάσια». */
const CHANGES: [string, RegExp][] = [
  ['same', /σταθερ|αμεταβλητ|(?:δεν|μην?)\s+(?:θα\s+)?(?:αλλαζ|μεταβαλλ|επηρεαζ)|(?:παρα)?μενει\s+(?:η\s+|το\s+|ο\s+)?ιδι|^(?:η\s+|το\s+|ο\s+)?ιδι[αοε]\p{L}*$|unchanged|constant|the same/u],
  ['half', /υποδιπλασι|μισ[ηοα]|(?:υπο)?διαιρειται\s+(?:με|δια)\s+(?:το\s+)?(?:2|δυο)|halv/u], ['quarter', /υποτετραπλασι/u], ['third', /υποτριπλασι/u],
  ['x2', /διπλασι|^\s*[x×χ*]\s*2\s*$|doubl/u], ['x4', /τετραπλασι|^\s*[x×χ*]\s*4\s*$|quadrupl/u], ['x3', /τριπλασι|^\s*[x×χ*]\s*3\s*$|tripl/u],
  ['x8', /οκταπλασι/u], ['x9', /εννεαπλασι|εννιαπλασι/u],
  ['up', /αυξ[αη]|μεγαλωνει|ανεβαινει|μεγαλυτερ|increas|grows/u], ['down', /μειων|μειωθ|ελαττων|μικραινει|κατεβαινει|λιγοστευ|μικροτερ|decreas/u],
];
function change(said: string, ref: string): Said {
  const read = (s: string) => CHANGES.find(([, re]) => re.test(low(s)))?.[0];
  if (!/^(?:(?:θα|η|το|ο|it)\s+)*(?:παραμενει|μενει|ειναι|γινεται|remains|stays)?\s*(?:\p{L}+)$/u.test(low(ref)) || !/ται$|σταθερ|αμεταβλητ|ζει$|ιδι[αοε]\p{L}*$|πλασι\p{L}*$|creas|doubl|constant|unchanged/u.test(low(ref))) return null;
  const want = read(ref), got = read(said);
  if (!want) return null;
  if (/(?:^|\s)(?:δεν|οχι)\s+(?:θα\s+)?(?:αυξ|μει|ελαττ|διπλ|ειναι)/.test(low(said))) return 'ask';
  if (!got) return said.trim() ? 'ask' : null;
  if (got === want) return 'full';
  // «αυξάνεται» for «διπλασιάζεται» is true, but says less.
  const way = (k: string) => (k === 'up' || /^x/.test(k) ? 1 : k === 'same' ? 0 : -1);
  return way(got) === way(want) && (got === 'up' || got === 'down' || want === 'up' || want === 'down') ? 'ask' : 'none';
}

const NO_ROOT = /^(?:(?:η\s+)?(?:εξισωση\s+)?(?:ειναι\s+)?αδυνατη|(?:δεν\s+(?:εχει|υπαρχ\p{L}*)|καμια|χωρισ)\s+(?:πραγματικ\p{L}*\s+)?(?:λυσ\p{L}*|ριζ\p{L}*)|κενο\s+συνολο|∅)/u;
/** «Αδύνατη», «δεν έχει λύση». */
const impossible = (said: string, ref: string): Said => (!NO_ROOT.test(low(ref)) ? null : NO_ROOT.test(low(said)) ? 'full' : /\d/.test(said) ? 'none' : 'ask');

export function sameKind(said: string, ref: string): Said {
  // The very same signs, spaces aside («1 1/2» is not «11/2»).
  const tight = (s: string) => s.normalize('NFC').trim().replace(/(\d)\s+(?=\d)/g, '$1¦').replace(/\s+/g, '');
  if (tight(ref) && tight(said) === tight(ref)) return 'full';
  for (const k of [binary, hexadecimal, date, year, program, order, behaviour, change, electrons, impossible, ratio, shells, substance, verdict, letter, person]) { const r = k(said, ref); if (r) return r; }
  return null;
}
