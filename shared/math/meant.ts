/**
 * What the student means by the way the page is written, before anything is checked:
 *
 *  - a line taken back by the student («= 180 kWh… όχι, λάθος», and below it the right one) is no step any more;
 *  - «1) … 2) …» or «- … - …» in front of every line is a list, and not part of the formulas;
 *  - a full stop after a number, «Απάντηση:» in front of a case, «η» typed for «ή» between two answers.
 *
 * One line in, one line out. The solution is shown as it was written.
 */
const NOTE = 'σημείωση';
const SAYS = /[=<>≤≥≠≈⇒⇔→]/;
/** The student stops in the middle of a line. */
const STOPS = /(?:\.{2,}|…|[,;(]|\s[-–—])\s*(?:[όο]χι\s*(?:,|\.|!|λ[άα]θος|$|[εέ]κανα)|λ[άα]θος(?!\p{L})|συγγν[ώω]μη|διορθ[ώω]νω)/iu;
/** The line begins by taking the one above it back. */
const BACK = /^\s*(?:(?:[όο]χι\s*[,.!:]?\s*)?λ[άα]θος(?=\s*(?:[,.:!;–—-]|$|[έε]κανα|το\s|η\s+προηγο))|(?:[όο]χι\s*[,.!]\s*)(?=(?:το\s+)?σωστ|[έε]πρεπε|ξ[έε]χασα)|δι[όο]ρθωση(?!\p{L})|διορθ[ώω]νω(?!\p{L})|συγγν[ώω]μη(?!\p{L})|ξ[έε]χασα(?!\p{L})|[έε]κανα\s+λ[άα]θος(?!\p{L}))/iu;
/** Where the right one begins. */
const RIGHT = /^.*(?:σωστ[όοήη]\s+(?:ε[ίι]ναι|[έε]χω|:)\s*:?|(?:δι[όο]ρθωση|λ[άα]θος)\s*:|(?<!\p{L})(?:[άα]ρα|[έε]πρεπε|δηλαδ[ήη]|οπ[όο]τε)(?!\p{L})\s*:?)\s*/iu;

function takenBack(rows: string[]): string[] {
  const out = [...rows];
  rows.forEach((t, i) => {
    if (!i) return;
    const m = STOPS.exec(t);
    if (m && SAYS.test(t.slice(0, m.index))) {
      const rest = t.slice(m.index + m[0].length).replace(/\)\s*$/, ''), kept = rest.replace(RIGHT, '');
      out[i] = SAYS.test(kept) ? kept.replace(/^[\s,.:;!]+/, '') : NOTE;
      return;
    }
    if (!BACK.test(t) || i < 2 || !SAYS.test(rows[i - 1])) return;
    const kept = t.replace(RIGHT, '').replace(/^[\s,.:;!]+/, '');
    // «Λάθος πράξη πήγα να κάνω, …»: a remark, with nothing written wrong above it.
    if (SAYS.test(kept) && !BACK.test(kept)) { out[i - 1] = NOTE; out[i] = kept; } else if (!SAYS.test(t) && SAYS.test(rows[i + 1] ?? '')) out[i - 1] = NOTE;
  });
  return out;
}
function listed(rows: string[]): string[] {
  const own = rows.slice(1).filter((t) => t.trim());
  if (own.length < 3) return rows;
  const NUM = /^\s*(\d{1,2})\s*[).]\s+(?=\S)/u, DASH = /^\s*[-–—•*]\s+(?=\S)/u;
  if (own.every((t, k) => Number(NUM.exec(t)?.[1] ?? NaN) === k + 1) && !/(?:^|\s)1\s*[).]\s/u.test(rows[0])) return rows.map((t, i) => (i ? t.replace(NUM, '') : t));
  return own.every((t) => DASH.test(t)) ? rows.map((t, i) => (i ? t.replace(DASH, '') : t)) : rows;
}
const tidied = (t: string, i: number, all: string[]) => {
  // «α) f(x) = x²lnx β) g(x) = …»: three functions, and no β in the first.
  if (!i) return t.replace(/(?<=[^\s,.;:·])\s+(?=[β-ζ]\)\s+[fghφ]\s*\(\s*x\s*\)\s*=)/gu, ' , ');
  // «για x > e f' < 0».
  if (/(?<!\p{L})[fgh]'{1,2}\s*[<>≤≥]/u.test(t) && /(?<!\p{L})[fgh]\s*\(\s*x\s*\)/u.test(all.slice(0, i).join('\n'))) t = t.replace(/([\p{L}\d)]\s+)?(?<!\p{L})([fgh]'{1,2})(?=\s*[<>≤≥])/gu, (_m, w: string | undefined, f: string) => `${w ? `${w}είναι ` : ''}${f}(x)`);
  let s = t.replace(/(?<=[\d)²³%}\]∞]|(?:^|[\s=+\-−·*/(])[a-zα-ω][₀-₉\d]?)\.\s*$/u, '');
  const tail = /[=<>≤≥≈]([^=<>≤≥≈]*)\.\s*$/u.exec(s)?.[1];
  if (tail !== undefined && !/\p{L}{3}|\p{L}\.|\.\s*$/u.test(tail)) s = s.replace(/\.\s*$/, '');
  s = s.replace(/^\s*(?:τελικ[ήη]\s+)?απ[άα]ντηση\s*:\s*(?=(?:αν|για)\s)/iu, '');
  return s.replace(/(?<=(?<!\p{L})([xyztωθφ])\s*=\s*[^=;ηή]*?[\d)π}]\s*\$?)\s[ηΗ]\s+(?=\$?\s*\1\s*=)/gu, ' ή ');
};
export function meant(text: string): string {
  const rows = text.split('\n');
  return rows.length < 2 ? text : takenBack(listed(rows)).map(tidied).join('\n');
}
