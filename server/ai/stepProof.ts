import type { StepGradeItem, StepGradeResult } from '../../shared/types';
import { checkSteps, type StepCheck, type StepLine } from '../../shared/math/steps';

type Lang = 'el' | 'en';
const RANK: Record<StepLine['status'], number> = { wrong: 5, care: 4, unsure: 3, follows: 2, ok: 2, start: 1, note: 0 };

/** What exact algebra says about each step; null where it has nothing to say. */
function proofOf(steps: string[], lang: Lang): { check: StepCheck; by: Array<StepLine | null> } | null {
  const check = checkSteps(steps.map((s) => s.replace(/\s*\n\s*/g, ' ')).join('\n'), lang);
  if (!check.what || !check.lines.some((l) => l.status !== 'note' && l.status !== 'unsure' && l.status !== 'start')) return null;
  return {
    check,
    by: steps.map((_, i) => check.lines.filter((l) => l.line === i + 1).sort((a, b) => RANK[b.status] - RANK[a.status])[0] ?? null),
  };
}

/** The AI reads the handwriting; whether the algebra holds is not its word but a proof. */
export function withProof(result: StepGradeResult, lang: Lang): StepGradeResult {
  const L = (el: string, en: string) => (lang === 'el' ? el : en);
  const proof = proofOf(result.steps.map((s) => s.studentWork), lang);
  if (!proof) return result;
  const steps = result.steps.map((s, i): StepGradeItem => {
    const p = proof.by[i];
    if (!p) return s;
    if (p.status === 'wrong') return { ...s, status: 'error', feedback: [p.say, p.slip].filter(Boolean).join(' '), hint: p.slip ?? s.hint };
    if (p.status === 'care' && s.status === 'correct') return { ...s, status: 'warning', feedback: p.say ?? s.feedback };
    if ((p.status === 'ok' || p.status === 'follows') && s.status === 'error') return { ...s, status: 'warning', feedback: `${L('Έτσι όπως διαβάστηκε, το βήμα προκύπτει από το προηγούμενο. Δείτε αν διαβάστηκε σωστά ο γραφικός χαρακτήρας.', 'As it was read, this step follows from the one before. See whether the handwriting was read correctly.')} ${s.feedback}` };
    return s;
  });
  const first = steps.find((s) => s.status === 'error')?.stepNumber ?? null;
  const changed = steps.some((s, i) => s.status !== result.steps[i].status);
  return {
    ...result,
    steps,
    firstDivergenceStep: first,
    overallStatus: first !== null ? 'needs_fix' : result.overallStatus === 'needs_fix' ? 'incomplete' : result.overallStatus,
    ...(changed && first !== null ? { summary: L(`Το πρώτο λάθος είναι στο βήμα ${first}.`, `The first mistake is at step ${first}.`), nextHint: steps.find((s) => s.stepNumber === first)?.hint ?? L('Ξανακάντε αυτή την πράξη.', 'Do that step again.') } : {}),
  };
}

/** Without AI: only what can be proved. A line nobody checked is never called right. */
export function gradeWithoutAI(lines: string[], lang: Lang): StepGradeResult {
  const L = (el: string, en: string) => (lang === 'el' ? el : en);
  const check = checkSteps(lines.join('\n'), lang);
  const steps = check.lines.slice(0, 20).map((l, i): StepGradeItem => ({
    stepNumber: i + 1,
    studentWork: l.text.slice(0, 160),
    status: l.status === 'wrong' ? 'error' : l.status === 'ok' || l.status === 'follows' || (l.status === 'start' && check.what) ? 'correct' : 'warning',
    feedback: l.say ?? (l.status === 'start' && check.what ? L('Η άσκηση.', 'The exercise.') : l.status === 'ok' ? L('Προκύπτει από την προηγούμενη γραμμή.', 'Follows from the line before.') : l.status === 'follows' ? L('Προκύπτει από την προηγούμενη γραμμή, που όμως έχει ήδη το λάθος.', 'Follows from the line before, which already has the mistake.') : L('Δεν ελέγχθηκε.', 'Not checked.')),
    hint: l.slip,
  }));
  const first = steps.find((s) => s.status === 'error');
  const open = steps.some((s) => s.status === 'warning');
  return {
    summary: !steps.length ? L('Γράψτε τη λύση με μία εξίσωση σε κάθε γραμμή, για να ελεγχθεί.', 'Write the solution with one equation on each line, so that it can be checked.')
      : first ? L(`Το πρώτο λάθος είναι στο βήμα ${first.stepNumber}.`, `The first mistake is at step ${first.stepNumber}.`)
        : open ? L('Δεν βρέθηκε λάθος, αλλά δεν ελέγχθηκαν όλες οι γραμμές.', 'No mistake was found, but not every line was checked.')
          : L('Κάθε βήμα προκύπτει από το προηγούμενο.', 'Every step follows from the one before.'),
    firstDivergenceStep: first?.stepNumber ?? null,
    overallStatus: first ? 'needs_fix' : steps.length && !open && check.end === 'done' ? 'correct' : 'incomplete',
    steps,
    nextHint: first?.hint ?? (first ? L('Ξανακάντε την πράξη σε αυτή τη γραμμή.', 'Do the sum on that line again.') : L('Συνεχίστε με ένα βήμα σε κάθε γραμμή.', 'Go on with one step on each line.')),
    providerUsed: 'Exact algebra',
  };
}
