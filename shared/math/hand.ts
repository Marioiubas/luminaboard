/**
 * What a hurried hand leaves for the reader to guess: «ln x + ln(x − 3) = ln 4 να λυθεί», «D = 1», «2kπ+-π/3»,
 * «100/7 = 14,28..», «xE[4/3,6]», «ολοκλήρωμα από 0 έως 1 του x·e^x dx». One line in, one line out, so that the
 * numbers of the lines stay; the solution is shown as it was written.
 */
const P = String.raw`(?<!\p{L})`;
const SOLVE = String.raw`(?:να\s+(?:λυθ(?:ε[ίι]|ο[ύυ]ν)|λ[ύυ]σ(?:ετε|εις|ω)|βρεθε[ίι]\s+(?:το\s+)?x)|λ[ύυ]σ(?:ε|τε)(?:\s+(?:τη|το))?)(?:\s+(?:η|την?)\s+(?:εξ[ίι]σωση|αν[ίι]σωση))?`;
const LAST = new RegExp(String.raw`\s(${SOLVE})\s*[.;]?\s*$`, 'iu'), FIRST = new RegExp(String.raw`^\s*${SOLVE}`, 'iu');
/** «ln x + ln(x − 3) = ln 4 να λυθεί»: the request first. */
function turned(t: string): string {
  const m = LAST.exec(t), eq = m ? t.slice(0, m.index).replace(/[\s,:;.]+$/, '') : '';
  return m && /[=<>≤≥]/.test(eq) && !FIRST.test(eq) && !/\p{L}{4,}/u.test(eq.replace(/\\[a-z]+|sqrt|ρ[ίι]ζα/giu, ' ')) ? `${m[1]} ${eq}` : t;
}
const GOES = /x\s*(?:->|→|\\to)\s*([-+−]?\s*(?:∞|\\infty|[oο]{2}(?!\p{L})|[\d.,/√π]+[⁺⁻]?))/u;
const THEN = String.raw`(?:πα[ίι]ρνουμε|πα[ίι]ρνω|μ[έε]νει|[έε]χουμε|[έε]χω|προκ[ύυ]πτει|βρ[ίι]σκουμε|γ[ίι]νεται|θα\s+ε[ίι]ναι|δ[ίι]νει)`;

/** The line as the checker reads it. */
function usual(t0: string, i: number, all: string[]): string {
  let t = t0;
  // «… για x ≠ 0»: what the equation says already.
  if (!i && /λυθε[ίι]|λ[ύυ]σ[ετ]/iu.test(t)) t = t.replace(/\s*,?\s+(?:για|με|[όο]ταν)\s+(?:κ[άα]θε\s+)?\$?\s*x\s*(?:≠|\\neq?(?![a-z])|!=)\s*[-−]?\s*\d+\s*\$?\s*\.?\s*$/u, '');
  // «3^(x+1) + 3^(x-1) = 30 , να βρεθεί το x»: the task after its equation.
  if (!i) t = t.replace(/^((?:[^\p{L}=]|\p{L}{1,3}(?!\p{L})|sqrt)*=(?:[^\p{L}=]|\p{L}{1,3}(?!\p{L})|sqrt)*?)\s*[,.;:]?\s+(?:να\s+(?:βρ|λυ|λύ|υπολογ)\p{L}*|solve|find)(?:\s+(?:το|η|την|τα|οι|τις|the|for))?(?:\s+(?:x|λύσεις|λυσεις|εξίσωση|εξισωση|ρίζες|ριζες))?\s*[;.]?\s*$/iu, '$1');
  if (!i) t = turned(t).replace(/(?<=λυθε[ίι]|λ[ύυ]σετε|λυθο[ύυ]ν)\s+στο\s+(?:σ[ύυ]νολο\s+)?\$?\s*(?:R|ℝ|IR|\\mathbb\s*\{?R\}?)\s*\$?\s*,?(?=\s+(?:η|οι|την?|τις))/iu, '');
  // «Df = R − {1}»: the domain of f, not D·f.
  t = t.replace(/(?<![\p{L}\d_])([DΑA])([fghφ])(?=\s*=\s*(?:\(?\s*(?:R|ℝ|IR|\\mathbb)|[[(]))/gu, 'D_$2');
  // «α₁ = 6 : 2 = 3», «(3/5) : (−4/5) = −3/4»: a division. (2, 2)·(−3, 3) = −6 + 6: the product of two vectors.
  t = t.replace(/(=\s*(?:\([-−]?\d[\d.,/]*\)|\d[\d.,/]*))(?:\s+:\s+|:)(\([-−]?\d[\d.,/]*\)|\d[\d.,/]*)(?=\s*=)/gu, '$1/($2)')
    .replace(/(?<![\p{L}\d])\(\s*([-−]?\d+)(\s*,\s*)([-−]?\d+)\s*\)\s*[*·]\s*\(\s*([-−]?\d+)\s*,\s*([-−]?\d+)\s*\)(?=\s*=\s*([-−]?\d+)\s*([-+−]\s*\d+)?)/gu, (m, a: string, gap: string, b: string, c: string, d: string, p?: string, q?: string) => {
      const n = (z = '') => Number(z.replace(/−/g, '-').replace(/\s/g, ''));
      // (−0,6)·(−0,8) = 0,48 has decimals in it.
      return /\s/.test(gap) || q && n(p) === n(a) * n(c) && n(q) === n(b) * n(d) ? `((${a})·(${c})+(${b})·(${d}))` : m;
    });
  // «Αν x < 1: A = 6 − 2x», where the exercise gives A(x).
  const of = i ? /(?<![\p{L}\\])([A-ZΑ-Ω])\s*\(\s*x\s*\)\s*=/u.exec(all[0])?.[1] : null;
  if (of) t = t.replace(new RegExp(String.raw`^((?:\s*\S{1,2}\))?\s*(?:αν|για|[όο]ταν|if|for|when)(?!\p{L})[^:=]*(?:[<>≤≥∈]|\\(?:le|ge|in)q?(?![a-z]))[^:=]*[:,]\s*\$?\s*)${of}(?=\s*=)`, 'iu'), `$1${of}(x)`);
  // «ρίζα(2x+3) = x», «ρίζα3/2»; ln[(2 − x)/(2 + x)]⁻¹ is the logarithm of the turned fraction.
  t = t.replace(/(?<!\p{L})(x?)ρ[ίι]ζα(?=\s?\(|[\dx])/giu, '$1√').replace(/(?<!\p{L})(ln|log)\s*\[([^[\]]*)\]\s*(?:⁻¹|\^\s*\{?\s*\(?\s*[-−]\s*1\s*\)?\s*\}?)/giu, '$1([$2]^(-1))');
  // «ολοκλήρωμα από 0 έως 1 του …dx», «ολοκλ_0^1».
  t = t.replace(new RegExp(String.raw`${P}ολοκλ(?:[ήη]ρωμα)?\.?\s+απ[όο]\s+(?:το\s+)?(\S+)\s+(?:[έε]ως|ως|μ[έε]χρι)\s+(?:το\s+)?(\S+)\s+(?:του\s+|της\s+)?(?=.*\bd\s*x)`, 'giu'), '∫_{$1}^{$2} ')
    .replace(new RegExp(String.raw`${P}ολοκλ(?:[ήη]ρωμα)?\.?\s*(?=_)`, 'giu'), '∫');
  // «∫(e^x + 1)dx από 0 ως 1», «[x²/2] από 0 ως 1»: the bounds come last.
  const AB = String.raw`\s*,?\s+απ[όο]\s+(?:το\s+)?([-−]?[\dπe√/.,]+)\s+(?:[έε]ως|ως|μ[έε]χρι|στο)\s+(?:το\s+)?([-−]?[\dπe√/.,]*[\dπe])(?![\p{L}\d])`;
  t = t.replace(new RegExp(String.raw`∫(?!\s*_)([^∫=]*?\bd[a-zθφ])${AB}`, 'gu'), '∫_{$2}^{$3}$1').replace(new RegExp(String.raw`(\[[^[\]=]*\])${AB}`, 'gu'), '$1_{$2}^{$3}');
  // «Δεύτερο: [x²/2 − x] = (4,5 − 3) − (0,5 − 1) = 2», without its bounds: the numbers are a sum of their own.
  t = t.replace(/^(\s*\p{L}{4,}\s*:\s*)\[[^[\]=]*x[^[\]=]*\]\s*=\s*(?=[^x]*$)/u, '$1');
  // (1/3)²ˣ⁻¹ in small digits.
  t = t.replace(/(?<=[\d)])[⁺⁻⁰¹²³⁴-⁹]*ˣ[⁺⁻⁰¹²³⁴-⁹ˣ]*/gu, (m) => `^(${m.normalize('NFKC').replace(/−/g, '-')})`);
  // «x1 = 2 x2 = −3»; «εφx = 1 = εφ(π/4) η εφx = √3».
  t = t.replace(/(?<=(?:^|[\s,])x_?[1₁]\s*=\s*[-−]?[\d./√()]+)\s+(?=x_?[2₂]\s*=)/gu, ' , ').replace(/(?<=[\d)π}°]\s*)\s[ηΗ]\s+(?=(?:ημ|συν|εφ|σφ)[\s(]*\d*[\p{L}]\s*\)?\s*=)/gu, ' ή ');
  // «Αφού (x − 3)² ≥ 0, η ανίσωση είναι ισοδύναμη με την x + 1 ≤ 0».
  t = t.replace(/^(?!.*\p{L}\s*\(\s*x\s*\)\s*=).*?(?:αν[ίι]σωση|εξ[ίι]σωση)\s+(?:ε[ίι]ναι\s+ισοδ[ύυ]ναμη\s+με|γρ[άα]φεται\s+ισοδ[ύυ]ναμα)\s+(?:την?|τις)?\s*:?\s*(?=[^\p{L}=<>≤≥\\]*(?:\p{L}{1,3}(?!\p{L})[^\p{L}=<>≤≥\\]*)*(?:[=<>≤≥]|\\[lg]eq?(?![a-z])))/iu, '');
  // Two signs for one.
  t = t.replace(/(?<=(?:[κkνn]\s*π|π\s*[κkνn])\s*)\+\s?\/?\s?[-−](?=\s*[\dπ(\p{L}])/gu, '±').replace(/(?<=\(\s*[-−]?\s*\d*\s*)\+\/?-(?=\s*(?:√|ρ[ίι]ζα|sqrt|\d)[^()=]*(?:\([^()]*\))?\s*\)\s*\/)/giu, '±');
  if (/(?:x|χ|y|t|ω)\s*(?:²|\^\s*\{?2)/u.test(all.slice(0, i + 1).join('\n')) && !/(?<!\p{L})D\s*[(∈]/u.test(all.join('\n'))) t = t.replace(/(?<![\p{L}\d\\])D(?=\s*=\s*(?:\(?\s*[-−]?\s*\d|[βb]\s*(?:²|\^)))/gu, 'Δ');
  t = t.replace(/=\s*([-−]?\d+[.,]\d+)\s*(?:\.{2,}|…)/g, '≈ $1').replace(/(?<=\d[.,]\d+)(?:\.{2,}|…)/g, '');
  t = t.replace(/(?<!\p{L})x\s*[EΕЄε]\s*(?=[[({]\s*[-−\d∞(√])/gu, 'x∈').replace(/(?<=∞|\d|√\d+)\s*([\])])\s*[UυΥ]\s*(?=[[(])/gu, '$1∪');
  // «λ διάφορο του 2 και του −2».
  t = t.replace(/(?<!\p{L})([κλμαβxχ])\s+(?:ε[ίι]ναι\s+)?δι[άα]φορ\p{L}*\s+(?:του|απ[όο]\s+το|απ[όο])\s+([-−]?\d+(?:[.,/]\d+)?)(?:\s*(?:και|κι|,)\s*(?:του|απ[όο]\s+το|απ[όο])\s+([-−]?\d+(?:[.,/]\d+)?))?/giu, (_m, v: string, a: string, b?: string) => `${v}≠${a}${b ? ` και ${v}≠${b}` : ''}`);
  // «αριστερή: 3x ≥ 4»; «θέλω x ≥ −1».
  t = t.replace(/^\s*(?:(?:η\s+)?(?:αριστερ[ήηάα]|δεξι[άα]))(?:\s+(?:αν[ίι]σωση|σχ[έε]ση|μερι[άα]))?\s*:\s*(?=[^:]*[<>≤≥])/iu, '').replace(/(?<!\p{L})θ[έε]λ(?:ω|ουμε)\s+(?:να\s+ε[ίι]ναι\s+)?(?=[^\p{L}<>≤≥]*(?:\p{L}{1,2}(?!\p{L})[^\p{L}<>≤≥]*)*[<>≤≥])/iu, 'πρέπει ');
  // A remark in brackets, at the end: where a function is meant to live, the base of a logarithm.
  if (/[=∫]/.test(t)) t = t.replace(/(?<=\S)\s*\(\s*(?:β[άα]ση\s+\d+|(?:αφο[ύυ]\s+|επειδ[ήη]\s+)?x\s*[<>≤≥]=?\s*-?\d+(?:[.,/]\d+)?\s+στο\s+[[(][^()[\]]*[)\]])\s*\)\s*[.;]?\s*$/iu, '');
  // «Κατά παράγοντες, e^x = (e^x)'»: the reason, not a step.
  if (/παραγοντ|παράγοντ/iu.test(t) && !/∫|\\int|\[/.test(t) && /=\s*\([^()=]*(?:\([^()]*\))?[^()=]*\)\s*['’′΄´]/u.test(t) && t.split('=').length === 2) t = 'κατά παράγοντες';
  if (/∈\s*\p{L}[\p{L}_\d]*(?!\p{L})(?:,|ε[ίι]ναι|τ[όο]τε|[έε]χουμε|ισχ[ύυ]ει|και|\$|\s)+[-−]\s*x\s*∈/u.test(t.replace(/\\in(?![a-z])/g, '∈'))) t = 'το πεδίο ορισμού είναι συμμετρικό';
  // «Διαιρούμε με x − 2 και παίρνουμε √(x + 1) = 1»: what comes after the words is a step.
  t = t.replace(new RegExp(String.raw`^\s*(?:(?:Απλοποι|Διαιρ|Υψ[ώω]ν|Πολλαπλασι[άα]ζ)\p{L}*\s[^=<>≤≥]*?\s(?:και\s+)?|(?:Αφο[ύυ]|Επειδ[ήη])\s+η\s+απ[όο]λυτη\s+τιμ[ήη][^=<>≤≥]*?,?\s+)${THEN}\s+(?=[^=]*=)`, 'iu'), '');
  return t;
}

/** Two formulas for one f, and a P no line ever defines: what a number put into them gives cannot be worked out. */
function unnamed(text: string): string {
  const [q, ...rest] = text.split('\n'), two = /(?<!\p{L})([fgh])\s*\(\s*x\s*\)\s*=\s*([^=]+?)\s*,?\s*(?:αν|για|[όο]ταν)\s+([^=]*?[<>≤≥]=?[^=]*?)\s*(?:,|και|κι|;)\s*\1\s*\(\s*x\s*\)\s*=\s*([^=]+?)\s*,?\s*(?:αν|για|[όο]ταν)\s+/iu;
  if (two.test(q) && /f\s*['′’΄´]\s*\(\s*(?:ξ|x_?0)\s*\)\s*=/u.test(rest.join('\n'))) return [q.replace(two, '$1(x) = { $2 , $3 ; $4 , '), ...rest].join('\n');
  const poly = /ρ[ίι]ζ/iu.test(q) && /x\s*(?:\^|²|³)/u.test(q) && !/[PΡfQ]\s*\(\s*x\s*\)/u.test(text) ? /(?<!\p{L})([PΡf])\s*\(\s*[-−]?\d+\s*\)\s*=/u.exec(rest.join('\n'))?.[1] : null;
  return poly ? [q, ...rest.map((t) => t.replace(new RegExp(String.raw`^(\s*(?:για\s+x\s*=\s*[-−]?\d+\s*[:,]?\s*)?)${poly}\s*\(\s*[-−]?\d+\s*\)\s*=\s*(?=[^=]+=)`, 'u'), '$1'))].join('\n') : text;
}

export function hand(text: string): string {
  text = unnamed(text).replace(/((?<!\p{L})(?:και|είναι|ειναι|άρα|αρα|ως|η\s+[fghφ]|συν[άα]ρτηση)\s+)["'«]?1\s*[-–−]\s*1["'»]?(?=\s*(?:$|[.,;:)]|\s\p{L}{2,}))(?![^\n]*1\s*[-–−]\s*1\s*=)/gmu, '$1ένα προς ένα');
  const all = text.replace(/[ \t]{4,}/g, '   ').split('\n');
  // «Το όριο της … όταν x → 1», and then «lim (2x + 3)/(2x)».
  const to = /lim|[όο]ρι[οα]/iu.test(all[0]) && (all[0].match(/x\s*(?:->|→|\\to)/g) ?? []).length === 1 ? GOES.exec(all[0])?.[1] : undefined;
  return all.map((t, i) => usual(t, i, all)).map((t, i) => (to && i && !/x\s*(?:->|→|\\to)/.test(t) ? t.replace(/(?<![\p{L}\\])\\?lim(?![\p{L}_])\s*(?=[^\s=<>])/gu, `lim_{x→${to}} `) : t)).join('\n');
}
