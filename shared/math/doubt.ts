/**
 * «This line does not follow» says only that the checker found no way from one line to the next. On work it has never
 * seen, that is as often a line it misread, a side calculation or a new case. So such a line is looked at once more:
 *
 *  - without the line just before it: if it then follows from the one before that, it is right;
 *  - as it stands: one formula and nothing else, a sum of plain numbers that does not come out, «no solution» or half of
 *    the solutions of a trigonometric equation are mistakes whatever stands around them;
 *  - taken out: a real mistake is carried on by the lines below it, a misread line is not.
 *
 * With no such witness the line is asked about and not called wrong. Rules that say what exactly is wrong («no extremum
 * at 0», «Bolzano needs a continuous function») are evidence by themselves and stay as they are.
 */
import { complete } from './answered';
import { flat } from './lines';
import type { StepCheck, StepLine } from './steps';
import { parseMath, variablesIn } from './equivalence';
import { over } from './exact';
import { numberOf } from './study';
import { attempt } from './truth';

/** The marks that rest only on «not the same as before». */
const GENERAL = new RegExp('^(?:$|' + [
  'Αυτή η (?:γραμμή|εξίσωση|σχέση) (?:δεν|έχει)', 'Αυτή η μορφή', 'Αυτός ο τύπος δεν', 'Αυτοί οι αριθμοί δεν είναι ίσοι μεταξύ', 'Αυτές δεν είναι οι ρίζες', 'Αυτό δεν ισχύει σε όλο',
  'Οι πράξεις μέσα στη γραμμή', 'Χάθηκε λύση: η προηγ', 'Δεν μπορώ να ελέγξω', 'Δεν προκύπτει', 'Δεν έχει τις ίδιες', 'Τα δύο μέλη δεν είναι ίσα: δοκιμάστε', 'Το πρόσημο δεν', 'Απορρίφθηκε', 'Κάποια από αυτές', 'Η τιμή .{1,40} δεν επαληθεύει',
  'Για τη γωνία της άσκησης', 'Η παράγωγος δεν είναι αυτή', 'Νέος τύπος', 'Εδώ μπήκαν αριθμοί',
  'This (?:line|equation|relation|formula) (?:is not|does not|has)', 'These (?:numbers are not equal to each|are not)', 'The sums inside this line', 'A solution was lost: the line', 'I cannot check', 'It does not follow', 'The two sides', 'The sign is not', 'A value was rejected', 'Some of these values', 'The value .{1,40} does not satisfy', 'That is not the derivative', 'New formula',
].join('|') + ')', 'u');

/** A known mistake gives exactly what the student wrote: that is evidence. These two only describe the difference. */
const LOOSE = /^(?:Όλα τα άλλα συμφωνούν|Διαιρέσατε με|All the rest agrees|Everything else agrees|You divided by)/;
/** «Αδύνατη», an identity, and x = 2κπ + π/3 with no ±: wrong or right by themselves. */
const SURE = /αδ[ύυ]νατ|ταυτ[όο]τητ|καμ[ίι]α\s+λ[ύυ]ση|no\s+solution|\d\s*[κk]\s*π/iu;
const REJECT = /απορρ|(?<!\p{L})μ[όο]νο|δεν\s+(?:αν[ήη]κ|ε[ίι]ναι\s+δεκτ)|reject|(?<!\p{L})only/iu;
const TRIED = /^(?:Η τιμή|Κάποια από αυτές|The value|Some of these values)/, SUMS = /^(?:Οι πράξεις μέσα|The sums inside)/;

const LINK = /\s*(?:->|→(?!\s*[-−+]?[\d∞(])|⇒|⇔|=>|\\(?:Long)?(?:[Ll]eft)?[Rr]ightarrow|\\iff|(?<!\p{L})(?:[άα]ρα|δηλαδ[ήη]|δηλ\.|οπ[όο]τε|επομ[έε]νως|[όο]που|και|εν[ώω]|so|hence|and)(?!\p{L})|[;✓]|·(?=\s+\p{L}{3,})|,(?=\s)(?![^([{]*[)\]}])|:(?=\s)|\.(?=\s|$))\s*/iu;
/** Is there a sum of plain numbers that does not come out? */
function adds(line: string): boolean {
  return line.replace(/\$/g, '').split(LINK).some((part) => {
    const vs = part.split(/=(?!>)/).map((t) => {
      const n = /^[\d\s+\-−–*·×/÷().,²³^{}√]+$/.test(t) && /\d/.test(t) ? attempt(() => parseMath(t.trim())) : null;
      return n && !variablesIn(n).size ? numberOf(n, 0) : NaN;
    });
    return vs.some((v, i) => i > 0 && Number.isFinite(v) && Number.isFinite(vs[i - 1]) && Math.abs(v - vs[i - 1]) > 0.02 * Math.max(1, Math.abs(v)));
  });
}
/** How many things a line says: «x = 2 ή x = 3» is one, and so is «για x < 1: f(x) = 2». Words that are no part of a formula count as one more: they may change what it means. */
export function statements(line: string): number {
  const bare = line.replace(/\\(?:text|mathrm)\{([^}]*)\}/g, ' $1 ').replace(/\$|\\[,;!]/g, ' ').replace(/^\s*(?:=|⇔|⇒|->|[άα]ρα(?!\p{L}))/iu, '').replace(/^\s*(?:για|[όο]ταν|αν|for|if|when)\s+\p{L}\s*[<>≤≥=≠]\s*[^\s:]+\s*:/iu, '').trim();
  // «α = 6, β = −3»: one answer.
  if (/^\p{L}[₀-₉]?\s*=\s*[-−]?[\d.,/√]+(?:\s*(?:,|και|and)\s*\p{L}[₀-₉]?\s*=\s*[-−]?[\d.,/√]+)*\s*\.?$/u.test(bare)) return 1;
  // «θ = 60°, δηλαδή θ = π/3»: the same thing twice.
  const twice = bare.replace(/\\(?=[a-z])/g, '').split(/\s*,?\s*(?:δηλαδ[ήη]|[ήη]τοι)\s*/u).map((t) => /^\s*(\p{L}+)\s*=[^=;⇔⇒]+$/u.exec(t)?.[1]);
  if (twice.length === 2 && twice[0] && twice[0] === twice[1]) return 1;
  // «2κ − κ = 4 + 1 ⇔ κ = 5»: one letter, sums only, one answer. Nothing in it can be misread.
  const names = new Set(bare.match(/\p{L}/gu) ?? []);
  if (names.size === 1 && /^[\p{L}\d\s.,+\-−·*=⇔]+$/u.test(bare) && /⇔\s*\p{L}\s*=\s*[-−]?[\d.,]+\.?$/u.test(bare)) return 1;
  const parts = (t: string) => t.split(LINK).filter((s) => /[\p{L}\d]/u.test(s)).length, one = parts(bare), said = one < 2 ? one : parts(bare.replace(/(?<!\p{L})(?:[ήη]|or)(?!\p{L})/gu, ';'));
  const words = (bare.replace(/\\\p{L}+/gu, ' ').match(/\p{L}{3,}/gu) ?? []).filter((w) => !/^(?:ημ|συν|εφ|σφ|lim|ημx|συνx|εφx|log|sin|cos|tan|cot|sqrt|lnx|ακέραιος|ακεραιος)$/iu.test(w)).length;
  return said + (words > 1 ? 1 : 0);
}

const held = (s: StepLine['status']) => s === 'ok' || s === 'follows';

export function doubted(check: StepCheck, text: string, again: (t: string) => StepCheck, lang: 'el' | 'en'): StepCheck {
  if (check.first === null) return check;
  const rows = text.split('\n'), here = check.lines.filter((l) => l.line === check.first), reds = here.filter((l) => l.status === 'wrong'), i = check.lines.indexOf(here[0]);
  if (i < 1 || reds.some((l) => !GENERAL.test((l.say ?? '').replace(/\*\*/g, '')))) return check;
  const at = check.first, own = rows[at - 1] ?? '', from = Date.now(), late = () => over(from + 3000);
  if (SURE.test(own) || adds(own)) return check;
  // Two steps from the line before last, and the one between is a case or a side remark: the line is right. (Not «έστω f(x) = x³»: from there on f is another one.)
  if (at > 2 && !/^\s*(?:αν|[έε]στω|if|let)(?!\p{L})/iu.test(rows[at - 2])) {
    const past = again([...rows.slice(0, at - 2), ...rows.slice(at - 1)].join('\n')), now = past.lines.filter((l) => l.line >= at - 1).map((l) => ({ ...l, line: l.line + 1 }));
    if (past.first === null && now.some((l) => l.line === at && held(l.status))) return { ...past, lines: [...check.lines.filter((l) => l.line < at), ...now] };
  }
  if (reds.some((l) => l.slip && !LOOSE.test(l.slip))) return check;
  // One formula and nothing else is hard to read wrongly.
  if (late() || statements(own) < 2 || /(?<!\p{L})(?:διαιρ|divid)/iu.test(own)) return check;
  // «E'(x) = 10 − 2x, E'(x) = 0 ⇔ x = 4»: the rest of the line was read well, and this does not follow from it.
  const k = here.indexOf(reds[0]);
  if (k > 0 && reds.length === 1 && here.every((l) => l.status === 'wrong' || held(l.status)) && statements(reds[0].text) < 2 && !/(?<!\p{L})[ήη](?!\p{L})/u.test(here[k - 1].text)) return check;
  const rest = again([...rows.slice(0, at - 1), ...rows.slice(at)].join('\n'));
  if (rest.first !== null || late()) return check;
  const after = rest.lines.filter((l) => l.line >= at), next = after.find((l) => l.status !== 'note'), then = check.lines.find((l) => l.line === (next?.line ?? 0) + 1);
  // The next line was seen to follow from this one, and without it hangs in the air.
  if (next && !held(next.status) && then && (then.status === 'follows' || then.status === 'wrong')) return check;
  // «Άρα αδύνατο»: what is concluded rests on it.
  if (after.some((l) => SURE.test(l.text))) return check;
  const alone = after.some((l) => held(l.status)), said = (reds[0].say ?? '').replace(/\*\*/g, '');
  // A value was put back in the exercise, or a limit was worked out: that needs no other witness, unless the solution has more to say.
  if (!alone && TRIED.test(said) && !after.some((l) => REJECT.test(l.text))) return check;
  // Read by itself, with nothing around it, it still contradicts itself.
  if (statements(own) < 3 && again(own).first !== null) return check;
  // «2^x = 2 ⇒ x = 1, 2^x = 1/4 ⇒ x = 2»: one of its parts does, all alone.
  const bits = own.split(/[,;]\s+|\s(?:και|and)\s/u).filter((t) => /⇒|⇔|=>|->/.test(t));
  if (bits.length > 1 && !late() && bits.some((t) => again(t).first !== null)) return check;
  if (SUMS.test(said) && /lim/.test(own)) return check;
  if (complete(flat(rows[0] ?? ''), own)) return { ...rest, lines: [...check.lines.slice(0, i), { line: at, text: own.trim(), status: 'ok' }, ...rest.lines.filter((l) => l.line >= at).map((l) => ({ ...l, line: l.line + 1 }))] };
  const say = alone
    ? lang === 'el' ? 'Δεν βλέπω πώς προκύπτει αυτή η γραμμή, όμως όσα ακολουθούν στέκουν και χωρίς αυτήν. Ξαναδείτε την.' : 'I cannot see how this line follows, yet what comes after it holds without it. Look at it again.'
    : lang === 'el' ? 'Κάτι εδώ δεν μου ταιριάζει με τα προηγούμενα, αλλά η γραμμή λέει πολλά μαζί και μπορεί να τη διάβασα λάθος. Ξαναδείτε την ή γράψτε τα χωριστά.' : 'Something here does not fit what came before, but the line says several things at once and I may have misread it. Look at it again, or write them apart.';
  const lines: StepLine[] = [
    ...check.lines.slice(0, i),
    ...here.map((l): StepLine => (l.status !== 'wrong' ? l : { line: l.line, text: l.text, status: 'care', ...(l === reds[0] ? { say } : {}) })),
    ...after.map((l) => ({ ...l, line: l.line + 1 })),
  ];
  return { ...check, lines, first: null, end: 'unknown' };
}

/**
 * On a slow phone the time may run out before the readings that would have explained a line. «I do not see how this
 * follows», and every caution, then rests on half the work: the line is left open. A sum that does not come out is still
 * wrong, and so is a line where the slip itself was found.
 */
export function hurried(check: StepCheck, lang: 'el' | 'en'): StepCheck {
  const open = (l: StepLine) => l.status === 'care' || l.status === 'wrong' && !/^(?:Οι πράξεις μέσα|The sums inside)|δεν επαληθεύει την αρχική|does not satisfy the original/.test((l.say ?? '').replace(/\*\*/g, '')) && (!l.slip || LOOSE.test(l.slip));
  if (!check.lines.some(open)) return check;
  const say = lang === 'el' ? 'Δεν πρόλαβα να ελέγξω αυτή τη γραμμή ως το τέλος.' : 'I ran out of time before I could check this line.';
  const kept = check.lines.map((l): StepLine => (open(l) ? { line: l.line, text: l.text, status: 'unsure', say } : l)), first = kept.find((l) => l.status === 'wrong')?.line ?? null;
  return { ...check, lines: kept.map((l) => (l.status === 'follows' && (first === null || l.line < first) ? { ...l, status: 'ok' } : l)), first, end: first === null ? 'unknown' : check.end };
}
