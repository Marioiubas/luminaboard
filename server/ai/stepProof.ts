import type { StepGradeItem, StepGradeResult } from '../../shared/types';
import { checkSteps, type StepCheck, type StepLine } from '../../shared/math/steps';
import { unfinished } from '../../shared/math/evidence';

type Lang = 'el' | 'en';
const RANK: Record<StepLine['status'], number> = { wrong: 5, care: 4, unsure: 3, follows: 2, ok: 2, start: 1, note: 0 };

/** One step as it was read. `says`: what the AI thinks of it; null when no AI looked. */
export interface ReadStep {
  text: string;
  says: 'correct' | 'warning' | 'error' | null;
  feedback?: string;
  hint?: string;
}
export interface ReadSolution {
  steps: ReadStep[];
  /** False: the AI finds that the answer is not reached yet, or there was more than could be read. */
  finished?: boolean;
  nextHint?: string;
  gap?: string;
  providerUsed: string;
}

/** What exact algebra says about each step; no line where it has nothing to say. */
function proofOf(steps: string[], lang: Lang): { check: StepCheck; by: Array<StepLine | null> } {
  const check = checkSteps(steps.map((s) => s.replace(/\s*\n\s*/g, ' ')).join('\n'), lang);
  return {
    check,
    by: steps.map((_, i) => check.lines.filter((l) => l.line === i + 1).sort((a, b) => RANK[b.status] - RANK[a.status])[0] ?? null),
  };
}

/**
 * Only a proof makes a step right or wrong. What the AI thinks is an opinion and is shown as one: «probably
 * right», or «look again». The same rule with and without AI, so that no screen can say more than is known.
 */
export function gradeSteps(read: ReadSolution, lang: Lang): StepGradeResult {
  const L = (el: string, en: string) => (lang === 'el' ? el : en);
  const { check, by } = proofOf(read.steps.map((s) => s.text), lang);
  const start = by.findIndex((p) => p !== null && p.status !== 'note');

  const steps = read.steps.map((s, i): StepGradeItem => {
    const p = by[i], own = s.feedback?.trim() ?? '';
    const step = { stepNumber: i + 1, studentWork: s.text.slice(0, 300), hint: s.hint };
    const doubt = (feedback: string): StepGradeItem => ({ ...step, verdict: 'unknown', doubt: true, feedback });
    if (p?.status === 'wrong') return { ...step, verdict: 'wrong', feedback: [p.say, p.slip].filter(Boolean).join(' '), hint: p.slip ?? s.hint };
    if (p?.status === 'follows') return { ...step, verdict: 'follows', feedback: L('Προκύπτει από την προηγούμενη γραμμή, που όμως έχει ήδη το λάθος.', 'Follows from the line before, which already has the mistake.') };
    if (p?.status === 'care') return doubt([p.say, s.says === 'correct' ? '' : own].filter(Boolean).join(' '));
    if (p?.status === 'ok') {
      if (s.says === 'error') return doubt(`${L('Έτσι όπως διαβάστηκε, το βήμα προκύπτει από το προηγούμενο. Δείτε αν διαβάστηκε σωστά ο γραφικός χαρακτήρας.', 'As it was read, this step follows from the one before. See whether the handwriting was read correctly.')} ${own}`.trim());
      return { ...step, verdict: 'proven', feedback: p.say ?? (own || L('Προκύπτει από την προηγούμενη γραμμή.', 'Follows from the line before.')) };
    }
    if (s.says === 'error' || s.says === 'warning') return doubt(own || L('Δείτε το ξανά.', 'Look at it again.'));
    // The exercise itself is not judged. A formula is: nobody proved that it is the one this exercise needs.
    if (p?.status === 'start' && i === start && check.what && check.what !== 'formula') return { ...step, verdict: 'given', feedback: '' };
    if (s.says === 'correct') return { ...step, verdict: 'likely', feedback: own };
    return { ...step, verdict: 'unknown', feedback: p?.say ?? L('Δεν ελέγχθηκε.', 'Not checked.') };
  });

  const wrong = steps.find((s) => s.verdict === 'wrong'), doubt = steps.find((s) => s.doubt);
  const has = (v: StepGradeItem['verdict']) => steps.some((s) => s.verdict === v);
  const verdict = wrong ? 'wrong' : has('unknown') ? 'unknown' : has('likely') ? 'likely' : has('proven') ? 'proven' : 'unknown';
  // Without AI only the algebra can tell that the end was reached.
  const finished = steps.length > 0 && read.finished !== false && (read.finished === undefined ? check.end === 'done' : !unfinished(check));
  return {
    summary: !steps.length ? L('Γράψτε τη λύση με μία εξίσωση σε κάθε γραμμή, για να ελεγχθεί.', 'Write the solution with one equation on each line, so that it can be checked.')
      : wrong ? L(`Το πρώτο λάθος είναι στο βήμα ${wrong.stepNumber}.`, `The first mistake is at step ${wrong.stepNumber}.`)
        : doubt ? L(`Δείτε ξανά το βήμα ${doubt.stepNumber}: ίσως θέλει διόρθωση. Αυτό δεν έχει αποδειχθεί.`, `Look at step ${doubt.stepNumber} again: it may need fixing. This is not proven.`)
          : verdict === 'unknown' ? L('Δεν βρέθηκε λάθος, αλλά δεν ελέγχθηκαν όλες οι γραμμές.', 'No mistake was found, but not every line was checked.')
            : verdict === 'likely' ? L('Η Lumina δεν βρήκε λάθος. Δεν έχει όμως αποδειχθεί ότι όλα τα βήματα είναι σωστά.', 'Lumina found no mistake. It is not proven, though, that every step is right.')
              : finished ? L('Κάθε βήμα προκύπτει από το προηγούμενο.', 'Every step follows from the one before.')
                : read.finished === undefined && !unfinished(check) ? L('Όσα γράψατε είναι σωστά.', 'What you wrote is right.')
                : L('Σωστά μέχρι εδώ. Η λύση δεν έχει τελειώσει.', 'Right so far. The solution is not finished.'),
    verdict,
    finished,
    firstWrongStep: wrong?.stepNumber ?? null,
    firstDoubtStep: doubt?.stepNumber ?? null,
    steps,
    nextHint: wrong ? wrong.hint || L('Ξανακάντε αυτή την πράξη.', 'Do that step again.') : read.nextHint?.trim() || L('Συνεχίστε με ένα βήμα σε κάθε γραμμή.', 'Go on with one step on each line.'),
    detectedGapTopic: wrong || doubt ? read.gap : undefined,
    providerUsed: read.providerUsed,
  };
}

/** Without AI: only what can be proved. */
export function gradeWithoutAI(lines: string[], lang: Lang): StepGradeResult {
  return gradeSteps({ steps: lines.slice(0, 20).map((text) => ({ text, says: null })), ...(lines.length > 20 ? { finished: false } : {}), providerUsed: 'Exact algebra' }, lang);
}
